"""Freddie Mac PMMS 30-year fixed rate via FRED -> mortgage_rates."""

import csv
import io
from datetime import date
from decimal import Decimal

from sqlalchemy import delete
from sqlalchemy.orm import Session

from app.models import MortgageRate

SERIES_ID = "MORTGAGE30US"
CSV_URL = f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={SERIES_ID}"
SOURCE_URL = f"https://fred.stlouisfed.org/series/{SERIES_ID}"
SOURCE_NAME = "Freddie Mac Primary Mortgage Market Survey, via FRED"


def parse_fred_csv(text: str, series_id: str = SERIES_ID) -> list[tuple[date, float]]:
    """Parse a fredgraph.csv download. Rates come back as fractions (6.23 -> 0.0623)."""
    reader = csv.DictReader(io.StringIO(text))
    date_col = (
        "observation_date"
        if "observation_date" in (reader.fieldnames or [])
        else "DATE"
    )
    rows = []
    for row in reader:
        raw = (row.get(series_id) or "").strip()
        if raw in ("", "."):
            continue
        rows.append((date.fromisoformat(row[date_col]), float(Decimal(raw) / 100)))
    return rows


def load_rates(
    db: Session,
    rows: list[tuple[date, float]],
    retrieved: date,
    series_id: str = SERIES_ID,
) -> int:
    db.execute(delete(MortgageRate).where(MortgageRate.series_id == series_id))
    db.add_all(
        MortgageRate(
            series_id=series_id,
            rate=rate,
            observation_date=d,
            retrieved_date=retrieved,
            geography_level="national",
            source_name=SOURCE_NAME,
            source_url=SOURCE_URL,
        )
        for d, rate in rows
    )
    db.commit()
    return len(rows)
