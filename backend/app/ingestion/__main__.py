"""Command-line entry point for ingestion jobs.

python -m app.ingestion tax-rules data/tax_rules/2026.json
python -m app.ingestion zillow --level city --states TX
python -m app.ingestion fred
"""

import argparse
from datetime import date
from pathlib import Path

from app.db.session import get_sessionmaker
from app.ingestion import fred, tax_rules, zillow
from app.ingestion.fetch import read_text


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(prog="python -m app.ingestion")
    sub = parser.add_subparsers(dest="job", required=True)

    t = sub.add_parser("tax-rules", help="Load a reviewed tax-rule JSON file")
    t.add_argument("path", type=Path)

    z = sub.add_parser("zillow", help="Load bottom-tier ZHVI")
    z.add_argument("--level", choices=["city", "metro"], default="city")
    z.add_argument("--states", nargs="*", help="Only these state codes")
    z.add_argument("--file", help="Local CSV instead of downloading")
    z.add_argument("--months", type=int, default=zillow.DEFAULT_HISTORY_MONTHS)

    f = sub.add_parser("fred", help="Load the weekly 30-year mortgage rate")
    f.add_argument("--file", help="Local CSV instead of downloading")

    args = parser.parse_args(argv)
    today = date.today()

    with get_sessionmaker()() as db:
        if args.job == "tax-rules":
            n = tax_rules.load_tax_rules(db, args.path, today)
            print(f"Loaded {n} income-tax rules and FICA from {args.path}")
        elif args.job == "zillow":
            url = zillow.URLS[args.level]
            markets = zillow.parse_zhvi(
                read_text(args.file, url), args.states, args.months
            )
            n = zillow.load_markets(db, markets, zillow.SOURCE_PAGE, today)
            print(f"Loaded {n} {args.level} markets")
        elif args.job == "fred":
            rows = fred.parse_fred_csv(read_text(args.file, fred.CSV_URL))
            n = fred.load_rates(db, rows, today)
            print(f"Loaded {n} weekly mortgage rates")


if __name__ == "__main__":
    main()
