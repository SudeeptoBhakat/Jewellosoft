# Directory Structure

The repository is split into four main folders:

- `backend/` — Django REST API, SQLite models, and PyInstaller build scripts.
- `frontend/` — React + Vite UI.
- `desktop/` — Electron shell and NSIS installer config.
- `docs/` — User and developer documentation.

---

## 1. `backend/`

- **`apps/`**: Django apps:
  - `accounts/` — Auth, JWT, shop profile, karigars, license check, sync queue.
  - `billing/` — Invoices, estimates, credit notes, billing calculations.
  - `customers/` — Customer directory and history.
  - `dues/` — Customer dues tracking.
  - `inventory/` — Stock items, HUIDs, product images.
  - `marketing/` — WhatsApp templates and message logs.
  - `old_purchases/` — Old metal purchase vouchers.
  - `orders/` — Custom orders and karigar status tracking.
  - `payments/` — Advance payments, cash book, and customer ledger entries.
  - `rates/` — Daily gold and silver rates.
  - `core/` — Shared helpers, health endpoint, and background Supabase sync.
- **`config/`**:
  - `settings/base.py` — Django settings (reads `JEWELLOSOFT_DATA_PATH` for `db.sqlite3`, `media/`, `logs/`).
  - `loader.py` — Loads encrypted `config.json.enc` (or dev `config.json`).
  - `urls.py` — Root API URL routing under `/api/`.
- **`encrypt_config.py`** — Encrypts `config.json` into `config.json.enc` and blocks server secrets.
- **`build_backend.py`** — Builds `backend/dist/backend/backend.exe` with PyInstaller.
- **`run_waitress.py`** — Windows WSGI entry point using Waitress.
- **`manage.py`** — Standard Django CLI script.

---

## 2. `frontend/`

- **`src/`**:
  - `assets/` — Stylesheets, icons, PDF templates.
  - `components/` — Shared UI components.
  - `features/` — Feature pages and logic.
  - `hooks/` — Custom React hooks.
  - `services/` — API client calls.
  - `App.jsx` — Main routes.
- **`index.html`** & **`vite.config.js`** — Vite entry and build config.

---

## 3. `desktop/`

- **`main.js`** — Electron main process; spawns `backend.exe`, runs health check, opens the window, and checks for updates.
- **`preload.js`** — Electron preload bridge.
- **`check_backend.js`** — Prebuild check that verifies `backend/dist/backend` has no leaked DB or secret files.
- **`package.json`** — `electron-builder` NSIS config.
- **`build/`** — Installer icons and `intro.gif`.
