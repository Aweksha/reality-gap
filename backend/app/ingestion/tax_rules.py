"""Load a reviewed tax-rule file (data/tax_rules/<year>.json) into the database.

Tax rules are entered by hand from IRS, SSA and state agency publications and
checked before loading; the file is data, not application code.
"""

import json
from datetime import date
from pathlib import Path

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.models import FicaRule, IncomeTaxBracket, IncomeTaxRule


def _source(d: dict, retrieved: date, level: str) -> dict:
    return {
        "source_name": d["source"]["name"],
        "source_url": d["source"]["url"],
        "observation_date": date.fromisoformat(d["source"]["observation_date"]),
        "retrieved_date": retrieved,
        "geography_level": level,
    }


def _validate_brackets(where: str, brackets: list[dict]) -> None:
    previous = 0.0
    for i, b in enumerate(brackets):
        if not 0 <= b["rate"] < 1:
            raise ValueError(f"{where}: bracket {i} rate {b['rate']} is not a fraction")
        last = i == len(brackets) - 1
        if (b["up_to"] is None) != last:
            raise ValueError(f"{where}: only the last bracket may have no ceiling")
        if b["up_to"] is not None and b["up_to"] <= previous:
            raise ValueError(f"{where}: bracket ceilings must increase")
        previous = b["up_to"] or previous


def load_tax_rules(db: Session, path: Path, retrieved: date) -> int:
    """Replace every rule for the file's tax year. Returns income-tax rules written."""
    data = json.loads(path.read_text(encoding="utf-8"))
    year = data["tax_year"]
    filing_status = data["filing_status"]

    rules = [("US", "national", data["federal"])] + [
        (code, "state", rule) for code, rule in data["states"].items()
    ]
    for code, _, rule in rules:
        _validate_brackets(f"{year} {code}", rule.get("brackets", []))

    old_ids = select(IncomeTaxRule.id).where(IncomeTaxRule.tax_year == year)
    db.execute(delete(IncomeTaxBracket).where(IncomeTaxBracket.rule_id.in_(old_ids)))
    db.execute(delete(IncomeTaxRule).where(IncomeTaxRule.tax_year == year))
    db.execute(delete(FicaRule).where(FicaRule.tax_year == year))

    for code, level, rule in rules:
        db.add(
            IncomeTaxRule(
                tax_year=year,
                jurisdiction=code,
                filing_status=filing_status,
                has_income_tax=rule.get("has_income_tax", True),
                standard_deduction=rule.get("standard_deduction", 0),
                personal_exemption=rule.get("personal_exemption", 0),
                brackets=[
                    IncomeTaxBracket(ordinal=i, up_to=b["up_to"], rate=b["rate"])
                    for i, b in enumerate(rule.get("brackets", []))
                ],
                **_source(rule, retrieved, level),
            )
        )

    fica = data["fica"]
    db.add(
        FicaRule(
            tax_year=year,
            social_security_rate=fica["social_security_rate"],
            social_security_wage_base=fica["social_security_wage_base"],
            medicare_rate=fica["medicare_rate"],
            additional_medicare_rate=fica["additional_medicare_rate"],
            additional_medicare_threshold=fica["additional_medicare_threshold"],
            **_source(fica, retrieved, "national"),
        )
    )
    db.commit()
    return len(rules)
