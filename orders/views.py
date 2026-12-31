import json
from decimal import Decimal
from django.shortcuts import get_object_or_404, redirect, render
from django.conf import settings
from django.db.models import Count, Prefetch, Q, TextField
from django.db.models.functions import Cast
from django.http import JsonResponse
from django.core.paginator import Paginator
from django.utils import timezone
from dashboard.utils import dashboard_login_required, get_common_context
from orders.models import PurchaseMedicine, UserPurchase, OrderStatusChoices
from registration.models import PharmacyProfile, LabProfile
from appointments.models import LabAppointments
from django.views.decorators.http import require_POST
from services.models import PharmacyBidding
from orders.utils import pharmacy_order_local_time

@dashboard_login_required
def orders(request):
    user = request.user_obj
    context = get_common_context(request, user)
    pharmacy_profile = PharmacyProfile.objects.filter(user=user).first()
    placed_bid_order_ids = []

    if pharmacy_profile:
        placed_bid_order_ids = PharmacyBidding.objects.filter(
            pharmacy=pharmacy_profile
        ).values_list("order_id", flat=True)

    order_scope = Q()
    if pharmacy_profile:
        order_scope = Q(assigned_pharmacy=pharmacy_profile) | Q(
            assigned_pharmacy__isnull=True,
            order_status=OrderStatusChoices.PENDING,
        )

    search_query = request.GET.get("search", "").strip()
    status_filter = request.GET.get("status", "").strip().lower()

    orders_qs = (
        UserPurchase.objects
        .filter(order_scope)
        .exclude(
            id__in=placed_bid_order_ids
        )
        .defer(
            "prescriptions",
            "doctor_name",
            "patient_name",
        )
        .select_related(
            "user",
            "user__userprofile",
            "assigned_pharmacy",
            "address",
            "address__city",
            "address__state",
        )
        .prefetch_related(
            Prefetch(
                "medicines",
                queryset=PurchaseMedicine.objects.all(),
            ),
            "bids",
        )
        .order_by("-created_at")
    )

    if search_query:
        try:
            order_id = int(search_query)
            orders_qs = orders_qs.filter(id=order_id)
        except ValueError:
            orders_qs = orders_qs.none()

    if status_filter:
        orders_qs = orders_qs.filter(order_status=status_filter)
    status_counts = (
        UserPurchase.objects
        .filter(order_scope)
        .values("order_status")
        .annotate(total=Count("id"))
    )

    total_pending = 0
    total_confirmed = 0
    total_cancelled = 0

    for row in status_counts:
        if row["order_status"] == OrderStatusChoices.PENDING:
            total_pending = row["total"]
        elif row["order_status"] == OrderStatusChoices.CONFIRMED:
            total_confirmed = row["total"]
        elif row["order_status"] == OrderStatusChoices.CANCELLED:
            total_cancelled = row["total"]

    total_accepted = total_confirmed

    paginator = Paginator(orders_qs, 5)
    page_number = request.GET.get("page", 1)
    page_obj = paginator.get_page(page_number)
    for order in page_obj.object_list:
        order.local_created_at = pharmacy_order_local_time(order.created_at)
        for medicine in order.medicines.all():
            snapshot = medicine.mongo_snapshot
            medicine.display_image = ""
            if isinstance(snapshot, dict):
                medicine.display_image = snapshot.get("image_url") or snapshot.get("image") or ""

    context.update({
        "orders": page_obj,
        "pharmacy_profile": pharmacy_profile,
        "today": timezone.localdate(),
        "total_pending": total_pending,
        "total_confirmed": total_confirmed,
        "total_accepted": total_accepted,
        "total_cancelled": total_cancelled,
    })

    # Pagination and filters are loaded asynchronously by the pharmacy order
    # list. Return only the list partial for those requests instead of the
    # complete dashboard page.
    if request.headers.get("x-requested-with") == "XMLHttpRequest":
        return render(request, "partials/upcoming-orders.html", context)

    return render(request, "orders.html", context)


@dashboard_login_required
def orders_api(request):
    """Return real pharmacy orders for the Orders dashboard."""
    pharmacy = PharmacyProfile.objects.filter(user=request.user_obj).first()
    if not pharmacy:
        return JsonResponse({"orders": []})

    bid_ids = PharmacyBidding.objects.filter(pharmacy=pharmacy).values_list("order_id", flat=True)
    orders_qs = (
        UserPurchase.objects.filter(
            Q(assigned_pharmacy=pharmacy)
            | Q(assigned_pharmacy__isnull=True, order_status=OrderStatusChoices.PENDING)
        )
        .exclude(id__in=bid_ids)
        .defer("prescriptions", "doctor_name", "patient_name")
        .select_related("user", "user__userprofile", "address", "address__city", "address__state")
        .annotate(
            prescriptions_text=Cast("prescriptions", output_field=TextField()),
            doctor_name_text=Cast("doctor_name", output_field=TextField()),
        )
        .prefetch_related(
            Prefetch(
                "medicines",
                queryset=PurchaseMedicine.objects.defer("mongo_snapshot"),
            )
        )
        .order_by("-created_at")
    )

    orders_data = []
    status_map = {
        OrderStatusChoices.PENDING: ("Pending", "pending"),
        OrderStatusChoices.CONFIRMED: ("Ready", "ready"),
        OrderStatusChoices.SHIPPED: ("Out for Delivery", "out_for_delivery"),
        OrderStatusChoices.DELIVERED: ("Delivered", "completed"),
        OrderStatusChoices.CANCELLED: ("Cancelled", "cancelled"),
    }
    for order in orders_qs:
        address = order.address
        profile = getattr(order.user, "userprofile", None) if order.user_id else None
        customer_name = " ".join(filter(None, [
            address.first_name if address else "", address.last_name if address else ""
        ])) or " ".join(filter(None, [
            profile.first_name if profile else "", profile.last_name if profile else ""
        ])) or (getattr(order.user, "email", "") if order.user_id else "") or "Customer"
        address_parts = [
            address.address if address else "",
            address.city.name if address and address.city else "",
            address.state.name if address and address.state else "",
            address.pincode if address else "",
        ]
        medicines = list(order.medicines.all())
        names = [medicine.product_name or medicine.medicine_id for medicine in medicines]
        requires_rx = any(medicine.requires_prescription for medicine in medicines)
        label, tab = status_map.get(order.order_status, (order.get_order_status_display(), "pending"))
        prescription_status = (
            "Not Required"
            if not requires_rx or order.order_status == OrderStatusChoices.CANCELLED
            else "Pending Review"
            if order.order_status == OrderStatusChoices.PENDING
            else "Verified"
        )
        payment_method = order.payment_method or "N/A"
        payment_status = (order.payment_status or "Pending").replace("_", " ").title()
        if "cod" in payment_method.lower():
            payment_status = "COD"
        amount = order.final_amount if order.final_amount is not None else (order.total_amount or Decimal("0"))
        prescription_data = (
            json.loads(order.prescriptions_text)
            if order.prescriptions_text is not None
            else None
        )
        doctor_name = (
            json.loads(order.doctor_name_text)
            if order.doctor_name_text is not None
            else None
        )
        delivery_type = (order.delivery_type or "").lower()
        fulfilment = "Store Pickup" if "pickup" in delivery_type else "Home Delivery"
        activity = [{
            "title": "Order placed",
            "time": timezone.localtime(order.created_at).strftime("%d %b %Y, %I:%M %p")
            if timezone.is_aware(order.created_at)
            else order.created_at.strftime("%d %b %Y, %I:%M %p"),
            "status": "completed",
        }]
        if order.updated_at and order.updated_at > order.created_at:
            activity.append({
                "title": f"Order {label.lower()}",
                "time": timezone.localtime(order.updated_at).strftime("%d %b %Y, %I:%M %p")
                if timezone.is_aware(order.updated_at)
                else order.updated_at.strftime("%d %b %Y, %I:%M %p"),
                "status": "cancelled" if order.order_status == OrderStatusChoices.CANCELLED else "completed",
            })
        orders_data.append({
            "id": f"ORD-{order.id}",
            "numericId": order.id,
            "orderDate": timezone.localtime(order.created_at).isoformat() if timezone.is_aware(order.created_at) else order.created_at.isoformat(),
            "updatedAt": timezone.localtime(order.updated_at).isoformat() if timezone.is_aware(order.updated_at) else order.updated_at.isoformat(),
            "customer": {
                "name": customer_name,
                "avatar": "".join(part[0] for part in customer_name.split()[:2]).upper() or "C",
                "area": address.city.name if address and address.city else "",
                "age": getattr(profile, "age", "") or "",
                "gender": getattr(profile, "gender", "") or "",
                "phone": (address.phone_number if address else "") or (getattr(order.user, "phone_number", "") if order.user_id else ""),
                "address": ", ".join(part for part in address_parts if part) or "Address not provided",
            },
            "medicinesSummary": ", ".join(names[:2]) or "No medicine details",
            "medicinesCount": len(medicines),
            "prescriptionStatus": prescription_status,
            "prescriptionData": prescription_data,
            "doctorName": doctor_name,
            "rxDetails": ({
                "fileName": "Prescription details available" if prescription_data else "Prescription file not attached",
                "doctor": doctor_name if isinstance(doctor_name, str) else "Doctor details not provided",
                "regNo": "Not provided",
                "date": timezone.localtime(order.created_at).strftime("%d %b %Y") if timezone.is_aware(order.created_at) else order.created_at.strftime("%d %b %Y"),
                "notes": "",
            } if requires_rx else None),
            "fulfilment": fulfilment,
            "dueSlot": timezone.localtime(order.created_at).strftime("%d %b %Y, %I:%M %p") if timezone.is_aware(order.created_at) else order.created_at.strftime("%d %b %Y, %I:%M %p"),
            "amount": float(amount),
            "paymentStatus": payment_status,
            "paymentMethod": payment_method,
            "status": label,
            "tab": tab,
            "needsAttention": requires_rx and order.order_status == OrderStatusChoices.PENDING,
            "attentionType": "prescription" if requires_rx and order.order_status == OrderStatusChoices.PENDING else "",
            "cancellationDetails": {
                "cancelledAt": timezone.localtime(order.updated_at).strftime("%d %b %Y, %I:%M %p") if timezone.is_aware(order.updated_at) else order.updated_at.strftime("%d %b %Y, %I:%M %p"),
                "cancelledBy": "Not recorded",
                "reason": "Cancellation reason was not recorded." if order.order_status == OrderStatusChoices.CANCELLED else "",
                "refundStatus": "Refund status is managed by the payment provider.",
            },
            "items": [{
                "name": medicine.product_name or medicine.medicine_id,
                "qty": medicine.quantity,
                "unitPrice": float(medicine.price or 0),
                "total": float(medicine.total_price or ((medicine.price or 0) * medicine.quantity)),
            } for medicine in medicines],
            "paymentDetails": {"subtotal": float(amount), "total": float(amount), "status": payment_status, "method": payment_method},
            "activity": activity,
        })
    return JsonResponse({"orders": orders_data})


@dashboard_login_required
@require_POST
def update_order_status(request, order_id, status):
    allowed_statuses = {
        "confirm": OrderStatusChoices.CONFIRMED,
        "ship": OrderStatusChoices.SHIPPED,
        "complete": OrderStatusChoices.DELIVERED,
        "cancel": OrderStatusChoices.CANCELLED,
    }

    next_status = allowed_statuses.get(status)
    if not next_status:
        return JsonResponse({"error": "Unsupported order status."}, status=400) if request.headers.get("x-requested-with") == "XMLHttpRequest" else redirect("orders")

    pharmacy_profile = PharmacyProfile.objects.filter(user=request.user_obj).first()
    if not pharmacy_profile:
        return JsonResponse({"error": "Pharmacy account not found."}, status=403) if request.headers.get("x-requested-with") == "XMLHttpRequest" else redirect("orders")
    order_filter = Q(id=order_id) & (
        Q(assigned_pharmacy=pharmacy_profile)
        | Q(assigned_pharmacy__isnull=True, order_status=OrderStatusChoices.PENDING)
    )
    order = get_object_or_404(
        UserPurchase.objects.defer(
            "prescriptions",
            "doctor_name",
            "patient_name",
        ),
        order_filter,
    )

    allowed_transitions = {
        OrderStatusChoices.PENDING: {
            OrderStatusChoices.CONFIRMED,
            OrderStatusChoices.CANCELLED,
        },
        OrderStatusChoices.CONFIRMED: {
            OrderStatusChoices.SHIPPED,
            OrderStatusChoices.DELIVERED,
            OrderStatusChoices.CANCELLED,
        },
        OrderStatusChoices.SHIPPED: {
            OrderStatusChoices.DELIVERED,
            OrderStatusChoices.CANCELLED,
        },
    }
    if next_status not in allowed_transitions.get(order.order_status, set()):
        message = "This order cannot be moved to the requested status."
        return JsonResponse({"error": message}, status=409) if request.headers.get("x-requested-with") == "XMLHttpRequest" else redirect("orders")

    order.order_status = next_status

    update_fields = ["order_status", "updated_at"]

    if (
        next_status in [OrderStatusChoices.CONFIRMED, OrderStatusChoices.CANCELLED]
        and pharmacy_profile
        and not order.assigned_pharmacy_id
    ):
        order.assigned_pharmacy = pharmacy_profile
        update_fields.append("assigned_pharmacy")

    order.save(update_fields=update_fields)

    if request.headers.get("x-requested-with") == "XMLHttpRequest":
        return JsonResponse({"id": order.id, "status": order.order_status, "label": order.get_order_status_display()})
    return redirect("orders")


@dashboard_login_required
def order_invoice(request, order_id):
    """Return invoice data for an order (JSON) to populate the invoice popup."""
    user = request.user_obj
    pharmacy_profile = PharmacyProfile.objects.filter(user=user).first()

    order_filter = Q(id=order_id)
    if pharmacy_profile:
        order_filter &= Q(assigned_pharmacy=pharmacy_profile) | Q(
            assigned_pharmacy__isnull=True,
            order_status=OrderStatusChoices.PENDING,
        )

    order = get_object_or_404(
        UserPurchase.objects.defer(
            "prescriptions",
            "doctor_name",
            "patient_name",
        ).select_related(
            "user",
            "user__userprofile",
            "address",
            "address__city",
            "address__state",
        ).prefetch_related(
            Prefetch(
                "medicines",
                queryset=PurchaseMedicine.objects.defer("mongo_snapshot"),
            )
        ),
        order_filter,
    )

    # Supplier (platform company)
    supplier = {
        "name": getattr(settings, "COMPANY_NAME", "") or "MediConnect Tech Pvt. Ltd.",
        "gstin": getattr(settings, "COMPANY_GSTIN", "") or "N/A",
        "address": getattr(settings, "COMPANY_ADDRESS", "") or "N/A",
        "contact": getattr(settings, "COMPANY_CONTACT", "") or "N/A",
        "email": getattr(settings, "COMPANY_EMAIL", "") or "N/A",
    }

    # Client (customer placing the order)
    profile = getattr(order.user, "userprofile", None)
    address = order.address

    client_name = ""
    if address:
        client_name = f"{address.first_name or ''} {address.last_name or ''}".strip()
    if not client_name and profile:
        client_name = f"{profile.first_name or ''} {profile.last_name or ''}".strip()
    if not client_name:
        client_name = getattr(order.user, "email", None) or "Customer"

    client_address = "N/A"
    if address:
        parts = [
            address.address or "",
            (address.city.name if address.city else ""),
            (address.state.name if address.state else ""),
            str(address.pincode or ""),
        ]
        client_address = ", ".join(p for p in parts if p.strip()) or "N/A"

    client = {
        "name": client_name,
        "gstin": "N/A",
        "address": client_address,
        "contact": (
            (address.phone_number if address and address.phone_number else "")
            or (getattr(order.user, "phone_number", "") or "")
            or "N/A"
        ),
        "email": getattr(order.user, "email", None) or "N/A",
    }

    # Line items (medicines)
    items = []
    med_subtotal = Decimal("0.00")
    for med in order.medicines.all():
        qty = med.quantity or 1
        rate = med.price or Decimal("0.00")
        amount = (rate * qty).quantize(Decimal("0.01"))
        med_subtotal += amount
        items.append({
            "description": med.product_name or med.medicine_id or "Medicine",
            "hsn": "3004",  # HSN chapter 30 - pharmaceutical products
            "quantity": qty,
            "rate": str(rate),
            "amount": str(amount),
            "gst_percent": 0,
        })

    delivery_fee = order.delivery_platform_fee or Decimal("0.00")
    gst_on_med = order.gst_on_medicine or Decimal("0.00")
    gst_on_delivery = order.gst_on_delivery_fee or Decimal("0.00")
    gst_total = gst_on_med + gst_on_delivery
    discount = (order.discount or Decimal("0.00")) + (order.coupon_discount or Decimal("0.00"))

    med_gst_pct = 0
    if med_subtotal > 0:
        med_gst_pct = round(float(gst_on_med) / float(med_subtotal) * 100, 2)
    for item in items:
        item["gst_percent"] = med_gst_pct

    if delivery_fee > 0:
        del_gst_pct = 0
        if gst_on_delivery > 0:
            del_gst_pct = round(float(gst_on_delivery) / float(delivery_fee) * 100, 2)
        items.append({
            "description": "Delivery / Platform Fee",
            "hsn": "9985",  # HSN for transport / delivery services
            "quantity": 1,
            "rate": str(delivery_fee),
            "amount": str(delivery_fee),
            "gst_percent": del_gst_pct,
        })

    subtotal = med_subtotal + delivery_fee

    total = order.final_amount
    if total is None:
        total = order.total_amount
    if total is None:
        total = (subtotal - discount + gst_total).quantize(Decimal("0.01"))

    return JsonResponse({
        "invoice_no": f"INV/ORD/{order.created_at.year}/{order.id:04d}",
        "invoice_date": order.created_at.strftime("%d-%B-%Y"),
        "order_id": order.id,
        "order_status": order.get_order_status_display(),
        "supplier": supplier,
        "client": client,
        "items": items,
        "subtotal": str(subtotal),
        "discount": str(discount),
        "delivery_fee": str(delivery_fee),
        "gst_amount": str(gst_total),
        "gst_percent": med_gst_pct,
        "total": str(total),
        "payment_method": order.payment_method or "N/A",
        "txn_id": "N/A",
    })


@dashboard_login_required
def lab_orders(request):
    user = request.user_obj

    context = get_common_context(request, user)

    lab = LabProfile.objects.filter(user=user).first()

    if not lab:
        return render(request, "lab/orders.html", {
            **context,
            "orders": [],
            "total_orders": 0,
            "scheduled_count": 0,
            "completed_count": 0,
            "cancelled_count": 0,
        })

    orders_qs = (
        LabAppointments.objects
        .filter(accepted_lab=lab)
        .select_related(
            "user",
            "user__userprofile",
            "test_type",
            "test_description",
            "test_package",
            "address",
        )
        .order_by("-created_at")
    )

    search_query = request.GET.get("search", "").strip()
    status_filter = request.GET.get("status", "").strip()

    if search_query.isdigit():
        orders_qs = orders_qs.filter(id=int(search_query))

    # if status_filter:
    #     orders_qs = orders_qs.filter(status__iexact=status_filter)
    if status_filter and status_filter.lower() != "all":
        orders_qs = orders_qs.filter(status__iexact=status_filter)

    total_orders = LabAppointments.objects.filter(
        accepted_lab=lab
    ).count()


    pending_count = LabAppointments.objects.filter(
       accepted_lab=lab,
       status="Pending"
    ).count()

    scheduled_count = LabAppointments.objects.filter(
        accepted_lab=lab,
        status="Accepted"
    ).count()

    completed_count = LabAppointments.objects.filter(
        accepted_lab=lab,
        status="Completed"
    ).count()

    cancelled_count = LabAppointments.objects.filter(
        accepted_lab=lab,
        status="Cancelled"
    ).count()

    paginator = Paginator(orders_qs, 10)
    page_obj = paginator.get_page(request.GET.get("page", 1))

    context.update({
        "orders": page_obj,
        "total_orders": total_orders,
        "pending_count": pending_count,
        "scheduled_count": scheduled_count,
        "completed_count": completed_count,
        "cancelled_count": cancelled_count,
        "search_query": search_query,
        "status_filter": status_filter,
    })

    return render(request, "lab/orders.html", context)
