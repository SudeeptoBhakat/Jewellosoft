import re
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.validators import validate_email as django_validate_email

DUMMY_WORDS = {
    'test', 'testing', 'test shop', 'dummy', 'dummy shop', 'sample',
    'sample shop', 'demo', 'demo shop', 'asdf', 'qwerty', 'zxcv', 'abc',
    'abcd', 'xyz', 'shop', 'my shop', 'owner', 'admin', 'user', 'none',
    'null', 'n/a', 'na', 'undefined', 'anything', 'temp', 'fake', 'name',
}

DUMMY_EMAILS = {
    'test@test.com', 'test@example.com', 'dummy@dummy.com', 'fake@fake.com',
    'asdf@asdf.com', 'abc@abc.com', 'xyz@xyz.com', 'admin@admin.com',
    'user@user.com', 'none@none.com', 'null@null.com', '123@123.com',
    'a@a.com', 'a@b.com', 'example@example.com',
}

DISPOSABLE_EMAIL_DOMAINS = {
    'mailinator.com', 'tempmail.com', 'guerrillamail.com', '10minutemail.com',
    'yopmail.com', 'throwaway.email', 'trashmail.com', 'sharklasers.com',
    'maildrop.cc',
}

SEQUENTIAL_DUMMY_NUMBERS = {
    '1234567890', '0123456789', '9876543210',
    '6789012345', '7890123456', '8901234567',
}


def _collapse_spaces(value: str) -> str:
    return re.sub(r'\s+', ' ', (value or '').strip())


def _is_repeated_alpha(value: str) -> bool:
    letters = [c.lower() for c in value if c.isalpha()]
    return len(letters) >= 3 and len(set(letters)) == 1


def validate_registration_email(email: str) -> str:
    """Validate email format and reject obvious dummy or disposable emails."""
    cleaned = (email or '').strip().lower()
    if not cleaned:
        raise ValueError("Please enter an email address.")

    try:
        django_validate_email(cleaned)
    except DjangoValidationError:
        raise ValueError("Please enter a valid email address.")

    domain = cleaned.rsplit('@', 1)[-1]
    if cleaned in DUMMY_EMAILS or domain in DISPOSABLE_EMAIL_DOMAINS:
        raise ValueError("Please enter a real, valid email address.")

    return cleaned


def validate_shop_name(shop_name: str) -> str:
    """Validate shop name is meaningful and not dummy/numeric-only input."""
    cleaned = _collapse_spaces(shop_name)
    if len(cleaned) < 2 or len(cleaned) > 255:
        raise ValueError("Shop name must be between 2 and 255 characters.")

    alpha_count = sum(1 for c in cleaned if c.isalpha())
    if alpha_count < 2:
        raise ValueError("Shop name must contain at least 2 letters.")

    if cleaned.lower() in DUMMY_WORDS or _is_repeated_alpha(cleaned):
        raise ValueError("Please enter a valid shop name (dummy values are not allowed).")

    return cleaned


def validate_owner_name(owner_name: str) -> str:
    """Validate owner name contains valid name characters and is not dummy input."""
    cleaned = _collapse_spaces(owner_name)
    if len(cleaned) < 2 or len(cleaned) > 255:
        raise ValueError("Owner name must be between 2 and 255 characters.")

    if not all(c.isalpha() or c in " .-'" for c in cleaned):
        raise ValueError("Owner name can only contain letters, spaces, dots, hyphens, and apostrophes.")

    alpha_count = sum(1 for c in cleaned if c.isalpha())
    if alpha_count < 2:
        raise ValueError("Owner name must contain at least 2 letters.")

    if cleaned.lower() in DUMMY_WORDS or _is_repeated_alpha(cleaned):
        raise ValueError("Please enter a valid owner name (dummy values are not allowed).")

    return cleaned


def validate_mobile_number(mobile_number: str) -> str:
    """
    Validate mobile number contains only phone characters (no letters),
    matches a valid 10-digit Indian mobile number (or E.164 international),
    and is not a dummy/repeated sequence. Returns normalized number.
    """
    raw = (mobile_number or '').strip()
    if not raw:
        raise ValueError("Please enter a valid mobile number.")

    if not re.fullmatch(r'\+?[\d\s\-()]+', raw):
        raise ValueError("Mobile number must contain digits only (no letters or invalid symbols).")

    has_plus = raw.startswith('+')
    digits = re.sub(r'\D', '', raw)

    if has_plus and not digits.startswith('91'):
        if len(digits) < 10 or len(digits) > 14:
            raise ValueError("Please enter a valid mobile number (10 to 14 digits).")
        if len(set(digits)) == 1 or digits in SEQUENTIAL_DUMMY_NUMBERS:
            raise ValueError("Please enter a real mobile number (dummy numbers are not allowed).")
        return f"+{digits}"

    if digits.startswith('91') and len(digits) == 12:
        digits = digits[2:]
    elif digits.startswith('0') and len(digits) == 11:
        digits = digits[1:]

    if not re.fullmatch(r'[6-9]\d{9}', digits):
        raise ValueError("Please enter a valid 10-digit mobile number starting with 6, 7, 8, or 9.")

    if len(set(digits)) == 1 or digits in SEQUENTIAL_DUMMY_NUMBERS:
        raise ValueError("Please enter a real mobile number (dummy numbers are not allowed).")

    return digits
