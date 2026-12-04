from django.urls import path

from . import views


urlpatterns = [
    path("products/", views.ProductsView.as_view()),
    path("products/<int:pk>/", views.ProductDetailView.as_view()),
    path("products/<int:pk>/policy/", views.PolicyView.as_view()),
    path("products/<int:pk>/items/", views.ItemsView.as_view()),
    path("products/<int:pk>/import/", views.ImportView.as_view()),
    path("products/<int:pk>/items/<int:item_id>/invalidate/", views.InvalidateView.as_view()),
    path("orders/<int:pk>/link/", views.OrderLinkView.as_view()),
    path("customers/", views.CustomersView.as_view()),
    path("customers/<int:pk>/", views.CustomerDetailView.as_view()),
    path("assignments/", views.AssignmentsView.as_view()),
    path("assignments/<int:pk>/code/", views.AssignmentCodeView.as_view()),
    path("orders/", views.OrdersView.as_view()),
    path("demo/inventory/", views.DemoInventoryView.as_view()),
]
