from pydantic import BaseModel

from app.schemas.common import SourceOut


class MortgageRateOut(BaseModel):
    series_id: str
    # Fraction, e.g. 0.0623 for 6.23%.
    rate: float
    term_years: int = 30
    source: SourceOut
