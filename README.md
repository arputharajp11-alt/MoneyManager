# MoneyManager (Cloudflare Pages + D1)

A clean, high-clarity personal expense tracker powered by **Cloudflare Pages Functions** and **Cloudflare D1** with user accounts (sign up, log in, log out).

## Features
- **Account Authentication**: Create an account, log in, and log out using PBKDF2-SHA256 password hashing and `HttpOnly` session cookies stored in Cloudflare D1.
- **Cloudflare D1 Storage**: All expenses, budgets, savings goals, recurring bills, and preferences are stored per-user in Cloudflare D1 (`schema.sql`).
- **High-End Graphics**: Chart.js 4 gradient area, bar, and doughnut charts + SVG radial budget & savings gauges + Dark/Light glassmorphic UI.
- **Backup & Export**: Export/import `.json` backups or export `.csv` anytime from **Settings & Account**.

## Cloudflare D1 Setup
1. Create a D1 database:
   ```bash
   npx wrangler d1 create moneymanager-db
   ```
2. Copy the `database_id` from the output into `wrangler.toml`.
3. Apply the database schema (local and remote):
   ```bash
   npx wrangler d1 execute moneymanager-db --local --file=./schema.sql
   npx wrangler d1 execute moneymanager-db --remote --file=./schema.sql
   ```
4. Run locally or deploy to Cloudflare Pages:
   ```bash
   npx wrangler pages dev .
   npx wrangler pages deploy .
   ```
