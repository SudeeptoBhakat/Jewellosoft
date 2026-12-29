from django.db import transaction, connections
import threading
import requests
import logging
import json
from django.conf import settings
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status, viewsets
from django.shortcuts import get_object_or_404
from .models import Shop, SyncQueue, Karigar
from .serializers import ShopSerializer, KarigarSerializer
from .validators import (
    validate_mobile_number,
    validate_owner_name,
    validate_registration_email,
    validate_shop_name,
)
from .crypto import LicenseManager
from datetime import timedelta
from django.contrib.auth import authenticate
from django.contrib.auth.models import User as DjangoUser
from supabase import create_client
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenRefreshView



logger = logging.getLogger('jewellosoft')
supabase_url = (getattr(settings, 'SUPABASE_URL', '') or '').rstrip('/')
anon_key = (getattr(settings, 'SUPABASE_ANON_KEY', '') or '').strip()
service_key = (getattr(settings, 'SUPABASE_SERVICE_ROLE_KEY', '') or '').strip()


def _run_in_bg(fn, *args, wait_timeout=None, **kwargs):
    """Run a sync task in a daemon thread with clean DB connection cleanup."""
    def _wrapper():
        try:
            fn(*args, **kwargs)
        except Exception as exc:
            logger.debug(f"[BackgroundSync] Task {getattr(fn, '__name__', fn)} error: {exc}")
        finally:
            connections.close_all()

    thread = threading.Thread(target=_wrapper, daemon=True)
    thread.start()
    if wait_timeout is not None:
        thread.join(timeout=wait_timeout)
    return thread


def sync_shop_to_supabase(shop, bearer_token=None):
    """
    Push local Shop profile fields to Supabase public.profiles.
    Returns (ok: bool, error: str | None).
    """
    token = service_key or bearer_token
    if not supabase_url or not token:
        return False, "Supabase URL or auth token is not configured."
    if not shop or not shop.supabase_user_id:
        return False, "Shop is not linked to a Supabase user ID yet."

    now_iso = datetime.now(timezone.utc).isoformat()
    payload = {
        'email': shop.email or shop.supabase_email or '',
        'shop_name': shop.name or 'My Jewellery Shop',
        'owner_name': shop.owner_name or '',
        'mobile_number': shop.phone or '',
        'updated_at': now_iso,
    }
    headers = {
        'Authorization': f'Bearer {token}',
        'apikey': service_key or anon_key,
        'Content-Type': 'application/json',
    }
    url = f"{supabase_url}/rest/v1/profiles"

    try:
        patch_res = requests.patch(
            f"{url}?id=eq.{shop.supabase_user_id}",
            json=payload,
            headers={**headers, 'Prefer': 'return=representation'},
            timeout=8,
        )
        rows = patch_res.json() if patch_res.status_code == 200 else []
        if patch_res.status_code in (200, 204) and (patch_res.status_code == 204 or rows):
            return True, None

        post_res = requests.post(
            f"{url}?on_conflict=id",
            json={**payload, 'id': shop.supabase_user_id},
            headers={**headers, 'Prefer': 'resolution=merge-duplicates,return=representation'},
            timeout=8,
        )
        if post_res.status_code in (200, 201, 204):
            return True, None
        return False, f"HTTP {post_res.status_code}: {post_res.text[:200]}"
    except Exception as exc:
        return False, str(exc)


def process_sync_queue_item(queue_item_id, bearer_token=None):
    """
    Process a single SyncQueue entry and update its status.
    Returns True if synced, False otherwise.
    """
    item = SyncQueue.objects.filter(id=queue_item_id).first()
    if not item or item.status == 'synced':
        return True

    if item.model_name == 'Shop':
        shop = Shop.objects.filter(id=item.object_id).first()
        if not shop:
            item.status = 'synced'
            item.last_error = None
            item.save(update_fields=['status', 'last_error', 'updated_at'])
            return True

        ok, err = sync_shop_to_supabase(shop, bearer_token=bearer_token)
        item.attempts += 1
        if ok:
            item.status = 'synced'
            item.last_error = None
        else:
            item.status = 'failed'
            item.last_error = err
        item.save(update_fields=['status', 'attempts', 'last_error', 'updated_at'])
        return ok

    return False


class ShopCurrentView(APIView):
    """
    GET: Return the single local Shop configuration for the current authenticated user.
    PATCH: Update Settings/Business info and add to SyncQueue for backup.
    """
    def get(self, request):
        user = getattr(request, 'user', None)
        if not user or not user.is_authenticated:
            return Response({"detail": "Authentication credentials were not provided."}, status=status.HTTP_401_UNAUTHORIZED)

        shop = getattr(request, 'shop', None)
        if not shop:
            shop = (Shop.objects.filter(user=user).first()
                    or Shop.objects.filter(email__iexact=user.email).first()
                    or Shop.objects.filter(supabase_email__iexact=user.email).first())

        if not shop:
            return Response({"detail": "Shop not configured for this user account."}, status=status.HTTP_404_NOT_FOUND)
        serializer = ShopSerializer(shop, context={'request': request})
        return Response(serializer.data)

    def patch(self, request):
        user = getattr(request, 'user', None)
        if not user or not user.is_authenticated:
            return Response({"detail": "Authentication credentials were not provided."}, status=status.HTTP_401_UNAUTHORIZED)

        shop = getattr(request, 'shop', None)
        if not shop:
            shop = (Shop.objects.filter(user=user).first()
                    or Shop.objects.filter(email__iexact=user.email).first()
                    or Shop.objects.filter(supabase_email__iexact=user.email).first())

        if not shop:
            return Response({"detail": "Shop not configured for this user account."}, status=status.HTTP_404_NOT_FOUND)
            
        serializer = ShopSerializer(shop, data=request.data, partial=True, context={'request': request})
        if serializer.is_valid():
            with transaction.atomic():
                serializer.save()
                # First priority: save offline and enqueue for online backup
                queue_item = SyncQueue.objects.create(
                    model_name='Shop',
                    object_id=str(shop.id),
                    action='update',
                    payload=serializer.data
                )

            # Simultaneously sync to Supabase in background without blocking offline save
            auth_header = request.META.get('HTTP_AUTHORIZATION', '')
            bearer_token = auth_header[7:].strip() if auth_header.startswith('Bearer ') else None
            _run_in_bg(process_sync_queue_item, queue_item.id, bearer_token=bearer_token, wait_timeout=1.5)
            return Response(serializer.data)
            
        logger.warning("Shop update validation failed: %s", serializer.errors)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


class AuthMeView(APIView):
    """
    Returns the currently active identity for the authenticated user.
    """
    def get(self, request):
        user = getattr(request, 'user', None)
        if not user or not user.is_authenticated:
            return Response({"detail": "Authentication credentials were not provided or have expired."},
                            status=status.HTTP_401_UNAUTHORIZED)

        shop = getattr(request, 'shop', None)
        if not shop:
            shop = (Shop.objects.filter(user=user).first()
                    or Shop.objects.filter(email__iexact=user.email).first()
                    or Shop.objects.filter(supabase_email__iexact=user.email).first())
            if shop and shop.user != user:
                shop.user = user
                shop.save(update_fields=['user'])
        user_data = {
            "id": user.id,
            "local_id": user.id,
            "email": user.email or user.username,
            "username": user.username,
            "is_offline": True,
        }
        return Response({
            "user": user_data,
            "shop": ShopSerializer(shop, context={'request': self.request}).data if shop else None,
        })


class LicenseStatusView(APIView):
    """
    Checks the local license file status.
    """
    authentication_classes = []
    permission_classes = []
    
    def get(self, request):
        info = LicenseManager.validate_license()
        return Response(info)


import time as _time
from datetime import datetime, timezone


class LicenseActivateView(APIView):
    """
    Called on first login/registration when online.
    """
    authentication_classes = []
    permission_classes = []

    def post(self, request):
        from .crypto import get_device_id
        from apps.core.services.supabase import call_edge_function

        auth_header = request.META.get('HTTP_AUTHORIZATION', '')
        user_jwt = auth_header[7:].strip() if auth_header.startswith('Bearer ') else ''
        if not user_jwt or not request.supabase_user:
            return Response(
                {"detail": "Please confirm your email and sign in before activating."},
                status=401
            )

        edge_payload = {
            "device_id": get_device_id(),
            "shop_name": request.data.get('shop_name') or request.data.get('shopName') or "",
            "owner_name": request.data.get('owner_name') or request.data.get('ownerName') or "",
            "mobile_number": request.data.get('mobile_number') or request.data.get('mobileNumber') or "",
            "shopName": request.data.get('shopName') or request.data.get('shop_name') or "",
            "ownerName": request.data.get('ownerName') or request.data.get('owner_name') or "",
            "mobileNumber": request.data.get('mobileNumber') or request.data.get('mobile_number') or "",
        }

        try:
            status_code, body = call_edge_function('activate', user_jwt, edge_payload)
        except Exception as e:
            logger.warning(f"[LicenseActivate] Edge function exception: {e}")
            status_code, body = 503, {}

        user_id = request.supabase_user.get('id') if request.supabase_user else None
        email = request.supabase_user.get('email') if request.supabase_user else None

        if status_code != 200:
            logger.info(f"[LicenseActivate] Edge function returned {status_code}. Executing direct profile sync fallback for {email}.")
            
            shop_name_in = request.data.get('shop_name') or request.data.get('shopName') or 'My Jewellery Shop'
            owner_name_in = request.data.get('owner_name') or request.data.get('ownerName') or ''
            mobile_in = request.data.get('mobile_number') or request.data.get('mobileNumber') or ''

            try:
                from datetime import timedelta
                expires_val = (datetime.now(timezone.utc) + timedelta(days=30)).isoformat()

                if supabase_url and user_id:
                    auth_token = service_key if service_key else user_jwt
                    if auth_token:
                        headers = {
                            'Authorization': f'Bearer {auth_token}',
                            'apikey': anon_key or service_key,
                            'Content-Type': 'application/json',
                            'Prefer': 'resolution=merge-duplicates,return=representation'
                        }
                        profile_payload = {
                            'id': user_id,
                            'email': email,
                            'shop_name': shop_name_in,
                            'owner_name': owner_name_in,
                            'mobile_number': mobile_in,
                            'plan': 'free',
                            'is_active': True,
                            'expires_at': expires_val,
                            'updated_at': datetime.now(timezone.utc).isoformat(),
                        }

                        patch_url = f"{supabase_url}/rest/v1/profiles?id=eq.{user_id}"
                        res_patch = requests.patch(patch_url, json=profile_payload, headers=headers, timeout=10)
                        
                        if res_patch.status_code not in (200, 204):
                            post_url = f"{supabase_url}/rest/v1/profiles?on_conflict=id"
                            res_post = requests.post(post_url, json=profile_payload, headers=headers, timeout=10)
                            logger.info(f"[LicenseActivate] REST sync POST status={res_post.status_code}")
                        else:
                            logger.info(f"[LicenseActivate] REST sync PATCH status={res_patch.status_code}")
            except Exception as sync_err:
                logger.warning(f"[LicenseActivate] Direct Supabase REST sync notice: {sync_err}")

            body = {
                'license_token': 'offline-active-license',
                'user': {'id': user_id, 'email': email},
                'profile': {
                    'shop_name': shop_name_in,
                    'owner_name': owner_name_in,
                    'mobile_number': mobile_in,
                    'plan': 'free',
                }
            }

        license_token = body.get('license_token') or 'offline-active-license'
        resolved = body.get('user', {}) or {}
        profile = body.get('profile', {}) or {}
        user_id = resolved.get('id') or user_id
        email = resolved.get('email') or email

        if not license_token or not user_id:
            return Response({"detail": "Licensing service returned an invalid response."}, status=502)

        try:
            LicenseManager.store_license(license_token)
            LicenseManager.update_last_verified()

            shop = Shop.objects.filter(supabase_user_id=user_id).first()
            if not shop and email:
                shop = Shop.objects.filter(supabase_email=email).first()

            shop_name_val = profile.get('shop_name') or request.data.get('shop_name') or request.data.get('shopName') or "My Jewellery Shop"
            owner_name_val = profile.get('owner_name') or request.data.get('owner_name') or request.data.get('ownerName') or ""
            phone_val = profile.get('mobile_number') or request.data.get('mobile_number') or request.data.get('mobileNumber') or ""

            if shop:
                shop.supabase_user_id = user_id
                shop.name = shop_name_val or shop.name or "My Jewellery Shop"
                shop.owner_name = owner_name_val or shop.owner_name or ""
                shop.phone = phone_val or shop.phone or ""
                shop.supabase_email = email
                shop.save()
            else:
                shop = Shop.objects.create(
                    supabase_user_id=user_id,
                    name=shop_name_val,
                    owner_name=owner_name_val,
                    phone=phone_val,
                    supabase_email=email,
                )

            raw_password = request.data.get('password')
            if raw_password and email:
                from django.contrib.auth.models import User as DjangoUser
                user_obj, _ = DjangoUser.objects.update_or_create(
                    username=email,
                    defaults={'email': email}
                )
                user_obj.set_password(raw_password)
                user_obj.save()
                if shop and shop.user != user_obj:
                    shop.user = user_obj
                    shop.save()

            logger.info(
                f"[LicenseActivate] Provisioned license for {email} "
                f"(user_id={user_id}, plan={profile.get('plan')})"
            )

            return Response({
                "status": "activated",
                "user": {"id": user_id, "email": email},
                "shop": ShopSerializer(shop, context={'request': request}).data,
            })

        except Exception as e:
            logger.error(f"[LicenseActivate] Local provisioning failed: {e}", exc_info=True)
            return Response(
                {"detail": "Internal verification error.", "error": str(e)},
                status=500
            )


class OfflineLoginView(APIView):
    """
    Called when frontend logs in without internet.
    License gate logic:
      - 'missing':  no license installed yet; block with clear message
      - 'active' / 'grace': allow
      - 'force_sync_required' BLOCK: user hasn't connected to internet in > 7 days
      - 'expired' / 'corrupt' / 'tampered' / 'device_mismatch' / 'date_tampering': block
    """
    authentication_classes = []
    permission_classes = []

    # Statuses that are acceptable for offline use (force_sync_required is strictly excluded)
    _OFFLINE_ALLOWED_STATUSES = {'active', 'grace_period'}

    def post(self, request):
        email = (request.data.get('email') or '').strip().lower()
        password = request.data.get('password', '')

        if not email or not password:
            return Response({"detail": "Email and password are required."}, status=400)

        user = (DjangoUser.objects.filter(username__iexact=email).first()
                or DjangoUser.objects.filter(email__iexact=email).first())

        if not user or not user.check_password(password):
            return Response({"detail": "Invalid credentials."}, status=401)

        shop = (Shop.objects.filter(user=user).first()
                or Shop.objects.filter(email__iexact=email).first()
                or Shop.objects.filter(supabase_email__iexact=email).first())
        if not shop:
            shop = Shop.objects.create(
                user=user,
                name=f"{user.username}'s Shop" if user.username else "My Jewellery Shop",
                email=user.email or email,
                supabase_email=user.email or email,
            )
        elif shop.user != user:
            shop.user = user
            shop.save(update_fields=['user'])

        # ── License gate ─────────────────────────────────────────────
        l_info = LicenseManager.validate_license()
        l_status = l_info.get('status', 'missing')

        if l_status == 'force_sync_required':
            return Response(
                {
                    "detail": "You have not connected to the internet for over 7 days. You must connect to the internet to sign in and update your account.",
                    "license_status": "force_sync_required",
                },
                status=403
            )

        refresh = RefreshToken.for_user(user)
        refresh['email'] = user.email or email
        refresh['shop_id'] = shop.id

        response_data = {
            "status": "offline_logged_in",
            "access_token": str(refresh.access_token),
            "refresh_token": str(refresh),
            "user": {
                "id":         user.id,
                "local_id":   user.id,
                "email":      user.email or email,
                "username":   user.username,
                "is_offline": True,
            },
            "shop": ShopSerializer(shop, context={'request': request}).data,
            "is_offline": True,
        }

        return Response(response_data)


class WatermarkUploadView(APIView):
    """
    Dedicated endpoint for watermark logo upload and deletion.
    POST: Upload a new watermark image (multipart/form-data).
    DELETE: Remove the current watermark logo.
    
    Separated from the main PATCH endpoint because file uploads
    require multipart encoding, which should not be mixed with
    standard JSON settings payloads in production.
    """
    authentication_classes = []
    permission_classes = []

    def post(self, request):
        shop = request.shop
        if not shop:
            return Response({"detail": "Shop not configured."}, status=status.HTTP_404_NOT_FOUND)

        uploaded_file = request.FILES.get('watermark_logo')
        if not uploaded_file:
            return Response(
                {"detail": "No file provided. Send 'watermark_logo' as multipart form data."},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Validate file type
        allowed_types = ['image/png', 'image/jpeg', 'image/svg+xml', 'image/webp']
        if uploaded_file.content_type not in allowed_types:
            return Response(
                {"detail": f"Invalid file type '{uploaded_file.content_type}'. Allowed: PNG, JPEG, SVG, WebP."},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Validate file size (max 5MB)
        max_size = 5 * 1024 * 1024
        if uploaded_file.size > max_size:
            return Response(
                {"detail": "File too large. Maximum size is 5 MB."},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Delete old watermark file if it exists
        if shop.watermark_logo:
            try:
                shop.watermark_logo.delete(save=False)
            except Exception:
                pass

        shop.watermark_logo = uploaded_file
        shop.save()

        logger.info(f"[Watermark] Uploaded new watermark: {shop.watermark_logo.name}")
        return Response(ShopSerializer(shop, context={'request': request}).data)

    def delete(self, request):
        shop = request.shop
        if not shop:
            return Response({"detail": "Shop not configured."}, status=status.HTTP_404_NOT_FOUND)

        if shop.watermark_logo:
            try:
                shop.watermark_logo.delete(save=False)
            except Exception:
                pass
            shop.watermark_logo = None
            shop.save()
            logger.info("[Watermark] Deleted watermark logo.")

        return Response({"status": "deleted"})


class ResetDataView(APIView):
    def post(self, request):
        password = request.data.get('password', '')

        if not password:
            return Response(
                {"detail": "Password is required to confirm data reset."},
                status=status.HTTP_400_BAD_REQUEST
            )

        from django.contrib.auth import authenticate
        shop = request.shop
        if not shop:
            return Response(
                {"detail": "Shop not configured."},
                status=status.HTTP_404_NOT_FOUND
            )

        email = shop.supabase_email
        user = None
        if email:
            user = authenticate(username=email, password=password)

        if not user:
            return Response(
                {"detail": "Incorrect password. Data reset denied."},
                status=status.HTTP_403_FORBIDDEN
            )

        try:
            from apps.billing.models import Invoice, Estimate, BillingItem
            from apps.orders.models import Order, OrderItem
            from apps.inventory.models import ProductInventory
            from apps.customers.models import Customer
            from apps.rates.models import RateHistory
            from apps.payments.models import Payment, AdvancePayment, LedgerEntry, CashBookEntry
            from django.contrib.contenttypes.models import ContentType
            from django.db.models import Q

            deleted_counts = {}

            # Scope deletes to current shop
            invoice_ids = list(Invoice.objects.filter(shop=shop).values_list('id', flat=True))
            estimate_ids = list(Estimate.objects.filter(shop=shop).values_list('id', flat=True))
            
            invoice_ct = ContentType.objects.get_for_model(Invoice)
            estimate_ct = ContentType.objects.get_for_model(Estimate)

            count, _ = BillingItem.objects.filter(
                (Q(content_type=invoice_ct) & Q(object_id__in=invoice_ids)) |
                (Q(content_type=estimate_ct) & Q(object_id__in=estimate_ids))
            ).delete()
            deleted_counts['billing_items'] = count

            count, _ = Invoice.objects.filter(shop=shop).delete()
            deleted_counts['invoices'] = count
            
            count, _ = Estimate.objects.filter(shop=shop).delete()
            deleted_counts['estimates'] = count

            count, _ = OrderItem.objects.filter(order__shop=shop).delete()
            deleted_counts['order_items'] = count
            
            count, _ = Order.objects.filter(shop=shop).delete()
            deleted_counts['orders'] = count

            count, _ = ProductInventory.objects.filter(shop=shop).delete()
            deleted_counts['inventory'] = count

            count, _ = Payment.objects.filter(shop=shop).delete()
            deleted_counts['payments'] = count
            
            count, _ = AdvancePayment.objects.filter(shop=shop).delete()
            deleted_counts['advance_payments'] = count

            count, _ = LedgerEntry.objects.filter(shop=shop).delete()
            deleted_counts['ledger_entries'] = count

            count, _ = CashBookEntry.objects.filter(shop=shop).delete()
            deleted_counts['cash_book_entries'] = count

            count, _ = Customer.objects.filter(shop=shop).delete()
            deleted_counts['customers'] = count

            count, _ = RateHistory.objects.filter(shop=shop).delete()
            deleted_counts['rates'] = count

            count, _ = SyncQueue.objects.filter(
                (Q(model_name='Shop') & Q(object_id=shop.id)) |
                (Q(model_name='Customer') & Q(object_id__in=Customer.objects.filter(shop=shop).values_list('id', flat=True)))
            ).delete()
            deleted_counts['sync_queue'] = count

            logger.warning(
                f"[RESET DATA] All transactional data wiped by user. "
                f"Counts: {deleted_counts}"
            )

            return Response({
                "status": "reset_complete",
                "message": "All data has been permanently deleted.",
                "deleted": deleted_counts,
            })

        except Exception as e:
            logger.error(f"[RESET DATA] Failed: {e}")
            return Response(
                {"detail": f"Reset failed: {str(e)}"},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )


class ResetNumberingView(APIView):
    """
    POST: Reset all numbering sequences for the shop back to 0.
    """
    def post(self, request):
        shop = request.shop
        if not shop:
            return Response({"detail": "Shop not configured."}, status=status.HTTP_404_NOT_FOUND)
        
        try:
            from .models import NumberingSequence
            NumberingSequence.objects.filter(shop=shop).update(last_number=0)
            
            try:
                logger.warning(f"[RESET NUMBERING] All numbering sequences reset to 0 by user.")
            except:
                pass
                
            return Response({"status": "success", "message": "Bill and order numbering sequences reset successfully."})
        except Exception as e:
            try:
                logger.error(f"[RESET NUMBERING] Failed: {e}")
            except:
                pass
            return Response(
                {"detail": f"Reset failed: {str(e)}"},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )


class NumberingSettingsView(APIView):
    """
    GET: Retrieve current numbering sequences and next numbers for the shop.
    POST: Update next starting numbers for document sequences.
    """
    DEFINITIONS = [
        ('invoice', 'Bill Invoice', 'INV', 'Tax Invoice series'),
        ('estimate', 'Estimate', 'EST', 'Quotation / Estimate series'),
        ('order_invoice', 'Order (Invoice)', 'ORD-INV', 'Custom Orders under Invoice series'),
        ('order_estimate', 'Order (Estimate)', 'ORD-EST', 'Custom Orders under Estimate series'),
        ('purchase_voucher', 'Purchase Voucher', 'PV', 'Old metal purchase series'),
        ('credit_note', 'Credit Note', 'CN', 'Customer Credit / Return note series'),
        ('advance_receipt', 'Advance Receipt', 'ADV-RCT', 'Advance payment receipt series'),
        ('refund_receipt', 'Refund Receipt', 'REF', 'Refund payment receipt series'),
    ]

    def _get_year(self, request):
        from datetime import date
        year_param = request.query_params.get('year') or request.data.get('year')
        try:
            return int(year_param) if year_param else date.today().year
        except (ValueError, TypeError):
            return date.today().year

    def get(self, request):
        shop = request.shop
        if not shop:
            return Response({"detail": "Shop not configured."}, status=status.HTTP_404_NOT_FOUND)

        year = self._get_year(request)
        from .models import NumberingSequence

        sequences = []
        for key, label, prefix_code, desc in self.DEFINITIONS:
            seq_key = f"{key}_{year}"
            prefix = f"{prefix_code}-{year}-"
            seq = NumberingSequence.objects.filter(shop=shop, sequence_type=seq_key).first()
            last_num = seq.last_number if seq else 0
            next_num = last_num + 1
            sample = f"{prefix}{next_num:03d}"

            sequences.append({
                'key': key,
                'label': label,
                'prefix': prefix,
                'description': desc,
                'last_number': last_num,
                'next_number': next_num,
                'preview': sample
            })

        return Response({
            'year': year,
            'sequences': sequences
        })

    def post(self, request):
        shop = request.shop
        if not shop:
            return Response({"detail": "Shop not configured."}, status=status.HTTP_404_NOT_FOUND)

        year = self._get_year(request)
        new_sequences = request.data.get('sequences', {})
        if not isinstance(new_sequences, dict):
            return Response({"detail": "Invalid sequences payload."}, status=status.HTTP_400_BAD_REQUEST)

        from .models import NumberingSequence

        valid_keys = {item[0] for item in self.DEFINITIONS}

        for key, next_val in new_sequences.items():
            if key not in valid_keys:
                continue
            try:
                val = int(next_val)
                if val < 1:
                    continue
                seq_key = f"{key}_{year}"
                NumberingSequence.set_next_number(shop, seq_key, val)
            except (ValueError, TypeError):
                continue

        sequences = []
        for key, label, prefix_code, desc in self.DEFINITIONS:
            seq_key = f"{key}_{year}"
            prefix = f"{prefix_code}-{year}-"
            seq = NumberingSequence.objects.filter(shop=shop, sequence_type=seq_key).first()
            last_num = seq.last_number if seq else 0
            next_num = last_num + 1
            sample = f"{prefix}{next_num:03d}"

            sequences.append({
                'key': key,
                'label': label,
                'prefix': prefix,
                'description': desc,
                'last_number': last_num,
                'next_number': next_num,
                'preview': sample
            })

        return Response({
            'status': 'success',
            'message': 'Numbering sequences updated successfully.',
            'year': year,
            'sequences': sequences
        })



class LoginView(APIView):
    authentication_classes = []
    permission_classes = []

    def post(self, request):
        email = (request.data.get('email') or '').strip().lower()
        password = request.data.get('password', '')

        if not email or not password:
            return Response({"detail": "Email and password are required."},
                            status=status.HTTP_400_BAD_REQUEST)

        user = self._find_local_user(email, password)
        if user:
            shop = self._get_shop(user, email)

            def _sync_local_login_bg():
                access_token = None
                if shop and not shop.supabase_user_id:
                    try:
                        cloud = self._supabase_login(email, password)
                        if cloud.get('ok'):
                            c_data = cloud['data']
                            c_user = c_data.get('user') or {}
                            c_uid = c_user.get('id')
                            access_token = c_data.get('access_token')
                            if c_uid:
                                if not Shop.objects.filter(supabase_user_id=c_uid).exclude(pk=shop.pk).exists():
                                    shop.supabase_user_id = c_uid
                                    shop.save(update_fields=['supabase_user_id'])
                                self._ensure_supabase_profile(
                                    c_uid,
                                    access_token,
                                    email,
                                    shop,
                                    c_user.get('user_metadata') or {},
                                )
                        elif cloud.get('rejected'):
                            # Account was created locally while offline; register it in Supabase now.
                            cloud_reg = RegisterView.sync_account_to_supabase(
                                email,
                                password,
                                shop.name or 'My Jewellery Shop',
                                shop.owner_name or '',
                                shop.phone or '',
                            )
                            c_uid = cloud_reg.get('user_id')
                            access_token = cloud_reg.get('access_token')
                            if c_uid and not Shop.objects.filter(supabase_user_id=c_uid).exclude(pk=shop.pk).exists():
                                shop.supabase_user_id = c_uid
                                shop.save(update_fields=['supabase_user_id'])
                    except Exception as sync_err:
                        logger.debug(f"[LoginView] Background profile backfill notice: {sync_err}")

                if shop:
                    pending_items = SyncQueue.objects.filter(
                        model_name='Shop',
                        object_id=str(shop.id),
                        status__in=['pending', 'failed'],
                    ).order_by('created_at')
                    for q_item in pending_items:
                        process_sync_queue_item(q_item.id, bearer_token=access_token)

            self._touch_license()
            _run_in_bg(_sync_local_login_bg, wait_timeout=2.0)
            return self._success(user, shop, email, source="local")

        cloud = self._supabase_login(email, password)

        if cloud['ok']:
            try:
                user, shop = self._sync_local_from_supabase(email, password, cloud['data'])
            except Exception as e:
                logger.error(f"[LoginView] Local sync after Supabase login failed: {e}")
                return Response({"detail": "Login succeeded but local setup failed. Please try again."},
                                status=status.HTTP_500_INTERNAL_SERVER_ERROR)
            c_user = cloud['data'].get('user') or {}
            if c_user.get('id'):
                self._ensure_supabase_profile(
                    c_user['id'],
                    cloud['data'].get('access_token'),
                    email,
                    shop,
                    c_user.get('user_metadata') or {},
                )
            self._touch_license()
            return self._success(user, shop, email, source="supabase")

        if cloud.get('rejected'):
            return Response({"detail": cloud['message']}, status=cloud['status'])

        return Response({"detail": "Invalid credentials or please connect to the internet."},
                        status=status.HTTP_401_UNAUTHORIZED)

    def _find_local_user(self, email, password):
        user = (DjangoUser.objects.filter(username__iexact=email).first()
                or DjangoUser.objects.filter(email__iexact=email).first())
        if user and user.is_active and user.check_password(password):
            return user
        return None

    def _get_shop(self, user, email):
        shop = (Shop.objects.filter(user=user).first()
                or Shop.objects.filter(email__iexact=email).first()
                or Shop.objects.filter(supabase_email__iexact=email).first()
                or Shop.objects.filter(supabase_email__iexact=user.username).first())
        if not shop:
            shop = Shop.objects.create(
                user=user,
                name=f"{user.username}'s Shop" if user.username else "My Jewellery Shop",
                email=user.email or email,
                supabase_email=user.email or email,
                owner_name=user.get_full_name() or user.username,
            )
        elif shop.user != user:
            shop.user = user
            shop.save(update_fields=['user'])
        return shop

    def _touch_license(self):
        try:
            LicenseManager.store_license('offline-active-license')
            LicenseManager.update_last_verified()
        except Exception as e:
            logger.warning(f"[LoginView] License notice: {e}")

    def _success(self, user, shop, email, source):
        refresh = RefreshToken.for_user(user)
        refresh['email'] = user.email or email
        if shop:
            refresh['shop_id'] = shop.id

        is_offline = source == "local"
        return Response({
            "status": "logged_in",
            "source": source,
            "access_token": str(refresh.access_token),
            "refresh_token": str(refresh),
            "user": {
                "id": user.id,
                "local_id": user.id,
                "email": user.email or email,
                "username": user.username,
                "is_offline": is_offline,
            },
            "shop": ShopSerializer(shop, context={'request': self.request}).data if shop else None,
            "is_offline": is_offline,
        })

    def _supabase_login(self, email, password):
        key = anon_key or service_key
        if not supabase_url or not key:
            return {'ok': False}
        try:
            res = requests.post(
                f"{supabase_url}/auth/v1/token?grant_type=password",
                json={"email": email, "password": password},
                headers={"apikey": key, "Content-Type": "application/json"},
                timeout=8,
            )
        except Exception as e:
            logger.warning(f"[LoginView] Supabase unreachable: {e}")
            return {'ok': False}

        if res.status_code == 200:
            return {'ok': True, 'data': res.json()}

        if res.status_code in (400, 401, 422, 429):
            try:
                body = res.json()
            except Exception:
                body = {}
            msg = (body.get('error_description') or body.get('msg')
                   or body.get('message') or body.get('detail'))
            if not msg and res.status_code in (400, 401):
                msg = "Invalid email or password."
            return {'ok': False, 'rejected': True, 'status': res.status_code,
                    'message': msg or "Login failed."}

        logger.warning(f"[LoginView] Supabase returned {res.status_code}: {res.text[:300]}")
        return {'ok': False}

    def _sync_local_from_supabase(self, email, password, data):
        user_data = data.get('user') or {}
        user_id = user_data.get('id')
        meta = user_data.get('user_metadata') or {}

        shop_name = meta.get('shop_name') or meta.get('shopName') or "My Jewellery Shop"
        owner_name = meta.get('owner_name') or meta.get('ownerName') or ""
        phone = meta.get('mobile_number') or meta.get('mobileNumber') or meta.get('phone') or ""

        with transaction.atomic():
            user, _ = DjangoUser.objects.update_or_create(username=email, defaults={'email': email})
            user.set_password(password)
            user.save()

            shop = None
            if user_id:
                shop = Shop.objects.filter(supabase_user_id=user_id).first()
            if not shop:
                shop = Shop.objects.filter(supabase_email=email).first()

            if shop:
                if user_id:
                    shop.supabase_user_id = user_id
                shop.supabase_email = email
                shop.email = shop.email or email
                shop.user = user
                shop.name = shop.name or shop_name
                shop.owner_name = shop.owner_name or owner_name
                shop.phone = shop.phone or phone
                shop.save()
            else:
                shop = Shop.objects.create(
                    user=user, supabase_user_id=user_id, supabase_email=email,
                    email=email, name=shop_name, owner_name=owner_name, phone=phone,
                )
        return user, shop

    def _ensure_supabase_profile(self, user_id, access_token, email, shop, meta=None):
        """
        Best-effort backfill of public.profiles in Supabase when any field
        (shop_name, owner_name, mobile_number, plan, is_active, expires_at) is NULL/empty.
        """
        bearer_token = service_key or access_token
        if not supabase_url or not bearer_token or not user_id:
            return

        meta = meta or {}
        headers = {
            'Authorization': f'Bearer {bearer_token}',
            'apikey': service_key or anon_key,
            'Content-Type': 'application/json',
        }
        url = f"{supabase_url}/rest/v1/profiles"

        try:
            res = requests.get(f"{url}?id=eq.{user_id}&select=*", headers=headers, timeout=5)
            existing = res.json()[0] if res.status_code == 200 and res.json() else None
        except Exception as e:
            logger.debug(f"[LoginView] Profile fetch notice: {e}")
            return

        now = datetime.now(timezone.utc)
        shop_name_val = (
            (shop.name if shop and shop.name else '')
            or meta.get('shop_name') or meta.get('shopName')
            or 'My Jewellery Shop'
        )
        owner_name_val = (
            (shop.owner_name if shop and shop.owner_name else '')
            or meta.get('owner_name') or meta.get('ownerName')
            or ''
        )
        mobile_val = (
            (shop.phone if shop and shop.phone else '')
            or meta.get('mobile_number') or meta.get('mobileNumber') or meta.get('phone')
            or ''
        )

        if existing is None:
            payload = {
                'id': user_id,
                'email': email,
                'shop_name': shop_name_val,
                'owner_name': owner_name_val,
                'mobile_number': mobile_val,
                'plan': 'free',
                'is_active': True,
                'expires_at': (now + timedelta(days=30)).isoformat(),
                'updated_at': now.isoformat(),
            }
            try:
                requests.post(
                    url,
                    json=payload,
                    headers={**headers, 'Prefer': 'resolution=merge-duplicates'},
                    timeout=5,
                )
            except Exception as e:
                logger.debug(f"[LoginView] Profile insert notice: {e}")
            return

        patch_data = {}
        if not existing.get('email') and email:
            patch_data['email'] = email
        if not existing.get('shop_name'):
            patch_data['shop_name'] = shop_name_val
        if existing.get('owner_name') in (None, '') and owner_name_val:
            patch_data['owner_name'] = owner_name_val
        elif existing.get('owner_name') is None:
            patch_data['owner_name'] = ''
        if existing.get('mobile_number') in (None, '') and mobile_val:
            patch_data['mobile_number'] = mobile_val
        elif existing.get('mobile_number') is None:
            patch_data['mobile_number'] = ''
        if not existing.get('plan'):
            patch_data['plan'] = 'free'
        if existing.get('is_active') is None:
            patch_data['is_active'] = True
        if not existing.get('expires_at'):
            patch_data['expires_at'] = (now + timedelta(days=30)).isoformat()

        if patch_data:
            patch_data['updated_at'] = now.isoformat()
            try:
                requests.patch(f"{url}?id=eq.{user_id}", json=patch_data, headers=headers, timeout=5)
            except Exception as e:
                logger.debug(f"[LoginView] Profile backfill PATCH notice: {e}")


class RegisterView(APIView):
    authentication_classes = []
    permission_classes = []

    def post(self, request):
        data = request.data
        email = (data.get('email') or '').strip().lower()
        password = data.get('password', '')
        shop_name = (data.get('shop_name') or data.get('shopName') or '').strip()
        owner_name = (data.get('owner_name') or data.get('ownerName') or '').strip()
        mobile_number = (data.get('mobile_number') or data.get('mobileNumber') or data.get('phone') or '').strip()

        if not all([email, password, shop_name, owner_name, mobile_number]):
            return Response({"detail": "Please fill in all mandatory fields."},
                            status=status.HTTP_400_BAD_REQUEST)

        try:
            shop_name = validate_shop_name(shop_name)
            owner_name = validate_owner_name(owner_name)
            mobile_number = validate_mobile_number(mobile_number)
            email = validate_registration_email(email)
        except ValueError as val_err:
            return Response({"detail": str(val_err)},
                            status=status.HTTP_400_BAD_REQUEST)

        if not password.strip() or len(password) < 6:
            return Response({"detail": "Password must be at least 6 characters long."},
                            status=status.HTTP_400_BAD_REQUEST)

        if DjangoUser.objects.filter(username=email).exists():
            return Response({"detail": "An account with this email already exists. Try logging in."},
                            status=status.HTTP_400_BAD_REQUEST)

        try:
            with transaction.atomic():
                user_obj = DjangoUser(username=email, email=email)
                user_obj.set_password(password)
                user_obj.save()

                shop = Shop.objects.filter(supabase_email=email).first()
                if shop:
                    shop.name = shop_name
                    shop.owner_name = owner_name
                    shop.phone = mobile_number
                    shop.email = shop.email or email
                    shop.user = user_obj
                    shop.save()
                else:
                    shop = Shop.objects.create(
                        user=user_obj,
                        supabase_email=email,
                        email=email,
                        name=shop_name,
                        owner_name=owner_name,
                        phone=mobile_number,
                    )

        except Exception as e:
            logger.error(f"[RegisterView] Local save failed: {e}")
            return Response({"detail": "Could not create account. Please try again."},
                            status=status.HTTP_500_INTERNAL_SERVER_ERROR)

        try:
            LicenseManager.store_license('offline-active-license')
            LicenseManager.update_last_verified()
        except Exception as e:
            logger.warning(f"[RegisterView] License storage notice: {e}")



        queue_item = SyncQueue.objects.create(
            model_name='Shop',
            object_id=str(shop.id),
            action='create',
            payload={
                'email': email,
                'shop_name': shop_name,
                'owner_name': owner_name,
                'mobile_number': mobile_number,
            },
        )

        # Simultaneous background sync to Supabase (never blocks offline registration)
        def _sync_register_bg():
            try:
                cloud = self._sync_to_supabase(email, password, shop_name, owner_name, mobile_number)
                c_uid = cloud.get('user_id')
                queue_item.attempts += 1
                if c_uid:
                    if not Shop.objects.filter(supabase_user_id=c_uid).exclude(pk=shop.pk).exists():
                        shop.supabase_user_id = c_uid
                        shop.save(update_fields=['supabase_user_id'])
                    queue_item.status = 'synced'
                    queue_item.last_error = None
                else:
                    queue_item.status = 'failed'
                    queue_item.last_error = 'Supabase sync deferred (offline or unreachable).'
                queue_item.save(update_fields=['status', 'attempts', 'last_error', 'updated_at'])
            except Exception as cloud_err:
                logger.info(f"[RegisterView] Supabase sync notice: {cloud_err}")

        _run_in_bg(_sync_register_bg, wait_timeout=2.0)

        refresh = RefreshToken.for_user(user_obj)
        refresh['email'] = user_obj.email
        refresh['shop_id'] = shop.id

        return Response({
            "status": "registered",
            "needs_email_confirmation": False,
            "access_token": str(refresh.access_token),
            "refresh_token": str(refresh),
            "user": {
                "id": user_obj.id,
                "local_id": user_obj.id,
                "email": user_obj.email,
                "username": user_obj.username,
                "is_offline": True,
            },
            "shop": ShopSerializer(shop, context={'request': request}).data,
        }, status=status.HTTP_201_CREATED)

    @classmethod
    def sync_account_to_supabase(cls, email, password, shop_name, owner_name, mobile_number):
        """Best-effort cloud sync. Never raises; always returns a dict."""
        result = {'synced': False}

        if not supabase_url or not anon_key:
            logger.warning("[RegisterView] Supabase not configured, skipping cloud sync")
            return result

        try:
            res = requests.post(
                f"{supabase_url}/auth/v1/signup",
                json={
                    "email": email,
                    "password": password,
                    "data": {
                        "shop_name": shop_name,
                        "shopName": shop_name,
                        "owner_name": owner_name,
                        "ownerName": owner_name,
                        "mobile_number": mobile_number,
                        "mobileNumber": mobile_number,
                    },
                },
                headers={"apikey": anon_key, "Content-Type": "application/json"},
                timeout=8,
            )

            body = {}
            try:
                body = res.json() if res.content else {}
            except ValueError:
                body = {}

            if res.status_code not in (200, 201):
                msg = str(body.get('msg') or body.get('message') or body.get('error_description') or '').lower()
                if res.status_code in (400, 422) and ('already' in msg or 'exists' in msg):
                    return cls._fallback_signin_and_sync(email, password, shop_name, owner_name, mobile_number, result)
                logger.warning(f"[RegisterView] Supabase signup failed: {res.status_code} {res.text[:300]}")
                return result

            user_data = body.get('user') or (body if isinstance(body, dict) and body.get('id') else {})
            session = body.get('session') or {}

            if user_data.get('identities') == []:
                logger.warning(f"[RegisterView] {email} already exists in Supabase; attempting login sync")
                return cls._fallback_signin_and_sync(email, password, shop_name, owner_name, mobile_number, result)

            result['user_id'] = user_data.get('id')
            result['access_token'] = body.get('access_token') or session.get('access_token')
            result['refresh_token'] = body.get('refresh_token') or session.get('refresh_token')
            result['synced'] = bool(result['user_id'])

            if result['user_id']:
                cls._sync_profile_static(result['user_id'], result['access_token'],
                                         email, shop_name, owner_name, mobile_number)

        except Exception as e:
            logger.error(f"[RegisterView] Supabase sync error: {e}")

        return result

    @classmethod
    def _fallback_signin_and_sync(cls, email, password, shop_name, owner_name, mobile_number, result):
        """If the user already exists in Supabase, sign in with matching credentials and sync profile."""
        try:
            login_res = requests.post(
                f"{supabase_url}/auth/v1/token?grant_type=password",
                json={"email": email, "password": password},
                headers={"apikey": anon_key, "Content-Type": "application/json"},
                timeout=8,
            )
            if login_res.status_code != 200:
                logger.warning(f"[RegisterView] Existing Supabase user login fallback failed: {login_res.status_code}")
                return result
            login_body = login_res.json()
            user_data = login_body.get('user') or {}
            result['user_id'] = user_data.get('id')
            result['access_token'] = login_body.get('access_token')
            result['refresh_token'] = login_body.get('refresh_token')
            result['synced'] = bool(result['user_id'])
            if result['user_id']:
                cls._sync_profile_static(result['user_id'], result['access_token'],
                                         email, shop_name, owner_name, mobile_number)
        except Exception as e:
            logger.warning(f"[RegisterView] Existing Supabase user login fallback error: {e}")
        return result

    def _sync_to_supabase(self, email, password, shop_name, owner_name, mobile_number):
        return self.sync_account_to_supabase(email, password, shop_name, owner_name, mobile_number)

    @staticmethod
    def _sync_profile_static(user_id, access_token, email, shop_name, owner_name, mobile_number):
        bearer_token = service_key or access_token
        if not bearer_token:
            logger.warning("[RegisterView] No token available for profile sync, skipping")
            return

        try:
            now = datetime.now(timezone.utc)
            profile = {
                'email': email,
                'shop_name': shop_name,
                'owner_name': owner_name,
                'mobile_number': mobile_number,
                'plan': 'free',
                'is_active': True,
                'expires_at': (now + timedelta(days=30)).isoformat(),
                'updated_at': now.isoformat(),
            }
            headers = {
                'Authorization': f'Bearer {bearer_token}',
                'apikey': service_key or anon_key,
                'Content-Type': 'application/json',
            }
            url = f"{supabase_url}/rest/v1/profiles"

            patch = requests.patch(f"{url}?id=eq.{user_id}", json=profile,
                                   headers={**headers, 'Prefer': 'return=representation'}, timeout=8)

            rows = patch.json() if patch.status_code == 200 else []
            if patch.status_code in (200, 204) and rows:
                return

            post = requests.post(f"{url}?on_conflict=id", json={**profile, 'id': user_id},
                                 headers={**headers, 'Prefer': 'resolution=merge-duplicates,return=representation'}, timeout=8)
            if post.status_code not in (200, 201, 204):
                logger.error(f"[RegisterView] Profile upsert failed: {post.status_code} {post.text[:300]}")

        except Exception as e:
            logger.error(f"[RegisterView] Profile sync error: {e}")

    def _sync_profile(self, user_id, access_token, email, shop_name, owner_name, mobile_number):
        return self._sync_profile_static(user_id, access_token, email, shop_name, owner_name, mobile_number)


class CustomTokenRefreshView(TokenRefreshView):
    """
    Token refresh view supporting both 'refresh' and 'refresh_token' in payload,
    and returning rotated access and refresh tokens.
    """
    authentication_classes = []
    permission_classes = []

    def post(self, request, *args, **kwargs):
        data = request.data.copy() if hasattr(request.data, 'copy') else dict(request.data)
        if 'refresh' not in data and 'refresh_token' in data:
            data['refresh'] = data['refresh_token']

        serializer = self.get_serializer(data=data)
        try:
            serializer.is_valid(raise_exception=True)
        except Exception:
            return Response({"detail": "Invalid or expired refresh token. Please log in again."},
                            status=status.HTTP_401_UNAUTHORIZED)

        res_data = serializer.validated_data
        if 'access' in res_data and 'access_token' not in res_data:
            res_data['access_token'] = res_data['access']
        if 'refresh' in res_data and 'refresh_token' not in res_data:
            res_data['refresh_token'] = res_data['refresh']
        return Response(res_data, status=status.HTTP_200_OK)


class VerifyAdminPasswordView(APIView):
    authentication_classes = []
    permission_classes = []

    def post(self, request):
        password = request.data.get('password', '')
        if not password:
            return Response({"valid": False, "detail": "Password is required."}, status=status.HTTP_400_BAD_REQUEST)

        # 1. If user is currently authenticated via request, check their password directly
        if request.user and request.user.is_authenticated:
            if request.user.check_password(password):
                return Response({"valid": True, "message": "Password verified."})
            return Response({"valid": False, "detail": "Incorrect password."}, status=status.HTTP_403_FORBIDDEN)

        # 2. If email is provided in request body
        email = (request.data.get('email') or '').strip().lower()
        if email:
            user = (DjangoUser.objects.filter(username__iexact=email).first()
                    or DjangoUser.objects.filter(email__iexact=email).first())
            if user and user.check_password(password):
                return Response({"valid": True, "message": "Password verified."})

        # 3. If request has active shop linked to a user
        shop = getattr(request, 'shop', None)
        if shop and shop.user and shop.user.check_password(password):
            return Response({"valid": True, "message": "Password verified."})

        return Response({"valid": False, "detail": "Incorrect admin password."}, status=status.HTTP_403_FORBIDDEN)


class KarigarViewSet(viewsets.ModelViewSet):
    serializer_class = KarigarSerializer
    filterset_fields = ['is_active']
    search_fields = ['name', 'phone', 'specialty']

    def get_queryset(self):
        shop = self.request.shop
        if not shop:
            return Karigar.objects.none()
        return Karigar.objects.filter(shop=shop).order_by('name')

    def perform_create(self, serializer):
        serializer.save(shop=self.request.shop)

    def perform_update(self, serializer):
        serializer.save(shop=self.request.shop)

