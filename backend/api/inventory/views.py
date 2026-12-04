from cryptography.fernet import InvalidToken
from django.conf import settings
from django.db.models import Count, Q
from django.db import IntegrityError, transaction
from django.utils import timezone
from django.http import Http404
from django.shortcuts import get_object_or_404
from rest_framework.permissions import IsAuthenticated, SAFE_METHODS
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response
from rest_framework.views import APIView

from api.permissions import AdministratorAccess, OperatorAccess
from api.models import AcquisitionJob, Customer, InventoryItem, MockProviderControl, Order, Product
from . import services, strategies
from .protection import decrypt
from .serializers import AssignmentSerializer, AssignItemSerializer, CustomerSerializer
from .serializers import PolicySerializer, ProductEditSerializer, ItemSerializer, ImportSerializer
from .serializers import AcquisitionSerializer, DemoActionSerializer, OrderSerializer, PlaceOrderSerializer, ProductSerializer


class InventoryView(APIView):
    def finalize_response(self, request, response, *args, **kwargs):
        response = super().finalize_response(request, response, *args, **kwargs)
        response["Cache-Control"] = "no-store"
        return response


class ProductsView(InventoryView):
    def get_permissions(self):
        return [IsAuthenticated()] if self.request.method in SAFE_METHODS else [AdministratorAccess()]

    def post(self, request):
        return save_product(request)

    def get(self, request):
        products = Product.objects.annotate(
            available_count=Count("items", filter=Q(items__state=InventoryItem.State.AVAILABLE)),
            assigned_count=Count("items", filter=Q(items__state=InventoryItem.State.ASSIGNED)),
            invalidated_count=Count("items", filter=Q(items__state=InventoryItem.State.INVALIDATED)),
        ).order_by("id")
        return Response({"role": request.user.role, "products": ProductSerializer(products, many=True).data})


class InventoryPagination(PageNumberPagination):
    page_size = 20


class OrdersView(InventoryView):
    permission_classes = [OperatorAccess]

    def get(self, request):
        orders = Order.objects.filter(user=request.user, customer__isnull=True).select_related("product", "item").order_by("-created_at", "-id")
        paginator = InventoryPagination()
        page = paginator.paginate_queryset(orders, request)
        return paginator.get_paginated_response(OrderSerializer(page, many=True).data)

    def post(self, request):
        serializer = PlaceOrderSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        order, created = services.place_order(request.user, **serializer.validated_data)
        return Response({"order": OrderSerializer(order).data}, status=201 if created else 200)


class DemoInventoryView(InventoryView):
    permission_classes = [AdministratorAccess]

    def initial(self, request, *args, **kwargs):
        # Hide the entire endpoint outside explicit local development, even anonymously.
        if not settings.LOCAL_DEVELOPMENT:
            raise Http404
        super().initial(request, *args, **kwargs)

    def snapshot(self):
        control = MockProviderControl.objects.get(pk=1)
        products = []
        for product in Product.objects.order_by("id"):
            job = AcquisitionJob.objects.filter(product=product).exclude(state=AcquisitionJob.State.SUCCEEDED).first()
            products.append({
                "id": product.pk, "name": product.name, "target_stock": product.target_stock,
                "available_count": services.available_items(product).count(),
                "pending_count": Order.objects.filter(product=product, status=Order.Status.PENDING).count(),
                "fulfilled_count": Order.objects.filter(product=product, customer__isnull=True, status=Order.Status.FULFILLED).count(),
                "acquisition": AcquisitionSerializer(job).data if job else None,
            })
        return {"paused": control.paused, "fail_next": control.fail_next, "products": products}

    def get(self, request):
        return Response(self.snapshot())

    def post(self, request):
        serializer = DemoActionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        services.update_demo(**serializer.validated_data)
        return Response(self.snapshot())


def save_product(request, product=None):
    data = ProductEditSerializer(product, data=request.data, partial=product is not None)
    data.is_valid(raise_exception=True)
    try:
        with transaction.atomic():
            if product is None:
                saved = data.save(target_stock=0, max_stock=100, provider_product_ref=data.validated_data["code"])
            else:
                saved = data.save()
    except IntegrityError as exc:
        raise services.InventoryError("product_conflict", "This product code is already in use.") from exc
    return Response({"id": saved.pk, **data.data}, status=201 if product is None else 200)


class ProductDetailView(InventoryView):
    permission_classes = [AdministratorAccess]

    @transaction.atomic
    def post(self, request, pk):
        return save_product(request, get_object_or_404(Product.objects.select_for_update(), pk=pk))


class ItemsView(InventoryView):
    def get(self, request, pk):
        product = get_object_or_404(Product, pk=pk)
        paginator = InventoryPagination()
        page = paginator.paginate_queryset(product.items.order_by("-id"), request)
        return paginator.get_paginated_response(ItemSerializer(page, many=True).data)


class ImportView(InventoryView):
    permission_classes = [OperatorAccess]

    def post(self, request, pk):
        product = get_object_or_404(Product, pk=pk)
        data = ImportSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        return Response({"rows": services.import_codes(product, data.validated_data["codes"])})


class InvalidateView(InventoryView):
    permission_classes = [OperatorAccess]

    def post(self, request, pk, item_id):
        return Response(ItemSerializer(services.invalidate_item(pk, item_id)).data)


class OrderLinkView(InventoryView):
    permission_classes = [OperatorAccess]

    def post(self, request, pk):
        order = get_object_or_404(Order.objects.select_related("item"), pk=pk, user=request.user, customer__isnull=True,
                                  status=Order.Status.FULFILLED, item__acquisition__isnull=False)
        return Response({"url": decrypt(order.item.ciphertext)})


class CustomersView(InventoryView):
    permission_classes = [OperatorAccess]

    def get(self, request):
        return Response({"customers": CustomerSerializer(Customer.objects.order_by("-id"), many=True).data})

    def post(self, request):
        data = CustomerSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        data.save()
        return Response(data.data, status=201)


class CustomerDetailView(InventoryView):
    permission_classes = [OperatorAccess]

    @transaction.atomic
    def post(self, request, pk):
        customer = get_object_or_404(Customer.objects.select_for_update(), pk=pk)
        data = CustomerSerializer(customer, data=request.data, partial=True)
        data.is_valid(raise_exception=True)
        data.save()
        return Response(data.data)


class AssignmentsView(InventoryView):
    permission_classes = [OperatorAccess]

    def get(self, request):
        rows = Order.objects.filter(customer__isnull=False).select_related("product", "user").order_by("-fulfilled_at", "-id")
        paginator = InventoryPagination()
        page = paginator.paginate_queryset(rows, request)
        return paginator.get_paginated_response(AssignmentSerializer(page, many=True).data)

    def post(self, request):
        data = AssignItemSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        assignment, created = services.assign_item(request.user, **data.validated_data)
        return Response(AssignmentSerializer(assignment).data, status=201 if created else 200)


class AssignmentCodeView(InventoryView):
    permission_classes = [OperatorAccess]

    def post(self, request, pk):
        assignment = get_object_or_404(Order.objects.select_related("item"), pk=pk, customer__isnull=False)
        try:
            code = decrypt(assignment.item.ciphertext)
        except InvalidToken as exc:
            raise services.InventoryError("code_unavailable", "The assigned code could not be retrieved.", 503) from exc
        return Response({"code": code})


class PolicyView(InventoryView):
    permission_classes = [AdministratorAccess]

    def snapshot(self, product):
        counts = strategies.demand(product, timezone.now())
        return Response({
            "policy": PolicySerializer(product).data,
            "assignments_hour": counts["hour"], "assignments_day": counts["day"],
            "resized_at": product.resized_at,
        })

    def get(self, request, pk):
        return self.snapshot(get_object_or_404(Product, pk=pk))

    @transaction.atomic
    def post(self, request, pk):
        data = PolicySerializer(data=request.data)
        data.is_valid(raise_exception=True)
        product = get_object_or_404(Product.objects.select_for_update(), pk=pk)
        settings = data.validated_data
        # Compare the editable fields under the same lock as worker resizes.
        if settings.pop("expected_policy") != PolicySerializer(product).data:
            raise services.InventoryError("policy_conflict", "The policy changed. Review the current settings before saving.")
        if product.strategy != settings["strategy"] or product.target_stock != settings["target_stock"]:
            product.policy_started_at = timezone.now()
        for field, value in settings.items():
            setattr(product, field, value)
        product.save(update_fields=[*settings, "policy_started_at"])
        return self.snapshot(product)
