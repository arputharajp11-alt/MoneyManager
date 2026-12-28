# MoneyManager (Serverless Mobile Edition)

A **100% serverless**, offline-first personal finance & expense tracker powered by **Mobile/Browser IndexedDB Storage**, ready for **Cloudflare Workers / Pages**, **GitHub Pages**, **Netlify**, or **Vercel** with zero backend server required.

## Key Features
- **Serverless & Mobile-First Storage**: All users, expenses, budgets, savings goals, recurring bills, and event logs are stored directly on your mobile device using persistent **IndexedDB** (`MoneyManagerMobileDB`) with PWA offline support (`manifest.json` + `sw.js`).
- **Cloudflare Ready**: Includes `wrangler.jsonc` configured for static asset deployment (`"directory": "."`).
- **High-End Graphics**: Chart.js 4 gradient area, bar, and doughnut charts + SVG radial progress gauges + Dark/Light glassmorphic UI.
- **1-Admin Control Center**:
  - Manage users, reset any user's password, suspend/activate/delete accounts.
  - **Mobile DB Manager**: Browse all IndexedDB stores, delete records, and export/restore full JSON backups.
  - **Frontend Email & Alerts**: Configure **EmailJS** or a **Custom SMTP Webhook** for Forgot Password emails and All-Event Admin alerts.
