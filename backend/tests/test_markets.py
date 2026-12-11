def test_lists_markets_with_data_for_a_state(client):
    response = client.get("/v1/markets", params={"state": "tx"})

    assert response.status_code == 200
    assert response.headers["cache-control"] == "public, max-age=3600"
    body = response.json()
    assert body["state"] == "TX"
    # Ghost Town has no values and Phoenix is in AZ, so neither is listed.
    assert [m["name"] for m in body["markets"]] == ["Austin", "Houston"]
    assert body["markets"][1] == {
        "market_id": "city-38128",
        "name": "Houston",
        "state": "TX",
        "geography_level": "city",
        "metro_name": "Houston-Pasadena-The Woodlands, TX",
    }


def test_state_with_no_markets_returns_empty_list(client):
    response = client.get("/v1/markets", params={"state": "WY"})

    assert response.status_code == 200
    assert response.json()["markets"] == []


def test_rejects_unknown_state_codes(client):
    assert client.get("/v1/markets", params={"state": "XX"}).status_code == 422
    assert client.get("/v1/markets", params={"state": "TEX"}).status_code == 422
    assert client.get("/v1/markets").status_code == 422


def test_market_detail_has_value_history_and_source(client):
    response = client.get("/v1/markets/city-38128")

    assert response.status_code == 200
    body = response.json()
    assert body["value_label"] == "Bottom-tier home value"
    assert body["entry_tier_value"] == 150000 + 69 * 500
    assert body["observation_date"] == "2026-10-31"
    assert len(body["history"]) == 61
    assert body["history"][-1] == {"date": "2026-10-31", "value": 184500.0}
    assert body["history"][0]["date"] < body["history"][-1]["date"]
    assert body["source"] == {
        "name": "Zillow Home Value Index (ZHVI), bottom tier, smoothed, "
        "seasonally adjusted",
        "url": "https://www.zillow.com/research/data/",
        "observation_date": "2026-10-31",
        "retrieved_date": "2026-12-11",
        "geography_level": "city",
        "refresh": "monthly",
    }


def test_unknown_market_is_404(client):
    response = client.get("/v1/markets/city-1")

    assert response.status_code == 404
    assert response.json()["detail"] == "No housing data for this market."


def test_malformed_market_id_is_rejected(client):
    assert client.get("/v1/markets/DROP TABLE").status_code == 422
