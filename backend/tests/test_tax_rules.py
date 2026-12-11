def test_returns_federal_fica_and_state_rules_with_sources(client):
    response = client.get("/v1/tax-rules", params={"year": 2026, "state": "TX"})

    assert response.status_code == 200
    assert response.headers["cache-control"] == "public, max-age=86400"
    body = response.json()
    assert body["tax_year"] == 2026
    assert body["filing_status"] == "single"

    federal = body["federal"]
    assert federal["standard_deduction"] == 16100
    assert federal["brackets"][0] == {"up_to": 12400, "rate": 0.10}
    assert federal["brackets"][-1] == {"up_to": None, "rate": 0.37}
    assert len(federal["brackets"]) == 7

    assert body["fica"]["social_security_wage_base"] == 184500
    assert body["state"] == {
        "tax_year": 2026,
        "state": "TX",
        "has_income_tax": False,
        "standard_deduction": 0,
        "personal_exemption": 0,
        "brackets": [],
        "source": {
            "name": "Texas Comptroller of Public Accounts (no personal income tax)",
            "url": "https://comptroller.texas.gov/taxes/",
            "observation_date": "2026-01-01",
            "retrieved_date": "2026-12-11",
            "geography_level": "state",
            "refresh": "yearly",
        },
    }


def test_t9_every_rule_carries_tax_year_and_source_url(client):
    body = client.get("/v1/tax-rules", params={"year": 2026, "state": "TX"}).json()

    for part in ("federal", "fica", "state"):
        assert body[part]["tax_year"] == 2026
        assert body[part]["source"]["url"].startswith("https://")


def test_unsupported_state_says_coming_soon(client):
    response = client.get("/v1/tax-rules", params={"year": 2026, "state": "CA"})

    assert response.status_code == 404
    assert (
        response.json()["detail"] == "State tax rules for CA in 2026 are coming soon."
    )


def test_missing_year_is_404(client):
    response = client.get("/v1/tax-rules", params={"year": 2019, "state": "TX"})

    assert response.status_code == 404


def test_requires_year_and_state(client):
    assert client.get("/v1/tax-rules", params={"state": "TX"}).status_code == 422
    assert client.get("/v1/tax-rules", params={"year": 2026}).status_code == 422
