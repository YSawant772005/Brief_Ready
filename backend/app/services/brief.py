"""Plain-text and Markdown exports, built only from what the review already shows.

Anything not confirmed is written with the "To be confirmed" prefix.
"""

import re
from typing import Literal

from app.schemas.api import (
    ConfirmedItem,
    Evidence,
    ExportResult,
    MissingItem,
    ProjectDetail,
    UnclearItem,
)
from app.schemas.enums import Category, Provenance, RunState, SpanRole

Part = Literal["brief", "questions", "checklist", "all"]
Format = Literal["markdown", "text"]

UNSETTLED = "To be confirmed"
PENDING = f"{UNSETTLED}: "
MIN_MISSING_IMPORTANCE = 3
OVERVIEW_PARTS = 3
CHECKLIST_CATEGORIES = (Category.DELIVERABLE, Category.FEATURE, Category.QUALITY, Category.DESIGN)

SECTION_TITLES = {
    Category.GOAL: "Objectives",
    Category.DELIVERABLE: "Deliverables",
    Category.FEATURE: "Functional scope",
    Category.QUALITY: "Non-functional requirements",
    Category.DESIGN: "Design",
    Category.CONTENT: "Content",
    Category.TIMELINE: "Timeline",
    Category.BUDGET: "Budget",
    Category.CONSTRAINT: "Constraints",
    Category.RESPONSIBILITY: "Responsibilities and dependencies",
    Category.AUDIENCE: "Audience",
    Category.ACCEPTANCE: "Acceptance criteria",
}
ALWAYS_SHOWN = (
    Category.GOAL,
    Category.DELIVERABLE,
    Category.FEATURE,
    Category.TIMELINE,
    Category.BUDGET,
    Category.ACCEPTANCE,
)


def _one_line(text: str) -> str:
    return " ".join(text.split())


def _quotes(evidence: list[Evidence], roles: tuple[SpanRole, ...]) -> str:
    return " … ".join(_one_line(e.quote) for e in evidence if e.role in roles)


def _confirmed_text(item: ConfirmedItem) -> str:
    text = _one_line(item.user_text or item.statement)
    if item.provenance == Provenance.USER_CONFIRMED:
        label = _one_line(item.statement)
        # A missing decision is only a name ("Pages"), so the answer needs it in front.
        if not label.endswith((".", "!", "?")) and label != text:
            return f"{label}: {text}"
    return text


def _user_label(item: ConfirmedItem) -> str:
    if item.provenance == Provenance.USER_CONFIRMED:
        return "Confirmed by you"
    if item.provenance == Provenance.USER_ADDED:
        return "Added by you"
    return "Your wording" if item.user_text else ""


def _confirmed_line(item: ConfirmedItem) -> str:
    text, label = _confirmed_text(item), _user_label(item)
    if item.provenance != Provenance.CLIENT_REQUEST:
        return f"{text} ({label})"
    client = f'Client: "{_quotes(item.evidence, (SpanRole.SUPPORT,))}"'
    return f"{text} ({label}. {client})" if label else f"{text} ({client})"


def _unclear_line(item: UnclearItem) -> str:
    line = PENDING + _one_line(item.user_text or item.statement)
    roles = (SpanRole.SUPPORT, SpanRole.MENTION, SpanRole.CONFLICT_A, SpanRole.CONFLICT_B)
    quotes = [f'"{_one_line(e.quote)}"' for e in item.evidence if e.role in roles]
    return f"{line} (Client: {' / '.join(quotes)})" if quotes else line


def _missing_line(item: MissingItem) -> str:
    return PENDING + _one_line(item.user_text or item.statement)


def _open_missing(detail: ProjectDetail) -> list[MissingItem]:
    return [m for m in detail.missing if not m.dismissed and m.importance >= MIN_MISSING_IMPORTANCE]


class _Writer:
    def __init__(self, markdown: bool) -> None:
        self.markdown = markdown
        self.lines: list[str] = []

    def title(self, text: str) -> None:
        self.lines.append(f"# {text}" if self.markdown else text.upper())

    def heading(self, text: str) -> None:
        self.lines += ["", f"## {text}" if self.markdown else f"{text}:"]
        if self.markdown:
            self.lines.append("")

    def paragraph(self, text: str) -> None:
        self.lines += ["", f"> {text}" if self.markdown else text]

    def line(self, text: str) -> None:
        self.lines.append(text)

    def bullet(self, text: str) -> None:
        self.lines.append(f"- {text}")

    def tick(self, text: str, done: bool) -> None:
        box = "[x]" if done else "[ ]"
        self.lines.append(f"- {box} {text}" if self.markdown else f"{box} {text}")

    def render(self) -> str:
        return "\n".join(self.lines).strip() + "\n"


def _warning(detail: ProjectDetail, out: _Writer) -> None:
    if detail.run.state == RunState.DONE_LIMITED:
        out.paragraph(
            "Note: this request was not fully analysed. This is a partial check, and nothing "
            "has been confirmed automatically from the client's message."
        )
    elif detail.run.state == RunState.FAILED:
        out.paragraph("Note: the analysis did not finish, so this request was not fully analysed.")


def _overview(deliverables: list[ConfirmedItem]) -> str:
    if not deliverables:
        return UNSETTLED
    if len(deliverables) == 1:
        return _confirmed_line(deliverables[0])
    parts = []
    for item in deliverables[:OVERVIEW_PARTS]:
        label = _user_label(item)
        text = _confirmed_text(item).rstrip(".")
        parts.append(f"{text} ({label.lower()})" if label else text)
    joined = "; ".join(parts)
    if len(deliverables) <= OVERVIEW_PARTS:
        return f"This project covers: {joined}."
    count = len(deliverables)
    return f"This project has {count} confirmed deliverables. They include: {joined}."


def _unresolved(detail: ProjectDetail) -> list[str]:
    lines = []
    for item in detail.unclear:
        if not item.dismissed:
            reason = _one_line(item.reason_text)
            lines.append(_unclear_line(item) + (f" Why: {reason}" if reason else ""))
    return lines + [_missing_line(m) for m in _open_missing(detail)]


def _chosen_questions(detail: ProjectDetail) -> list[str]:
    return [_one_line(q.user_text or q.text) for q in detail.questions if q.included]


def _brief(detail: ProjectDetail, markdown: bool) -> str:
    out = _Writer(markdown)
    out.title(f"Project brief: {_one_line(detail.title)}")
    _warning(detail, out)
    live = [c for c in detail.confirmed if not c.dismissed]
    included = [c for c in live if not c.is_exclusion]

    out.heading("Project overview")
    out.line(_overview([c for c in included if c.category == Category.DELIVERABLE]))
    for category, heading in SECTION_TITLES.items():
        lines = [_confirmed_line(c) for c in included if c.category == category]
        if not lines and category not in ALWAYS_SHOWN:
            continue
        out.heading(heading)
        for line in lines or [UNSETTLED]:
            out.bullet(line)

    sections = (
        ("Not included", [_confirmed_line(c) for c in live if c.is_exclusion]),
        ("Unresolved decisions", _unresolved(detail)),
    )
    for heading, lines in sections:
        if lines:
            out.heading(heading)
            for line in lines:
                out.bullet(line)
    if questions := _chosen_questions(detail):
        out.heading("Questions for the client")
        for number, question in enumerate(questions, start=1):
            out.line(f"{number}. {question}")
    return out.render()


def _checklist(detail: ProjectDetail, markdown: bool) -> str:
    out = _Writer(markdown)
    out.title(f"Checklist: {_one_line(detail.title)}")
    _warning(detail, out)
    confirmed = [c for c in detail.confirmed if not c.dismissed]
    to_do = [c for c in confirmed if c.category in CHECKLIST_CATEGORIES and not c.is_exclusion]
    excluded = [c for c in confirmed if c.is_exclusion]
    waiting = [_unclear_line(u) for u in detail.unclear if not u.dismissed]
    waiting += [_missing_line(m) for m in _open_missing(detail)]
    if to_do:
        out.heading("To do")
        for item in to_do:
            out.tick(_confirmed_line(item), item.done)
    if excluded:
        out.heading("Not included")
        for item in excluded:
            out.bullet(_confirmed_line(item))
    if waiting:
        out.heading("Waiting for the client")
        for line in waiting:
            out.bullet(line)
    if not (to_do or excluded or waiting):
        out.paragraph("There is nothing on the checklist yet.")
    return out.render()


def _questions(detail: ProjectDetail) -> str:
    chosen = _chosen_questions(detail)
    if not chosen:
        return "No questions are selected.\n"
    numbered = "\n".join(f"{number}. {text}" for number, text in enumerate(chosen, start=1))
    return (
        "Hello,\n\n"
        "Thank you for your message. Before I start, could you help me with "
        f"{'this question' if len(chosen) == 1 else 'these questions'}?\n\n"
        f"{numbered}\n\n"
        "Once I have your reply, I will confirm the next steps.\n\n"
        "Best regards\n"
    )


def _filename(title: str, part: Part, fmt: Format) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")[:50].strip("-")
    name = "project" if part == "all" else part
    return f"{slug or 'briefready'}-{name}.{'md' if fmt == 'markdown' else 'txt'}"


def export(detail: ProjectDetail, part: Part, fmt: Format) -> ExportResult:
    markdown = fmt == "markdown"
    if part == "brief":
        content = _brief(detail, markdown)
    elif part == "checklist":
        content = _checklist(detail, markdown)
    elif part == "questions":
        content = _questions(detail)
    else:
        heading = "## Questions for the client" if markdown else "QUESTIONS FOR THE CLIENT"
        content = "\n".join(
            (
                _brief(detail, markdown),
                _checklist(detail, markdown),
                f"{heading}\n\n{_questions(detail)}",
            )
        )
    return ExportResult(content=content, filename=_filename(detail.title, part, fmt))
