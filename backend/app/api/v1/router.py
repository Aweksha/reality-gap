from fastapi import APIRouter

from app.api.v1.endpoints import markets, rates, tax_rules

api_router = APIRouter()

api_router.include_router(markets.router)
api_router.include_router(tax_rules.router)
api_router.include_router(rates.router)
