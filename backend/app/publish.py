"""Build the public data as static JSON files for GitHub Pages.

The FastAPI app stays the single definition of every response shape: this
script loads the datasets into a throwaway in-memory database, asks the app
for each response, and writes it to a file. The site then reads plain files,
so there is no server to run and nothing that could log a visitor's request.

    python -m app.publish --out ../frontend/public/data --states TX
    python -m app.publish --out ... --states TX --zillow --fred      # live data
    python -m app.publish --out ... --zillow-file f.csv --fred-file g.csv

Zillow and FRED are only downloaded when asked for: check each source's terms
of use before publishing its data (spec section 6).

File layout (all under --out):
    health.json
    manifest.json
    v1/markets/state/{STATE}.json        one per state, may list no markets
    v1/markets/{market_id}.json
    v1/tax-rules/{year}/{STATE}.json     only for states with rules
    v1/rates/mortgage.json               only when rate data is loaded
"""

import argparse
import json
import shutil
from collections.abc import Iterable
from dataclasses import dataclass, field
from datetime import UTC, date, datetime
from pathlib import Path

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

import app.models  # noqa: F401  (registers tables)
from app.core.config import settings
from app.core.geography import STATE_CODES
from app.db.base import Base
from app.db.session import get_db
from app.ingestion import fred, tax_rules, zillow
from app.ingestion.fetch import read_text
from app.main import app

TAX_RULES_DIR = Path(__file__).parents[1] / "data" / "tax_rules"


@dataclass
class Summary:
    markets: int = 0
    states_with_markets: list[str] = field(default_factory=list)
    tax_rules: dict[int, list[str]] = field(default_factory=dict)
    mortgage_rate: bool = False


def _memory_session() -> Session:
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    Base.metadata.create_all(engine)
    return sessionmaker(bind=engine, expire_on_commit=False)()


def _write(out: Path, relative: str, body: object) -> None:
    path = out / relative
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(body, separators=(",", ":")), encoding="utf-8")


def build(
    out: Path,
    *,
    tax_files: Iterable[Path],
    zillow_csv: str | None,
    fred_csv: str | None,
    states: Iterable[str] | None,
    retrieved: date,
) -> Summary:
    """Load the datasets and write every public response under `out`."""
    db = _memory_session()
    years: list[int] = []
    for path in tax_files:
        tax_rules.load_tax_rules(db, path, retrieved)
        years.append(json.loads(path.read_text(encoding="utf-8"))["tax_year"])
    if zillow_csv is not None:
        markets = zillow.parse_zhvi(zillow_csv, states)
        zillow.load_markets(db, markets, zillow.SOURCE_PAGE, retrieved)
    if fred_csv is not None:
        fred.load_rates(db, fred.parse_fred_csv(fred_csv), retrieved)

    if out.exists():
        shutil.rmtree(out)
    out.mkdir(parents=True)
    summary = Summary()

    app.dependency_overrides[get_db] = lambda: db
    try:
        client = TestClient(app)
        for state in sorted(STATE_CODES):
            listing = client.get("/v1/markets", params={"state": state}).json()
            _write(out, f"v1/markets/state/{state}.json", listing)
            if listing["markets"]:
                summary.states_with_markets.append(state)
            for market in listing["markets"]:
                detail = client.get(f"/v1/markets/{market['market_id']}")
                _write(out, f"v1/markets/{market['market_id']}.json", detail.json())
                summary.markets += 1

            for year in years:
                rules = client.get(
                    "/v1/tax-rules", params={"year": year, "state": state}
                )
                if rules.status_code == 200:
                    _write(out, f"v1/tax-rules/{year}/{state}.json", rules.json())
                    summary.tax_rules.setdefault(year, []).append(state)

        rate = client.get("/v1/rates/mortgage")
        if rate.status_code == 200:
            _write(out, "v1/rates/mortgage.json", rate.json())
            summary.mortgage_rate = True
    finally:
        app.dependency_overrides.clear()
        db.close()

    built_at = datetime.now(UTC).isoformat(timespec="seconds")
    _write(
        out,
        "health.json",
        {
            "status": "healthy",
            "service": settings.app_name,
            "version": settings.app_version,
        },
    )
    _write(
        out,
        "manifest.json",
        {
            "built_at": built_at,
            "markets": summary.markets,
            "states_with_markets": summary.states_with_markets,
            "tax_rules": {str(y): s for y, s in summary.tax_rules.items()},
            "mortgage_rate": summary.mortgage_rate,
        },
    )
    return summary


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(prog="python -m app.publish")
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--states", nargs="*", help="Only these state codes")
    parser.add_argument("--zillow", action="store_true", help="Download ZHVI")
    parser.add_argument("--zillow-file", help="Local ZHVI CSV instead")
    parser.add_argument("--zillow-level", choices=["city", "metro"], default="city")
    parser.add_argument("--fred", action="store_true", help="Download FRED rate")
    parser.add_argument("--fred-file", help="Local FRED CSV instead")
    args = parser.parse_args(argv)

    zillow_csv = (
        read_text(args.zillow_file, zillow.URLS[args.zillow_level])
        if args.zillow or args.zillow_file
        else None
    )
    fred_csv = (
        read_text(args.fred_file, fred.CSV_URL) if args.fred or args.fred_file else None
    )
    summary = build(
        args.out,
        tax_files=sorted(TAX_RULES_DIR.glob("*.json")),
        zillow_csv=zillow_csv,
        fred_csv=fred_csv,
        states=args.states,
        retrieved=date.today(),
    )
    print(
        f"Wrote {summary.markets} markets in {summary.states_with_markets or 'no'} "
        f"states, tax rules {summary.tax_rules}, mortgage rate: "
        f"{'yes' if summary.mortgage_rate else 'no'} -> {args.out}"
    )


if __name__ == "__main__":
    main()
