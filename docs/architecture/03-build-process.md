# Build Process (Windows)

Packaging JewelloSoft creates a single Windows installer (`JewelloSoft.Setup.<version>.exe`).

## Step 1: Build Frontend

```powershell
cd frontend
npm run build
```

This creates `frontend/dist/`.

## Step 2: Encrypt Config and Build Backend

1. Make sure `backend/config.json` has **only** client-safe values (`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `EDGE_FUNCTIONS_URL`, `LICENSE_PUBLIC_KEY`). Leave `SUPABASE_SERVICE_ROLE_KEY` and `SUPABASE_JWT_SECRET` empty.
2. Encrypt the config and embed the key inside `backend/config/_embedded_key.py`:
   ```powershell
   cd ..\backend
   .\.venv\Scripts\python.exe encrypt_config.py
   ```
3. Build `backend.exe`:
   ```powershell
   .\.venv\Scripts\python.exe build_backend.py
   ```

Output: `backend/dist/backend/backend.exe`. The script automatically strips any accidental `db.sqlite3`, `.config_key`, `config.json`, or `license.key` from `backend/dist/backend/`.

## Step 3: Verify and Package Desktop Installer

Run the prebuild security check and build the NSIS installer:

```powershell
cd ..\desktop
node check_backend.js
npm run build
```

`desktop/package.json` bundles `../backend/dist/backend` and `../frontend/dist` into `extraResources` and outputs `desktop/dist/JewelloSoft.Setup.3.3.0.exe`.
