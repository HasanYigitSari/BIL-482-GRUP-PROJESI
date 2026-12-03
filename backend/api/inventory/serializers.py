from rest_framework import serializers

from api.models import AcquisitionJob, Customer, InventoryItem, Order, Product
from .services import ERROR_MESSAGES


class ProductSerializer(serializers.ModelSerializer):
    available_count = serializers.IntegerField(read_only=True)
    assigned_count = serializers.IntegerField(read_only=True)

    invalidated_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = Product
        fields = ["id", "code", "name", "available_count", "assigned_count", "invalidated_count"]


class PlaceOrderSerializer(serializers.Serializer):
    product_id = serializers.IntegerField(min_value=1)
    request_id = serializers.UUIDField()


class OrderSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source="product.name", read_only=True)

    class Meta:
        model = Order
        fields = ["id", "product_id", "product_name", "status", "created_at", "fulfilled_at"]


class AcquisitionSerializer(serializers.ModelSerializer):
    message = serializers.SerializerMethodField()

    class Meta:
        model = AcquisitionJob
        fields = ["state", "attempts", "retry_at", "error_code", "message", "updated_at"]

    def get_message(self, job):
        return ERROR_MESSAGES.get(job.error_code, "")


class DemoActionSerializer(serializers.Serializer):
    product_id = serializers.IntegerField(min_value=1)
    action = serializers.ChoiceField(choices=["pause", "resume", "fail_next", "set_target", "retry"])
    target_stock = serializers.IntegerField(min_value=0, max_value=2147483647, required=False)

    def validate(self, attrs):
        if attrs["action"] == "set_target" and "target_stock" not in attrs:
            raise serializers.ValidationError("A target stock value is required.")
        if attrs["action"] != "set_target" and "target_stock" in attrs:
            raise serializers.ValidationError("Target stock is only accepted by set_target.")
        return attrs

class ProductEditSerializer(serializers.ModelSerializer):
    class Meta:
        model = Product
        fields = ["code", "name"]


class ItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = InventoryItem
        fields = ["id", "product_id", "state", "created_at"]


class ImportSerializer(serializers.Serializer):
    # Validate individual codes in the service so one bad row does not reject its neighbors.
    codes = serializers.ListField(allow_empty=False, max_length=100)


class CustomerSerializer(serializers.ModelSerializer):
    class Meta:
        model = Customer
        fields = ["id", "email", "created_at", "updated_at"]
        read_only_fields = ["id", "created_at", "updated_at"]


class AssignItemSerializer(PlaceOrderSerializer):
    customer_id = serializers.IntegerField(min_value=1)


class AssignmentSerializer(serializers.ModelSerializer):
    product_name = serializers.CharField(source="product.name", read_only=True)
    staff_id = serializers.IntegerField(source="user_id", read_only=True)
    staff_username = serializers.CharField(source="user.username", read_only=True)
    assigned_at = serializers.DateTimeField(source="fulfilled_at", read_only=True)

    class Meta:
        model = Order
        fields = ["id", "item_id", "product_id", "product_name", "customer_id", "staff_id", "staff_username", "assigned_at"]
