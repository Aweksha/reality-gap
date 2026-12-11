import json
from datetime import date

import pytest
from sqlalchemy import func, select

from app.ingestion import fred, tax_rules, zillow
from app.models import IncomeTaxBracket, IncomeTaxRule, Market, MarketValue
from tests.conftest import FIXTURES, RETRIEVED, TAX_FILE


def test_zhvi_city_parser_keeps_cities_with_values():
    markets = zillow.parse_zhvi((FIXTURES / "zhvi_city_sample.csv").read_text())

    assert [m.market_id for m in markets] == ["city-38128", "city-10221", "city-12345"]
    houston = markets[0]
    assert houston.county_name == "Harris County"
    assert len(houston.values) == 70  # sample has 70 months; cap is 72
    assert houston.values[-1] == (date(2026, 10, 31), 184500.0)


def test_zhvi_parser_filters_states_and_history():
    text = (FIXTURES / "zhvi_city_sample.csv").read_text()
    markets = zillow.parse_zhvi(text, states=["az"], history_months=12)

    assert [m.name for m in markets] == ["Phoenix"]
    assert len(markets[0].values) == 12


def test_zhvi_metro_parser_skips_country_rows():
    markets = zillow.parse_zhvi((FIXTURES / "zhvi_metro_sample.csv").read_text())

    assert [(m.market_id, m.geography_level, m.state) for m in markets] == [
        ("metro-394692", "metro", "TX")
    ]
    assert markets[0].metro_name is None


def test_reloading_markets_replaces_history(db):
    text = (FIXTURES / "zhvi_city_sample.csv").read_text()
    for _ in range(2):
        zillow.load_markets(db, zillow.parse_zhvi(text), zillow.SOURCE_PAGE, RETRIEVED)

    assert db.scalar(select(func.count()).select_from(Market)) == 3
    assert db.scalar(select(func.count()).select_from(MarketValue)) == 70 + 60 + 70


def test_fred_parser_skips_missing_weeks_and_converts_to_fraction():
    rows = fred.parse_fred_csv((FIXTURES / "fred_mortgage30us_sample.csv").read_text())

    assert rows == [(date(2026, 11, 20), 0.0631), (date(2026, 12, 3), 0.0623)]


def test_fred_parser_accepts_legacy_date_header():
    assert fred.parse_fred_csv("DATE,MORTGAGE30US\n2026-12-03,6.23\n") == [
        (date(2026, 12, 3), 0.0623)
    ]


def test_tax_rule_load_is_idempotent(db):
    tax_rules.load_tax_rules(db, TAX_FILE, RETRIEVED)
    tax_rules.load_tax_rules(db, TAX_FILE, RETRIEVED)

    assert db.scalar(select(func.count()).select_from(IncomeTaxRule)) == 2
    assert db.scalar(select(func.count()).select_from(IncomeTaxBracket)) == 7


@pytest.mark.parametrize(
    "brackets, message",
    [
        ([{"up_to": 100, "rate": 10}], "not a fraction"),
        ([{"up_to": 100, "rate": 0.1}], "only the last bracket"),
        ([{"up_to": None, "rate": 0.1}, {"up_to": None, "rate": 0.2}], "only the last"),
        (
            [
                {"up_to": 200, "rate": 0.1},
                {"up_to": 100, "rate": 0.2},
                {"up_to": None, "rate": 0.3},
            ],
            "must increase",
        ),
    ],
)
def test_tax_rule_file_with_bad_brackets_is_refused(db, tmp_path, brackets, message):
    data = json.loads(TAX_FILE.read_text())
    data["federal"]["brackets"] = brackets
    bad = tmp_path / "bad.json"
    bad.write_text(json.dumps(data))

    with pytest.raises(ValueError, match=message):
        tax_rules.load_tax_rules(db, bad, RETRIEVED)
