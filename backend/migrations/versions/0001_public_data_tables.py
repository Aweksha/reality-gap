"""Public data tables: markets, tax rules, mortgage rates.

Revision ID: 0001
Revises:
Create Date: 2026-12-11
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0001"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def source_columns() -> list[sa.Column]:
    return [
        sa.Column("source_name", sa.String(200), nullable=False),
        sa.Column("source_url", sa.String(500), nullable=False),
        sa.Column("observation_date", sa.Date(), nullable=False),
        sa.Column("retrieved_date", sa.Date(), nullable=False),
        sa.Column("geography_level", sa.String(20), nullable=False),
    ]


def upgrade() -> None:
    op.create_table(
        "markets",
        sa.Column("market_id", sa.String(40), primary_key=True),
        sa.Column("region_id", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column("state", sa.String(2), nullable=False),
        sa.Column("metro_name", sa.String(200), nullable=True),
        sa.Column("county_name", sa.String(200), nullable=True),
        sa.Column("size_rank", sa.Integer(), nullable=True),
        *source_columns(),
    )
    op.create_index("ix_markets_state", "markets", ["state"])

    op.create_table(
        "market_values",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "market_id",
            sa.String(40),
            sa.ForeignKey("markets.market_id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("observation_date", sa.Date(), nullable=False),
        sa.Column("value", sa.Float(), nullable=False),
        sa.UniqueConstraint("market_id", "observation_date"),
    )
    op.create_index("ix_market_values_market_id", "market_values", ["market_id"])

    op.create_table(
        "income_tax_rules",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("tax_year", sa.Integer(), nullable=False),
        sa.Column("jurisdiction", sa.String(2), nullable=False),
        sa.Column("filing_status", sa.String(20), nullable=False),
        sa.Column("has_income_tax", sa.Boolean(), nullable=False),
        sa.Column("standard_deduction", sa.Float(), nullable=False),
        sa.Column("personal_exemption", sa.Float(), nullable=False),
        *source_columns(),
        sa.UniqueConstraint("tax_year", "jurisdiction", "filing_status"),
    )
    op.create_index("ix_income_tax_rules_tax_year", "income_tax_rules", ["tax_year"])

    op.create_table(
        "income_tax_brackets",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "rule_id",
            sa.Integer(),
            sa.ForeignKey("income_tax_rules.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("ordinal", sa.Integer(), nullable=False),
        sa.Column("up_to", sa.Float(), nullable=True),
        sa.Column("rate", sa.Float(), nullable=False),
        sa.UniqueConstraint("rule_id", "ordinal"),
    )
    op.create_index(
        "ix_income_tax_brackets_rule_id", "income_tax_brackets", ["rule_id"]
    )

    op.create_table(
        "fica_rules",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("tax_year", sa.Integer(), nullable=False, unique=True),
        sa.Column("social_security_rate", sa.Float(), nullable=False),
        sa.Column("social_security_wage_base", sa.Float(), nullable=False),
        sa.Column("medicare_rate", sa.Float(), nullable=False),
        sa.Column("additional_medicare_rate", sa.Float(), nullable=False),
        sa.Column("additional_medicare_threshold", sa.Float(), nullable=False),
        *source_columns(),
    )

    op.create_table(
        "mortgage_rates",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("series_id", sa.String(40), nullable=False),
        sa.Column("rate", sa.Float(), nullable=False),
        *source_columns(),
        sa.UniqueConstraint("series_id", "observation_date"),
    )


def downgrade() -> None:
    op.drop_table("mortgage_rates")
    op.drop_table("fica_rules")
    op.drop_index("ix_income_tax_brackets_rule_id", "income_tax_brackets")
    op.drop_table("income_tax_brackets")
    op.drop_index("ix_income_tax_rules_tax_year", "income_tax_rules")
    op.drop_table("income_tax_rules")
    op.drop_index("ix_market_values_market_id", "market_values")
    op.drop_table("market_values")
    op.drop_index("ix_markets_state", "markets")
    op.drop_table("markets")
