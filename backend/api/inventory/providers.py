"""Provider boundary. Both simulators are local and repeatable."""
from dataclasses import dataclass
from typing import Protocol
from uuid import UUID
import time
from urllib.parse import urlsplit

from .protection import normalize_code


class TemporaryProviderError(Exception):
    pass


class PermanentProviderError(Exception):
    pass


@dataclass(frozen=True)
class ProviderItem:
    reference: str
    url: str


class Provider(Protocol):
    def acquire(self, product_reference: str, request_id: UUID, *, fail: bool = False) -> ProviderItem: ...


def issue_link(sku, token, *, fail):
    """Link supplier returns a pair and signals failure with exceptions."""
    time.sleep(2)
    if not sku:
        raise ValueError()
    if fail:
        raise TimeoutError()
    return f"mock-{token}", f"https://example.invalid/items/{token}"


def reserve_voucher(payload, *, fail):
    """Voucher supplier accepts a reservation and returns a status envelope."""
    time.sleep(2)
    if not payload["catalog_id"]:
        return {"status": "unknown_product"}
    if fail:
        return {"status": "busy"}
    serial = payload["reservation"]
    return {"status": "issued", "voucher": {"serial": serial, "path": f"/vouchers/{serial}"}}


class LinkAdapter:
    def acquire(self, product_reference, request_id, *, fail=False):
        try:
            reference, link = issue_link(product_reference, str(request_id), fail=fail)
        except TimeoutError as exc:
            raise TemporaryProviderError() from exc
        except (TypeError, ValueError) as exc:
            raise PermanentProviderError() from exc
        return ProviderItem(reference, link)


class VoucherAdapter:
    def acquire(self, product_reference, request_id, *, fail=False):
        response = reserve_voucher({"catalog_id": product_reference, "reservation": request_id.hex}, fail=fail)
        if not isinstance(response, dict):
            raise PermanentProviderError()
        if response.get("status") == "busy":
            raise TemporaryProviderError()
        voucher = response.get("voucher")
        if (response.get("status") != "issued" or not isinstance(voucher, dict)
                or voucher.get("serial") != request_id.hex or voucher.get("path") != f"/vouchers/{request_id.hex}"):
            raise PermanentProviderError()
        return ProviderItem(f"voucher-{voucher['serial']}", f"https://example.invalid{voucher['path']}")


# Adapter translates distinct supplier contracts so both share validation, retry and storage.
PROVIDERS: dict[str, Provider] = {"mock": LinkAdapter(), "voucher": VoucherAdapter()}


def acquire(provider_key, product_reference, request_id, *, fail=False):
    provider = PROVIDERS.get(provider_key)
    if provider is None:
        raise PermanentProviderError()
    result = provider.acquire(product_reference, request_id, fail=fail)
    if not isinstance(result, ProviderItem) or not isinstance(result.reference, str) or not isinstance(result.url, str):
        raise PermanentProviderError()
    try:
        code = normalize_code(result.url)
        parsed = urlsplit(code)
        valid = parsed.scheme == "https" and parsed.hostname and not parsed.username and not parsed.password
    except ValueError:
        valid = False
    if not valid or not result.reference.strip() or len(result.reference) > 200 or len(result.url) > 2000:
        raise PermanentProviderError()
    return ProviderItem(reference=result.reference, url=code)
