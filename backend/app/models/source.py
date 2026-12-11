from datetime import date

from sqlalchemy import Date, String
from sqlalchemy.orm import Mapped, mapped_column


class SourceMixin:
    """Fields every stored public record carries (spec section 6)."""

    source_name: Mapped[str] = mapped_column(String(200))
    source_url: Mapped[str] = mapped_column(String(500))
    observation_date: Mapped[date] = mapped_column(Date)
    retrieved_date: Mapped[date] = mapped_column(Date)
    geography_level: Mapped[str] = mapped_column(String(20))
