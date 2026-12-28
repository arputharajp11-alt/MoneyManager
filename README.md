# MoneyManager (PHP Edition)

A high-clarity, glassmorphic personal finance & expense tracker built in **zero-dependency PHP**, ready to upload to any free PHP hosting provider (InfinityFree, AwardSpace, x10hosting, ByetHost, etc.) or local XAMPP/WAMP server.

## Key Features
- **High-End Interactive Graphics**: Chart.js 4 gradient area/bar/doughnut charts, SVG radial budget & savings gauges, and dark/light glassmorphic UI.
- **Full Expense Suite**: Dashboard KPIs, Expense Ledger (search, filter, sort, CSV export), Monthly & Category Budgets, Savings Goals, Recurring Bills (`Log Now` / `Log All Due`), and Printable Reports.
- **1-Admin User & Password Control**:
  - 1 Master Admin controls all users, can create users, suspend/activate/delete accounts, and reset any user's password directly from the frontend.
- **Frontend SMTP Configuration & Forgot Password**:
  - Pure PHP SMTP client (`includes/SmtpMailer.php`) with TLS (`587`) & SSL (`465`) support — no Composer required.
  - Admin enters SMTP email & password in **Admin Control -> SMTP & Notifications** and can test delivery in 1 click.
  - Users can use **Forgot Password** on the login page to receive a secure reset link via email.
- **Notify Admin on All Events**:
  - Every login, failed login, registration, password reset, expense, budget warning/exceeded, and DB edit is logged in `event_logs` and emailed to the Admin when SMTP is enabled.
- **Frontend Database Manager**:
  - Admin can browse all tables, insert/edit/delete rows, run custom SQL queries, and export full JSON database backups right from the browser.

## Free Hosting Deployment (3 Easy Steps)
1. Upload the entire `MoneyManager` folder to your hosting `htdocs` or `public_html` directory.
2. Visit `https://yourdomain.com/install.php` in your browser.
3. Choose **SQLite (Zero Config)** or enter your **MySQL** database details, create your **Master Admin** account, and click **Install & Launch MoneyManager**.
