import os
import secrets
from pathlib import Path
from datetime import timedelta
import sys

# Load local config system
# We import loader like this because settings package is sometimes loaded differently
base_dir_parent = Path(__file__).resolve().parent.parent.parent
sys.path.append(str(base_dir_parent))
from config.loader import load_config

APP_CONFIG = load_config()

BASE_DIR = Path(__file__).resolve().parent.parent.parent
IS_FROZEN = getattr(sys, 'frozen', False)

# Support dynamic user data path for Electron packaging
USER_DATA_PATH = os.environ.get('JEWELLOSOFT_DATA_PATH')
if USER_DATA_PATH:
    USER_DATA_DIR = Path(USER_DATA_PATH)
    USER_DATA_DIR.mkdir(parents=True, exist_ok=True)
else:
    USER_DATA_DIR = BASE_DIR


def _get_or_create_secret_key():
    """Return DJANGO_SECRET_KEY from env, or a per-install random key stored in USER_DATA_DIR."""
    env_key = os.getenv('DJANGO_SECRET_KEY', '').strip()
    if env_key:
        return env_key
    secret_file = USER_DATA_DIR / '.django_secret_key'
    if secret_file.exists():
        stored = secret_file.read_text(encoding='utf-8').strip()
        if len(stored) >= 32:
            return stored
    generated = secrets.token_urlsafe(50)
    try:
        secret_file.write_text(generated, encoding='utf-8')
    except OSError:
        pass
    return generated


SECRET_KEY = _get_or_create_secret_key()
DEBUG = os.getenv('DJANGO_DEBUG', 'false' if IS_FROZEN else 'true').lower() in ('1', 'true', 'yes')
ALLOWED_HOSTS = [
    h.strip() for h in os.getenv('DJANGO_ALLOWED_HOSTS', '127.0.0.1,localhost').split(',') if h.strip()
]

# ── Supabase Config (client-safe values only) ────────────────────────
SUPABASE_URL = APP_CONFIG.get("SUPABASE_URL")
SUPABASE_ANON_KEY = APP_CONFIG.get("SUPABASE_ANON_KEY")

# Edge function base URL. Defaults to <SUPABASE_URL>/functions/v1 when blank.
EDGE_FUNCTIONS_URL = APP_CONFIG.get("EDGE_FUNCTIONS_URL", "")

# Public key (PEM) used to verify server-signed offline licenses.
LICENSE_PUBLIC_KEY = APP_CONFIG.get("LICENSE_PUBLIC_KEY", "")

# The following are DEVELOPER-ONLY and must never be present in a shipped
# build. Cloud privilege now lives exclusively in the activate edge function.
SUPABASE_SERVICE_ROLE_KEY = "" if IS_FROZEN else APP_CONFIG.get("SUPABASE_SERVICE_ROLE_KEY", "")
SUPABASE_JWT_SECRET = "" if IS_FROZEN else APP_CONFIG.get("SUPABASE_JWT_SECRET", "")
ALLOW_SERVICE_ROLE = False if IS_FROZEN else bool(APP_CONFIG.get("ALLOW_SERVICE_ROLE", False))

INSTALLED_APPS = [
    'django.contrib.admin',
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',
    
    # Third-party
    'rest_framework',
    'rest_framework_simplejwt',
    'corsheaders',
    'django_filters',
    
    # Local Apps
    'apps.accounts',
    'apps.billing',
    'apps.inventory',
    'apps.orders',
    'apps.rates',
    'apps.payments',
    'apps.customers',
    'apps.core',
    'apps.old_purchases',
    'apps.dues',
    'apps.marketing',
]

MIDDLEWARE = [
    'django.middleware.security.SecurityMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'corsheaders.middleware.CorsMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'apps.accounts.middleware.SupabaseAuthMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
]

ROOT_URLCONF = 'config.urls'

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [BASE_DIR / 'templates'],
        'APP_DIRS': True,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.debug',
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
            ],
        },
    },
]

WSGI_APPLICATION = 'config.wsgi.application'

DATABASES = {
    'default': {
        'ENGINE': 'django.db.backends.sqlite3',
        'NAME': USER_DATA_DIR / 'db.sqlite3',
    }
}

AUTH_PASSWORD_VALIDATORS = [
    {'NAME': 'django.contrib.auth.password_validation.UserAttributeSimilarityValidator'},
    {'NAME': 'django.contrib.auth.password_validation.MinimumLengthValidator'},
    {'NAME': 'django.contrib.auth.password_validation.CommonPasswordValidator'},
    {'NAME': 'django.contrib.auth.password_validation.NumericPasswordValidator'},
]

LANGUAGE_CODE = 'en-us'
TIME_ZONE = 'Asia/Kolkata'
USE_I18N = True
USE_TZ = True
ROOT_URLCONF = 'config.urls'

STATIC_URL = '/static/'
STATIC_ROOT = BASE_DIR / 'staticfiles'
DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'
STATICFILES_DIRS = []
static_dir = BASE_DIR / 'static'
if static_dir.exists():
    STATICFILES_DIRS.append(static_dir)
# ── Media files (product images, etc.) ────────────────────────────────
MEDIA_URL = '/media/'
MEDIA_ROOT = USER_DATA_DIR / 'media'
MEDIA_ROOT.mkdir(exist_ok=True)

# ── REST Framework Global Config ─────────────────────────────────────
REST_FRAMEWORK = {
    'DEFAULT_AUTHENTICATION_CLASSES': [
        'rest_framework_simplejwt.authentication.JWTAuthentication',
    ],
    'DEFAULT_PERMISSION_CLASSES': [
        'rest_framework.permissions.AllowAny',
    ],
    'DEFAULT_FILTER_BACKENDS': [
        'django_filters.rest_framework.DjangoFilterBackend',
        'rest_framework.filters.SearchFilter',
        'rest_framework.filters.OrderingFilter',
    ],
    'DEFAULT_PAGINATION_CLASS': 'core.pagination.StandardPagination',
    'PAGE_SIZE': 50,
    'EXCEPTION_HANDLER': 'core.exceptions.custom_exception_handler',
}

# ── SimpleJWT Config ─────────────────────────────────────────────────
SIMPLE_JWT = {
    'ACCESS_TOKEN_LIFETIME': timedelta(hours=2),
    'REFRESH_TOKEN_LIFETIME': timedelta(days=7),
    'ROTATE_REFRESH_TOKENS': True,
    'BLACKLIST_AFTER_ROTATION': False,
    'UPDATE_LAST_LOGIN': True,
    'AUTH_HEADER_TYPES': ('Bearer',),
    'USER_ID_FIELD': 'id',
    'USER_ID_CLAIM': 'user_id',
}

# ── CORS Config ──────────────────────────────────────────────────────
CORS_ALLOW_ALL_ORIGINS = False
CORS_ALLOWED_ORIGIN_REGEXES = [
    r'^http://localhost(:\d+)?$',
    r'^http://127\.0\.0\.1(:\d+)?$',
    r'^app://.*$',
    r'^file://.*$',
    r'^null$',
]
CORS_ALLOW_HEADERS = [
    'accept',
    'accept-encoding',
    'authorization',
    'content-type',
    'dnt',
    'origin',
    'user-agent',
    'x-csrftoken',
    'x-requested-with',
    'x-user-email',
    'x-user-id',
]

# ── Logging ──────────────────────────────────────────────────────────
LOG_DIR = USER_DATA_DIR / 'logs'
LOG_DIR.mkdir(exist_ok=True)

LOGGING = {
    'version': 1,
    'disable_existing_loggers': False,
    'formatters': {
        'verbose': {
            'format': '[{asctime}] {levelname} {name} — {message}',
            'style': '{',
        },
    },
    'handlers': {
        'console': {
            'class': 'logging.StreamHandler',
            'formatter': 'verbose',
        },
        'file': {
            'class': 'logging.FileHandler',
            'filename': LOG_DIR / 'jewellosoft.log',
            'formatter': 'verbose',
        },
    },
    'loggers': {
        'jewellosoft': {
            'handlers': ['console', 'file'],
            'level': 'DEBUG',
            'propagate': False,
        },
        'jewellosoft.api': {
            'handlers': ['console', 'file'],
            'level': 'WARNING',
            'propagate': False,
        },
        'django.request': {
            'handlers': ['console', 'file'],
            'level': 'WARNING',
            'propagate': False,
        },
    },
}
