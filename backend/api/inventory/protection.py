"""Stable key derivation is also used by the PA2 data migration."""
import base64
import hashlib
import hmac

from cryptography.fernet import Fernet
from django.conf import settings


def key(label):
    return hmac.digest(settings.INVENTORY_KEY.encode(), b"inventory-v1/" + label, "sha256")


def normalize_code(value):
    code = value.strip() if isinstance(value, str) else ""
    if not 1 <= len(code) <= 2000 or not code.isprintable() or any(c.isspace() for c in code):
        raise ValueError("Invalid digital code.")
    return code


def protect(code):
    value = code.encode()
    ciphertext = Fernet(base64.urlsafe_b64encode(key(b"encryption"))).encrypt(value)
    fingerprint = hmac.new(key(b"duplicate-index"), value, hashlib.sha256).hexdigest()
    return {"ciphertext": ciphertext, "fingerprint": fingerprint}


def decrypt(ciphertext):
    return Fernet(base64.urlsafe_b64encode(key(b"encryption"))).decrypt(bytes(ciphertext)).decode()
