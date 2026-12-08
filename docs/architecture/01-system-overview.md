# System Overview

JewelloSoft is an offline-first Windows desktop app. It runs a local Django API server and SQLite database on the user's machine so the shop can keep working without internet.

## Components

### 1. Backend (Django)
- **Framework:** Django + Django REST Framework (DRF).
- **Database:** SQLite stored in the user's app data folder (`JEWELLOSOFT_DATA_PATH`, e.g. `%APPDATA%`), not in `Program Files`.
- **Web Server:** Waitress WSGI server bound to `127.0.0.1`.
- **Packaging:** Built into `backend/dist/backend/backend.exe` with PyInstaller (`--onedir`). Users do not need Python installed.

### 2. Frontend (React)
- **Framework:** React + Vite.
- **Role:** Renders the UI, calls the local Django REST API, and prints A4 PDF invoices and estimates.

### 3. Desktop Shell (Electron)
- **Framework:** Electron (`desktop/main.js`).
- **Role:** Starts `backend.exe` in the background, waits for it to respond on localhost, and loads the built React app (`frontend/dist/index.html`). When the window closes, Electron stops `backend.exe`.

## Request Flow

1. User opens JewelloSoft.
2. Electron spawns `backend.exe` on a local port and waits for `/api/health`.
3. Electron loads the React UI.
4. React sends HTTP requests to `http://127.0.0.1:<port>/api/` using JWT Bearer tokens.
5. Background sync pushes queued updates to Supabase when internet is available.
