# The REALity Gap

**Live site: [aweksha.github.io/reality-gap](https://aweksha.github.io/reality-gap/)**

How many years would it take you to save a down payment on an entry-tier home in your
city, and could you afford the mortgage once you got there? Most affordability
calculators compare income to price and stop. REALity Gap models taxes, essential
costs, debt, an emergency fund and home prices that keep rising while you save, month
by month, and shows exactly where the path breaks.

![From questionnaire to results in about a minute](docs/images/demo.gif)

| Results | On a phone |
|---|---|
| ![Results dashboard](docs/images/results.png) | ![Landing page on a phone](docs/images/mobile.png) |

## What it does

- **Take-home pay**: 2026 federal brackets, FICA with the Social Security wage base, and state income tax.
- **Real savings capacity**: take-home pay minus essentials, debt and other spending.
- **An honest timeline**: savings fill an emergency fund first, then race a down payment target that grows with home prices every month, for up to 30 years.
- **Two separate gates**: the savings gate (can you reach the cash?) and the mortgage gate (does the payment fit a lender's debt-to-income limit?), so you can see whether the down payment is the only obstacle.
- **A gap classification**: Income Gap, Housing Market Gap, Mortgage Qualification Gap or Achievable Path.
- **"How we calculated this" on every number**: the formula, each input, and where it came from: your answer, a default assumption, or a public dataset with its date and tax year.

Real data: 1,204 Texas cities from Zillow's bottom-tier home value index and the weekly
30-year mortgage rate from FRED, refreshed every week by a scheduled GitHub Action.

## Architecture

```mermaid
flowchart LR
    subgraph sources[Public sources]
        Z[Zillow ZHVI<br/>bottom tier]
        F[FRED<br/>MORTGAGE30US]
        T[IRS, SSA and state<br/>tax rules, reviewed JSON]
    end
    subgraph build[GitHub Actions: weekly and on push]
        P[Python build<br/>backend/app/publish.py]
        J[(Static JSON<br/>one file per state,<br/>city and tax year)]
    end
    subgraph browser[The visitor's browser]
        A[Angular app<br/>questionnaire and results]
        E[Calculation engine<br/>pure TypeScript]
    end
    Z --> P
    F --> P
    T --> P
    P --> J
    J -- GitHub Pages --> A
    A <--> E
```

The only requests the site makes are for public files such as
`data/v1/markets/state/TX.json`. Income, debt, savings and expenses stay in memory in the
browser tab and are never sent or stored.

## Design decisions

**A static site instead of a running server.** The data is public and changes at most
weekly, so it is built ahead of time into JSON files and served next to the site. With
no server there is nothing that could receive or log a user's numbers: privacy holds by
construction, not by policy. It also costs nothing to host and has nothing to keep
running. The trade-off is that data is only as fresh as the last scheduled build, which
matches how often the sources publish.

**The calculation engine runs in the browser, as pure TypeScript.**
[`frontend/src/app/engine`](frontend/src/app/engine) has no Angular or UI imports. Each
module (income, tax, budget, timeline, mortgage, classify) is a set of pure functions
that take every rate and threshold as an input, so nothing is hard-coded and every
formula is unit tested in isolation. A full 360-month simulation runs in well under 50 ms.

**Every number carries its source.** The app explains its results instead of asking for
trust. [`explain.ts`](frontend/src/app/core/explain/explain.ts) records where each input came
from and whether a default was kept or changed by the user. Data older than its refresh
window is labeled "may be out of date".

**FastAPI still defines the data contract.** `backend/` contains a FastAPI app, SQLAlchemy
models and Pydantic schemas. Production doesn't run it as a server: `publish.py` loads
the datasets into an in-memory database and asks the app for every response, then writes
each one to a file. The response shapes are therefore defined and validated in one place,
the same code can serve a live API for local work or a future Research Mode, and its tests
check that no endpoint can accept a user's values.

**Careful wording.** Results say "estimated" and "may". The app never tells anyone they
qualify for a loan.

**Data publishing is opt-in per source.** Zillow and FRED data are only published when
their repository variables are switched on, after checking each source's terms of use.

## Known limitations

These are tracked as next steps, not hidden:

- **No mortgage insurance yet.** At 3 to 5% down, PMI or FHA MIP would raise the payment, so the mortgage gate can be too optimistic.
- **Single filer with the standard deduction.** Filing status, dependents and credits aren't modeled.
- **Texas only for state taxes and housing data.**
- **Property tax and home insurance are user estimates.**
- **Constant appreciation.** Real prices rise and fall; the rate is shown and adjustable.
- **4 of the 6 gap types.** Behavioral Gap and Assistance Gap need spending and benefits data.

## Tests

About 170 automated tests run in CI before every deploy: 129 for the frontend, with 100%
line and branch coverage of the engine, and 41 for the backend, including a check that the
published API contract accepts no personal values. The engine tests reproduce the worked
examples in the requirements by hand-checkable numbers (for example, a $500 surplus
reaching an $18,200 target in 37 months).

```bash
cd backend && python -m pytest -q && ruff check .
cd frontend && npx ng test --watch=false
cd frontend && npm run test:engine     # engine coverage report
```

## Run it locally

```bash
# 1. Build sample data from the test fixtures (no downloads)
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

The sample data is for development only and is never published.

## Publishing

The workflow in [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) tests both
parts, builds the data and the site, and deploys to GitHub Pages on every push to `main`,
every Thursday after the weekly mortgage rate is released, and on demand.

Repository variables control what is published: `LAUNCH_STATES` (for example `TX`),
`PUBLISH_ZILLOW` and `PUBLISH_FRED`. Tax rules live in
`backend/data/tax_rules/<year>.json` and are checked against IRS, SSA and state agency
publications before they are added.

## Tech

Angular 21 with signals · TypeScript · Vitest · Python 3.12 · FastAPI · SQLAlchemy ·
Pydantic · pytest · GitHub Actions · GitHub Pages

## License

Code: [MIT](LICENSE). The published data comes from Zillow, FRED (Freddie Mac), the IRS,
the SSA and state agencies, and remains under each source's own terms of use.

---

REALity Gap is a planning and education tool. Results are estimates, not financial, tax or
lending advice. It does not provide money, loans or benefits, and it can't tell you whether
you are eligible for any program.
