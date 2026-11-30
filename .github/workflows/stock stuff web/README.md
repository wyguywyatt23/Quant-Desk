# Quant Desk (public demo)

Static trading-research dashboard. Open `index.html` or serve with GitHub Pages.
Data is a snapshot refreshed by a scheduled GitHub Action. Not financial advice; for education only.

## Hosting
Settings -> Pages -> Deploy from branch -> `main` / root.

## Refreshing data
`.github/workflows/refresh.yml` runs `scripts/refresh_all.py` on a schedule and commits changed `*-data.js` files.
Add API keys (e.g. `FMP_API_KEY`) under Settings -> Secrets and variables -> Actions. Never commit keys.
