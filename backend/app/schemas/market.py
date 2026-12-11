from datetime import date

from pydantic import BaseModel

from app.schemas.common import SourceOut


class MarketSummary(BaseModel):
    market_id: str
    name: str
    state: str
    geography_level: str
    metro_name: str | None


class MarketList(BaseModel):
    state: str
    markets: list[MarketSummary]


class ValuePoint(BaseModel):
    date: date
    value: float


class MarketDetail(MarketSummary):
    county_name: str | None
    # Zillow's bottom tier: described as such, not as a percentile (spec 6).
    value_label: str = "Bottom-tier home value"
    entry_tier_value: float
    observation_date: date
    # Monthly history, oldest first, for the browser to derive appreciation.
    history: list[ValuePoint]
    source: SourceOut
