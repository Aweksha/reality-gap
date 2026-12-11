"""NFR-1 / NFR-2: by design, no endpoint can receive a user's financial values.

Checked against the published OpenAPI contract: every operation is GET-only,
takes no body, and accepts only the public parameters listed here, so server
logs (which include query strings) cannot contain income, debt, savings or
expense values.
"""

from app.main import app

PUBLIC_PARAMS = {("query", "state"), ("query", "year"), ("path", "market_id")}
EXPECTED_PATHS = {
    "/",
    "/health",
    "/v1/markets",
    "/v1/markets/{market_id}",
    "/v1/tax-rules",
    "/v1/rates/mortgage",
}


def _operations():
    for path, item in app.openapi()["paths"].items():
        for method, op in item.items():
            yield path, method, op


def test_contract_lists_every_endpoint():
    assert set(app.openapi()["paths"]) == EXPECTED_PATHS


def test_every_operation_is_read_only():
    for path, method, _ in _operations():
        assert method == "get", (path, method)


def test_no_operation_accepts_a_body():
    for path, _, op in _operations():
        assert "requestBody" not in op, path


def test_only_public_parameters_are_accepted():
    for path, _, op in _operations():
        params = {(p["in"], p["name"]) for p in op.get("parameters", [])}
        assert params <= PUBLIC_PARAMS, (path, params)
