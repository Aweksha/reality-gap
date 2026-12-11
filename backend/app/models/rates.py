from sqlalchemy import Float, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base
from app.models.source import SourceMixin


class MortgageRate(SourceMixin, Base):
    """Weekly average 30-year fixed rate. `rate` is a fraction: 0.0623 = 6.23%."""

    __tablename__ = "mortgage_rates"
    __table_args__ = (UniqueConstraint("series_id", "observation_date"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    series_id: Mapped[str] = mapped_column(String(40))
    rate: Mapped[float] = mapped_column(Float)
