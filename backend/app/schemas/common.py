from datetime import date
from typing import Literal

from pydantic import BaseModel

Refresh = Literal["weekly", "monthly", "yearly"]


class SourceOut(BaseModel):
    """Provenance shown in the "How we calculated this" panel."""

    name: str
    url: str
    observation_date: date
    retrieved_date: date
    geography_level: str
    # Expected refresh cadence, so the UI can flag data older than its window.
    refresh: Refresh


def source_of(record, refresh: Refresh) -> SourceOut:
    return SourceOut(
        name=record.source_name,
        url=record.source_url,
        observation_date=record.observation_date,
        retrieved_date=record.retrieved_date,
        geography_level=record.geography_level,
        refresh=refresh,
    )
