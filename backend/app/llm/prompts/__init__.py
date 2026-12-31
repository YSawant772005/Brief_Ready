from functools import lru_cache
from pathlib import Path

VERSIONS = {"extract": "extract_v2", "support": "support_v1", "conflict": "conflict_v2"}


@lru_cache
def load_prompt(step: str) -> str:
    return (Path(__file__).parent / f"{VERSIONS[step]}.md").read_text(encoding="utf-8")
