# The REALity Gap

How many years would it take to save a down payment on an entry-tier home in your
city, and could you then afford the mortgage? REALity Gap models taxes, essential
costs, debt, an emergency fund and rising home prices month by month, and shows
every number's formula and public source.

Your answers never leave the browser. The site is static: the public data is
published as JSON files next to it, so there is no server that could see or log
anything.

## How it fits together

| Folder | What it is |
|---|---|
| `frontend/` | Angular app: questionnaire, results, and the calculation engine in `src/app/engine` (pure TypeScript) |
| `backend/` | Python data build: loads tax rules, Zillow ZHVI and the FRED mortgage rate, and writes them as static JSON (`app/publish.py`) |
| `.github/workflows/deploy.yml` | Tests both parts, builds the data and the site, and publishes to GitHub Pages on every push and weekly |

## Run it locally

```bash
# 1. Build sample data (from the test fixtures, no downloads)
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
python -m app.publish --out ../frontend/public/data --states TX \
  --zillow-file tests/fixtures/zhvi_city_sample.csv \
  --fred-file tests/fixtures/fred_mortgage30us_sample.csv

# 2. Start the site
cd ../frontend
npm install
npm start            # http://localhost:4200
```

The sample data is for development only. Never publish it as real data.

## Tests

```bash
cd backend && python -m pytest -q && ruff check .
cd frontend && npx ng test --watch=false
cd frontend && npm run test:engine     # engine coverage report
```

## Publishing on GitHub Pages

1. **Settings → Pages → Build and deployment → Source: GitHub Actions.**
2. **Settings → Secrets and variables → Actions → Variables**:
   - `LAUNCH_STATES`: state codes with housing data, for example `TX`.
   - `PUBLISH_ZILLOW` = `true` and `PUBLISH_FRED` = `true`, **only after** checking
     each source's terms of use.
3. Push to `main`, or run the workflow from the **Actions** tab.

Tax rules live in `backend/data/tax_rules/<year>.json`. Check every figure against
the IRS, SSA and state agency publications before adding a year or a state.

Results are estimates for education only. They are not financial, tax or lending advice.
