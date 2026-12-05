# LedgerFlow — Personal Income & Expense Tracker

A private, responsive personal finance web application built with **React + Vite**, **Recharts**, and **Lucide Icons**, backed by **Google Sheets** via **Google Apps Script**, and ready for **GitHub Pages** deployment.

## Key Features

- **Unlimited Custom Income Sources**: Create any number of income streams (e.g., Freelancing, Part-time Job, Side Project) with custom start/end dates, expected income, colors, and icons.
- **Independent Source Balances**: Every income source tracks its own received income, deducted expenses, and remaining balance. Completed sources retain their remaining funds in your total balance.
- **Targeted Daily Expense Deduction**: Each expense is deducted **only** from the income source you select. Overdraft protection prevents negative source balances unless explicitly enabled.
- **Quick Expense Entry**: Fast modal from the Dashboard or top bar, defaulting to today's date and remembering your last-used category.
- **Unified Transaction History & Analytics**: Search, filter by source/category/type/date range, and view interactive charts (Income vs Expenses, Expected vs Actual, Category Distribution, Trends).
- **Google Sheets Persistence**: All data is stored in your private Google Sheet across 4 auto-initialized tabs (`IncomeSources`, `IncomeTransactions`, `Expenses`, `Settings`).
- **CSV Export & Dark/Light Mode**: Export expenses or all transactions to CSV anytime.

---

## 1. Google Sheets & Apps Script Backend Setup

1. Create a new **Google Sheet** in your Google Drive (keep it **Private** — do not share it publicly).
2. In the Google Sheet, open **Extensions → Apps Script**.
3. Delete any starter code in `Code.gs` and paste the entire contents of [`backend/Code.gs`](backend/Code.gs).
4. *(Recommended for Private Security)* Set an Access Token:
   - In Apps Script, open **Project Settings** (gear icon) → **Script Properties** → **Add script property**.
   - Property: `ACCESS_TOKEN`
   - Value: a strong secret passphrase of your choice (e.g., `my-private-ledger-2026`).
5. Deploy as a Web App:
   - Click **Deploy → New deployment**.
   - Select type: **Web app**.
   - **Execute as**: `Me (your Google account)`
   - **Who has access**: `Anyone` *(required so GitHub Pages can call the endpoint; your `ACCESS_TOKEN` protects all data operations, and your Google Sheet remains private).*
   - Click **Deploy**, authorize permissions, and copy the **Web App URL** (`https://script.google.com/macros/s/.../exec`).

---

## 2. Connect the Frontend

1. Open the app locally (`npm run dev`) or via your GitHub Pages URL.
2. Go to **Settings**.
3. Paste your **Apps Script Web App URL** and your **`ACCESS_TOKEN`**.
4. Click **Save, Connect & Initialize Sheets**.
   - The backend will automatically create the 4 worksheets (`IncomeSources`, `IncomeTransactions`, `Expenses`, `Settings`) with headers and default settings.
   - Your URL and token are saved **only in your browser's `localStorage`** and are never stored in the repository.

---

## 3. Local Development

```bash
npm install --legacy-peer-deps
npm run dev
```

Build for production:

```bash
npm run build
```

---

## 4. Deploy to GitHub Pages

1. Push this repository to GitHub (`main` branch).
2. Go to your GitHub repository **Settings → Pages**.
3. Under **Build and deployment → Source**, select **GitHub Actions**.
4. The included workflow (`.github/workflows/deploy.yml`) will automatically build `dist/` with relative asset paths (`base: './'`) and publish it to GitHub Pages.

---

## Security Notes

- Never commit your Apps Script Web App URL or `ACCESS_TOKEN` to the repository.
- Never make your Google Sheet publicly viewable or editable.
- Every mutating request uses `LockService.getScriptLock()` and `request_id` deduplication to prevent race conditions and double submissions.
- All balances are recalculated from transaction rows on the backend.
