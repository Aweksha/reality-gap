import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings, settings
from app.main import app

client = TestClient(app)
ALLOWED = settings.allowed_origin_list[0]


def test_root():
    response = client.get("/")

    assert response.status_code == 200
    assert response.json()["message"] == "Welcome to the REALity Gap API"


def test_health_check():
    response = client.get("/health")

    assert response.status_code == 200
    assert response.json()["status"] == "healthy"


def test_unknown_endpoint():
    assert client.get("/v1/unknown").status_code == 404


def test_cors_allows_known_origin():
    response = client.get("/health", headers={"Origin": ALLOWED})

    assert response.headers["access-control-allow-origin"] == ALLOWED


def test_cors_rejects_unknown_origin():
    response = client.get("/health", headers={"Origin": "https://evil.example"})

    assert "access-control-allow-origin" not in response.headers


def test_cors_rejects_write_methods():
    response = client.options(
        "/health",
        headers={"Origin": ALLOWED, "Access-Control-Request-Method": "POST"},
    )

    assert response.status_code == 400


def test_wildcard_origin_is_refused():
    with pytest.raises(ValueError):
        _ = Settings(allowed_origins="*").allowed_origin_list
