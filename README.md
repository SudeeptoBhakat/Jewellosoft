# JewelloSoft (Community Edition)

[![License: JewelloSoft CE](https://img.shields.io/badge/License-JewelloSoft%20CE-blue.svg)](./LICENSE)
[![Platform](https://img.shields.io/badge/Platform-Windows-informational.svg)](https://github.com/SudeeptoBhakat/Jewellosoft/releases/latest)
[![Release](https://img.shields.io/github/v/release/SudeeptoBhakat/Jewellosoft?label=Latest%20Release)](https://github.com/SudeeptoBhakat/Jewellosoft/releases/latest)
[![Total Downloads](https://img.shields.io/github/downloads/SudeeptoBhakat/Jewellosoft/total?label=Total%20Installs)](https://github.com/SudeeptoBhakat/Jewellosoft/releases)

JewelloSoft is an offline-first Windows desktop app for jewellery shops. It handles billing, inventory, custom orders, customer ledgers, old metal purchases, and daily metal rates without needing an internet connection.

![JewelloSoft Demo](./desktop/build/intro.gif)

---

## What It Does

- **Billing and Invoices**: Create GST tax invoices and estimates as print-ready A4 PDFs. Supports making charges, hallmark charges, discounts, Cash/UPI/Card splits, and old metal deductions.
- **Inventory**: Track stock by HUID and SKU with product photos and automatic stock deduction on invoice creation.
- **Customers and Dues**: Keep customer profiles, purchase history, advance receipts, refunds, and running debit/credit ledgers.
- **Custom Orders**: Track orders from creation to karigar assignment, hallmarking, and delivery.
- **Old Metal Purchase**: Issue old gold/silver purchase vouchers and adjust them later against invoices or estimates.
- **Daily Rates and Cash Book**: Set daily Gold and Silver rates and record shop cash book entries.
- **Offline-First with Cloud Sync**: Saves all data locally in SQLite and syncs shop and customer data to Supabase when online.
- **Auto-Updates**: Checks GitHub Releases via `electron-updater` and prompts to install updates.

---

## Tech Stack

| Part | Stack |
| --- | --- |
| Desktop Shell | Electron |
| Frontend | React + Vite |
| Backend API | Django + Django REST Framework + Waitress |
| Local Database | SQLite |
| Cloud Sync | Supabase |
| Installer | NSIS (`electron-builder`) |

---

## Download and Install

Download the latest Windows installer from [GitHub Releases](https://github.com/SudeeptoBhakat/Jewellosoft/releases/latest):

1. Download `JewelloSoft.Setup.<version>.exe`.
2. Run the installer and allow Windows UAC when asked.
3. Open JewelloSoft from the Desktop or Start Menu shortcut.

---

## Documentation

Full guides are in the [`docs/`](./docs/README.md) folder:

- [User Guide](./docs/README.md)
- [Architecture and Build Docs](./docs/architecture/01-system-overview.md)
- [API Reference](./docs/api/README.md)

---

## Local Development

Requires **Python 3.10+** and **Node.js 18+**.

### 1. Backend (Django)

```powershell
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
copy config.example.json config.json
# Fill in SUPABASE_URL, SUPABASE_ANON_KEY, and LICENSE_PUBLIC_KEY in config.json
python manage.py migrate
python manage.py runserver
```

### 2. Frontend (React)

```powershell
cd frontend
npm install
npm run dev
```

### 3. Desktop Shell (Electron)

```powershell
cd desktop
npm install
npm start
```

---

## Building for Production (Windows)

```powershell
# 1. Build frontend
cd frontend
npm run build

# 2. Encrypt client-safe config and build backend
cd ..\backend
.\.venv\Scripts\python.exe encrypt_config.py
.\.venv\Scripts\python.exe build_backend.py

# 3. Verify backend dist and build installer
cd ..\desktop
node check_backend.js
npm run build
```

Output installer: `desktop/dist/JewelloSoft.Setup.3.3.0.exe`

---

## Security Notes

- The local Django server binds only to `127.0.0.1` inside Electron.
- User data (`db.sqlite3`, `media/`, `logs/`, `.django_secret_key`) is stored in `%APPDATA%` (`JEWELLOSOFT_DATA_PATH`), never inside `Program Files`.
- Production builds only bundle client-safe keys (`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `LICENSE_PUBLIC_KEY`). Server secrets (`SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_JWT_SECRET`) are blocked by `encrypt_config.py` and `check_backend.js`.

---

## License

Distributed under the JewelloSoft Community License. See [LICENSE](./LICENSE) for details.
