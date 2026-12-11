from typing import Annotated

from fastapi import APIRouter, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.api.deps import DAY, DbSession, cache_for
from app.api.v1.endpoints.markets import StateCode, _check_state
from app.models import FicaRule, IncomeTaxRule
from app.schemas.common import source_of
from app.schemas.tax import BracketOut, FederalTaxOut, FicaOut, StateTaxOut, TaxRulesOut

router = APIRouter(prefix="/tax-rules", tags=["Tax rules"])

FILING_STATUS = "single"  # MVP 1 assumption: single filer, no dependents.


def _brackets(rule: IncomeTaxRule) -> list[BracketOut]:
    return [BracketOut(up_to=b.up_to, rate=b.rate) for b in rule.brackets]


def _rule(db, year: int, jurisdiction: str) -> IncomeTaxRule | None:
    return db.scalars(
        select(IncomeTaxRule)
        .options(selectinload(IncomeTaxRule.brackets))
        .where(
            IncomeTaxRule.tax_year == year,
            IncomeTaxRule.jurisdiction == jurisdiction,
            IncomeTaxRule.filing_status == FILING_STATUS,
        )
    ).one_or_none()


@router.get("", response_model=TaxRulesOut, dependencies=[cache_for(DAY)])
def get_tax_rules(
    db: DbSession,
    state: StateCode,
    year: Annotated[int, Query(ge=2000, le=2100)],
) -> TaxRulesOut:
    """Federal, FICA and state rules for one tax year, each with its source."""
    code = _check_state(state)
    federal = _rule(db, year, "US")
    fica = db.scalars(select(FicaRule).where(FicaRule.tax_year == year)).one_or_none()
    if federal is None or fica is None:
        raise HTTPException(404, f"Federal tax rules for {year} are not available.")
    state_rule = _rule(db, year, code)
    if state_rule is None:
        raise HTTPException(
            404, f"State tax rules for {code} in {year} are coming soon."
        )

    return TaxRulesOut(
        tax_year=year,
        filing_status=FILING_STATUS,
        federal=FederalTaxOut(
            tax_year=federal.tax_year,
            standard_deduction=federal.standard_deduction,
            brackets=_brackets(federal),
            source=source_of(federal, "yearly"),
        ),
        fica=FicaOut(
            tax_year=fica.tax_year,
            social_security_rate=fica.social_security_rate,
            social_security_wage_base=fica.social_security_wage_base,
            medicare_rate=fica.medicare_rate,
            additional_medicare_rate=fica.additional_medicare_rate,
            additional_medicare_threshold=fica.additional_medicare_threshold,
            source=source_of(fica, "yearly"),
        ),
        state=StateTaxOut(
            tax_year=state_rule.tax_year,
            state=code,
            has_income_tax=state_rule.has_income_tax,
            standard_deduction=state_rule.standard_deduction,
            personal_exemption=state_rule.personal_exemption,
            brackets=_brackets(state_rule),
            source=source_of(state_rule, "yearly"),
        ),
    )
