from pydantic import BaseModel

from app.schemas.common import SourceOut


class BracketOut(BaseModel):
    up_to: float | None
    rate: float


class FederalTaxOut(BaseModel):
    tax_year: int
    standard_deduction: float
    brackets: list[BracketOut]
    source: SourceOut


class FicaOut(BaseModel):
    tax_year: int
    social_security_rate: float
    social_security_wage_base: float
    medicare_rate: float
    additional_medicare_rate: float
    additional_medicare_threshold: float
    source: SourceOut


class StateTaxOut(BaseModel):
    tax_year: int
    state: str
    has_income_tax: bool
    standard_deduction: float
    personal_exemption: float
    brackets: list[BracketOut]
    source: SourceOut


class TaxRulesOut(BaseModel):
    tax_year: int
    filing_status: str
    federal: FederalTaxOut
    fica: FicaOut
    state: StateTaxOut
