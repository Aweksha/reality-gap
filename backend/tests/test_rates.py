def test_returns_latest_weekly_rate_as_a_fraction(client):
    response = client.get("/v1/rates/mortgage")

    assert response.status_code == 200
    assert response.headers["cache-control"] == "public, max-age=3600"
    body = response.json()
    assert body["series_id"] == "MORTGAGE30US"
    assert body["rate"] == 0.0623
    assert body["term_years"] == 30
    assert body["source"]["observation_date"] == "2026-12-03"
    assert body["source"]["refresh"] == "weekly"
    assert body["source"]["url"] == "https://fred.stlouisfed.org/series/MORTGAGE30US"


def test_no_rate_data_is_404(empty_client):
    response = empty_client.get("/v1/rates/mortgage")

    assert response.status_code == 404
