from pathlib import Path

import httpx


def read_text(file: str | None, url: str) -> str:
    """Read a dataset from a local file if given, otherwise download it."""
    if file:
        return Path(file).read_text(encoding="utf-8")
    response = httpx.get(url, timeout=120, follow_redirects=True)
    response.raise_for_status()
    return response.text
