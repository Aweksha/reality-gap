from sqlalchemy import Boolean, Float, ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base
from app.models.source import SourceMixin


class IncomeTaxRule(SourceMixin, Base):
    """Federal (jurisdiction "US") or state income tax rule for one tax year."""

    __tablename__ = "income_tax_rules"
    __table_args__ = (UniqueConstraint("tax_year", "jurisdiction", "filing_status"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    tax_year: Mapped[int] = mapped_column(Integer, index=True)
    jurisdiction: Mapped[str] = mapped_column(String(2))
    filing_status: Mapped[str] = mapped_column(String(20), default="single")
    has_income_tax: Mapped[bool] = mapped_column(Boolean)
    standard_deduction: Mapped[float] = mapped_column(Float, default=0)
    personal_exemption: Mapped[float] = mapped_column(Float, default=0)

    brackets: Mapped[list["IncomeTaxBracket"]] = relationship(
        back_populates="rule",
        order_by="IncomeTaxBracket.ordinal",
        cascade="all, delete-orphan",
    )


class IncomeTaxBracket(Base):
    """One row per jurisdiction and bracket. up_to is null for the top bracket."""

    __tablename__ = "income_tax_brackets"
    __table_args__ = (UniqueConstraint("rule_id", "ordinal"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    rule_id: Mapped[int] = mapped_column(
        ForeignKey("income_tax_rules.id", ondelete="CASCADE"), index=True
    )
    ordinal: Mapped[int] = mapped_column(Integer)
    up_to: Mapped[float | None] = mapped_column(Float)
    rate: Mapped[float] = mapped_column(Float)

    rule: Mapped[IncomeTaxRule] = relationship(back_populates="brackets")


class FicaRule(SourceMixin, Base):
    __tablename__ = "fica_rules"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    tax_year: Mapped[int] = mapped_column(Integer, unique=True)
    social_security_rate: Mapped[float] = mapped_column(Float)
    social_security_wage_base: Mapped[float] = mapped_column(Float)
    medicare_rate: Mapped[float] = mapped_column(Float)
    additional_medicare_rate: Mapped[float] = mapped_column(Float)
    additional_medicare_threshold: Mapped[float] = mapped_column(Float)
