import logging
import jwt
from django.conf import settings
from django.http import JsonResponse
from django.contrib.auth.models import User as DjangoUser, AnonymousUser
from rest_framework_simplejwt.tokens import AccessToken
from rest_framework_simplejwt.exceptions import InvalidToken, TokenError
from apps.accounts.crypto import LicenseManager
from apps.accounts.models import Shop

logger = logging.getLogger('jewellosoft')


class SupabaseAuthMiddleware:
    """
    Production-grade local JWT & offline authentication middleware.
    
    1. Authenticates local users using standard JWT (SimpleJWT).
    2. Strictly isolates request.shop to the authenticated user's shop.
    3. Blocks unauthorized requests to protected endpoints.
    4. NEVER leaks or defaults to another user's shop or Shop.objects.first().
    """

    def __init__(self, get_response):
        self.get_response = get_response
        self._secret = getattr(settings, 'SUPABASE_JWT_SECRET', '')

    def __call__(self, request):
        request.user = getattr(request, 'user', None) or AnonymousUser()
        request.shop = None
<<<<<<< HEAD
        request.supabase_user = None
=======
        from apps.accounts.models import Shop
        if request.supabase_user:
            user_id = request.supabase_user.get('id')
            email = request.supabase_user.get('email')
            shop = None
            if user_id:
                shop = Shop.objects.filter(supabase_user_id=user_id).first()
            if not shop and email:
                shop = Shop.objects.filter(supabase_email__iexact=email).first()
            if not shop:
                shop = Shop.objects.first()
            request.shop = shop
        else:
            request.shop = Shop.objects.first()
>>>>>>> 440271d24b871773b4b442a48eb0e12893cebbbb

        auth_header = request.META.get('HTTP_AUTHORIZATION', '')
        token = None
        if auth_header.startswith('Bearer '):
            token = auth_header[7:].strip()

        authenticated_user = None

        # 1. Primary: Verify local SimpleJWT token
        if token:
            try:
                validated_token = AccessToken(token)
                user_id = validated_token.get('user_id')
                if user_id:
                    user_obj = DjangoUser.objects.filter(id=user_id, is_active=True).first()
                    if user_obj:
                        authenticated_user = user_obj
            except (InvalidToken, TokenError):
                logger.debug("[AuthMiddleware] SimpleJWT verification failed for token.")
            except Exception as e:
                logger.debug(f"[AuthMiddleware] Error parsing SimpleJWT token: {e}")

        # 2. Secondary fallback: Supabase JWT (if legacy token passed)
        if not authenticated_user and token:
            supa_data = self._verify_supabase_jwt(token)
            if supa_data:
                email = supa_data.get('email')
                user_id = supa_data.get('id')
                user_obj = None
                if email:
                    user_obj = (DjangoUser.objects.filter(username__iexact=email).first()
                                or DjangoUser.objects.filter(email__iexact=email).first())
                if not user_obj and user_id:
                    matched_shop = Shop.objects.filter(supabase_user_id=user_id).first()
                    if matched_shop and matched_shop.user:
                        user_obj = matched_shop.user
                if user_obj and user_obj.is_active:
                    authenticated_user = user_obj

        # 3. Apply resolved user and strictly isolate shop
        if authenticated_user:
            request.user = authenticated_user
            request.supabase_user = {
                'id': str(authenticated_user.id),
                'email': authenticated_user.email or authenticated_user.username,
            }

            # Strictly find the shop belonging to THIS user
            shop = (
                Shop.objects.filter(user=authenticated_user).first()
                or Shop.objects.filter(email__iexact=authenticated_user.email).first()
                or Shop.objects.filter(supabase_email__iexact=authenticated_user.email).first()
                or Shop.objects.filter(supabase_email__iexact=authenticated_user.username).first()
            )

            if shop:
                if shop.user != authenticated_user:
                    shop.user = authenticated_user
                    shop.save(update_fields=['user'])
                request.shop = shop
            else:
                # If the user has no shop record yet, auto-create a dedicated shop for them
                shop_name = f"{authenticated_user.username}'s Shop" if authenticated_user.username else "My Jewellery Shop"
                shop = Shop.objects.create(
                    user=authenticated_user,
                    name=shop_name,
                    email=authenticated_user.email,
                    supabase_email=authenticated_user.email or authenticated_user.username,
                    owner_name=authenticated_user.get_full_name() or authenticated_user.username,
                )
                request.shop = shop
        else:
            request.user = AnonymousUser()
            request.shop = None
            request.supabase_user = None

        # 4. Check protected API routes
        path = request.path_info
        is_public = (
            path.startswith('/api/accounts/auth/login/') or
            path.startswith('/api/accounts/auth/register/') or
            path.startswith('/api/accounts/auth/token/refresh/') or
            path.startswith('/api/auth/token/refresh/') or
            path.startswith('/api/auth/token/') or
            path.startswith('/api/accounts/auth/offline-login/') or
            path.startswith('/api/accounts/auth/resend-confirmation/') or
            path.startswith('/api/accounts/license/status/') or
            path.startswith('/api/health') or
            path.startswith('/admin') or
            path.startswith('/static/') or
            path.startswith('/media/')
        )

        if not is_public and path.startswith('/api/'):
            if not request.user or not request.user.is_authenticated:
                return JsonResponse({
                    "detail": "Authentication credentials were not provided or have expired.",
                    "code": "token_not_valid"
                }, status=401)

        return self.get_response(request)

    # Symmetric algorithms (verified with JWT secret)
    _SYMMETRIC_ALGS = {'HS256', 'HS384', 'HS512'}
    # Asymmetric algorithms (verified with JWKS public key)
    _ASYMMETRIC_ALGS = {'RS256', 'RS384', 'RS512', 'ES256', 'ES384', 'ES512', 'EdDSA'}
    _ALL_ALLOWED = _SYMMETRIC_ALGS | _ASYMMETRIC_ALGS

    _jwks_client = None

    @classmethod
    def _get_jwks_client(cls):
        if cls._jwks_client is None:
            supabase_url = getattr(settings, 'SUPABASE_URL', '')
            if supabase_url:
                try:
                    jwks_url = f"{supabase_url.rstrip('/')}/auth/v1/.well-known/jwks.json"
                    cls._jwks_client = jwt.PyJWKClient(jwks_url, cache_keys=True)
                except Exception as exc:
                    logger.warning(f'[SupabaseAuth] JWKS client init failed: {exc}')
        return cls._jwks_client

    def _verify_supabase_jwt(self, token):
        try:
            header = jwt.get_unverified_header(token)
        except Exception:
            return None

        alg = header.get('alg')
        if alg not in self._ALL_ALLOWED:
            return None

        try:
            if alg in self._SYMMETRIC_ALGS:
                if not self._secret:
                    return None
                key = self._secret
            else:
                jwks_client = self._get_jwks_client()
                if not jwks_client:
                    return None
                signing_key = jwks_client.get_signing_key_from_jwt(token)
                key = signing_key.key

            payload = jwt.decode(
                token,
                key,
                algorithms=[alg],
                options={"verify_aud": False},
            )
            return {
                'id': payload.get('sub'),
                'email': payload.get('email'),
            }
        except Exception:
            return None
<<<<<<< HEAD
=======
        except jwt.InvalidSignatureError:
            logger.warning('[SupabaseAuth] JWT signature verification failed.')
            return None
        except Exception as exc:
            logger.warning(f'[SupabaseAuth] JWT decode error: {exc}')
            return None
>>>>>>> 440271d24b871773b4b442a48eb0e12893cebbbb
