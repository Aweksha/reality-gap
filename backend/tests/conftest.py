from collections.abc import Iterator
from datetime import date
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

import app.models  # noqa: F401
from app.db.base import Base
from app.db.session import get_db
from app.ingestion import fred, tax_rules, zillow
from app.main import app

FIXTURES = Path(__file__).parent / "fixtures"
TAX_FILE = Path(__file__).parents[1] / "data" / "tax_rules" / "2026.json"
RETRIEVED = date(2026, 12, 11)


@pytest.fixture
def db() -> Iterator[Session]:
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    Base.metadata.create_all(engine)
    with sessionmaker(bind=engine, expire_on_commit=False)() as session:
        yield session


@pytest.fixture
def seeded(db: Session) -> Session:
    tax_rules.load_tax_rules(db, TAX_FILE, RETRIEVED)
    text = (FIXTURES / "zhvi_city_sample.csv").read_text()
    zillow.load_markets(db, zillow.parse_zhvi(text), zillow.SOURCE_PAGE, RETRIEVED)
    rows = fred.parse_fred_csv((FIXTURES / "fred_mortgage30us_sample.csv").read_text())
    fred.load_rates(db, rows, RETRIEVED)
    return db


@pytest.fixture
def client(seeded: Session) -> Iterator[TestClient]:
    app.dependency_overrides[get_db] = lambda: seeded
    yield TestClient(app)
    app.dependency_overrides.clear()


@pytest.fixture
def empty_client(db: Session) -> Iterator[TestClient]:
    app.dependency_overrides[get_db] = lambda: db
    yield TestClient(app)
    app.dependency_overrides.clear()
