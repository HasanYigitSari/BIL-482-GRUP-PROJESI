"""State transitions for items. Callers hold the product lock until commit."""
from rest_framework.exceptions import APIException

from api.models import InventoryItem


class InvalidTransition(APIException):
    status_code = 409
    default_detail = "Only available items can be assigned or invalidated."
    default_code = "invalid_item_state"


class ItemState:
    def assign(self, item):
        raise InvalidTransition()

    def invalidate(self, item):
        raise InvalidTransition()


class Available(ItemState):
    def assign(self, item):
        item.state = InventoryItem.State.ASSIGNED
        item.save(update_fields=["state"])

    def invalidate(self, item):
        item.state = InventoryItem.State.INVALIDATED
        item.save(update_fields=["state"])


class Assigned(ItemState):
    """Terminal state retained for order history."""


class Invalidated(ItemState):
    """Terminal state retained for duplicate detection."""


# State keeps legal transitions in one place so both allocation paths reject terminal items.
STATES = {
    InventoryItem.State.AVAILABLE: Available(),
    InventoryItem.State.ASSIGNED: Assigned(),
    InventoryItem.State.INVALIDATED: Invalidated(),
}
