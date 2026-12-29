import os
import django
import threading
import time
import requests
import logging

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
django.setup()

from django.db import connections
from apps.accounts.crypto import LicenseManager
from apps.accounts.models import SyncQueue
from apps.accounts.views import process_sync_queue_item

logger = logging.getLogger('jewellosoft')

LICENSE_HEARTBEAT_SECONDS = 6 * 3600
MAX_SYNC_ATTEMPTS = 10


def check_internet():
    try:
        requests.get("https://api.supabase.com", timeout=3)
        return True
    except (requests.ConnectionError, requests.Timeout):
        return False


def process_pending_sync_queue():
    """Flush pending/failed SyncQueue items to Supabase when online."""
    pending = list(
        SyncQueue.objects.filter(
            status__in=['pending', 'failed'],
            attempts__lt=MAX_SYNC_ATTEMPTS,
        ).order_by('created_at')[:20]
    )
    if not pending:
        return 0

    synced_count = 0
    for item in pending:
        if process_sync_queue_item(item.id):
            synced_count += 1
    return synced_count


def sync_worker_loop():
    logger.info("[SyncWorker] Background sync thread started.")
    last_heartbeat = 0
    while True:
        try:
            has_pending = SyncQueue.objects.filter(
                status__in=['pending', 'failed'],
                attempts__lt=MAX_SYNC_ATTEMPTS,
            ).exists()
            online = check_internet() if (has_pending or int(time.time()) - last_heartbeat > LICENSE_HEARTBEAT_SECONDS) else False

            if has_pending and online:
                process_pending_sync_queue()

            val = LicenseManager.validate_license()
            if val.get('valid'):
                now = int(time.time())
                if now - last_heartbeat > LICENSE_HEARTBEAT_SECONDS and online:
                    logger.info("[SyncWorker] Refreshing local license heartbeat.")
                    LicenseManager.update_last_verified()
                    last_heartbeat = now

        except Exception as e:
            logger.error(f"[SyncWorker] Unhandled exception in loop: {e}")
        finally:
            connections.close_all()

        time.sleep(60)

def start_background_sync():
    thread = threading.Thread(target=sync_worker_loop, daemon=True)
    thread.start()
    return thread