import os
import sys
import tempfile
from pathlib import Path
import shutil
import site
from PyInstaller.utils.hooks import collect_submodules, collect_data_files


BACKEND_DIR = Path(__file__).resolve().parent
RUN_SCRIPT  = BACKEND_DIR / "run_waitress.py"
DIST_DIR    = BACKEND_DIR / "dist"
BUILD_DIR   = BACKEND_DIR / "build"

os.environ['PYTHONPATH'] = str(BACKEND_DIR) + os.pathsep + os.environ.get('PYTHONPATH', '')
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings.base')
# Prevent hook-django.py from collecting the developer's local db.sqlite3
os.environ.setdefault('JEWELLOSOFT_DATA_PATH', str(Path(tempfile.gettempdir()) / 'jewellosoft_build_data'))


import django
django.setup()

import PyInstaller.__main__

if DIST_DIR.exists():
    shutil.rmtree(DIST_DIR)
if BUILD_DIR.exists():
    shutil.rmtree(BUILD_DIR)

HIDDEN_IMPORTS = [
    'waitress',
    'sqlite3',
    'django.db.backends.sqlite3',
    'config',
    'config.loader',
    'config._embedded_key',
    'config.settings',
    'config.settings.base',
    'config.urls',
    'config.wsgi',

    *collect_submodules('django.contrib.admin'),
    *collect_submodules('django.contrib.auth'),
    *collect_submodules('django.contrib.contenttypes'),
    *collect_submodules('django.contrib.sessions'),
    *collect_submodules('django.contrib.messages'),
    *collect_submodules('django.contrib.staticfiles'),
    *collect_submodules('django.core.management'),

    'rest_framework',
    'rest_framework.authentication',
    'rest_framework.parsers',
    'rest_framework.negotiation',
    'rest_framework.metadata',
    'rest_framework.permissions',
    'rest_framework.pagination',
    'rest_framework_simplejwt',
    "rest_framework_simplejwt.authentication",
    "rest_framework_simplejwt.tokens",
    "rest_framework_simplejwt.views",
    'rest_framework_simplejwt.token_blacklist',
    'rest_framework_simplejwt.state',
    'corsheaders',
    'corsheaders.middleware',
    'django_filters',
    'django_filters.rest_framework',
    'cryptography',
    'cryptography.fernet',
    'supabase',

    'core.pagination',
    'core.exceptions',
]

HIDDEN_IMPORTS.extend(collect_submodules('django.template'))
HIDDEN_IMPORTS.extend(collect_submodules('django.templatetags'))
HIDDEN_IMPORTS.extend(collect_submodules('django.contrib.admin.templatetags'))
HIDDEN_IMPORTS.extend(collect_submodules('django.contrib.staticfiles.templatetags'))
HIDDEN_IMPORTS.extend(collect_submodules('django.core.cache'))
HIDDEN_IMPORTS.extend(collect_submodules('django.core.management'))
HIDDEN_IMPORTS.extend(collect_submodules('django.db.backends.sqlite3'))
HIDDEN_IMPORTS.extend(collect_submodules('django.views'))

HIDDEN_IMPORTS.extend(collect_submodules('django.middleware'))
HIDDEN_IMPORTS.extend(collect_submodules('django.contrib.sessions.middleware'))
HIDDEN_IMPORTS.extend(collect_submodules('django.contrib.auth.middleware'))
HIDDEN_IMPORTS.extend(collect_submodules('django.contrib.messages.middleware'))
HIDDEN_IMPORTS.extend(collect_submodules('django.contrib.auth.password_validation'))
HIDDEN_IMPORTS.extend(collect_submodules('rest_framework.filters'))
HIDDEN_IMPORTS.extend(collect_submodules('rest_framework.permissions'))
HIDDEN_IMPORTS.extend(collect_submodules('rest_framework.templatetags'))

PROJECT_APPS = [
    'accounts',
    'billing',
    'inventory',
    'orders',
    'rates',
    'payments',
    'customers',
    'core',
    'old_purchases',
]

for app in PROJECT_APPS:
    app_base = f'apps.{app}'
    HIDDEN_IMPORTS.extend([
        app_base,
        f'{app_base}.apps',
        f'{app_base}.urls',
        f'{app_base}.views',
        f'{app_base}.models',
        f'{app_base}.serializers',
    ])
    
    for optional_module in ['middleware', 'crypto', 'signals', 'services', 'admin', 'forms', 'filters']:
        mod_file = BACKEND_DIR / "apps" / app / f"{optional_module}.py"
        mod_dir  = BACKEND_DIR / "apps" / app / optional_module
        if mod_file.exists() or mod_dir.exists():
            HIDDEN_IMPORTS.append(f'{app_base}.{optional_module}')
    
    services_dir = BACKEND_DIR / "apps" / app / "services"
    if services_dir.is_dir():
        for py_file in services_dir.glob("*.py"):
            if py_file.name != "__init__.py":
                HIDDEN_IMPORTS.append(f'{app_base}.services.{py_file.stem}')


    migrations_dir = BACKEND_DIR / "apps" / app / "migrations"
    if migrations_dir.exists():
        for py_file in migrations_dir.glob("*.py"):
            if py_file.name == "__init__.py":
                HIDDEN_IMPORTS.append(f'{app_base}.migrations')
            else:
                HIDDEN_IMPORTS.append(f'{app_base}.migrations.{py_file.stem}')


DATAS = []

templates_dir = BACKEND_DIR / "templates"
if templates_dir.exists():
    DATAS.append((str(templates_dir), "templates"))

config_enc_path = BACKEND_DIR / "config.json.enc"
embedded_key_path = BACKEND_DIR / "config" / "_embedded_key.py"
if not config_enc_path.exists():
    print("ERROR: config.json.enc not found! Run `python encrypt_config.py` before building.")
    sys.exit(1)
if not embedded_key_path.exists() and not os.environ.get("CONFIG_ENCRYPTION_KEY"):
    print("ERROR: Neither config/_embedded_key.py nor CONFIG_ENCRYPTION_KEY is present.")
    sys.exit(1)

DATAS.append((str(config_enc_path), "."))
print(f"  [OK] Bundling ENCRYPTED config: {config_enc_path}")

DATAS.extend(collect_data_files('django', include_py_files=False))
DATAS.extend(collect_data_files('rest_framework', include_py_files=False))
DATAS.extend(collect_data_files('django_filters', include_py_files=False))
DATAS.extend(collect_data_files('rest_framework_simplejwt', include_py_files=False))

print("=" * 60)
print("  JewelloSoft Backend — Production Build")
print("=" * 60)

cmd = [
    str(RUN_SCRIPT),
    '--name=backend',
    '--onedir',
    '--noconfirm',
    '--clean',
    '--console',
    f'--distpath={DIST_DIR}',
    f'--workpath={BUILD_DIR}',
    f'--specpath={BACKEND_DIR}',
]


for imp in HIDDEN_IMPORTS:
    cmd.append(f'--hidden-import={imp}')

for src, dst in DATAS:
    cmd.append(f'--add-data={src}{os.pathsep}{dst}')


print(f"Entry Script    : {RUN_SCRIPT}")
print(f"Output Dir      : {DIST_DIR}")
print(f"Hidden Imports  : {len(HIDDEN_IMPORTS)}")
print(f"Data Files      : {len(DATAS)}")
print("\nBuilding EXE...\n")

PyInstaller.__main__.run(cmd)


exe_path = DIST_DIR / "backend" / "backend.exe"

if exe_path.exists():
    # Post-build security hygiene: ensure no dev DB, plain config, or key file leaked into dist
    dist_backend = DIST_DIR / "backend"
    for forbidden_rel in (
        "_internal/db.sqlite3",
        "_internal/.config_key",
        "_internal/config.json",
        "_internal/license.key",
        "db.sqlite3",
        ".config_key",
        "config.json",
        "license.key",
    ):
        fp = dist_backend / forbidden_rel
        if fp.exists():
            fp.unlink()
            print(f"  [CLEANED] Removed forbidden artifact: {fp}")

    size_mb = exe_path.stat().st_size / (1024 * 1024)

    print("\n" + "=" * 60)
    print("BUILD SUCCESSFUL")
    print(f"EXE Path : {exe_path}")
    print(f"Size     : {size_mb:.1f} MB")
    print("=" * 60)
else:
    print("\n" + "=" * 60)
    print("BUILD FAILED — backend.exe not found")
    print("=" * 60)
    sys.exit(1)