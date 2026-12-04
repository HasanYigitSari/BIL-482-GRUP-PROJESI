"""Per-product stock targets. Only the worker persists automatic adjustments."""
from datetime import timedelta
from typing import Protocol

from django.db.models import Count, Q
from django.utils import timezone

from api.models import Order, Product


HOUR = timedelta(hours=1)
IDLE = 48 * HOUR


def demand(product, now):
    # (staff, request_id) is unique. A customer order is always fulfilled.
    return Order.objects.filter(
        product=product, customer__isnull=False, fulfilled_at__gt=now - IDLE, fulfilled_at__lte=now,
    ).aggregate(
        hour=Count("pk", filter=Q(fulfilled_at__gt=now - HOUR)),
        day=Count("pk", filter=Q(fulfilled_at__gt=now - 24 * HOUR)),
        two_days=Count("pk"),
    )


class ReplenishmentStrategy(Protocol):
    def target(self, product, available, now) -> int: ...


class FixedTarget:
    def target(self, product, available, now):
        return product.target_stock


class DemandAdaptive:
    def target(self, product, available, now):
        target = product.target_stock
        counts = demand(product, now)
        if counts["hour"] > 10 and available * 5 < target:
            if product.resized_at is None or now - product.resized_at >= HOUR:
                return min(product.max_stock, 2 * target)
        idle_since = max(product.policy_started_at, product.resized_at or product.policy_started_at)
        if counts["two_days"] == 0 and now - idle_since >= IDLE:
            return max(product.min_stock, target // 2)
        return target


# Strategy lets products change stock rules without changing the worker or supplier recovery.
STRATEGIES: dict[str, ReplenishmentStrategy] = {
    Product.Strategy.FIXED: FixedTarget(),
    Product.Strategy.ADAPTIVE: DemandAdaptive(),
}


def evaluate(product, available):
    """Caller holds the product lock. Resizing survives process restarts."""
    now = timezone.now()
    target = STRATEGIES[product.strategy].target(product, available, now)
    if target != product.target_stock:
        product.target_stock = target
        product.resized_at = now
        product.save(update_fields=["target_stock", "resized_at"])
