"""Workspace Retrieval-Augmented Generation (RAG) engine.

Combines overlapping text chunking, hybrid BM25 + character n-gram cosine similarity
retrieval over SQLite/PostgreSQL, automatic project indexing, and Groq-powered grounded
generation with strict source citations.
"""

from __future__ import annotations

import hashlib
import math
import re
from collections import Counter
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.llm.client import LLMError, NoModelConfigured, StructuredModel, build_llm
from app.models import (
    AnalysisRun,
    Item,
    Project,
    RagAnswerCache,
    RagChunk,
    RagDocument,
    new_id,
    utcnow,
)
from app.schemas.api import (
    CreateRagDocument,
    RagAnswerView,
    RagCitationView,
    RagCostStats,
    RagDocumentView,
    RagOverviewView,
    RagQueryRequest,
)
from app.schemas.enums import ItemStatus, ProjectType
from app.services.errors import AppError, not_found

_TYPE_LABELS: dict[ProjectType, str] = {
    ProjectType.PROJECT: "Project",
    ProjectType.WEBSITE: "Website",
    ProjectType.ECOMMERCE: "Online shop",
    ProjectType.WEB_APP: "Web app",
    ProjectType.MOBILE_APP: "Mobile app",
    ProjectType.DESIGN_ONLY: "Design only",
}

CHUNK_MAX_CHARS = 480
CHUNK_OVERLAP = 80
MAX_TRIGRAMS = 160
MIN_RELEVANCE = 0.06

_WORD_RE = re.compile(r"[a-z0-9]+")
_SENTENCE_SPLIT_RE = re.compile(r"(?<=[.!?])\s+")

_STOPWORDS = frozenset(
    {
        "a",
        "an",
        "and",
        "are",
        "as",
        "at",
        "be",
        "been",
        "but",
        "by",
        "can",
        "could",
        "do",
        "does",
        "for",
        "from",
        "had",
        "has",
        "have",
        "he",
        "her",
        "here",
        "him",
        "his",
        "how",
        "if",
        "in",
        "into",
        "is",
        "it",
        "its",
        "just",
        "me",
        "my",
        "of",
        "on",
        "or",
        "our",
        "out",
        "she",
        "should",
        "so",
        "some",
        "that",
        "the",
        "their",
        "them",
        "then",
        "there",
        "these",
        "they",
        "this",
        "to",
        "us",
        "was",
        "we",
        "were",
        "what",
        "when",
        "where",
        "which",
        "who",
        "will",
        "with",
        "would",
        "you",
        "your",
    }
)


class _RagLLMOutput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    answer: str
    suggested_client_reply: str | None = None
    cited_indices: list[int] = Field(default_factory=list)
    confidence: Literal["high", "medium", "low"]
    grounded: bool


def _tokenize(text: str) -> list[str]:
    words = _WORD_RE.findall(text.casefold())
    filtered = [w for w in words if len(w) >= 2 and w not in _STOPWORDS]
    return filtered or [w for w in words if len(w) >= 2]


def _trigram_vector(text: str) -> dict[str, float]:
    clean = " ".join(_WORD_RE.findall(text.casefold()))
    if len(clean) < 3:
        return {}
    counts: Counter[str] = Counter()
    padded = f" {clean} "
    for i in range(len(padded) - 2):
        gram = padded[i : i + 3]
        if gram.strip():
            counts[gram] += 1
    top = counts.most_common(MAX_TRIGRAMS)
    norm = math.sqrt(sum(v * v for _, v in top))
    if norm <= 0:
        return {}
    return {k: round(v / norm, 4) for k, v in top}


def _cosine(a: dict[str, float], b: dict[str, float]) -> float:
    if not a or not b:
        return 0.0
    if len(a) > len(b):
        a, b = b, a
    return sum(v * b[k] for k, v in a.items() if k in b)


def chunk_text(
    text: str, *, max_chars: int = CHUNK_MAX_CHARS, overlap: int = CHUNK_OVERLAP
) -> list[str]:
    """Split text into coherent, overlapping chunks preserving paragraph and sentence edges."""
    cleaned = text.replace("\r\n", "\n").replace("\x00", "").strip()
    if not cleaned:
        return []
    paragraphs = [p.strip() for p in re.split(r"\n\s*\n+", cleaned) if p.strip()]
    units: list[str] = []
    for para in paragraphs:
        if len(para) <= max_chars:
            units.append(para)
        else:
            sentences = [s.strip() for s in _SENTENCE_SPLIT_RE.split(para) if s.strip()]
            for sent in sentences:
                if len(sent) <= max_chars:
                    units.append(sent)
                else:
                    # Hard word-boundary split for very long unbroken sentences
                    words = sent.split()
                    buf: list[str] = []
                    buf_len = 0
                    for word in words:
                        add = len(word) + (1 if buf else 0)
                        if buf and buf_len + add > max_chars:
                            units.append(" ".join(buf))
                            buf = [word]
                            buf_len = len(word)
                        else:
                            buf.append(word)
                            buf_len += add
                    if buf:
                        units.append(" ".join(buf))

    chunks: list[str] = []
    current = ""
    for unit in units:
        if not current:
            current = unit
            continue
        sep = "\n\n" if len(current) + 2 + len(unit) <= max_chars else ""
        if sep:
            current = f"{current}{sep}{unit}"
        else:
            chunks.append(current)
            tail = current[-overlap:].lstrip() if overlap > 0 and len(current) > overlap else ""
            # Start overlap on a clean word boundary when possible
            if tail and " " in tail:
                tail = tail.split(" ", 1)[1].strip()
            current = (
                f"{tail}\n{unit}".strip() if tail and len(tail) + len(unit) < max_chars else unit
            )
    if current:
        chunks.append(current)
    return chunks


def _build_chunks(workspace_id: str, document_id: str, content: str) -> list[RagChunk]:
    pieces = chunk_text(content)
    rows: list[RagChunk] = []
    for idx, piece in enumerate(pieces):
        tokens = _tokenize(piece)
        tf = dict(Counter(tokens))
        rows.append(
            RagChunk(
                id=new_id(),
                document_id=document_id,
                workspace_id=workspace_id,
                chunk_index=idx,
                content=piece,
                token_count=len(tokens),
                term_freq=tf,
                trigram_vec=_trigram_vector(piece),
            )
        )
    return rows


def _doc_view(doc: RagDocument) -> RagDocumentView:
    preview = " ".join(doc.content.split())
    if len(preview) > 180:
        preview = preview[:179].rstrip() + "…"
    return RagDocumentView(
        id=doc.id,
        title=doc.title,
        source_type=doc.source_type,  # type: ignore[arg-type]
        project_id=doc.project_id,
        chunk_count=doc.chunk_count,
        char_count=len(doc.content),
        preview=preview,
        created_at=doc.created_at,
        updated_at=doc.updated_at,
    )


async def _invalidate_cache(session: AsyncSession, workspace_id: str) -> None:
    await session.execute(delete(RagAnswerCache).where(RagAnswerCache.workspace_id == workspace_id))


def _rag_cache_key(query: str, project_id: str | None, citations: list[RagCitationView]) -> str:
    norm_q = " ".join(query.casefold().split())
    chunk_sig = ",".join(c.chunk_id for c in citations)
    raw = f"{norm_q}|{project_id or ''}|{chunk_sig}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


async def _cost_stats(session: AsyncSession, workspace_id: str) -> RagCostStats:
    runs = list(
        await session.scalars(select(AnalysisRun).where(AnalysisRun.workspace_id == workspace_id))
    )
    caches = list(
        await session.scalars(
            select(RagAnswerCache).where(RagAnswerCache.workspace_id == workspace_id)
        )
    )
    pipeline_saved = sum(int((r.metrics or {}).get("llm_calls_saved", 0) or 0) for r in runs)
    support_auto = sum(int((r.metrics or {}).get("support_auto_verified", 0) or 0) for r in runs)
    conflict_skipped = sum(int((r.metrics or {}).get("conflict_skipped", 0) or 0) for r in runs)
    delta_runs = sum(int((r.metrics or {}).get("delta_reply_mode", 0) or 0) for r in runs)
    cache_hits = sum(int(c.hit_count or 0) for c in caches)
    return RagCostStats(
        llm_calls_saved=pipeline_saved + cache_hits,
        rag_cache_hits=cache_hits,
        support_auto_verified=support_auto,
        conflict_calls_skipped=conflict_skipped,
        delta_reply_runs=delta_runs,
    )


async def add_document(
    session: AsyncSession, workspace_id: str, body: CreateRagDocument
) -> RagDocumentView:
    clean = body.content.replace("\r\n", "\n").replace("\x00", "").strip()
    if len(clean) < 10:
        raise AppError(
            422,
            "VALIDATION_ERROR",
            "Document content must be at least 10 characters.",
            field="content",
        )
    doc_id = new_id()
    chunks = _build_chunks(workspace_id, doc_id, clean)
    doc = RagDocument(
        id=doc_id,
        workspace_id=workspace_id,
        project_id=None,
        title=body.title.strip(),
        source_type=body.source_type,
        content=clean,
        chunk_count=len(chunks),
        chunks=chunks,
    )
    session.add(doc)
    await _invalidate_cache(session, workspace_id)
    await session.commit()
    await session.refresh(doc)
    return _doc_view(doc)


async def delete_document(session: AsyncSession, workspace_id: str, doc_id: str) -> None:
    doc = await session.scalar(
        select(RagDocument).where(
            RagDocument.id == doc_id, RagDocument.workspace_id == workspace_id
        )
    )
    if doc is None:
        raise not_found()
    await session.delete(doc)
    await _invalidate_cache(session, workspace_id)
    await session.commit()


async def sync_project_document(session: AsyncSession, project: Project) -> None:
    """Index or refresh a BriefReady project as a searchable RAG document."""
    items = list(
        await session.scalars(
            select(Item)
            .where(Item.project_id == project.id, Item.dismissed.is_(False))
            .order_by(Item.position, Item.id)
            .execution_options(populate_existing=True)
        )
    )
    ptype = ProjectType(project.project_type)
    type_label = _TYPE_LABELS.get(ptype, project.project_type)

    sections: list[str] = [
        f"Project: {project.title} ({type_label})",
        f"Client messages:\n{project.request_text.strip()}",
    ]
    confirmed = [i for i in items if i.status == ItemStatus.CONFIRMED]
    if confirmed:
        lines = [f"- [{i.category}] {i.user_text or i.statement}" for i in confirmed]
        sections.append("Confirmed requirements:\n" + "\n".join(lines))
    unclear = [i for i in items if i.status == ItemStatus.UNCLEAR]
    if unclear:
        lines = [f"- {i.user_text or i.statement}" for i in unclear]
        sections.append("Unclear / open points:\n" + "\n".join(lines))
    if project.notes and project.notes.strip():
        sections.append(f"Project notes:\n{project.notes.strip()}")

    full_text = "\n\n".join(sections)

    existing = await session.scalar(
        select(RagDocument).where(
            RagDocument.workspace_id == project.workspace_id,
            RagDocument.project_id == project.id,
        )
    )
    if existing is not None:
        await session.execute(delete(RagChunk).where(RagChunk.document_id == existing.id))
        await session.flush()
        chunks = _build_chunks(project.workspace_id, existing.id, full_text)
        existing.title = f"Project: {project.title}"
        existing.content = full_text
        existing.chunk_count = len(chunks)
        existing.updated_at = utcnow()
        session.add_all(chunks)
        await _invalidate_cache(session, project.workspace_id)
        await session.flush()
        return

    doc_id = new_id()
    chunks = _build_chunks(project.workspace_id, doc_id, full_text)
    doc = RagDocument(
        id=doc_id,
        workspace_id=project.workspace_id,
        project_id=project.id,
        title=f"Project: {project.title}",
        source_type="project",
        content=full_text,
        chunk_count=len(chunks),
        chunks=chunks,
    )
    session.add(doc)
    await _invalidate_cache(session, project.workspace_id)
    await session.flush()


async def _ensure_projects_indexed(session: AsyncSession, workspace_id: str) -> None:
    projects = list(
        await session.scalars(
            select(Project).where(
                Project.workspace_id == workspace_id, Project.expires_at > utcnow()
            )
        )
    )
    existing_pids = set(
        await session.scalars(
            select(RagDocument.project_id).where(
                RagDocument.workspace_id == workspace_id,
                RagDocument.project_id.is_not(None),
            )
        )
    )
    changed = False
    for project in projects:
        if project.id not in existing_pids:
            await sync_project_document(session, project)
            changed = True
    if changed:
        await session.commit()


async def list_overview(session: AsyncSession, workspace_id: str) -> RagOverviewView:
    await _ensure_projects_indexed(session, workspace_id)
    docs = list(
        await session.scalars(
            select(RagDocument)
            .where(RagDocument.workspace_id == workspace_id)
            .order_by(RagDocument.updated_at.desc())
        )
    )
    views = [_doc_view(d) for d in docs]
    stats = await _cost_stats(session, workspace_id)
    return RagOverviewView(
        documents=views,
        total_documents=len(views),
        total_chunks=sum(v.chunk_count for v in views),
        cost_stats=stats,
    )


async def retrieve_chunks(
    session: AsyncSession,
    workspace_id: str,
    query: str,
    *,
    top_k: int = 5,
    exclude_project_id: str | None = None,
) -> list[RagCitationView]:
    """Hybrid BM25 + character 3-gram cosine retrieval across workspace RAG chunks."""
    await _ensure_projects_indexed(session, workspace_id)
    docs = list(
        await session.scalars(select(RagDocument).where(RagDocument.workspace_id == workspace_id))
    )
    if exclude_project_id:
        docs = [d for d in docs if d.project_id != exclude_project_id]
    if not docs:
        return []

    doc_map = {d.id: d for d in docs}
    chunks = list(
        await session.scalars(
            select(RagChunk).where(RagChunk.document_id.in_(list(doc_map.keys())))
        )
    )
    if not chunks:
        return []

    q_tokens = _tokenize(query)
    q_unique = set(q_tokens)
    q_vec = _trigram_vector(query)

    # Corpus stats for BM25
    n_chunks = len(chunks)
    avg_len = sum(max(1, c.token_count) for c in chunks) / max(1, n_chunks)
    df: Counter[str] = Counter()
    for c in chunks:
        tf = c.term_freq or {}
        for term in q_unique:
            if term in tf:
                df[term] += 1

    k1 = 1.4
    b = 0.7
    raw_bm25: list[float] = []
    for c in chunks:
        tf = c.term_freq or {}
        dl = max(1, c.token_count)
        score = 0.0
        for term in q_unique:
            freq = tf.get(term, 0)
            if freq <= 0:
                continue
            idf = math.log(1.0 + (n_chunks - df[term] + 0.5) / (df[term] + 0.5))
            denom = freq + k1 * (1.0 - b + b * (dl / avg_len))
            score += idf * ((freq * (k1 + 1.0)) / max(0.01, denom))
        raw_bm25.append(score)

    max_bm25 = max(raw_bm25) if raw_bm25 else 0.0

    scored: list[tuple[float, RagChunk, RagDocument]] = []
    for idx, c in enumerate(chunks):
        doc = doc_map[c.document_id]
        bm25_norm = (raw_bm25[idx] / max_bm25) if max_bm25 > 0 else 0.0
        cos = _cosine(q_vec, c.trigram_vec or {})
        title_tokens = set(_tokenize(doc.title))
        title_overlap = (len(q_unique & title_tokens) / max(1, len(q_unique))) if q_unique else 0.0
        hybrid = 0.58 * bm25_norm + 0.32 * cos + 0.10 * title_overlap
        if hybrid >= MIN_RELEVANCE:
            scored.append((hybrid, c, doc))

    scored.sort(key=lambda row: (-row[0], row[1].chunk_index))
    top = scored[:top_k]
    return [
        RagCitationView(
            chunk_id=chunk.id,
            document_id=doc.id,
            document_title=doc.title,
            source_type=doc.source_type,  # type: ignore[arg-type]
            project_id=doc.project_id,
            chunk_index=chunk.chunk_index,
            score=round(min(1.0, score), 3),
            excerpt=chunk.content,
        )
        for score, chunk, doc in top
    ]


async def get_project_rag_context(
    session: AsyncSession, workspace_id: str, project: Project, *, top_k: int = 4
) -> list[RagCitationView]:
    """Retrieve relevant chunks from studio docs & OTHER projects for the active project."""
    query = f"{project.title} {project.request_text[:700]}"
    return await retrieve_chunks(
        session, workspace_id, query, top_k=top_k, exclude_project_id=project.id
    )


_RAG_SYSTEM_PROMPT = """You are BriefReady's grounded RAG assistant ("BriefReady Buddy").
Answer the user's question using ONLY the numbered retrieved source chunks below.

Rules:
1. NEVER invent prices, deadlines, policies, or client commitments not written in the chunks.
2. Cite exact source numbers in brackets like [1], [2] whenever stating a fact from a chunk,
   and list those 1-based numbers in `cited_indices`.
3. If the retrieved chunks do not contain the answer, say clearly what is missing and set
   `grounded` to false and `confidence` to "low".
4. Keep `answer` crisp, practical, and friendly (2-5 sentences or concise bullets).
5. If helpful for talking to a client, fill `suggested_client_reply` with a short, polite
   message grounded ONLY in the retrieved facts (reminding them to confirm if it comes from
   a past project); otherwise return null.
"""


def _extractive_fallback(query: str, citations: list[RagCitationView]) -> RagAnswerView:
    bullets = [
        f"[{idx}] {c.document_title}: "
        f"{' '.join(c.excerpt.split())[:220]}{'…' if len(c.excerpt) > 220 else ''}"
        for idx, c in enumerate(citations[:3], start=1)
    ]
    top_score = citations[0].score if citations else 0.0
    conf: Literal["high", "medium", "low"] = (
        "high" if top_score >= 0.55 else "medium" if top_score >= 0.25 else "low"
    )
    return RagAnswerView(
        query=query,
        answer=(
            "Here are the closest matching passages from your Knowledge Base:\n\n"
            + "\n".join(bullets)
        ),
        suggested_client_reply=None,
        confidence=conf,
        grounded=True,
        used_llm=False,
        model=None,
        citations=citations,
    )


async def ask_rag(
    session: AsyncSession,
    workspace_id: str,
    body: RagQueryRequest,
    *,
    llm: StructuredModel | None = None,
) -> RagAnswerView:
    citations = await retrieve_chunks(session, workspace_id, body.query, top_k=body.top_k)
    if not citations:
        return RagAnswerView(
            query=body.query,
            answer=(
                "I couldn't find anything matching that in your Knowledge Base yet. "
                "Add a studio document (pricing sheet, FAQ, policy, or SOP) or analyse a project "
                "first so I have grounded sources to retrieve from!"
            ),
            suggested_client_reply=None,
            confidence="low",
            grounded=False,
            used_llm=False,
            cached=False,
            model=None,
            citations=[],
        )

    # Zero-LLM Fast Search mode: instant BM25 + vector retrieval ($0).
    if body.mode == "fast":
        return _extractive_fallback(body.query, citations)

    # Check persistent workspace RAG answer cache ($0 on repeat queries).
    ckey = _rag_cache_key(body.query, body.project_id, citations)
    cached_row = await session.scalar(
        select(RagAnswerCache).where(
            RagAnswerCache.workspace_id == workspace_id,
            RagAnswerCache.cache_key == ckey,
        )
    )
    if cached_row is not None:
        cached_row.hit_count += 1
        cached_row.updated_at = utcnow()
        await session.commit()
        parsed = RagAnswerView.model_validate(cached_row.response_json)
        return parsed.model_copy(update={"query": body.query, "cached": True, "used_llm": False})

    active_context = ""
    if body.project_id:
        project = await session.scalar(
            select(Project).where(
                Project.id == body.project_id, Project.workspace_id == workspace_id
            )
        )
        if project is not None:
            active_context = (
                f"\nActive project context (for tailoring a reply):\n"
                f"Title: {project.title}\n"
                f"Latest client text: {project.request_text[-700:]}\n"
            )

    context_blocks = "\n\n".join(
        f"[{idx}] Source: {c.document_title} ({c.source_type}, match {int(c.score * 100)}%)\n"
        f"{c.excerpt}"
        for idx, c in enumerate(citations, start=1)
    )
    user_prompt = (
        f"User question: {body.query}\n{active_context}\nRetrieved source chunks:\n{context_blocks}"
    )

    client = llm
    if client is None:
        try:
            client = build_llm()
        except NoModelConfigured:
            return _extractive_fallback(body.query, citations)

    try:
        completion = await client.complete("rag", _RAG_SYSTEM_PROMPT, user_prompt, _RagLLMOutput)
    except LLMError:
        return _extractive_fallback(body.query, citations)

    data = completion.data
    valid_indices = {idx for idx in data.cited_indices if 1 <= idx <= len(citations)}
    ordered_citations = (
        [citations[i - 1] for i in sorted(valid_indices)] if valid_indices else citations
    )
    answer_view = RagAnswerView(
        query=body.query,
        answer=data.answer.strip(),
        suggested_client_reply=(
            data.suggested_client_reply.strip() if data.suggested_client_reply else None
        ),
        confidence=data.confidence,
        grounded=data.grounded,
        used_llm=True,
        cached=False,
        model=completion.model,
        citations=ordered_citations,
    )
    session.add(
        RagAnswerCache(
            id=new_id(),
            workspace_id=workspace_id,
            cache_key=ckey,
            response_json=answer_view.model_dump(mode="json"),
            hit_count=0,
        )
    )
    await session.commit()
    return answer_view
