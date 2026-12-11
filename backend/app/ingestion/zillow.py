"""Zillow Research bottom-tier ZHVI (city or metro CSV) -> markets, market_values.

Check Zillow's terms of use before running this against the live files (spec 6).
"""

import csv
import io
import re
from collections.abc import Iterable
from dataclasses import dataclass
from datetime import date

from sqlalchemy import delete
from sqlalchemy.orm import Session

from app.models import Market, MarketValue

SOURCE_NAME = (
    "Zillow Home Value Index (ZHVI), bottom tier, smoothed, seasonally adjusted"
)
BASE = "https://files.zillowstatic.com/research/public_csvs/zhvi/"
URLS = {
    "city": BASE + "City_zhvi_uc_sfrcondo_tier_0.0_0.33_sm_sa_month.csv",
    "metro": BASE + "Metro_zhvi_uc_sfrcondo_tier_0.0_0.33_sm_sa_month.csv",
}
SOURCE_PAGE = "https://www.zillow.com/research/data/"
DEFAULT_HISTORY_MONTHS = 72

_DATE_COLUMN = re.compile(r"^\d{4}-\d{2}-\d{2}$")
_LEVELS = {"city": "city", "msa": "metro"}


@dataclass
class ParsedMarket:
    market_id: str
    region_id: int
    name: str
    state: str
    geography_level: str
    metro_name: str | None
    county_name: str | None
    size_rank: int | None
    values: list[tuple[date, float]]


def parse_zhvi(
    text: str,
    states: Iterable[str] | None = None,
    history_months: int = DEFAULT_HISTORY_MONTHS,
) -> list[ParsedMarket]:
    """Parse a ZHVI CSV. Skips country/state rows and markets with no values."""
    wanted = {s.upper() for s in states} if states else None
    reader = csv.DictReader(io.StringIO(text))
    date_cols = [c for c in reader.fieldnames or [] if _DATE_COLUMN.match(c)]
    markets: list[ParsedMarket] = []

    for row in reader:
        level = _LEVELS.get((row.get("RegionType") or "").lower())
        state = (row.get("StateName") or row.get("State") or "").upper()
        if level is None or len(state) != 2 or (wanted and state not in wanted):
            continue
        values = [
            (date.fromisoformat(c), float(row[c])) for c in date_cols if row.get(c)
        ][-history_months:]
        if not values:
            continue
        region_id = int(row["RegionID"])
        markets.append(
            ParsedMarket(
                market_id=f"{level}-{region_id}",
                region_id=region_id,
                name=row["RegionName"],
                state=state,
                geography_level=level,
                metro_name=row.get("Metro") or None,
                county_name=row.get("CountyName") or None,
                size_rank=int(row["SizeRank"]) if row.get("SizeRank") else None,
                values=values,
            )
        )
    return markets


def load_markets(
    db: Session, markets: list[ParsedMarket], source_url: str, retrieved: date
) -> int:
    """Upsert markets and replace their value history. Returns markets written."""
    for pm in markets:
        db.execute(delete(MarketValue).where(MarketValue.market_id == pm.market_id))
        db.merge(
            Market(
                market_id=pm.market_id,
                region_id=pm.region_id,
                name=pm.name,
                state=pm.state,
                metro_name=pm.metro_name,
                county_name=pm.county_name,
                size_rank=pm.size_rank,
                geography_level=pm.geography_level,
                source_name=SOURCE_NAME,
                source_url=source_url,
                observation_date=pm.values[-1][0],
                retrieved_date=retrieved,
            )
        )
        db.add_all(
            MarketValue(market_id=pm.market_id, observation_date=d, value=v)
            for d, v in pm.values
        )
    db.commit()
    return len(markets)
