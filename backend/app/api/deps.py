from typing import Annotated

from fastapi import Depends, Response
from sqlalchemy.orm import Session

from app.db.session import get_db

DbSession = Annotated[Session, Depends(get_db)]


def cache_for(seconds: int):
    """Dependency that sets HTTP cache headers (NFR-5). Data is public."""

    def set_header(response: Response) -> None:
        response.headers["Cache-Control"] = f"public, max-age={seconds}"

    return Depends(set_header)


HOUR = 3600
DAY = 24 * HOUR
