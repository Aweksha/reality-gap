import json
from datetime import date

from app.publish import build
from tests.conftest import FIXTURES, TAX_FILE

RETRIEVED = date(2026, 12, 11)


def _build(tmp_path, *, zillow=True, fred=True, states=None):
    return build(
        tmp_path / "data",
        tax_files=[TAX_FILE],
        zillow_csv=(FIXTURES / "zhvi_city_sample.csv").read_text() if zillow else None,
        fred_csv=(FIXTURES / "fred_mortgage30us_sample.csv").read_text()
        if fred
        else None,
        states=states,
        retrieved=RETRIEVED,
    )


def read(tmp_path, relative):
    return json.loads((tmp_path / "data" / relative).read_text())


def test_writes_every_response_as_a_file(tmp_path):
    summary = _build(tmp_path)

    assert summary.markets == 3
    assert summary.states_with_markets == ["AZ", "TX"]
    assert summary.tax_rules == {2026: ["TX"]}
    assert summary.mortgage_rate is True

    listing = read(tmp_path, "v1/markets/state/TX.json")
    assert [m["name"] for m in listing["markets"]] == ["Austin", "Houston"]
    houston = read(tmp_path, "v1/markets/city-38128.json")
    assert houston["entry_tier_value"] == 184500.0
    assert len(houston["history"]) == 61
    assert houston["source"]["retrieved_date"] == "2026-12-11"

    rules = read(tmp_path, "v1/tax-rules/2026/TX.json")
    assert rules["federal"]["standard_deduction"] == 16100
    assert rules["state"]["has_income_tax"] is False

    assert read(tmp_path, "v1/rates/mortgage.json")["rate"] == 0.0623
    assert read(tmp_path, "health.json")["status"] == "healthy"


def test_every_state_gets_a_market_list_even_when_empty(tmp_path):
    _build(tmp_path)

    lists = list((tmp_path / "data" / "v1/markets/state").glob("*.json"))
    assert len(lists) == 51
    assert read(tmp_path, "v1/markets/state/WY.json") == {"state": "WY", "markets": []}


def test_states_without_rules_get_no_tax_file(tmp_path):
    _build(tmp_path)

    assert not (tmp_path / "data" / "v1/tax-rules/2026/CA.json").exists()


def test_datasets_are_only_published_when_asked_for(tmp_path):
    summary = _build(tmp_path, zillow=False, fred=False)

    assert summary.markets == 0
    assert not (tmp_path / "data" / "v1/rates/mortgage.json").exists()
    manifest = read(tmp_path, "manifest.json")
    assert manifest["markets"] == 0
    assert manifest["mortgage_rate"] is False
    assert manifest["tax_rules"] == {"2026": ["TX"]}


def test_state_filter_limits_markets(tmp_path):
    assert _build(tmp_path, states=["TX"]).states_with_markets == ["TX"]


def test_rebuild_replaces_old_files(tmp_path):
    _build(tmp_path)
    _build(tmp_path, zillow=False)

    assert not (tmp_path / "data" / "v1/markets/city-38128.json").exists()
