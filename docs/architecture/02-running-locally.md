# Running Locally

For development, run Django, Vite, and Electron separately so you do not have to rebuild binaries on every edit.

## Prerequisites

- **Python 3.10+**
- **Node.js 18+**

## 1. Backend (Django)

```powershell
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
copy config.example.json config.json
```

Edit `backend/config.json` and set `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `LICENSE_PUBLIC_KEY`.

```powershell
python manage.py migrate
python manage.py runserver
```

The API runs at `http://127.0.0.1:8000/`.

## 2. Frontend (React)

Open a new terminal:

```powershell
cd frontend
npm install
npm run dev
```

The UI runs at `http://localhost:5173/`.

## 3. Desktop Shell (Optional)

To test the Electron wrapper, open a third terminal:

```powershell
cd desktop
npm install
npm start
```

> **Note:** In packaged mode, `desktop/main.js` spawns `backend/dist/backend/backend.exe`. Run `python build_backend.py` first if you want to test the frozen backend inside Electron.
