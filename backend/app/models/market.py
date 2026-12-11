from datetime import date

from sqlalchemy import Date, Float, ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base
from app.models.source import SourceMixin


class Market(SourceMixin, Base):
    """One housing market: a Zillow city or metro with a bottom-tier ZHVI series."""

    __tablename__ = "markets"

    market_id: Mapped[str] = mapped_column(String(40), primary_key=True)
    region_id: Mapped[int] = mapped_column(Integer)
    name: Mapped[str] = mapped_column(String(200))
    state: Mapped[str] = mapped_column(String(2), index=True)
    metro_name: Mapped[str | None] = mapped_column(String(200))
    county_name: Mapped[str | None] = mapped_column(String(200))
    size_rank: Mapped[int | None] = mapped_column(Integer)

    values: Mapped[list["MarketValue"]] = relationship(
        back_populates="market",
        order_by="MarketValue.observation_date",
        cascade="all, delete-orphan",
    )


class MarketValue(Base):
    """One month of bottom-tier home value for a market."""

    __tablename__ = "market_values"
    __table_args__ = (UniqueConstraint("market_id", "observation_date"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    market_id: Mapped[str] = mapped_column(
        ForeignKey("markets.market_id", ondelete="CASCADE"), index=True
    )
    observation_date: Mapped[date] = mapped_column(Date)
    value: Mapped[float] = mapped_column(Float)

    market: Mapped[Market] = relationship(back_populates="values")
