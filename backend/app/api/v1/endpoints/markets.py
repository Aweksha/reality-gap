from datetime import date
from typing import Annotated

from fastapi import APIRouter, HTTPException, Path, Query
from sqlalchemy import select

from app.api.deps import HOUR, DbSession, cache_for
from app.core.geography import STATE_CODES
from app.models import Market, MarketValue
from app.schemas.common import source_of
from app.schemas.market import MarketDetail, MarketList, MarketSummary, ValuePoint

router = APIRouter(prefix="/markets", tags=["Markets"])

# Enough monthly points for a trailing 5-year rate (FR-HSG-4).
HISTORY_MONTHS = 61

StateCode = Annotated[
    str, Query(min_length=2, max_length=2, description="Two-letter state code")
]


def _check_state(state: str) -> str:
    code = state.upper()
    if code not in STATE_CODES:
        raise HTTPException(422, f"'{state}' is not a US state code.")
    return code


def _summary(m: Market) -> MarketSummary:
    return MarketSummary(
        market_id=m.market_id,
        name=m.name,
        state=m.state,
        geography_level=m.geography_level,
        metro_name=m.metro_name,
    )


@router.get("", response_model=MarketList, dependencies=[cache_for(HOUR)])
def list_markets(db: DbSession, state: StateCode) -> MarketList:
    """Markets with housing data in a state (FR-LOC-2). Empty if none."""
    code = _check_state(state)
    rows = db.scalars(
        select(Market).where(Market.state == code).order_by(Market.name)
    ).all()
    return MarketList(state=code, markets=[_summary(m) for m in rows])


@router.get("/{market_id}", response_model=MarketDetail, dependencies=[cache_for(HOUR)])
def get_market(
    db: DbSession,
    market_id: Annotated[str, Path(max_length=40, pattern=r"^[a-z]+-\d+$")],
) -> MarketDetail:
    """Entry-tier value, recent history and source for one market (FR-HSG-1)."""
    market = db.get(Market, market_id)
    if market is None:
        raise HTTPException(404, "No housing data for this market.")

    recent = db.scalars(
        select(MarketValue)
        .where(MarketValue.market_id == market_id)
        .order_by(MarketValue.observation_date.desc())
        .limit(HISTORY_MONTHS)
    ).all()
    if not recent:
        raise HTTPException(404, "No housing data for this market.")

    history = [
        ValuePoint(date=v.observation_date, value=v.value) for v in reversed(recent)
    ]
    latest: date = history[-1].date
    return MarketDetail(
        **_summary(market).model_dump(),
        county_name=market.county_name,
        entry_tier_value=history[-1].value,
        observation_date=latest,
        history=history,
        source=source_of(market, "monthly"),
    )
