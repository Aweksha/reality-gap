from fastapi import APIRouter, HTTPException
from sqlalchemy import select

from app.api.deps import HOUR, DbSession, cache_for
from app.models import MortgageRate
from app.schemas.common import source_of
from app.schemas.rates import MortgageRateOut

router = APIRouter(prefix="/rates", tags=["Rates"])

SERIES_30Y = "MORTGAGE30US"


@router.get("/mortgage", response_model=MortgageRateOut, dependencies=[cache_for(HOUR)])
def latest_mortgage_rate(db: DbSession) -> MortgageRateOut:
    """Latest weekly 30-year fixed rate (Freddie Mac PMMS via FRED)."""
    row = db.scalars(
        select(MortgageRate)
        .where(MortgageRate.series_id == SERIES_30Y)
        .order_by(MortgageRate.observation_date.desc())
        .limit(1)
    ).one_or_none()
    if row is None:
        raise HTTPException(404, "No mortgage rate data is available yet.")
    return MortgageRateOut(
        series_id=row.series_id, rate=row.rate, source=source_of(row, "weekly")
    )
