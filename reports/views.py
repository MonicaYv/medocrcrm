import csv
import io
import re
import zipfile
from xml.sax.saxutils import escape as xml_escape
from datetime import date, datetime, timedelta
from decimal import Decimal
from collections import Counter, defaultdict

from django.http import HttpResponse, JsonResponse
from django.db import models
from django.db.models import Sum, Avg, Count, Q
from django.db.models.functions import TruncHour
from datetime import datetime, timedelta

import random
from django.conf import settings
from pymongo.errors import PyMongoError
import subscription.models as subscription_models

from django.db.models import (
    Avg,
    Count,
    DecimalField,
    ExpressionWrapper,
    F,
    Min,
    Prefetch,
    Q,
    Subquery,
    Sum,
    Value,
)
from django.db.models.functions import Coalesce, Concat, ExtractHour, ExtractWeekDay, TruncDate, TruncHour
from django.core.exceptions import ObjectDoesNotExist
from django.http import JsonResponse
from django.shortcuts import render
from django.utils import timezone
from django.views.decorators.http import require_GET

from appointments.models import (
    DoctorAppointment,
    HealthIssue,
    HospitalAppointments,
    LabAppointments,
    HospitalAppointmentStatus,
)
from appointments.utils import parse_filter_date, visit_type_filter_aliases
from dashboard.utils import (
    dashboard_login_required,
    get_common_context,
)
from orders.models import OrderStatusChoices, PurchaseMedicine, UserPurchase
from registration.models import (
    DoctorProfile,
    DoctorSpeciality,
    LabProfile,
    PharmacyProfile,
    UserProfile,
)
from services.models import (
    DoctorBidStatus,
    DoctorBidding,
    HospitalBidStatus,
    HospitalBidding,
    PharmacyBidding,
    PharmacyBidStatus,
    PharmacyMedicine,
)
from reports.revenue import (
    hospital_cancelled_revenue_appointments,
    hospital_revenue_appointments,
)

from django.shortcuts import render
from dashboard.utils import (
    dashboard_login_required,
    get_common_context
)

from django.http import JsonResponse

from django.db.models import Sum, Avg, Count

from appointments.models import (
    LabAppointments,
    HospitalAppointments,
    AppointmentStatus
)
import random
from django.db.models.functions import TruncHour
from appointments.models import AppointmentStatus
from datetime import datetime, timedelta
from appointments.models import LabAppointments
from django.utils import timezone
from datetime import timedelta

# =========================================
# REPORT PAGE
# =========================================


STATE_HEATMAP_IDS = {
    "andaman and nicobar islands": "IN-AN",
    "andhra pradesh": "IN-AP",
    "arunachal pradesh": "IN-AR",
    "assam": "IN-AS",
    "bihar": "IN-BR",
    "chandigarh": "IN-CH",
    "chhattisgarh": "IN-CT",
    "dadra and nagar haveli": "IN-DN",
    "daman and diu": "IN-DD",
    "delhi": "IN-DL",
    "goa": "IN-GA",
    "gujarat": "IN-GJ",
    "haryana": "IN-HR",
    "himachal pradesh": "IN-HP",
    "jammu and kashmir": "IN-JK",
    "jharkhand": "IN-JH",
    "karnataka": "IN-KA",
    "kerala": "IN-KL",
    "lakshadweep": "IN-LK",
    "madhya pradesh": "IN-MP",
    "maharashtra": "IN-MH",
    "manipur": "IN-MN",
    "meghalaya": "IN-ML",
    "mizoram": "IN-MZ",
    "nagaland": "IN-NL",
    "odisha": "IN-OR",
    "orissa": "IN-OR",
    "punjab": "IN-PB",
    "rajasthan": "IN-RJ",
    "sikkim": "IN-SK",
    "tamil nadu": "IN-TN",
    "telangana": "IN-TG",
    "tripura": "IN-TR",
    "uttar pradesh": "IN-UP",
    "uttarakhand": "IN-UT",
    "west bengal": "IN-WB",
}


def _money(value):
    value = value or Decimal("0")
    return f"{value:,.0f}"


def _number(value):
    return f"{value or 0:,}"


def _percent(part, total):
    if not total:
        return 0
    return round((part / total) * 100)


def _parse_report_range(request):
    today = timezone.localdate()
    period = (request.GET.get("period") or "month").strip().lower()

    if period == "today":
        return today, today
    elif period == "week":
        return today - timedelta(days=6), today
    elif period == "custom":
        start_str = request.GET.get("start", "").strip()
        end_str = request.GET.get("end", "").strip()
        try:
            parsed_start = date.fromisoformat(start_str)
            parsed_end = date.fromisoformat(end_str)
        except (TypeError, ValueError):
            raise ValueError("Choose valid start and end dates.")
        if parsed_start > parsed_end:
            raise ValueError("Start date must be on or before end date.")
        return parsed_start, parsed_end
    elif period == "month":
        return today - timedelta(days=29), today

    raise ValueError("Invalid report date filter.")


def _pharmacy_reports_context(request, user):
    pharmacy = PharmacyProfile.objects.select_related("city", "state", "user").filter(user=user).first()
    try:
        start_date, end_date = _parse_report_range(request)
    except ValueError:
        end_date = timezone.localdate()
        start_date = end_date - timedelta(days=29)
    period_days = max(1, (end_date - start_date).days + 1)
    previous_end = start_date - timedelta(days=1)
    previous_start = previous_end - timedelta(days=period_days - 1)
    search = request.GET.get("q", "").strip()
    trend_period = (request.GET.get("trend") or "monthly").strip().lower()
    if trend_period not in {"daily", "weekly", "monthly"}:
        trend_period = "monthly"

    active_subscription = subscription_models.SubscriptionHistory.objects.select_related("plan").filter(
        user=user, status="active", expiry_date__gte=timezone.now()
    ).order_by("-activation_date").first()
    context = {
        "pharmacy_profile": pharmacy,
        "report_range_label": f"{start_date:%b %d, %Y} - {end_date:%b %d, %Y}",
        "active_subscription": active_subscription,
        "pharmacy_report_data": {},
    }
    if not pharmacy:
        return context

    date_filter = {"created_at__date__range": (start_date, end_date)}
    previous_date_filter = {"created_at__date__range": (previous_start, previous_end)}
    order_statuses = [choice[0] for choice in OrderStatusChoices.choices]

    def order_rows_for(start, end):
        return UserPurchase.objects.filter(
            assigned_pharmacy=pharmacy, created_at__date__range=(start, end)
        ).defer("prescriptions", "doctor_name", "patient_name").select_related(
            "user__userprofile"
        ).prefetch_related(
            models.Prefetch("medicines", queryset=PurchaseMedicine.objects.defer("mongo_snapshot"))
        ).order_by("-created_at", "-id")

    assigned_orders = order_rows_for(start_date, end_date)
    previous_orders = order_rows_for(previous_start, previous_end)
    reportable_orders = assigned_orders.exclude(order_status=OrderStatusChoices.CANCELLED)
    previous_reportable_orders = previous_orders.exclude(order_status=OrderStatusChoices.CANCELLED)
    bids = (
        PharmacyBidding.objects.filter(pharmacy=pharmacy, **date_filter)
        .select_related("order")
        .defer("order__prescriptions", "order__doctor_name", "order__patient_name")
        .prefetch_related(
            models.Prefetch(
                "order__medicines",
                queryset=PurchaseMedicine.objects.defer("mongo_snapshot"),
            )
        )
    )
    previous_bids = PharmacyBidding.objects.filter(pharmacy=pharmacy, **previous_date_filter)
    amount_expr = Coalesce("final_amount", "total_amount", Value(Decimal("0")), output_field=DecimalField(max_digits=12, decimal_places=2))

    def total_amount(queryset):
        return queryset.aggregate(total=Sum(amount_expr))["total"] or Decimal("0")

    revenue = total_amount(reportable_orders)
    prior_revenue = total_amount(previous_reportable_orders)
    cancelled_revenue = total_amount(assigned_orders.filter(order_status=OrderStatusChoices.CANCELLED))
    previous_cancelled_revenue = total_amount(previous_orders.filter(order_status=OrderStatusChoices.CANCELLED))
    completed_count = assigned_orders.filter(order_status=OrderStatusChoices.DELIVERED).count()
    previous_completed_count = previous_orders.filter(order_status=OrderStatusChoices.DELIVERED).count()
    pending_count = assigned_orders.filter(order_status__in=[OrderStatusChoices.PENDING, OrderStatusChoices.CONFIRMED]).count()
    previous_pending_count = previous_orders.filter(order_status__in=[OrderStatusChoices.PENDING, OrderStatusChoices.CONFIRMED]).count()
    cancelled_count = assigned_orders.filter(order_status=OrderStatusChoices.CANCELLED).count()
    previous_cancelled_count = previous_orders.filter(order_status=OrderStatusChoices.CANCELLED).count()
    avg_revenue = revenue / reportable_orders.count() if reportable_orders.exists() else Decimal("0")
    previous_avg_revenue = prior_revenue / previous_reportable_orders.count() if previous_reportable_orders.exists() else Decimal("0")

    won_bids = bids.filter(bid_status=PharmacyBidStatus.ACCEPTED).count()
    lost_bids = bids.filter(bid_status__in=[PharmacyBidStatus.REJECTED, PharmacyBidStatus.CANCELLED]).count()
    pending_bids = bids.filter(bid_status=PharmacyBidStatus.PENDING).count()
    previous_pending_bids = previous_bids.filter(bid_status=PharmacyBidStatus.PENDING).count()
    previous_won = previous_bids.filter(bid_status=PharmacyBidStatus.ACCEPTED).count()
    previous_lost = previous_bids.filter(bid_status__in=[PharmacyBidStatus.REJECTED, PharmacyBidStatus.CANCELLED]).count()
    avg_bid = bids.aggregate(avg=Avg("total_amount"))["avg"] or Decimal("0")

    def change(current, previous):
        if previous:
            return round((float(current) - float(previous)) * 100 / float(previous), 1)
        return 100.0 if current else 0.0

    medicines = PurchaseMedicine.objects.filter(purchase__in=reportable_orders)
    if search:
        medicines = medicines.filter(Q(product_name__icontains=search) | Q(medicine_id__icontains=search) | Q(type__icontains=search))
    line_total = ExpressionWrapper(F("quantity") * F("price"), output_field=DecimalField(max_digits=12, decimal_places=2))
    raw_products = list(medicines.values("product_name", "medicine_id", "type").annotate(
        units=Coalesce(Sum("quantity"), Value(0)),
        orders=Count("purchase_id", distinct=True),
        completed_orders=Count("purchase_id", distinct=True, filter=Q(purchase__order_status=OrderStatusChoices.DELIVERED)),
        revenue=Coalesce(Sum(line_total), Value(Decimal("0"))),
    ).order_by("-units", "-revenue"))
    previous_product_rows = PurchaseMedicine.objects.filter(purchase__in=previous_reportable_orders).values("product_name", "medicine_id").annotate(units=Coalesce(Sum("quantity"), Value(0)))
    previous_product_units = {(row["product_name"] or row["medicine_id"] or "Unknown medicine").casefold(): int(row["units"] or 0) for row in previous_product_rows}
    product_trend_rows = medicines.values("product_name", "medicine_id", "purchase__created_at__date").annotate(units=Coalesce(Sum("quantity"), Value(0)))
    product_trends = defaultdict(dict)
    for row in product_trend_rows:
        product_name = (row["product_name"] or row["medicine_id"] or "Unknown medicine").casefold()
        product_trends[product_name][row["purchase__created_at__date"]] = int(row["units"] or 0)
    product_activity = defaultdict(list)
    for row in medicines.select_related("purchase").values(
        "product_name", "medicine_id", "quantity", "purchase_id",
        "purchase__created_at", "purchase__order_status",
    ).order_by("-purchase__created_at"):
        product_name = (row["product_name"] or row["medicine_id"] or "Unknown medicine").casefold()
        if len(product_activity[product_name]) >= 5:
            continue
        stamp = row["purchase__created_at"]
        product_activity[product_name].append({
            "reference": f"ORD-{row['purchase_id']}",
            "date": timezone.localtime(stamp).isoformat() if timezone.is_aware(stamp) else stamp.isoformat(),
            "status": dict(OrderStatusChoices.choices).get(row["purchase__order_status"], row["purchase__order_status"]),
            "quantity": int(row["quantity"] or 0),
        })
    inventory_by_name = {}
    stock_rows = PharmacyMedicine.objects.filter(pharmacy=pharmacy, is_active=True).values("name", "quantity")
    for stock in stock_rows:
        try:
            quantity_match = re.search(r"-?\d+", str(stock["quantity"] or ""))
            inventory_by_name[str(stock["name"]).strip().casefold()] = int(quantity_match.group()) if quantity_match else 0
        except (TypeError, ValueError):
            continue
    top_products = []
    for item in raw_products:
        name = item.get("product_name") or item.get("medicine_id") or "Unknown medicine"
        top_products.append({
            "name": name, "units": int(item["units"] or 0), "orders": int(item["orders"] or 0),
            "category": (item.get("type") or "Medicine").replace("_", " ").title(),
            "completed_orders": int(item["completed_orders"] or 0),
            "revenue_value": float(item["revenue"] or 0), "revenue": _money(item["revenue"]),
            "stock": inventory_by_name.get(str(name).strip().casefold(), 0),
            "activity": product_activity.get(str(name).casefold(), []),
            "unit_change": change(item["units"], previous_product_units.get(str(name).strip().casefold(), 0)),
            "trend": {"labels": [(start_date + timedelta(days=index)).strftime("%d %b") for index in range(period_days)], "values": [product_trends.get(str(name).strip().casefold(), {}).get(start_date + timedelta(days=index), 0) for index in range(period_days)]},
        })

    def bucket_data(start, end, rows, value_getter, trend):
        if trend == "monthly":
            count = (end.year - start.year) * 12 + end.month - start.month + 1
            labels = []
            for index in range(count):
                month = start.month - 1 + index
                year = start.year + month // 12
                month = month % 12 + 1
                labels.append(date(year, month, 1).strftime("%b %Y"))
            get_index = lambda day: (day.year - start.year) * 12 + day.month - start.month
        elif trend == "weekly":
            count = ( (end - start).days // 7) + 1
            labels = [f"Week {index + 1}" for index in range(count)]
            get_index = lambda day: (day - start).days // 7
        else:
            count = (end - start).days + 1
            labels = [(start + timedelta(days=index)).strftime("%d %b") for index in range(count)]
            get_index = lambda day: (day - start).days
        values = [0] * count
        for row in rows:
            stamp = row.created_at
            day = timezone.localtime(stamp).date() if timezone.is_aware(stamp) else stamp.date()
            index = get_index(day)
            if 0 <= index < count:
                values[index] += value_getter(row)
        return labels, values

    current_order_objects = list(assigned_orders)
    prior_order_objects = list(previous_orders)
    current_bid_objects = list(bids)
    prior_bid_objects = list(previous_bids)
    revenue_labels, revenue_series = bucket_data(start_date, end_date, current_order_objects, lambda row: float(row.final_amount or row.total_amount or 0) if row.order_status != OrderStatusChoices.CANCELLED else 0, trend_period)
    _, previous_revenue_series = bucket_data(previous_start, previous_end, prior_order_objects, lambda row: float(row.final_amount or row.total_amount or 0) if row.order_status != OrderStatusChoices.CANCELLED else 0, trend_period)
    order_labels, order_series = bucket_data(start_date, end_date, current_order_objects, lambda row: 1, trend_period)
    _, completed_series = bucket_data(start_date, end_date, [row for row in current_order_objects if row.order_status == OrderStatusChoices.DELIVERED], lambda row: 1, trend_period)
    bid_labels, bid_series = bucket_data(start_date, end_date, current_bid_objects, lambda row: 1, trend_period)
    _, previous_bid_series = bucket_data(previous_start, previous_end, prior_bid_objects, lambda row: 1, trend_period)
    _, bid_won_series = bucket_data(start_date, end_date, [row for row in current_bid_objects if row.bid_status == PharmacyBidStatus.ACCEPTED], lambda row: 1, trend_period)
    _, bid_lost_series = bucket_data(start_date, end_date, [row for row in current_bid_objects if row.bid_status in {PharmacyBidStatus.REJECTED, PharmacyBidStatus.CANCELLED}], lambda row: 1, trend_period)
    bid_conversion_series = [round(won * 100 / total, 1) if total else 0 for won, total in zip(bid_won_series, bid_series)]
    previous_bid_conversion_series = [
        round(won * 100 / total, 1) if total else 0
        for won, total in zip(
            bucket_data(previous_start, previous_end, [row for row in prior_bid_objects if row.bid_status == PharmacyBidStatus.ACCEPTED], lambda row: 1, trend_period)[1],
            previous_bid_series,
        )
    ]
    turnaround_hours = []
    for bid in current_bid_objects:
        if bid.bid_status != PharmacyBidStatus.ACCEPTED or not bid.created_at or not bid.updated_at:
            continue
        turnaround_hours.append(max(0, (bid.updated_at - bid.created_at).total_seconds() / 3600))
    previous_turnaround_hours = []
    for bid in prior_bid_objects:
        if bid.bid_status != PharmacyBidStatus.ACCEPTED or not bid.created_at or not bid.updated_at:
            continue
        previous_turnaround_hours.append(max(0, (bid.updated_at - bid.created_at).total_seconds() / 3600))

    payment_totals = defaultdict(lambda: {"amount": Decimal("0"), "orders": 0})
    for order in reportable_orders:
        if (order.payment_status or "").strip().casefold() not in {"paid", "success", "successful", "completed", "captured"}:
            continue
        method = (order.payment_method or "").strip()
        if not method:
            continue
        label = " ".join(part.capitalize() for part in method.replace("_", " ").replace("-", " ").split())
        payment_totals[label]["amount"] += order.final_amount or order.total_amount or Decimal("0")
        payment_totals[label]["orders"] += 1
    payment_total = sum((row["amount"] for row in payment_totals.values()), Decimal("0"))
    payment_methods = [{"name": name, "amount": float(row["amount"]), "orders": row["orders"], "percent": _percent(row["amount"], payment_total)} for name, row in sorted(payment_totals.items())]

    status_rows = [{"name": label, "count": assigned_orders.filter(order_status=value).count()} for value, label in OrderStatusChoices.choices]
    category_totals = defaultdict(int)
    for item in PurchaseMedicine.objects.filter(purchase__in=assigned_orders).values("type").annotate(count=Count("purchase_id", distinct=True)):
        category_totals[(item["type"] or "Other").replace("_", " ").title()] += int(item["count"] or 0)
    order_categories = [{"name": name, "count": count} for name, count in sorted(category_totals.items(), key=lambda item: (-item[1], item[0]))]
    delivery_totals = defaultdict(int)
    for item in assigned_orders.values("delivery_type").annotate(count=Count("id")):
        delivery_totals[(item["delivery_type"] or "Not specified").replace("_", " ").title()] += item["count"]
    order_channels = [{"name": name, "count": count} for name, count in sorted(delivery_totals.items())]

    bid_status_rows = [{"name": label, "count": bids.filter(bid_status=value).count()} for value, label in PharmacyBidStatus.choices]
    bid_categories = defaultdict(set)
    for bid in current_bid_objects:
        for medicine in bid.order.medicines.all():
            bid_categories[(medicine.type or "Other").replace("_", " ").title()].add(bid.id)
    bid_category_rows = [{"name": name, "count": len(bid_ids)} for name, bid_ids in sorted(bid_categories.items(), key=lambda item: (-len(item[1]), item[0]))]

    recent_orders = []
    for order in current_order_objects[:10]:
        profile = getattr(order.user, "userprofile", None) if order.user_id else None
        customer = " ".join(filter(None, [getattr(profile, "first_name", ""), getattr(profile, "last_name", "")])) or (order.user.email if order.user_id else "Customer")
        products = list(order.medicines.all())
        recent_orders.append({
            "id": order.id, "reference": f"ORD-{order.id}", "customer": customer,
            "products": ", ".join(item.product_name or item.medicine_id for item in products) or "No product details",
            "amount": float(order.final_amount or order.total_amount or 0), "status": order.get_order_status_display(),
            "created_at": timezone.localtime(order.created_at).isoformat() if timezone.is_aware(order.created_at) else order.created_at.isoformat(),
        })

    stock_alerts = [{"name": name, "quantity": quantity} for name, quantity in inventory_by_name.items() if quantity <= 20]
    stock_alerts.sort(key=lambda item: (item["quantity"], item["name"]))
    heatmap_data = []
    for row in reportable_orders.exclude(address__state__isnull=True).values("address__state__name").annotate(value=Count("id")):
        state_id = STATE_HEATMAP_IDS.get((row["address__state__name"] or "").strip().lower())
        if state_id:
            heatmap_data.append({"id": state_id, "value": row["value"]})

    revenue_growth = change(revenue, prior_revenue)
    win_loss_chart = {"labels": bid_labels, "won": bid_won_series, "lost": bid_lost_series}
    report_data = {
        "topProducts": {"labels": [item["name"] for item in top_products[:5]] or ["No sales yet"], "units": [item["units"] for item in top_products[:5]] or [0], "revenue": [item["revenue_value"] for item in top_products[:5]] or [0]},
        "revenueTrend": {"labels": revenue_labels, "current": revenue_series, "previous": previous_revenue_series},
        "paymentMethods": payment_methods,
        "orders": {"trend": {"labels": order_labels, "total": order_series, "completed": completed_series}, "categories": order_categories, "channels": order_channels, "statuses": status_rows},
        "bids": {"trend": {"labels": bid_labels, "current": bid_series, "previous": previous_bid_series}, "conversion": {"labels": bid_labels, "current": bid_conversion_series, "previous": previous_bid_conversion_series}, "turnaround": {"current_average_hours": round(sum(turnaround_hours) / len(turnaround_hours), 1) if turnaround_hours else None, "previous_average_hours": round(sum(previous_turnaround_hours) / len(previous_turnaround_hours), 1) if previous_turnaround_hours else None}, "statuses": bid_status_rows, "categories": bid_category_rows, "won": won_bids, "lost": lost_bids, "pending": pending_bids},
        "winLoss": win_loss_chart,
        "heatmap": heatmap_data,
        "ratings": [],
        "trendPeriod": trend_period,
        "profile": {"name": pharmacy.company_name or "Pharmacy", "location": ", ".join(filter(None, [getattr(pharmacy.city, "name", ""), getattr(pharmacy.state, "name", "")]))},
        "recentOrders": recent_orders,
        "stockSummary": {"low": sum(1 for item in stock_alerts if item["quantity"] > 0), "out": sum(1 for item in stock_alerts if item["quantity"] == 0), "expiring": None},
        "recentActivity": [{"label": f"Order {item['reference']} · {item['status']}", "date": item["created_at"], "amount": item["amount"]} for item in recent_orders[:5]],
    }
    stats = {
        "total_revenue": float(revenue), "previous_revenue": float(prior_revenue),
        "average_revenue": float(avg_revenue), "revenue_growth": revenue_growth,
        "cancelled_revenue": float(cancelled_revenue), "total_orders": assigned_orders.count(),
        "completed_orders": completed_count, "pending_orders": pending_count, "cancelled_orders": cancelled_count,
        "orders_change": change(assigned_orders.count(), previous_orders.count()),
        "completed_change": change(completed_count, previous_completed_count),
        "pending_change": change(pending_count, previous_pending_count),
        "cancelled_change": change(cancelled_count, previous_cancelled_count),
        "cancelled_revenue_change": change(cancelled_revenue, previous_cancelled_revenue),
        "total_bids": bids.count(), "won_bids": won_bids, "lost_bids": lost_bids,
        "pending_bids": pending_bids, "avg_bid": float(avg_bid),
        "accepted_bids": bids.filter(bid_status=PharmacyBidStatus.ACCEPTED).count(),
        "rejected_bids": bids.filter(bid_status=PharmacyBidStatus.REJECTED).count(),
        "bid_status_counts": {value: bids.filter(bid_status=value).count() for value, _ in PharmacyBidStatus.choices},
        "bid_change": change(bids.count(), previous_bids.count()),
        "pending_bid_change": change(pending_bids, previous_pending_bids),
        "rejected_bid_change": change(bids.filter(bid_status=PharmacyBidStatus.REJECTED).count(), previous_bids.filter(bid_status=PharmacyBidStatus.REJECTED).count()),
        "average_revenue_change": change(avg_revenue, previous_avg_revenue),
        "won_change": change(won_bids, previous_won), "lost_change": change(lost_bids, previous_lost),
    }
    context.update({
        "report_search": search,
        "total_revenue": _money(revenue), "total_orders": _number(assigned_orders.count()),
        "total_bids": _number(bids.count()), "won_bids": _number(won_bids),
        "lost_bids": _number(lost_bids), "avg_bid": _money(avg_bid),
        "top_products": top_products, "stock_alerts": stock_alerts,
        "pharmacy_report_data": report_data, "pharmacy_report_stats": stats,
    })
    return context


@dashboard_login_required
def pharmacy_report_data(request):
    user = request.user_obj
    if user.user_type != "pharmacy":
        return JsonResponse({"error": "Invalid user type"}, status=403)

    try:
        _parse_report_range(request)
    except ValueError as error:
        return JsonResponse({"error": str(error)}, status=400)

    context = _pharmacy_reports_context(request, user)
    report_data = context.get("pharmacy_report_data", {})

    return JsonResponse({
        "range_label": context.get("report_range_label", ""),
        "stats": {
            **context.get("pharmacy_report_stats", {}),
        },
        "charts": report_data,
        "top_products": context.get("top_products", []),
        "stock_alerts": context.get("stock_alerts", []),
        "win_loss_rows": context.get("win_loss_rows", []),
    })

# @dashboard_login_required
# def reports(request):

#     user = request.user_obj

#     context = get_common_context(
#         request,
#         user
#     )

#     # =========================================
#     # HOSPITAL DYNAMIC COUNTS
#     # =========================================
#     user = request.user_obj
#     hospital_appointments = HospitalAppointments.objects.none()
#     if hasattr(user, "hospital_profile"):
#         current_hospital = user.hospital_profile
#         hospital_appointments = (
#              HospitalAppointments.objects.all()
#         .filter(
#            accepted_hospital=current_hospital
#         )
#         .select_related(
#         "category",
#         "service_type",
#         "address"
#        )

        
#     )
    

#     total_leads = (
#         hospital_appointments.count()
#     )

#     context["leads_generated"] = (
#         total_leads
#     )

#     context["qualified_leads"] = (
#         total_leads
#     )

#     context["opportunities_created"] = (
#         total_leads
#     )

#     context["proposals_sent"] = (
#         total_leads
#     )

#     context["deals_closed"] = (
#         total_leads
#     )

#     # =========================================
#     # DYNAMIC CONVERSION %
#     # =========================================

#     total = total_leads or 1

#     context["qualified_conversion"] = (
#         f"{round((context['qualified_leads']/total)*100)}%"
#     )

#     context["opportunity_conversion"] = (
#         f"{round((context['opportunities_created']/total)*100)}%"
#     )

#     context["proposal_conversion"] = (
#         f"{round((context['proposals_sent']/total)*100)}%"
#     )

#     context["deals_conversion"] = (
#         f"{round((context['deals_closed']/total)*100)}%"
#     )

#     # =========================================
#     # USER TYPE PAGE
#     # =========================================

#     if user.user_type == 'pharmacy':
#         context.update(_pharmacy_reports_context(request, user))

#         return render(
#             request,
#             'pharmacy_reports.html',
#             context
#         )

#     elif user.user_type == 'lab':

#         return render(
#             request,
#             'lab_reports.html',
#             context
#         )

#     elif user.user_type == 'doctor':

#         return render(
#             request,
#             'doctor_reports.html',
#             context
#         )

#     elif user.user_type == 'hospital':

#         return render(
#             request,
#             'hospital_reports.html',
#             context
#         )

#     else:

#         return render(
#             request,
#             'reports.html',
#             context
#         )

# @dashboard_login_required
# def reports(request):
#     user = request.user_obj
#     context = get_common_context(request, user)

#     # Check if the user is a hospital user
#     if user.user_type == 'hospital':
#         context["report_user_id"] = user.id
#         try:
#             current_hospital = user.hospital_profile
#         except AttributeError:
#             current_hospital = None

#         if current_hospital:
#             context["hospital_name"] = current_hospital.hospital_name or "Hospital"
#             # 1. Base Queryset Isolation (Using verified assignment/bid fields)
#             hospital_appointments = HospitalAppointments.objects.filter(
#                 Q(accepted_hospital_id=current_hospital.id) | 
#                 Q(bids__hospital_id=current_hospital.id)
#             ).distinct().select_related("category", "service_type")
#             report_filter = request.GET.get("filter", "week").strip().lower()
#             today = timezone.localdate()
#             if report_filter == "today":
#                 report_start = report_end = today
#             elif report_filter == "week":
#                 report_start, report_end = today - timedelta(days=6), today
#             elif report_filter == "30days":
#                 report_start, report_end = today - timedelta(days=29), today
#             elif report_filter == "month":
#                 report_start, report_end = today.replace(day=1), today
#             elif report_filter == "custom":
#                 try:
#                     report_start = date.fromisoformat(request.GET.get("start_date", ""))
#                     report_end = date.fromisoformat(request.GET.get("end_date", ""))
#                 except ValueError:
#                     report_start = report_end = None
#                 if report_start and report_end and report_start > report_end:
#                     report_start, report_end = report_end, report_start
#             else:
#                 report_start = report_end = None
#             report_appointments = hospital_appointments
#             if report_start and report_end:
#                 report_appointments = report_appointments.filter(
#                     created_at__date__range=(report_start, report_end)
#                 )
#             elif report_filter == "custom":
#                 report_appointments = report_appointments.none()
#             won_appointments = report_appointments.filter(
#                 accepted_hospital=current_hospital,
#                 status__in=[HospitalAppointmentStatus.ACCEPTED, HospitalAppointmentStatus.COMPLETED],
#             )

#             # 2. Basic Overview Cards Context Metrics
#             total_revenue = won_appointments.aggregate(total=Sum("accepted_total_amount"))["total"] or 0
#             if total_revenue >= 10000000:
#                 context["total_revenue"] = f"₹{round(total_revenue / 10000000, 2)} Cr"
#             elif total_revenue >= 100000:
#                 context["total_revenue"] = f"₹{round(total_revenue / 100000, 2)} L"
#             else:
#                 context["total_revenue"] = f"₹{round(total_revenue, 2)}"

#             highest_dept = won_appointments.values("category__name").annotate(total=Sum("accepted_total_amount")).exclude(total__isnull=True).order_by("-total").first()
#             context["highest_revenue"] = f"{highest_dept['category__name']}" if highest_dept else "None"

#             current_count = report_appointments.count()
#             context["total_bookings"] = current_count
#             context["completed_bookings"] = report_appointments.filter(
#                 status=HospitalAppointmentStatus.COMPLETED
#             ).count()
#             context["upcoming_bookings"] = report_appointments.filter(
#                 status=HospitalAppointmentStatus.ACCEPTED
#             ).count()
#             context["cancelled_bookings"] = report_appointments.filter(
#                 status__in=[HospitalAppointmentStatus.CANCELLED, HospitalAppointmentStatus.NO_SHOW]
#             ).count()
#             if report_start and report_end:
#                 range_days = max((report_end - report_start).days + 1, 1)
#                 previous_start = report_start - timedelta(days=range_days)
#                 previous_end = report_start - timedelta(days=1)
#                 previous_count = hospital_appointments.filter(created_at__date__range=(previous_start, previous_end)).count()
#                 growth_value = ((current_count - previous_count) / previous_count * 100) if previous_count else (100 if current_count else 0)
#                 context["growth"] = f"{growth_value:+.1f}%" if previous_count else ("100.0%" if current_count else "0.0%")
#             else:
#                 context["growth"] = "—"
#             context["avg_revenue"] = f"₹{round(won_appointments.aggregate(avg=Avg('accepted_total_amount'))['avg'] or 0, 2)}"

#             # ==========================================================
#             # 3. PIPELINE PATIENT FUNNEL COUNTS AND CONVERSIONS
#             # ==========================================================
#             context["leads_generated"] = report_appointments.count()
#             context["qualified_leads"] = won_appointments.count()
#             context["opportunities_created"] = report_appointments.filter(accepted_bid__isnull=False).count()
#             context["proposals_sent"] = won_appointments.filter(accepted_total_amount__isnull=False).count()
#             context["deals_closed"] = won_appointments.filter(status=HospitalAppointmentStatus.COMPLETED).count()

#             # Dynamic Conversion Percentages
#             total = context["leads_generated"] or 1
#             context["qualified_conversion"] = f"{round((context['qualified_leads'] / total) * 100)}%"
#             context["opportunity_conversion"] = f"{round((context['opportunities_created'] / total) * 100)}%"
#             context["proposal_conversion"] = f"{round((context['proposals_sent'] / total) * 100)}%"
#             context["deals_conversion"] = f"{round((context['deals_closed'] / total) * 100)}%"

#             # ==========================================================
#             # 4. CONSTRUCT CHARTS RAW DATA ARRAYS FOR INITIAL JAVASCRIPT HYDRATION
#             # ==========================================================
#             # Bar Chart: Department Revenues
#             bar_labels = []
#             bar_values = []
#             for item in won_appointments.values("category__name").annotate(total=Sum("accepted_total_amount")).exclude(total__isnull=True):
#                 bar_labels.append(item["category__name"])
#                 bar_values.append(float(item["total"] or 0))
#             context["init_bar_labels"] = bar_labels
#             context["init_bar_values"] = bar_values

#             # Pie Chart: Service Bookings Count
#             pie_labels = []
#             pie_values = []
#             for item in report_appointments.values("service_type__name").annotate(total=Count("id")):
#                 if item["service_type__name"]:
#                     pie_labels.append(item["service_type__name"])
#                     pie_values.append(item["total"])
#             context["init_pie_labels"] = pie_labels
#             context["init_pie_values"] = pie_values

#             # Line Chart: Hourly Load Analytics Datasets
#             hourly_qs = report_appointments.annotate(hour=ExtractHour("created_at")).values("hour").annotate(total=Count("id")).order_by("hour")
#             line_labels = []
#             line_values = []
#             for item in hourly_qs:
#                 if item["hour"]:
#                     line_labels.append(datetime.strptime(f"{item['hour']:02d}", "%H").strftime("%I:%M %p"))
#                     line_values.append(item["total"])
#             context["init_line_labels"] = line_labels
#             context["init_line_values"] = line_values

#         else:
#             context.update({
#                 "hospital_name": "Hospital",
#                 "total_revenue": "₹0", "highest_revenue": "None", "growth": "0%", "avg_revenue": "₹0",
#                 "leads_generated": 0, "qualified_leads": 0, "opportunities_created": 0, "proposals_sent": 0, "deals_closed": 0,
#                 "qualified_conversion": "0%", "opportunity_conversion": "0%", "proposal_conversion": "0%", "deals_conversion": "0%",
#                 "init_bar_labels": [], "init_bar_values": [],
#                 "init_pie_labels": [], "init_pie_values": [],
#                 "init_line_labels": [], "init_line_values": [],
#                 "total_bookings": 0, "completed_bookings": 0,
#                 "upcoming_bookings": 0, "cancelled_bookings": 0,
#             })

#         return render(request, 'hospital_reports.html', context)

#     # Keep your other user types layout workflows the same below...
#     elif user.user_type == 'pharmacy':
#         context.update(_pharmacy_reports_context(request, user))
#         return render(request, 'pharmacy_reports.html', context)
#     elif user.user_type == 'lab':
#         return render(request, 'lab_reports.html', context)
#     elif user.user_type == 'doctor':
#         return render(request, 'doctor_reports.html', context)
#     else:
#         return render(request, 'reports.html', context)


@dashboard_login_required
def lab_report_data(request):
    """Return the live, filtered data used by every Lab Reports view."""
    from services.models import LabBidding
    from services.models import LabTestCategory, LabTestDetails

    user = request.user_obj
    if user.user_type != "lab":
        return JsonResponse({"error": "Lab access required."}, status=403)

    lab = LabProfile.objects.defer("latitude", "longitude").select_related("city", "state").filter(user=user).first()
    if not lab:
        return JsonResponse({"error": "Lab profile not found."}, status=404)

    filter_type = (request.GET.get("filter") or "month").strip().lower()
    visit_type = (request.GET.get("visit_type") or "").strip().lower()
    trend_period = (request.GET.get("trend") or "daily").strip().lower()
    if trend_period not in {"daily", "weekly", "monthly"}:
        trend_period = "daily"

    appointments_qs = LabAppointments.objects.filter(accepted_lab=lab).select_related(
        "test_type", "test_package", "test_description"
    )
    bids_qs = LabBidding.objects.filter(lab=lab).select_related(
        "appointment__test_type", "appointment__test_package"
    )
    if visit_type == "home":
        appointments_qs = appointments_qs.filter(
            Q(preferred_mode__iexact="home")
            | Q(preferred_mode__iexact="home-service")
            | Q(preferred_mode__iexact="home_visit")
            | Q(preferred_mode__iexact="home_collection")
            | Q(preferred_mode__iexact="home collection")
            | Q(preferred_mode__iexact="home service")
        )
        bids_qs = bids_qs.filter(
            Q(appointment__preferred_mode__iexact="home")
            | Q(appointment__preferred_mode__iexact="home-service")
            | Q(appointment__preferred_mode__iexact="home_visit")
            | Q(appointment__preferred_mode__iexact="home_collection")
            | Q(appointment__preferred_mode__iexact="home collection")
            | Q(appointment__preferred_mode__iexact="home service")
        )
    elif visit_type in {"lab", "visit", "hospital"}:
        appointments_qs = appointments_qs.filter(
            Q(preferred_mode__iexact="visit")
            | Q(preferred_mode__iexact="lab")
            | Q(preferred_mode__iexact="hospital")
            | Q(preferred_mode__iexact="lab_visit")
            | Q(preferred_mode__iexact="lab visit")
            | Q(preferred_mode__iexact="clinic_visit")
            | Q(preferred_mode__iexact="clinic visit")
        )
        bids_qs = bids_qs.filter(
            Q(appointment__preferred_mode__iexact="visit")
            | Q(appointment__preferred_mode__iexact="lab")
            | Q(appointment__preferred_mode__iexact="hospital")
            | Q(appointment__preferred_mode__iexact="lab_visit")
            | Q(appointment__preferred_mode__iexact="lab visit")
            | Q(appointment__preferred_mode__iexact="clinic_visit")
            | Q(appointment__preferred_mode__iexact="clinic visit")
        )
    elif visit_type:
        return JsonResponse({"error": "Invalid collection type."}, status=400)

    today = timezone.localdate()
    if filter_type == "today":
        start_date = end_date = today
    elif filter_type == "week":
        start_date, end_date = today - timedelta(days=6), today
    elif filter_type == "month":
        start_date, end_date = today - timedelta(days=29), today
    elif filter_type == "year":
        start_date, end_date = today.replace(month=1, day=1), today
    elif filter_type == "custom":
        start_text = (request.GET.get("start") or request.GET.get("start_date") or "").strip()
        end_text = (request.GET.get("end") or request.GET.get("end_date") or "").strip()
        start_date = parse_filter_date(start_text) if start_text else None
        end_date = parse_filter_date(end_text) if end_text else None
        if not start_date or not end_date:
            return JsonResponse({"error": "Choose both a valid start and end date."}, status=400)
        if start_date > end_date:
            return JsonResponse({"error": "Start date must be on or before end date."}, status=400)
    elif filter_type in {"all", "none", "clear"}:
        filter_type = "all"
        start_date = end_date = None
    else:
        return JsonResponse({"error": "Invalid report date filter."}, status=400)

    previous_start = previous_end = None
    if start_date and end_date:
        day_count = (end_date - start_date).days + 1
        previous_end = start_date - timedelta(days=1)
        previous_start = previous_end - timedelta(days=day_count - 1)
        current_appointments_qs = appointments_qs.filter(created_at__date__range=(start_date, end_date))
        previous_appointments_qs = appointments_qs.filter(created_at__date__range=(previous_start, previous_end))
        current_bids_qs = bids_qs.filter(created_at__date__range=(start_date, end_date))
        previous_bids_qs = bids_qs.filter(created_at__date__range=(previous_start, previous_end))
        range_label = f"{start_date:%b %d, %Y} – {end_date:%b %d, %Y}"
        previous_range_label = f"{previous_start:%b %d, %Y} – {previous_end:%b %d, %Y}"
    else:
        current_appointments_qs = appointments_qs
        previous_appointments_qs = appointments_qs.none()
        current_bids_qs = bids_qs
        previous_bids_qs = bids_qs.none()
        first_appointment = appointments_qs.order_by("created_at").values_list("created_at", flat=True).first()
        first_bid = bids_qs.order_by("created_at").values_list("created_at", flat=True).first()
        first_dates = [value for value in (first_appointment, first_bid) if value]
        first_date = min(first_dates) if first_dates else None
        start_date = timezone.localtime(first_date).date() if first_date and timezone.is_aware(first_date) else (first_date.date() if first_date else today)
        end_date = today
        previous_end = None
        day_count = max(1, (end_date - start_date).days + 1)
        range_label = "All dates"
        previous_range_label = "Not available for all dates"

    appointments = list(current_appointments_qs.order_by("created_at", "id"))
    previous_appointments = list(previous_appointments_qs.order_by("created_at", "id"))
    bids = list(current_bids_qs.order_by("created_at", "id"))
    previous_bids = list(previous_bids_qs.order_by("created_at", "id"))

    workflow_by_appointment = {}
    mongo_db = getattr(settings, "MONGO_DB", None)
    if mongo_db is not None and appointments:
        try:
            workflow_by_appointment = {
                str(workflow.get("appointment_id")): workflow
                for workflow in mongo_db["lab_appointment_workflow"].find(
                    {"lab_id": lab.id, "appointment_id": {"$in": [str(item.id) for item in appointments]}},
                    {"appointment_id": 1, "sample_collected_at": 1, "report_completed_at": 1, "history": 1},
                )
            }
        except PyMongoError:
            workflow_by_appointment = {}

    def workflow_datetime(value):
        if isinstance(value, datetime):
            return timezone.make_aware(value, timezone.get_current_timezone()) if timezone.is_naive(value) else value
        if not value:
            return None
        try:
            parsed = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
        except (TypeError, ValueError):
            return None
        return timezone.make_aware(parsed, timezone.get_current_timezone()) if timezone.is_naive(parsed) else parsed

    turnaround_minutes = []
    for appointment in appointments:
        if (appointment.status or "").strip().lower() != "completed":
            continue
        workflow = workflow_by_appointment.get(str(appointment.id), {})
        collected_at = workflow_datetime(workflow.get("sample_collected_at"))
        report_completed_at = workflow_datetime(workflow.get("report_completed_at"))
        if not collected_at or not report_completed_at:
            for history_event in workflow.get("history", []):
                event_name = str(history_event.get("event") or "").casefold()
                event_at = workflow_datetime(history_event.get("at"))
                if not event_at:
                    continue
                if collected_at is None and "sample collected" in event_name:
                    collected_at = event_at
                if "report published" in event_name:
                    report_completed_at = event_at
        if collected_at and report_completed_at and report_completed_at >= collected_at:
            turnaround_minutes.append((report_completed_at - collected_at).total_seconds() / 60)

    def normalized_status(value):
        return (value or "").strip().lower().replace(" ", "_")

    def test_name(appointment):
        if appointment.test_type_id and appointment.test_type:
            return appointment.test_type.name or "Other"
        if appointment.test_package_id and appointment.test_package:
            return appointment.test_package.packages or "Other"
        return appointment.service_type or "Other"

    def appointment_status_counts(rows):
        counts = {"pending": 0, "accepted": 0, "completed": 0, "cancelled": 0}
        for item in rows:
            key = normalized_status(item.status)
            if key in counts:
                counts[key] += 1
        return counts

    def bid_status_counts(rows):
        counts = {"pending": 0, "accepted": 0, "completed": 0, "rejected": 0, "expired": 0, "cancelled": 0}
        for item in rows:
            key = normalized_status(item.bid_status)
            if key in counts:
                counts[key] += 1
        return counts

    def completed_revenue(rows):
        return round(sum(float(item.accepted_total_amount or 0) for item in rows if normalized_status(item.status) == "completed"), 2)

    def percent_change(value, previous):
        return round((value - previous) * 100 / previous, 1) if previous else (100.0 if value else 0.0)

    def aggregate_by(rows, name_getter, amount_getter=None):
        result = {}
        for item in rows:
            label = name_getter(item) or "Other"
            row = result.setdefault(label, {"name": label, "count": 0, "amount": 0.0})
            row["count"] += 1
            if amount_getter:
                row["amount"] += float(amount_getter(item) or 0)
        return sorted(result.values(), key=lambda item: (-item["count"], item["name"].lower()))

    current_status = appointment_status_counts(appointments)
    prior_status = appointment_status_counts(previous_appointments)
    current_bid_status = bid_status_counts(bids)
    prior_bid_status = bid_status_counts(previous_bids)
    revenue = completed_revenue(appointments)
    prior_revenue = completed_revenue(previous_appointments)
    accepted_order_value = round(sum(float(item.accepted_total_amount or 0) for item in appointments if normalized_status(item.status) == "accepted"), 2)
    accepted_bids = [item for item in bids if normalized_status(item.bid_status) in {"accepted", "completed"}]
    prior_accepted_bids = [item for item in previous_bids if normalized_status(item.bid_status) in {"accepted", "completed"}]
    average_bid = round(sum(float(item.bid_amount or 0) for item in accepted_bids) / len(accepted_bids), 2) if accepted_bids else 0
    prior_average_bid = sum(float(item.bid_amount or 0) for item in prior_accepted_bids) / len(prior_accepted_bids) if prior_accepted_bids else 0

    bucket_days = {"daily": 1, "weekly": 7, "monthly": 30}[trend_period]
    full_bucket_count = max(1, (day_count + bucket_days - 1) // bucket_days)
    bucket_count = min(60, full_bucket_count)
    trend_start = start_date if full_bucket_count <= 60 else end_date - timedelta(days=(bucket_count * bucket_days) - 1)
    previous_trend_start = previous_end - timedelta(days=(bucket_count * bucket_days) - 1) if previous_end else None
    trend_labels = []
    for index in range(bucket_count):
        bucket_date = trend_start + timedelta(days=index * bucket_days)
        trend_labels.append(bucket_date.strftime("%d %b") if trend_period == "daily" else (f"Week {index + 1}" if trend_period == "weekly" else bucket_date.strftime("%b %Y")))

    def build_series(rows, period_start, metric):
        values = [0] * bucket_count
        if period_start is None:
            return values
        for item in rows:
            stamp = item.created_at
            item_date = timezone.localtime(stamp).date() if timezone.is_aware(stamp) else stamp.date()
            index = (item_date - period_start).days // bucket_days
            if not 0 <= index < bucket_count:
                continue
            if metric == "revenue":
                if normalized_status(item.status) == "completed":
                    values[index] += float(item.accepted_total_amount or 0)
            elif metric == "orders":
                values[index] += 1
            elif metric == "accepted_bids":
                if normalized_status(item.bid_status) in {"accepted", "completed"}:
                    values[index] += 1
            else:
                values[index] += 1
        return [round(value, 2) if metric == "revenue" else value for value in values]

    # Appointment records reference the legacy test-type/package tables, while
    # the lab catalog stores a category on LabTestDetails. Match only exact
    # catalog names; do not infer a category from a test's wording.
    def normalize_catalog_name(value):
        return " ".join(str(value or "").strip().casefold().split())

    category_by_catalog_name = {}
    category_names = {
        normalize_catalog_name(category.name): category.name
        for category in LabTestCategory.objects.all()
    }
    for detail in LabTestDetails.objects.filter(lab=lab).select_related("category", "package"):
        category_name = detail.category.name if detail.category_id and detail.category else ""
        if not category_name:
            continue
        for catalog_name in (detail.name, detail.package.name if detail.package_id and detail.package else ""):
            normalized_name = normalize_catalog_name(catalog_name)
            if normalized_name:
                category_by_catalog_name.setdefault(normalized_name, category_name)

    def appointment_category(item):
        candidates = (
            item.test_type.name if item.test_type_id and item.test_type else "",
            item.test_package.packages if item.test_package_id and item.test_package else "",
            item.service_type,
        )
        for candidate in candidates:
            normalized_name = normalize_catalog_name(candidate)
            if normalized_name in category_by_catalog_name:
                return category_by_catalog_name[normalized_name]
            if normalized_name in category_names:
                return category_names[normalized_name]
        return "Uncategorized"

    revenue_by_category = aggregate_by(
        [item for item in appointments if normalized_status(item.status) == "completed" and float(item.accepted_total_amount or 0) > 0],
        appointment_category,
        lambda item: item.accepted_total_amount,
    )
    orders_by_test = aggregate_by(appointments, test_name)
    bids_by_test = aggregate_by(bids, lambda item: test_name(item.appointment))
    transactions = []
    for item in reversed(appointments):
        stamp = item.created_at
        local_stamp = timezone.localtime(stamp) if timezone.is_aware(stamp) else stamp
        transactions.append({
            "id": item.id,
            "reference": f"LAB-{item.id}",
            "date": local_stamp.strftime("%d %b %Y"),
            "test_name": test_name(item),
            "description": str(item.test_description) if item.test_description_id and item.test_description else "",
            "amount": round(float(item.accepted_total_amount or 0), 2),
            "status": item.status or "Pending",
            "mode": "Home collection" if (item.preferred_mode or "").strip().lower() in {"home", "home-service", "home_visit", "home_collection", "home collection", "home service"} else "Lab visit",
        })
    bid_rows = []
    for item in reversed(bids):
        stamp = item.created_at
        local_stamp = timezone.localtime(stamp) if timezone.is_aware(stamp) else stamp
        bid_rows.append({
            "id": item.id,
            "reference": f"BID-{item.id}",
            "date": local_stamp.strftime("%d %b %Y"),
            "test_name": test_name(item.appointment),
            "amount": round(float(item.bid_amount or 0), 2),
            "status": item.bid_status or "Pending",
        })

    location = ", ".join(filter(None, [getattr(lab.city, "name", ""), getattr(lab.state, "name", "")]))
    total_orders = len(appointments)
    total_bids = len(bids)
    accepted_bid_count = current_bid_status["accepted"] + current_bid_status["completed"]
    return JsonResponse({
        "profile": {"name": lab.lab_name or "Lab", "location": location},
        "range_label": range_label,
        "range_start": start_date.isoformat(),
        "range_end": end_date.isoformat(),
        "previous_range_label": previous_range_label,
        "filter": filter_type,
        "visit_type": visit_type,
        "comparison_available": filter_type != "all",
        "stats": {
            "gross_revenue": revenue,
            "net_earnings": revenue,
            "accepted_order_value": accepted_order_value,
            "cancelled_orders": current_status["cancelled"],
            "total_orders": total_orders,
            "completed_orders": current_status["completed"],
            "pending_orders": current_status["pending"] + current_status["accepted"],
            "average_accepted_bid": average_bid,
            "total_bids": total_bids,
            "accepted_bids": accepted_bid_count,
            "pending_bids": current_bid_status["pending"],
            "rejected_expired_bids": current_bid_status["rejected"] + current_bid_status["expired"] + current_bid_status["cancelled"],
            "completion_rate": round(current_status["completed"] * 100 / total_orders, 1) if total_orders else 0,
            "bid_acceptance_rate": round(accepted_bid_count * 100 / total_bids, 1) if total_bids else 0,
            "revenue_change": percent_change(revenue, prior_revenue),
            "orders_change": percent_change(total_orders, len(previous_appointments)),
            "completed_change": percent_change(current_status["completed"], prior_status["completed"]),
            "pending_change": percent_change(current_status["pending"] + current_status["accepted"], prior_status["pending"] + prior_status["accepted"]),
            "cancelled_change": percent_change(current_status["cancelled"], prior_status["cancelled"]),
            "bids_change": percent_change(total_bids, len(previous_bids)),
            "accepted_bids_change": percent_change(accepted_bid_count, prior_bid_status["accepted"] + prior_bid_status["completed"]),
            "average_bid_change": percent_change(average_bid, prior_average_bid),
        },
        "order_statuses": [{"name": label, "count": current_status[key]} for key, label in (("pending", "Pending"), ("accepted", "Accepted"), ("completed", "Completed"), ("cancelled", "Cancelled"))],
        "bid_statuses": [
            {"name": "Accepted", "count": accepted_bid_count},
            {"name": "Pending", "count": current_bid_status["pending"]},
            {"name": "Rejected", "count": current_bid_status["rejected"] + current_bid_status["cancelled"]},
            {"name": "Expired", "count": current_bid_status["expired"]},
        ],
        "revenue_by_category": revenue_by_category,
        "orders_by_test": orders_by_test,
        "bids_by_test": bids_by_test,
        # Lab appointments currently do not persist a payment transaction or
        # payment method, so this is intentionally empty instead of guessed.
        "revenue_by_payment_method": [],
        "trend": {
            "period": trend_period,
            "labels": trend_labels,
            "revenue": build_series(appointments, trend_start, "revenue"),
            "previous_revenue": build_series(previous_appointments, previous_trend_start, "revenue"),
            "orders": build_series(appointments, trend_start, "orders"),
            "previous_orders": build_series(previous_appointments, previous_trend_start, "orders"),
            "bids": build_series(bids, trend_start, "bids"),
            "previous_bids": build_series(previous_bids, previous_trend_start, "bids"),
            "accepted_bids": build_series(bids, trend_start, "accepted_bids"),
            "previous_accepted_bids": build_series(previous_bids, previous_trend_start, "accepted_bids"),
        },
        "transactions": transactions if request.GET.get("include_all") == "1" else transactions[:10],
        "transaction_count": len(transactions),
        "bids": bid_rows,
        "tat_available": bool(turnaround_minutes),
        "tat_average_minutes": round(sum(turnaround_minutes) / len(turnaround_minutes), 1) if turnaround_minutes else None,
        "tat_sample_count": len(turnaround_minutes),
    })


@dashboard_login_required
def reports(request):
    user = request.user_obj
    context = get_common_context(request, user)

    # Hospital Reports
    if (user.user_type or "").strip().lower() == 'hospital':
        context["report_user_id"] = user.id

        try:
            current_hospital = user.hospital_profile
        except (AttributeError, ObjectDoesNotExist):
            current_hospital = None

        if current_hospital:
            context["hospital_name"] = current_hospital.hospital_name or "Hospital"

            # Base Queryset Isolation
            hospital_appointments = HospitalAppointments.objects.filter(
                Q(accepted_hospital_id=current_hospital.id) |
                Q(bids__hospital_id=current_hospital.id)
            ).distinct().select_related("category", "service_type")

            report_filter = request.GET.get("filter", "week").strip().lower()
            today = timezone.localdate()

            if report_filter == "today":
                report_start = report_end = today

            elif report_filter == "week":
                report_start = today - timedelta(days=6)
                report_end = today

            elif report_filter == "30days":
                report_start = today - timedelta(days=29)
                report_end = today

            elif report_filter == "month":
                report_start = today.replace(day=1)
                report_end = today

            elif report_filter == "custom":
                try:
                    report_start = date.fromisoformat(
                        request.GET.get("start_date", "")
                    )
                    report_end = date.fromisoformat(
                        request.GET.get("end_date", "")
                    )
                except ValueError:
                    report_start = report_end = None

                if report_start and report_end and report_start > report_end:
                    report_start, report_end = report_end, report_start

            else:
                report_start = report_end = None

            report_appointments = hospital_appointments

            if report_start and report_end:
                report_appointments = report_appointments.filter(
                    created_at__date__range=(report_start, report_end)
                )

            elif report_filter == "custom":
                report_appointments = report_appointments.none()

            won_appointments = report_appointments.filter(
                accepted_hospital=current_hospital,
                status__in=[
                    HospitalAppointmentStatus.ACCEPTED,
                    HospitalAppointmentStatus.COMPLETED
                ]
            )

            # Basic Overview Cards
            total_revenue = (
                won_appointments.aggregate(
                    total=Sum("accepted_total_amount")
                )["total"] or 0
            )

            if total_revenue >= 10000000:
                context["total_revenue"] = (
                    f"₹{round(total_revenue / 10000000, 2)} Cr"
                )

            elif total_revenue >= 100000:
                context["total_revenue"] = (
                    f"₹{round(total_revenue / 100000, 2)} L"
                )

            else:
                context["total_revenue"] = f"₹{round(total_revenue, 2)}"

            highest_dept = (
                won_appointments
                .values("category__name")
                .annotate(total=Sum("accepted_total_amount"))
                .exclude(total__isnull=True)
                .order_by("-total")
                .first()
            )

            context["highest_revenue"] = (
                highest_dept["category__name"] if highest_dept else "None"
            )

            current_count = report_appointments.count()

            context["total_bookings"] = current_count

            context["completed_bookings"] = report_appointments.filter(
                status=HospitalAppointmentStatus.COMPLETED
            ).count()

            context["upcoming_bookings"] = report_appointments.filter(
                status=HospitalAppointmentStatus.ACCEPTED
            ).count()

            context["cancelled_bookings"] = report_appointments.filter(
                status__in=[
                    HospitalAppointmentStatus.CANCELLED,
                    HospitalAppointmentStatus.NO_SHOW
                ]
            ).count()

            # Growth Calculation
            if report_start and report_end:
                range_days = max(
                    (report_end - report_start).days + 1, 1
                )

                previous_start = report_start - timedelta(days=range_days)
                previous_end = report_start - timedelta(days=1)

                previous_count = hospital_appointments.filter(
                    created_at__date__range=(
                        previous_start,
                        previous_end
                    )
                ).count()

                growth_value = (
                    ((current_count - previous_count) / previous_count * 100)
                    if previous_count
                    else (100 if current_count else 0)
                )

                context["growth"] = (
                    f"{growth_value:+.1f}%"
                    if previous_count
                    else ("100.0%" if current_count else "0.0%")
                )

            else:
                context["growth"] = "—"

            context["avg_revenue"] = (
                f"₹{round(won_appointments.aggregate(avg=Avg('accepted_total_amount'))['avg'] or 0, 2)}"
            )

            # Pipeline Metrics
            context["leads_generated"] = report_appointments.count()
            context["qualified_leads"] = won_appointments.count()

            context["opportunities_created"] = (
                report_appointments.filter(
                    accepted_bid__isnull=False
                ).count()
            )

            context["proposals_sent"] = (
                won_appointments.filter(
                    accepted_total_amount__isnull=False
                ).count()
            )

            context["deals_closed"] = (
                won_appointments.filter(
                    status=HospitalAppointmentStatus.COMPLETED
                ).count()
            )

            # Conversion Percentages
            total = context["leads_generated"] or 1

            context["qualified_conversion"] = (
                f"{round((context['qualified_leads'] / total) * 100)}%"
            )

            context["opportunity_conversion"] = (
                f"{round((context['opportunities_created'] / total) * 100)}%"
            )

            context["proposal_conversion"] = (
                f"{round((context['proposals_sent'] / total) * 100)}%"
            )

            context["deals_conversion"] = (
                f"{round((context['deals_closed'] / total) * 100)}%"
            )

            # Bar Chart: Department Revenue
            bar_labels = []
            bar_values = []

            for item in (
                won_appointments
                .values("category__name")
                .annotate(total=Sum("accepted_total_amount"))
                .exclude(total__isnull=True)
            ):
                bar_labels.append(item["category__name"])
                bar_values.append(float(item["total"] or 0))

            context["init_bar_labels"] = bar_labels
            context["init_bar_values"] = bar_values

            # Pie Chart: Service Bookings
            pie_labels = []
            pie_values = []

            for item in (
                report_appointments
                .values("service_type__name")
                .annotate(total=Count("id"))
            ):
                if item["service_type__name"]:
                    pie_labels.append(item["service_type__name"])
                    pie_values.append(item["total"])

            context["init_pie_labels"] = pie_labels
            context["init_pie_values"] = pie_values

            # Line Chart: Hourly Load Analytics
            hourly_qs = (
                report_appointments
                .annotate(hour=ExtractHour("created_at"))
                .values("hour")
                .annotate(total=Count("id"))
                .order_by("hour")
            )

            line_labels = []
            line_values = []

            for item in hourly_qs:
                if item["hour"] is not None:
                    line_labels.append(
                        datetime.strptime(
                            f"{item['hour']:02d}", "%H"
                        ).strftime("%I:%M %p")
                    )
                    line_values.append(item["total"])

            context["init_line_labels"] = line_labels
            context["init_line_values"] = line_values

        else:
            context.update({
                "hospital_name": "Hospital",
                "total_revenue": "₹0",
                "highest_revenue": "None",
                "growth": "0%",
                "avg_revenue": "₹0",
                "leads_generated": 0,
                "qualified_leads": 0,
                "opportunities_created": 0,
                "proposals_sent": 0,
                "deals_closed": 0,
                "qualified_conversion": "0%",
                "opportunity_conversion": "0%",
                "proposal_conversion": "0%",
                "deals_conversion": "0%",
                "init_bar_labels": [],
                "init_bar_values": [],
                "init_pie_labels": [],
                "init_pie_values": [],
                "init_line_labels": [],
                "init_line_values": [],
                "total_bookings": 0,
                "completed_bookings": 0,
                "upcoming_bookings": 0,
                "cancelled_bookings": 0,
            })

        return render(request, 'hospital_reports.html', context)

    # Pharmacy Reports
    elif user.user_type == 'pharmacy':
        context.update(_pharmacy_reports_context(request, user))
        return render(request, 'pharmacy_reports.html', context)

    # Lab Reports
    elif user.user_type == 'lab':
        return render(request, 'lab_reports.html', context)

    # Doctor Reports
    elif user.user_type == 'doctor':
        return render(request, 'doctor_reports.html', context)

    # Default Reports
    else:
        return render(request, 'reports.html', context)

def _report_delta(current, previous):
    change = ((current - previous) / previous * 100) if previous else (100 if current else 0)
    return [round(abs(change), 1), change >= 0]


def _report_series(
    queryset,
    start_date,
    end_date,
    value_field=None,
    date_field="created_at",
    bucket_count=7,
    fixed_count=False,
):
    day_count = (end_date - start_date).days + 1
    count = bucket_count if fixed_count else min(bucket_count, day_count)
    values = [0.0] * count
    labels = []
    for index in range(count):
        first_offset = index * day_count // count
        last_offset = ((index + 1) * day_count // count) - 1
        first = start_date + timedelta(days=first_offset)
        last = start_date + timedelta(days=max(last_offset, first_offset))
        if first == last:
            label = f"{first.day} {first:%b}"
        elif first.month == last.month and first.year == last.year:
            label = f"{first.day}–{last.day} {last:%b}"
        else:
            label = f"{first.day} {first:%b}–{last.day} {last:%b}"
        labels.append(
            f"Period {index + 1}"
            if fixed_count
            else label
        )

    aggregate = Sum(value_field) if value_field else Count("pk")
    rows = (
        queryset.annotate(report_day=TruncDate(date_field))
        .values("report_day")
        .annotate(value=aggregate)
    )
    for row in rows:
        day = row["report_day"]
        if day is None or day < start_date or day > end_date:
            continue
        offset = (day - start_date).days
        index = min(count - 1, offset * count // day_count)
        values[index] += float(row["value"] or 0)
    return labels, [round(value, 2) for value in values]


def _report_tat_summary(rows):
    durations = [
        max((updated - created).total_seconds() / 3600, 0)
        for created, updated in rows
        if created and updated
    ]
    buckets = [
        sum(value < 4 for value in durations),
        sum(4 <= value < 8 for value in durations),
        sum(8 <= value <= 24 for value in durations),
        sum(value > 24 for value in durations),
    ]
    return {
        "avg": f"{sum(durations) / len(durations):.1f} hours" if durations else "—",
        "sla": "Not configured",
        "overdue": buckets[3],
        "buckets": buckets,
    }


def _report_tat_trend(
    queryset,
    start_date,
    end_date,
    bucket_count=4,
    date_field="created_at",
    duration_start_field="created_at",
):
    day_count = (end_date - start_date).days + 1
    count = min(bucket_count, day_count)
    totals = [0.0] * count
    samples = [0] * count
    for event_date, duration_start, updated in queryset.values_list(
        date_field, duration_start_field, "updated_at"
    ):
        if not event_date or not duration_start or not updated:
            continue
        local_event_date = timezone.localtime(event_date) if timezone.is_aware(event_date) else event_date
        offset = (local_event_date.date() - start_date).days
        if offset < 0 or offset >= day_count:
            continue
        index = min(count - 1, offset * count // day_count)
        totals[index] += max((updated - duration_start).total_seconds() / 3600, 0)
        samples[index] += 1
    return [
        round(total / sample, 1) if sample else 0
        for total, sample in zip(totals, samples)
    ]


@dashboard_login_required
def hospital_report_data(request):
    user = getattr(request, "user_obj", None)
    if not user or not user.is_active:
        return JsonResponse({"error": "Authentication required"}, status=401)

    try:
        hospital = user.hospital_profile
    except (AttributeError, ObjectDoesNotExist):
        return JsonResponse({"error": "This account does not have an active hospital profile"}, status=403)
    if not hospital:
        return JsonResponse({"error": "This account does not have an active hospital profile"}, status=403)

    today = timezone.localdate()
    filter_type = request.GET.get("filter", "week").strip().lower()
    bid_appointment_ids = HospitalBidding.objects.filter(
        hospital=hospital
    ).values("appointment_id")
    base = HospitalAppointments.objects.filter(
        Q(accepted_hospital=hospital) | Q(id__in=Subquery(bid_appointment_ids))
    ).select_related("category", "service_type", "address")

    visit_type = request.GET.get("visit_type", "").strip().lower()
    if visit_type:
        visit_aliases = visit_type_filter_aliases(visit_type)
        if not visit_aliases:
            return JsonResponse({"error": "Select a valid visit type."}, status=400)
        visit_aliases = list(visit_aliases)
        if visit_type == "home":
            visit_aliases.extend(["home-service", "home service", "home_service"])
        elif visit_type == "clinic":
            visit_aliases.extend([
                "visit",
                "hospital",
                "visit hospital",
                "visit_hospital",
                "hospital visit",
                "hospital_visit",
            ])
        visit_filter = Q()
        for alias in visit_aliases:
            visit_filter |= Q(preferred_mode__iexact=alias)
        base = base.filter(visit_filter)

    service_options = list(
        base.exclude(service_type__isnull=True)
        .values("service_type_id", "service_type__name")
        .distinct()
        .order_by("service_type__name")
    )
    service_type_id = request.GET.get("service_type", "").strip()
    if service_type_id:
        if not service_type_id.isdigit():
            return JsonResponse({"error": "Select a valid service."}, status=400)
        base = base.filter(service_type_id=int(service_type_id))

    bid_base = HospitalBidding.objects.filter(hospital=hospital, appointment__in=base)
    earliest_appt = base.aggregate(first=Min(TruncDate("created_at")))["first"]
    earliest_bid = bid_base.aggregate(first=Min(TruncDate("created_at")))["first"]
    earliest_candidates = [d for d in (earliest_appt, earliest_bid) if d is not None]
    earliest_date = min(earliest_candidates) if earliest_candidates else None
    thirty_days_start = today - timedelta(days=29)
    has_30days_data = (
        base.annotate(_report_date=TruncDate("created_at"))
        .filter(_report_date__range=(thirty_days_start, today))
        .exists()
        or bid_base.annotate(_report_date=TruncDate("created_at"))
        .filter(_report_date__range=(thirty_days_start, today))
        .exists()
    )

    if filter_type == "today":
        start_date = end_date = today
    elif filter_type == "week":
        start_date, end_date = today - timedelta(days=6), today
    elif filter_type == "30days":
        start_date, end_date = thirty_days_start, today
    elif filter_type == "month":
        start_date, end_date = today.replace(day=1), today
    elif filter_type == "all":
        start_date, end_date = (earliest_date or today), today
    elif filter_type == "custom":
        try:
            start_date = date.fromisoformat(request.GET.get("start_date", ""))
            end_date = date.fromisoformat(request.GET.get("end_date", ""))
        except ValueError:
            return JsonResponse({"error": "Select a valid custom date range."}, status=400)
        if start_date > end_date:
            start_date, end_date = end_date, start_date
    else:
        return JsonResponse({"error": "Choose a valid report date range."}, status=400)

    period_days = (end_date - start_date).days + 1
    previous_start = start_date - timedelta(days=period_days)
    previous_end = start_date - timedelta(days=1)
    appointments = base.annotate(_report_date=TruncDate("created_at")).filter(
        _report_date__range=(start_date, end_date)
    )
    previous_appointments = base.annotate(_report_date=TruncDate("created_at")).filter(
        _report_date__range=(previous_start, previous_end)
    )
    cancelled_statuses = [HospitalAppointmentStatus.CANCELLED, HospitalAppointmentStatus.NO_SHOW]
    revenue_appointments = hospital_revenue_appointments(base, hospital).annotate(
        _report_date=TruncDate("updated_at")
    )
    won = revenue_appointments.filter(_report_date__range=(start_date, end_date))
    previous_won = revenue_appointments.filter(
        _report_date__range=(previous_start, previous_end)
    )
    revenue = won.aggregate(total=Sum("accepted_total_amount"))["total"] or Decimal("0")
    previous_revenue = previous_won.aggregate(total=Sum("accepted_total_amount"))["total"] or Decimal("0")
    if revenue >= 10000000:
        formatted_revenue = f"₹{revenue / 10000000:.2f} Cr"
    elif revenue >= 100000:
        formatted_revenue = f"₹{revenue / 100000:.2f} L"
    else:
        formatted_revenue = f"₹{revenue:.2f}"
    cancelled_revenue_appointments = hospital_cancelled_revenue_appointments(
        base, hospital
    ).annotate(_report_date=TruncDate("updated_at"))
    cancelled_revenue = cancelled_revenue_appointments.filter(
        _report_date__range=(start_date, end_date)
    ).aggregate(
        total=Sum("accepted_total_amount")
    )["total"] or Decimal("0")
    previous_cancelled_revenue = cancelled_revenue_appointments.filter(
        _report_date__range=(previous_start, previous_end)
    ).aggregate(
        total=Sum("accepted_total_amount")
    )["total"] or Decimal("0")
    highest = won.values("category__name").annotate(total=Sum("accepted_total_amount")).exclude(
        total__isnull=True
    ).order_by("-total").first()
    highest_revenue = (highest["category__name"] or "Other departments") if highest else "—"
    total_leads = appointments.count()
    previous_total_leads = previous_appointments.count()
    hospital_or_unassigned = Q(accepted_hospital=hospital) | Q(accepted_hospital__isnull=True)
    completed_count = appointments.filter(
        accepted_hospital=hospital, status=HospitalAppointmentStatus.COMPLETED
    ).count()
    upcoming_count = appointments.filter(
        accepted_hospital=hospital, status=HospitalAppointmentStatus.ACCEPTED
    ).count()
    pending_count = appointments.filter(status=HospitalAppointmentStatus.PENDING).count()
    cancelled_count = appointments.filter(
        hospital_or_unassigned, status__in=cancelled_statuses
    ).count()
    qualified = won.count()
    previous_qualified = previous_won.count()
    opportunities = appointments.filter(accepted_bid__isnull=False).count()
    proposals = won.filter(accepted_total_amount__isnull=False).count()
    closed = completed_count
    booking_status = {
        "completed": completed_count,
        "upcoming": upcoming_count,
        "in_progress": pending_count,
        "cancelled": cancelled_count,
    }

    service_rows = list(
        appointments.values("service_type_id", "service_type__name")
        .annotate(total=Count("id"))
        .order_by("-total", "service_type__name")
    )
    services = [
        [str(row["service_type_id"] or ""), row["service_type__name"] or "Other services", row["total"]]
        for row in service_rows
    ]
    departments = list(
        won.values("category__name")
        .annotate(total=Sum("accepted_total_amount"))
        .order_by("-total")
    )
    locations = list(
        appointments.exclude(address__isnull=True)
        .values("address__state__name")
        .annotate(total=Count("id"))
        .exclude(address__state__name__isnull=True)
        .order_by("-total")
    )

    booking_labels, booking_trend = _report_series(appointments, start_date, end_date)
    _, booking_previous_trend = _report_series(previous_appointments, previous_start, previous_end)
    booking_delta = [
        _report_delta(total_leads, previous_total_leads),
        _report_delta(
            completed_count,
            previous_appointments.filter(
                accepted_hospital=hospital, status=HospitalAppointmentStatus.COMPLETED
            ).count(),
        ),
        _report_delta(pending_count, previous_appointments.filter(status=HospitalAppointmentStatus.PENDING).count()),
        _report_delta(
            cancelled_count,
            previous_appointments.filter(
                hospital_or_unassigned, status__in=cancelled_statuses
            ).count(),
        ),
    ]
    completed_appointments = appointments.filter(
        accepted_hospital=hospital, status=HospitalAppointmentStatus.COMPLETED
    )
    booking_tat = _report_tat_summary(completed_appointments.values_list("created_at", "updated_at"))

    bids = bid_base.annotate(_report_date=TruncDate("created_at")).filter(
        _report_date__range=(start_date, end_date)
    )
    previous_bids = bid_base.annotate(_report_date=TruncDate("created_at")).filter(
        _report_date__range=(previous_start, previous_end)
    )
    accepted_bid_statuses = [HospitalBidStatus.ACCEPTED, HospitalBidStatus.COMPLETED]
    answered_bid_statuses = accepted_bid_statuses + [HospitalBidStatus.REJECTED]
    answered_bids = bid_base.annotate(_report_date=TruncDate("updated_at")).filter(
        _report_date__range=(start_date, end_date),
        bid_status__in=answered_bid_statuses,
    )
    previous_answered_bids = bid_base.annotate(_report_date=TruncDate("updated_at")).filter(
        _report_date__range=(previous_start, previous_end),
        bid_status__in=answered_bid_statuses,
    )
    bid_stats = bids.aggregate(
        total=Count("id"),
        accepted=Count("id", filter=Q(bid_status__in=accepted_bid_statuses)),
        pending=Count("id", filter=Q(bid_status=HospitalBidStatus.PENDING)),
        rejected=Count("id", filter=Q(bid_status=HospitalBidStatus.REJECTED)),
        cancelled=Count("id", filter=Q(bid_status=HospitalBidStatus.CANCELLED)),
    )
    previous_bid_stats = previous_bids.aggregate(
        total=Count("id"),
        accepted=Count("id", filter=Q(bid_status__in=accepted_bid_statuses)),
        pending=Count("id", filter=Q(bid_status=HospitalBidStatus.PENDING)),
        rejected=Count("id", filter=Q(bid_status=HospitalBidStatus.REJECTED)),
    )
    bid_labels, bid_trend = _report_series(bids, start_date, end_date)
    _, bid_previous_trend = _report_series(previous_bids, previous_start, previous_end)
    bid_service_rows = list(
        bids.values("appointment__service_type_id", "appointment__service_type__name")
        .annotate(total=Count("id"))
        .order_by("-total", "appointment__service_type__name")
    )
    bid_services = [
        [
            str(row["appointment__service_type_id"] or ""),
            row["appointment__service_type__name"] or "Other services",
            row["total"],
        ]
        for row in bid_service_rows
    ]

    bid_category_counts = answered_bids.values(
        "appointment__service_type__name",
        "appointment__category__name",
        "bid_status",
    ).annotate(total=Count("id"))
    bid_categories = {}
    for row in bid_category_counts:
        label = row["appointment__service_type__name"] or row["appointment__category__name"] or "Other services"
        values = bid_categories.setdefault(label, [0, 0])
        if row["bid_status"] in accepted_bid_statuses:
            values[0] += row["total"]
        elif row["bid_status"] == HospitalBidStatus.REJECTED:
            values[1] += row["total"]

    def conversion_series(queryset, first, last):
        answered = queryset.filter(bid_status__in=answered_bid_statuses)
        won_rows = queryset.filter(bid_status__in=accepted_bid_statuses)
        bucket_count = min(4, (last - first).days + 1)
        _, answered_counts = _report_series(
            answered, first, last, date_field="updated_at", bucket_count=bucket_count, fixed_count=True
        )
        _, won_counts = _report_series(
            won_rows, first, last, date_field="updated_at", bucket_count=bucket_count, fixed_count=True
        )
        return [
            round(won_count / answered_count * 100, 1) if answered_count else 0
            for won_count, answered_count in zip(won_counts, answered_counts)
        ]

    response_time_statuses = [HospitalBidStatus.ACCEPTED, HospitalBidStatus.REJECTED]
    response_time_bids = answered_bids.filter(bid_status__in=response_time_statuses)
    previous_response_time_bids = previous_answered_bids.filter(
        bid_status__in=response_time_statuses
    )
    bid_tat = _report_tat_summary(
        response_time_bids.values_list("appointment__created_at", "updated_at")
    )
    previous_bid_tat = _report_tat_summary(
        previous_response_time_bids.values_list("appointment__created_at", "updated_at")
    )
    current_bid_tat_trend = _report_tat_trend(
        response_time_bids,
        start_date,
        end_date,
        date_field="updated_at",
        duration_start_field="appointment__created_at",
    )
    previous_bid_tat_trend = _report_tat_trend(
        previous_response_time_bids,
        previous_start,
        previous_end,
        date_field="updated_at",
        duration_start_field="appointment__created_at",
    )

    previous_average_revenue = (
        float(previous_revenue / previous_qualified) if previous_qualified else 0
    )
    average_revenue = float(revenue / qualified) if qualified else 0
    revenue_growth = ((float(revenue) - float(previous_revenue)) / float(previous_revenue) * 100) if previous_revenue else (100 if revenue else 0)
    revenue_labels, revenue_trend = _report_series(
        won,
        start_date,
        end_date,
        value_field="accepted_total_amount",
        date_field="updated_at",
    )
    _, previous_revenue_trend = _report_series(
        previous_won,
        previous_start,
        previous_end,
        value_field="accepted_total_amount",
        date_field="updated_at",
    )
    revenue_departments = [
        [row["category__name"] or "Other departments", float(row["total"] or 0)]
        for row in departments
    ]

    def service_name(appointment):
        if appointment.service_type:
            return appointment.service_type.name
        if appointment.description:
            return appointment.description.description
        return appointment.category.name if appointment.category else "Healthcare service"

    def local_datetime(value):
        return timezone.localtime(value) if timezone.is_aware(value) else value

    revenue_transactions = won.filter(accepted_total_amount__gt=0)
    recent_transactions = []
    for appointment in revenue_transactions.order_by("-updated_at", "-id")[:5]:
        updated_at = local_datetime(appointment.updated_at)
        recent_transactions.append([
            f"APT-{appointment.id}",
            service_name(appointment),
            appointment.category.name if appointment.category else "—",
            float(appointment.accepted_total_amount or 0),
            appointment.status.title(),
            updated_at.strftime("%d %b %Y, %I:%M %p"),
        ])

    report = {
        "hospital_name": hospital.hospital_name or "Hospital",
        "start_date": start_date.isoformat(),
        "end_date": end_date.isoformat(),
        "earliest_date": earliest_date.isoformat() if earliest_date else None,
        "has_30days_data": has_30days_data,
        "booking": {
            "stats": [total_leads, completed_count, pending_count, cancelled_count],
            "delta": booking_delta,
            "labels": booking_labels,
            "trend": booking_trend,
            "previous_trend": booking_previous_trend,
            "status": [
                booking_status["completed"],
                booking_status["upcoming"],
                booking_status["in_progress"],
                booking_status["cancelled"],
            ],
            "tat": booking_tat,
        },
        "services": services,
        "offers": {
            "categories": [[name, values[0], values[1]] for name, values in sorted(bid_categories.items())],
            "active": bid_stats["pending"],
        },
        "bids": {
            "stats": [bid_stats["total"], bid_stats["accepted"], bid_stats["pending"], bid_stats["rejected"]],
            "delta": [
                _report_delta(bid_stats["total"], previous_bid_stats["total"]),
                _report_delta(bid_stats["accepted"], previous_bid_stats["accepted"]),
                _report_delta(bid_stats["pending"], previous_bid_stats["pending"]),
                _report_delta(bid_stats["rejected"], previous_bid_stats["rejected"]),
            ],
            "labels": bid_labels,
            "trend": bid_trend,
            "previous_trend": bid_previous_trend,
            "services": bid_services,
            "status": [
                bid_stats["accepted"],
                bid_stats["pending"],
                bid_stats["rejected"],
                bid_stats["cancelled"],
            ],
            "conversion": {
                "current": conversion_series(answered_bids, start_date, end_date),
                "previous": conversion_series(
                    previous_answered_bids, previous_start, previous_end
                ),
            },
            "tat": {
                "current": current_bid_tat_trend,
                "previous": previous_bid_tat_trend,
                "average": bid_tat["avg"],
                "previous_average": previous_bid_tat["avg"],
            },
        },
        "revenue": {
            "stats": [
                float(revenue),
                average_revenue,
                round(revenue_growth, 1),
                float(cancelled_revenue),
            ],
            "delta": [
                _report_delta(float(revenue), float(previous_revenue)),
                _report_delta(average_revenue, previous_average_revenue),
                _report_delta(float(revenue), float(previous_revenue)),
                _report_delta(float(cancelled_revenue), float(previous_cancelled_revenue)),
            ],
            "labels": revenue_labels,
            "trend": revenue_trend,
            "previous_trend": previous_revenue_trend,
            "payment_methods": [],
            "departments": revenue_departments,
        },
        "transaction_count": revenue_transactions.count(),
        "transactions": recent_transactions,
    }

    highest_revenue = (highest["category__name"] or "Other departments") if highest else "—"
    growth_value = _report_delta(total_leads, previous_total_leads)[0]
    growth_direction = _report_delta(total_leads, previous_total_leads)[1]
    growth = f"{'+' if growth_direction else '-'}{growth_value:.1f}%"
    hours = appointments.annotate(hour=ExtractHour("created_at")).values("hour").annotate(total=Count("id")).order_by("hour")
    locations = list(
        appointments.exclude(address__isnull=True)
        .values("address__state__name")
        .annotate(total=Count("id"))
        .exclude(address__state__name__isnull=True)
        .order_by("-total")
    )
    include_rows = request.GET.get("include_rows") == "1"
    export_rows = None
    if include_rows:
        appointment_rows = []
        for appointment in appointments.select_related(
            "user__userprofile", "service_type", "description", "category", "accepted_bid"
        ).order_by("-created_at", "-id"):
            try:
                patient = appointment.user.userprofile
            except (UserProfile.DoesNotExist, AttributeError):
                patient = None
            patient_name = " ".join(
                value for value in [
                    getattr(patient, "first_name", ""),
                    getattr(patient, "last_name", ""),
                ] if value
            ) or "Patient"
            appointment_rows.append({
                "request_id": f"APT-{appointment.id}",
                "patient": patient_name,
                "service": service_name(appointment),
                "department": appointment.category.name if appointment.category else "—",
                "visit_type": appointment.preferred_mode,
                "date": local_datetime(appointment.created_at).strftime("%d %b %Y, %I:%M %p"),
                "status": appointment.status,
                "budget": float(appointment.budget or 0),
                "amount": (
                    float(appointment.accepted_total_amount or 0)
                    if appointment.accepted_hospital_id == hospital.id
                    else 0.0
                ),
            })
        bid_rows = []
        for bid in bids.select_related("appointment__service_type", "appointment__category").order_by("-created_at", "-id"):
            bid_rows.append({
                "bid_id": bid.id,
                "request_id": f"APT-{bid.appointment_id}",
                "service": service_name(bid.appointment),
                "department": bid.appointment.category.name if bid.appointment.category else "—",
                "amount": float(bid.total_bid_amount),
                "status": bid.bid_status,
                "date": local_datetime(bid.created_at).strftime("%d %b %Y, %I:%M %p"),
            })
        transaction_rows = []
        for appointment in revenue_transactions.select_related(
            "service_type", "description", "category"
        ).order_by("-updated_at", "-id"):
            transaction_rows.append([
                f"APT-{appointment.id}",
                service_name(appointment),
                appointment.category.name if appointment.category else "—",
                float(appointment.accepted_total_amount or 0),
                appointment.status.title(),
                local_datetime(appointment.updated_at).strftime("%d %b %Y, %I:%M %p"),
            ])
        export_rows = {
            "appointments": appointment_rows,
            "bids": bid_rows,
            "transactions": transaction_rows,
        }

    response_data = {
        "stats": {
            "revenue": formatted_revenue,
            "highest_revenue": highest_revenue,
            "growth": growth,
            "avg_revenue": f"₹{won.aggregate(avg=Avg('accepted_total_amount'))['avg'] or 0:.2f}",
            "avg_budget": float(appointments.aggregate(avg=Avg("budget"))["avg"] or 0),
            "total_appointments": total_leads,
            "completed_bookings": booking_status["completed"],
            "upcoming_bookings": booking_status["upcoming"],
            "cancelled_bookings": booking_status["cancelled"],
        },
        "booking_status": booking_status,
        "booking_trend": booking_trend,
        "service_options": [
            {"id": row["service_type_id"], "name": row["service_type__name"]}
            for row in service_options
        ],
        "most_requested_test": {"labels": [row["category__name"] or "Other departments" for row in departments], "data": [float(row["total"] or 0) for row in departments]},
        "revenue_by_test": {"labels": [row["service_type__name"] for row in service_rows], "data": [row["total"] for row in service_rows]},
        "bid_trend": {"labels": [datetime.strptime(f"{row['hour']:02d}", "%H").strftime("%I:%M %p") for row in hours if row["hour"] is not None], "cbc": [row["total"] for row in hours if row["hour"]]},
        "heatmap": {
            "labels": [row["address__state__name"] for row in locations],
            "ids": [STATE_HEATMAP_IDS.get(row["address__state__name"].strip().lower(), "") for row in locations],
            "data": [row["total"] for row in locations],
        },
        "patient_journey": {
            "labels": ["Leads Generated", "Qualified Leads", "Opportunities Created", "Proposals Sent", "Deals Closed"],
            "data": [total_leads, qualified, opportunities, proposals, closed],
            "conversion": [f"{round(value / total_leads * 100) if total_leads else 0}%" for value in [total_leads, qualified, opportunities, proposals, closed]],
        },
        "package_table": [
            {"package": row["service_type__name"], "service_id": row["service_type_id"], "bookings": row["total"], "conversion": f"{round(row['total'] / total_leads * 100) if total_leads else 0}%"}
            for row in service_rows
        ],
        "report": report,
    }
    if export_rows is not None:
        response_data["export_rows"] = export_rows
    return JsonResponse(response_data)

# @dashboard_login_required
# def hospital_report_data(request):

#     filter_type = request.GET.get(
#         "filter",
#         "month"
#     )

#     appointments = (
#         HospitalAppointments.objects
#         .select_related(
#             "category",
#             "service_type",
#             "address"
#         )
#     )

#     print("FILTER:", filter_type)
#     print("TOTAL:", appointments.count())

#     # =========================================
#     # FILTER LOGIC
#     # =========================================

#     if filter_type == "week":

#         current_week = datetime.now().isocalendar()[1]

#         appointments = appointments.filter(
#             created_at__week=current_week
#         )

#     elif filter_type == "month":

#         current_month = datetime.now().month

#         appointments = appointments.filter(
#             created_at__month=current_month
#         )

#     elif filter_type == "custom":

#         appointments = appointments.filter(
#             created_at__year=datetime.now().year
#         )

#     else:

#         appointments = appointments.filter(
#             created_at__date=datetime.now().date()
#         )

#     # =========================================
#     # MAIN STATS
#     # =========================================

#     total_revenue = appointments.aggregate(
#         total=Sum("accepted_total_amount")
#     )["total"] or 0

#     # =========================================
#     # TOTAL REVENUE FORMAT
#     # =========================================

#     if total_revenue >= 10000000:

#         formatted_revenue = (
#             f"₹{round(total_revenue / 10000000, 2)} Cr"
#         )

#     elif total_revenue >= 100000:

#         formatted_revenue = (
#             f"₹{round(total_revenue / 100000, 2)} L"
#         )

#     else:

#         formatted_revenue = (
#             f"₹{round(total_revenue, 2)}"
#         )

#     # =========================================
#     # HIGHEST REVENUE DEPARTMENT
#     # =========================================

#     highest_department = (
#         appointments
#         .values("category__name")
#         .annotate(
#             total=Sum("accepted_total_amount")
#         )
#         .order_by("-total")
#         .first()
#     )

#     highest_revenue = "₹0"

#     if highest_department and highest_department["total"]:

#         highest_amount = (
#             highest_department["total"]
#         )

#         if highest_amount >= 100000:

#             highest_revenue = (
#                 f"₹{round(highest_amount / 100000, 2)}L"
#             )

#         else:

#             highest_revenue = (
#                 f"₹{round(highest_amount, 2)}"
#             )

#     # =========================================
#     # QUARTER GROWTH
#     # =========================================

#     current_count = appointments.count()

#     previous_count = max(
#         current_count - 5,
#         1
#     )

#     growth_percent = round(

#         (
#             (current_count - previous_count)
#             / previous_count
#         ) * 100,

#         1

#     )

#     growth = f"+{growth_percent}%"

#     # =========================================
#     # AVG REVENUE / PATIENT
#     # =========================================

#     avg_revenue_patient = appointments.aggregate(
#         avg=Avg("accepted_total_amount")
#     )["avg"] or 0

#     avg_revenue = (
#         f"₹{round(avg_revenue_patient, 2)}"
#     )

#     avg_budget = appointments.aggregate(
#         avg=Avg("budget")
#     )["avg"] or 0

#     total_appointments = appointments.count()

#     # =========================================
#     # BAR CHART
#     # =========================================

#     department_queryset = (
#         appointments
#         .values("category__name")
#         .annotate(
#             total=Sum("accepted_total_amount")
#         )
#     )

#     bar_labels = []
#     bar_values = []

#     for item in department_queryset:

#         if item["category__name"]:

#             bar_labels.append(
#                 item["category__name"]
#             )

#             bar_values.append(
#                 float(item["total"] or 0)
#             )

#     if not bar_labels:

#         bar_labels = ["OPD"]
#         bar_values = [0]

#     # =========================================
#     # PIE CHART
#     # =========================================

#     service_queryset = (
#         appointments
#         .values("service_type__name")
#         .annotate(total=Count("id"))
#     )

#     pie_labels = []
#     pie_values = []

#     for item in service_queryset:

#         if item["service_type__name"]:

#             pie_labels.append(
#                 item["service_type__name"]
#             )

#             pie_values.append(
#                 item["total"]
#             )

#     if not pie_labels:

#         pie_labels = ["Emergency"]
#         pie_values = [0]

#     # =========================================
#     # LOAD ANALYTICS
#     # =========================================

#     hourly_queryset = (
#         appointments
#         .annotate(
#             hour=TruncHour("created_at")
#         )
#         .values("hour")
#         .annotate(total=Count("id"))
#         .order_by("hour")
#     )

#     line_labels = []
#     line_values = []

#     for item in hourly_queryset:

#         if item["hour"]:

#             line_labels.append(
#                 item["hour"].strftime("%I:%M %p")
#             )

#             line_values.append(
#                 item["total"]
#             )

#     if not line_labels:

#         line_labels = ["10:00 AM"]
#         line_values = [0]

#     # =========================================
#     # HEATMAP DATA
#     # =========================================

#     state_queryset = (
#         appointments
#         .exclude(address__isnull=True)
#         .values("address__city")
#         .annotate(total=Count("id"))
#     )

#     heatmap_labels = []
#     heatmap_values = []

#     city_state_map = {

#         "Mumbai": "Maharashtra",
#         "Pune": "Maharashtra",
#         "Nagpur": "Maharashtra",
#         "Delhi": "Delhi",
#         "Bangalore": "Karnataka",
#         "Chennai": "Tamil Nadu",
#         "Ahmedabad": "Gujarat",
#         "Jaipur": "Rajasthan",
#         "Lucknow": "Uttar Pradesh",
#         "Kolkata": "West Bengal"

#     }

#     for item in state_queryset:

#         city = item["address__city"]

#         if city in city_state_map:

#             heatmap_labels.append(
#                 city_state_map[city]
#             )

#             heatmap_values.append(
#                 item["total"]
#             )

#     # =========================================
#     # PATIENT JOURNEY
#     # =========================================

#     total_leads = appointments.count()

#     qualified_leads = appointments.filter(
#         status__in=[
#             "Accepted",
#             "Completed"
#         ]
#     ).count()

#     opportunities = appointments.filter(
#         accepted_bid__isnull=False
#     ).count()

#     proposals = appointments.filter(
#         accepted_total_amount__isnull=False
#     ).count()

#     closed = appointments.filter(
#         status="Completed"
#     ).count()

#     # =========================================
#     # FINAL RESPONSE
#     # =========================================

#     data = {

#         "stats": {

#             "revenue": formatted_revenue,

#             "highest_revenue": highest_revenue,

#             "growth": growth,

#             "avg_revenue": avg_revenue,

#             "avg_budget":
#             round(float(avg_budget), 2),

#             "total_appointments":
#             total_appointments

#         },

#         "most_requested_test": {

#             "labels": bar_labels,

#             "data": bar_values

#         },

#         "revenue_by_test": {

#             "labels": pie_labels,

#             "data": pie_values

#         },

#         "bid_trend": {

#             "labels": line_labels,

#             "cbc": line_values

#         },

#         "heatmap": {

#             "labels": heatmap_labels,

#             "data": heatmap_values

#         },

#         "patient_journey": {

#             "labels": [

#                 "Leads Generated",
#                 "Qualified Leads",
#                 "Opportunities Created",
#                 "Proposals Sent",
#                 "Deals Closed"

#             ],

#             "data": [

#                 total_leads,
#                 qualified_leads,
#                 opportunities,
#                 proposals,
#                 closed

#             ],

#             "conversion": [

#                 "100%",

#                 f"{round((qualified_leads / total_leads) * 100) if total_leads > 0 else 0}%",

#                 f"{round((opportunities / total_leads) * 100) if total_leads > 0 else 0}%",

#                 f"{round((proposals / total_leads) * 100) if total_leads > 0 else 0}%",

#                 f"{round((closed / total_leads) * 100) if total_leads > 0 else 0}%"

#             ]

#         },

#         "package_table": [

#             {

#                 "package": label,

#                 "bookings": value,

#                 "conversion":
#                 f"{round((value / total_appointments) * 100) if total_appointments > 0 else 0}%"

#             }

#             for label, value in zip(
#                 pie_labels,
#                 pie_values
#             )

#         ]

#     }

#     return JsonResponse(data)

# ---------------------------------------------------------------------------
# REPORT DATE / VISIT-TYPE FILTERS
# ---------------------------------------------------------------------------
#
# The doctor report groups and charts rows with `TruncDate("created_at")`
# below. Use the same timezone-aware expression for filtering, so an
# appointment near midnight is assigned to the same local date in both places.


def report_created_date_expression():
    """Wall-clock date expression for a report row's ``created_at``."""
    return TruncDate("created_at")


def apply_report_date_filter(qs, filter_type, start_date=None, end_date=None):
    """Restrict a report queryset to the requested date window.

    ``today`` / ``week`` / ``month`` are presets; ``custom`` uses the
    ``start_date`` / ``end_date`` pair. An unknown or empty filter leaves the
    queryset untouched so a bad request can never blank the whole report.
    """
    filter_type = str(filter_type or "").strip().lower()
    if filter_type in {"", "all", "none", "clear"}:
        return qs

    today = timezone.localdate()

    if filter_type == "today":
        start = end = today
    elif filter_type == "week":
        # Rolling last 7 days including today.
        start = today - timedelta(days=6)
        end = today
    elif filter_type == "month":
        # Current calendar month up to today.
        start = today.replace(day=1)
        end = today
    elif filter_type == "custom":
        start = parse_filter_date(start_date) if start_date else None
        end = parse_filter_date(end_date) if end_date else None
        if not start and not end:
            # Calendar opened but nothing picked yet - show everything rather
            # than an empty report.
            return qs
        start = start or end
        end = end or start
        if start > end:
            start, end = end, start
    else:
        return qs

    return qs.annotate(
        _report_date=report_created_date_expression()
    ).filter(_report_date__range=(start, end))


def apply_report_visit_type_filter(qs, visit_type, exact_unknown=False):
    """Restrict a report queryset to one visit type ("home" / "clinic")."""
    visit_type = str(visit_type or "").strip().lower()
    if not visit_type or visit_type in {"all", "none", "clear"}:
        return qs

    aliases = visit_type_filter_aliases(visit_type)
    if not aliases:
        if exact_unknown:
            return qs.filter(consultation_type__iexact=visit_type)
        return qs

    condition = Q()
    for alias in aliases:
        condition |= Q(consultation_type__iexact=alias)

    return qs.filter(condition)


def _doctor_report_mode_label(value):
    normalized = str(value or "").strip().lower().replace("-", "_").replace(" ", "_")
    labels = {
        "clinic_visit": "In-Clinic OPD",
        "home_visit": "Home Visit",
        "video_call": "Video Call",
        "voice_call": "Voice Call",
        "audio_call": "Audio Call",
        "chat": "Chat",
    }
    return labels.get(normalized, str(value or "Unspecified").replace("_", " ").title())


def _doctor_report_status_bucket(value):
    normalized = str(value or "").strip().lower().replace("_", " ").replace("-", " ")
    if "complete" in normalized:
        return "Completed"
    if "cancel" in normalized:
        return "Cancelled"
    if "miss" in normalized or "no show" in normalized:
        return "Missed"
    if any(token in normalized for token in (
        "pending", "accepted", "scheduled", "upcoming", "confirm", "progress"
    )):
        return "Scheduled"
    return "Other"


def _doctor_report_patient_name(appointment):
    try:
        profile = appointment.user.userprofile
    except ObjectDoesNotExist:
        profile = None
    if profile:
        full_name = " ".join(
            part for part in (profile.first_name, profile.last_name or "") if part
        ).strip()
        if full_name:
            return full_name
    address = appointment.address
    return " ".join(
        part
        for part in (
            getattr(address, "first_name", ""),
            getattr(address, "last_name", "") or "",
        )
        if part
    ).strip() or "Patient"


def _doctor_report_local_datetime(value):
    return timezone.localtime(value) if timezone.is_aware(value) else value


def _safe_spreadsheet_cell(value):
    if isinstance(value, str) and re.match(r"^[\x00-\x20\u00a0\ufeff]*[=+\-@]", value):
        return "'" + value
    return value


def _xlsx_cell(value):
    if isinstance(value, (int, float, Decimal)) and not isinstance(value, bool):
        return f'<c><v>{value}</v></c>'
    text = xml_escape(str(value if value is not None else ""))
    return f'<c t="inlineStr"><is><t>{text}</t></is></c>'


def _xlsx_response(sections):
    workbook_sheets = []
    workbook_rels = []
    content_types = [
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
        '<Default Extension="xml" ContentType="application/xml"/>'
        '<Override PartName="/xl/workbook.xml" '
        'ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
        '<Override PartName="/xl/styles.xml" '
        'ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>',
    ]
    for index, (section_title, headers, rows) in enumerate(sections, start=1):
        sheet_rows = [
            "<row r=\"1\">"
            + "".join(_xlsx_cell(value) for value in headers)
            + "</row>"
        ]
        sheet_rows.extend(
            f'<row r="{row_index}">'
            + "".join(_xlsx_cell(value) for value in row)
            + "</row>"
            for row_index, row in enumerate(rows, start=2)
        )
        worksheet = (
            '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
            '<sheetViews><sheetView workbookViewId="0"/></sheetViews>'
            '<sheetData>'
            + "".join(sheet_rows)
            + '</sheetData><autoFilter ref="A1:'
            + chr(65 + max(len(headers) - 1, 0))
            + str(max(len(rows) + 1, 1))
            + '"/></worksheet>'
        )
        workbook_sheets.append(
            f'<sheet name="{xml_escape(section_title[:31])}" sheetId="{index}" '
            f'r:id="rId{index}"/>'
        )
        workbook_rels.append(
            f'<Relationship Id="rId{index}" '
            'Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/'
            f'worksheet" Target="worksheets/sheet{index}.xml"/>'
        )
        content_types.append(
            f'<Override PartName="/xl/worksheets/sheet{index}.xml" '
            'ContentType="application/vnd.openxmlformats-officedocument.'
            'spreadsheetml.worksheet+xml"/>'
        )

    content_types.append("</Types>")
    workbook_xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" '
        'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
        '<sheets>'
        + "".join(workbook_sheets)
        + '</sheets></workbook>'
    )
    workbook_rels_xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/'
        'relationships">'
        + "".join(workbook_rels)
        + '<Relationship Id="rIdStyles" '
        'Type="http://schemas.openxmlformats.org/officeDocument/2006/'
        'relationships/styles" Target="styles.xml"/>'
        '</Relationships>'
    )
    root_rels = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/'
        'relationships">'
        '<Relationship Id="rId1" '
        'Type="http://schemas.openxmlformats.org/officeDocument/2006/'
        'relationships/officeDocument" Target="xl/workbook.xml"/>'
        '</Relationships>'
    )
    styles_xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
        '<fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts>'
        '<fills count="1"><fill><patternFill patternType="none"/></fill></fills>'
        '<borders count="1"><border/></borders>'
        '<cellStyleXfs count="1"><xf/></cellStyleXfs>'
        '<cellXfs count="1"><xf/></cellXfs>'
        '</styleSheet>'
    )
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as workbook_zip:
        workbook_zip.writestr("[Content_Types].xml", "".join(content_types))
        workbook_zip.writestr("_rels/.rels", root_rels)
        workbook_zip.writestr("xl/workbook.xml", workbook_xml)
        workbook_zip.writestr("xl/_rels/workbook.xml.rels", workbook_rels_xml)
        workbook_zip.writestr("xl/styles.xml", styles_xml)
        for index, (_, _, _) in enumerate(sections, start=1):
            sheet_rows = [
                "<row r=\"1\">"
                + "".join(_xlsx_cell(value) for value in sections[index - 1][1])
                + "</row>"
            ]
            sheet_rows.extend(
                f'<row r="{row_index}">'
                + "".join(_xlsx_cell(value) for value in row)
                + "</row>"
                for row_index, row in enumerate(sections[index - 1][2], start=2)
            )
            worksheet = (
                '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
                '<sheetViews><sheetView workbookViewId="0"/></sheetViews>'
                '<sheetData>'
                + "".join(sheet_rows)
                + '</sheetData><autoFilter ref="A1:'
                + chr(65 + max(len(sections[index - 1][1]) - 1, 0))
                + str(max(len(sections[index - 1][2]) + 1, 1))
                + '"/></worksheet>'
            )
            workbook_zip.writestr(f"xl/worksheets/sheet{index}.xml", worksheet)
    return buffer.getvalue()


def _pdf_escape(value):
    return (
        str(value)
        .replace("₹", "INR ")
        .replace("–", "-")
        .replace("—", "-")
        .replace("\\", "\\\\")
        .replace("(", "\\(")
        .replace(")", "\\)")
    )


def _pdf_response(doctor_name, range_label, sections):
    page_width, page_height = 842, 595
    margin = 36
    lines = [
        ("title", "Doctor Report"),
        ("normal", f"{doctor_name} | {range_label}"),
    ]
    for section_title, headers, rows in sections:
        lines.append(("heading", section_title))
        lines.append(("normal", " | ".join(str(value) for value in headers)))
        lines.extend(("normal", " | ".join(str(value) for value in row)) for row in rows)
        lines.append(("normal", ""))

    pages = []
    current_page = []
    y = page_height - margin
    for style, text in lines:
        font_size = 14 if style == "title" else 10 if style == "heading" else 8
        if y < margin + font_size:
            pages.append(current_page)
            current_page = []
            y = page_height - margin
        current_page.append((font_size, _pdf_escape(text)))
        y -= font_size + 8
    if current_page:
        pages.append(current_page)

    objects = []
    object_ids = []
    page_object_ids = []
    font_id = 3
    objects.append(b"<< /Type /Catalog /Pages 2 0 R >>")
    objects.append(b"")
    objects.append(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>")
    for page_index, page_lines in enumerate(pages, start=1):
        page_object_id = len(objects) + 1
        content_object_id = page_object_id + 1
        page_object_ids.append(page_object_id)
        stream_lines = ["BT"]
        y = page_height - margin
        for font_size, text in page_lines:
            stream_lines.append(
                f"BT /F1 {font_size} Tf {margin} {y} Td ({text}) Tj ET"
            )
            y -= font_size + 8
        stream_lines.append("ET")
        stream = "\n".join(stream_lines).encode("latin-1", "replace")
        objects.append(
            (
                f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {page_width} {page_height}] "
                f"/Resources << /Font << /F1 {font_id} 0 R >> >> "
                f"/Contents {content_object_id} 0 R >>"
            ).encode("ascii")
        )
        objects.append(
            f"<< /Length {len(stream)} >>\nstream\n".encode("ascii")
            + stream
            + b"\nendstream"
        )
    objects[1] = (
        f"<< /Type /Pages /Kids [{' '.join(f'{page_id} 0 R' for page_id in page_object_ids)}] "
        f"/Count {len(page_object_ids)} >>"
    ).encode("ascii")

    pdf = bytearray(b"%PDF-1.4\n")
    offsets = [0]
    for object_id, content in enumerate(objects, start=1):
        offsets.append(len(pdf))
        pdf.extend(f"{object_id} 0 obj\n".encode("ascii"))
        pdf.extend(content)
        pdf.extend(b"\nendobj\n")
    xref_offset = len(pdf)
    pdf.extend(f"xref\n0 {len(objects) + 1}\n".encode("ascii"))
    pdf.extend(b"0000000000 65535 f \n")
    for offset in offsets[1:]:
        pdf.extend(f"{offset:010d} 00000 n \n".encode("ascii"))
    pdf.extend(
        (
            f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\n"
            f"startxref\n{xref_offset}\n%%EOF\n"
        ).encode("ascii")
    )
    return bytes(pdf)


def _doctor_report_export_response(
    *,
    doctor_name,
    range_label,
    sections,
    file_format,
):
    filename = "doctor-report"
    if file_format == "csv":
        output = io.StringIO()
        writer = csv.writer(output)
        writer.writerow([doctor_name, range_label])
        writer.writerow([])
        for section_title, headers, rows in sections:
            writer.writerow([section_title])
            writer.writerow([_safe_spreadsheet_cell(value) for value in headers])
            for row in rows:
                writer.writerow([_safe_spreadsheet_cell(value) for value in row])
            writer.writerow([])
        response = HttpResponse(
            "\ufeff" + output.getvalue(),
            content_type="text/csv; charset=utf-8",
        )
        extension = "csv"
    elif file_format == "xlsx":
        response = HttpResponse(
            _xlsx_response(sections),
            content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )
        extension = "xlsx"
    else:
        response = HttpResponse(
            _pdf_response(doctor_name, range_label, sections),
            content_type="application/pdf",
        )
        extension = "pdf"

    response["Content-Disposition"] = (
        f'attachment; filename="{filename}.{extension}"'
    )
    response["Cache-Control"] = "no-store"
    return response


@dashboard_login_required
def doctor_report_data(request):
    user = request.user_obj
    if getattr(user, "user_type", "") != "doctor":
        return JsonResponse({"error": "Doctor access is required."}, status=403)

    doctor_profile = (
        DoctorProfile.objects.select_related("city", "state", "specialty")
        .filter(user=user)
        .first()
    )
    if not doctor_profile:
        return JsonResponse({"error": "Doctor profile was not found."}, status=404)

    filter_type = (request.GET.get("filter", "month") or "month").strip().lower()
    if filter_type not in {"today", "week", "month", "custom", "all", "none", "clear"}:
        filter_type = "month"
    visit_type = (request.GET.get("visit_type", "") or "").strip().lower()
    search = (request.GET.get("search", "") or request.GET.get("q", "")).strip()
    start_date = (request.GET.get("start_date", "") or "").strip()
    end_date = (request.GET.get("end_date", "") or "").strip()

    today = timezone.localdate()
    if filter_type == "today":
        range_start = range_end = today
    elif filter_type == "week":
        range_start, range_end = today - timedelta(days=6), today
    elif filter_type == "month":
        range_start, range_end = today.replace(day=1), today
    elif filter_type == "custom":
        range_start = parse_filter_date(start_date) if start_date else None
        range_end = parse_filter_date(end_date) if end_date else None
        if range_start and range_end and range_start > range_end:
            range_start, range_end = range_end, range_start
        range_start = range_start or range_end
        range_end = range_end or range_start
    else:
        range_start = range_end = None

    base_appointments = DoctorAppointment.objects.filter(
        doctor=doctor_profile
    ).select_related(
        "user__userprofile",
        "address__city",
        "address__state",
    )

    def apply_filters(queryset, selected_filter, selected_start=None, selected_end=None):
        queryset = apply_report_date_filter(
            queryset,
            selected_filter,
            start_date=selected_start,
            end_date=selected_end,
        )
        if visit_type and visit_type not in {"all", "none", "clear"}:
            queryset = apply_report_visit_type_filter(
                queryset, visit_type, exact_unknown=True
            )
        if search:
            queryset = queryset.alias(
                patient_full_name=Concat(
                    Coalesce("user__userprofile__first_name", Value("")),
                    Value(" "),
                    Coalesce("user__userprofile__last_name", Value("")),
                )
            ).filter(
                Q(patient_full_name__icontains=search)
                | Q(user__userprofile__first_name__icontains=search)
                | Q(user__userprofile__last_name__icontains=search)
                | Q(address__first_name__icontains=search)
                | Q(address__last_name__icontains=search)
                | Q(consultation_type__icontains=search)
                | Q(service_type__icontains=search)
                | Q(status__icontains=search)
            )
        return queryset

    appointments = apply_filters(
        base_appointments, filter_type, start_date, end_date
    )
    records = list(appointments.order_by("-created_at", "-id"))
    appointment_ids = [appointment.id for appointment in records]
    bids = list(
        DoctorBidding.objects.filter(
            doctor=doctor_profile,
            appointment_id__in=appointment_ids,
        )
        .select_related("appointment")
        .order_by("-created_at", "-id")
    )

    latest_bid_by_appointment = {}
    for bid in bids:
        latest_bid_by_appointment.setdefault(bid.appointment_id, bid)

    status_counts = Counter(
        _doctor_report_status_bucket(appointment.status)
        for appointment in records
    )
    completed_bids = [
        bid for bid in bids if bid.bid_status == DoctorBidStatus.COMPLETED
    ]
    active_bids = [
        bid for bid in bids
        if bid.bid_status in {DoctorBidStatus.PENDING, DoctorBidStatus.ACCEPTED}
    ]
    rejected_bids = [
        bid for bid in bids
        if bid.bid_status in {
            DoctorBidStatus.REJECTED,
            DoctorBidStatus.EXPIRED,
            DoctorBidStatus.CANCELLED,
        }
    ]
    completed_revenue = sum(
        (bid.total_bid_amount or Decimal("0.00") for bid in completed_bids),
        Decimal("0.00"),
    )
    active_bid_value = sum(
        (bid.total_bid_amount or Decimal("0.00") for bid in active_bids),
        Decimal("0.00"),
    )
    average_completed_fee = (
        completed_revenue / len(completed_bids) if completed_bids else Decimal("0.00")
    )
    total_appointments = len(records)
    completed_appointments = status_counts["Completed"]
    cancelled_appointments = status_counts["Cancelled"]
    missed_appointments = status_counts["Missed"]
    scheduled_appointments = status_counts["Scheduled"]
    completion_rate = (
        round(completed_appointments * 100 / total_appointments, 1)
        if total_appointments else 0
    )

    mode_data = defaultdict(lambda: {"count": 0, "revenue": Decimal("0.00")})
    for appointment in records:
        mode_label = _doctor_report_mode_label(appointment.consultation_type)
        mode_data[mode_label]["count"] += 1
    for bid in completed_bids:
        mode_label = _doctor_report_mode_label(bid.appointment.consultation_type)
        mode_data[mode_label]["revenue"] += bid.total_bid_amount or Decimal("0.00")
    mode_breakdown = [
        {
            "label": label,
            "count": data["count"],
            "revenue": float(data["revenue"]),
        }
        for label, data in sorted(mode_data.items(), key=lambda item: (-item[1]["count"], item[0]))
    ]

    issue_ids = {
        issue_id
        for appointment in records
        for issue_id in (appointment.health_issue_ids or [])
    }
    issue_names = dict(
        HealthIssue.objects.filter(id__in=issue_ids).values_list("id", "name")
    )
    issue_counts = Counter()
    for appointment in records:
        appointment_issues = {
            issue_names[issue_id]
            for issue_id in (appointment.health_issue_ids or [])
            if issue_id in issue_names
        }
        if not appointment_issues and appointment.description:
            appointment_issues.add(appointment.description.strip()[:80])
        for issue_name in appointment_issues:
            if issue_name:
                issue_counts[issue_name] += 1
    top_issues = [
        {"label": label, "count": count}
        for label, count in issue_counts.most_common(5)
    ]

    weekly_data = defaultdict(lambda: {
        "appointments": 0,
        "completed": 0,
        "cancelled": 0,
        "missed": 0,
        "revenue": Decimal("0.00"),
        "active_value": Decimal("0.00"),
    })
    for appointment in records:
        created_date = _doctor_report_local_datetime(appointment.created_at).date()
        week_start = created_date - timedelta(days=created_date.weekday())
        bucket = weekly_data[week_start]
        bucket["appointments"] += 1
        status_bucket = _doctor_report_status_bucket(appointment.status)
        if status_bucket == "Completed":
            bucket["completed"] += 1
        elif status_bucket == "Cancelled":
            bucket["cancelled"] += 1
        elif status_bucket == "Missed":
            bucket["missed"] += 1
    for bid in bids:
        created_date = _doctor_report_local_datetime(bid.appointment.created_at).date()
        week_start = created_date - timedelta(days=created_date.weekday())
        if bid.bid_status == DoctorBidStatus.COMPLETED:
            weekly_data[week_start]["revenue"] += bid.total_bid_amount or Decimal("0.00")
        elif bid.bid_status in {DoctorBidStatus.PENDING, DoctorBidStatus.ACCEPTED}:
            weekly_data[week_start]["active_value"] += bid.total_bid_amount or Decimal("0.00")
    revenue_trend = [
        {
            "label": week_start.strftime("%d %b"),
            "appointments": data["appointments"],
            "completed": data["completed"],
            "cancelled": data["cancelled"],
            "missed": data["missed"],
            "revenue": float(data["revenue"]),
            "active_value": float(data["active_value"]),
        }
        for week_start, data in sorted(weekly_data.items())[-12:]
    ]

    bid_weekly = defaultdict(lambda: {"submitted": 0, "accepted": 0})
    for bid in bids:
        bid_date = _doctor_report_local_datetime(bid.appointment.created_at).date()
        week_start = bid_date - timedelta(days=bid_date.weekday())
        bid_weekly[week_start]["submitted"] += 1
        if bid.bid_status in {DoctorBidStatus.ACCEPTED, DoctorBidStatus.COMPLETED}:
            bid_weekly[week_start]["accepted"] += 1
    bid_trend = [
        {
            "label": week_start.strftime("%d %b"),
            "submitted": data["submitted"],
            "accepted": data["accepted"],
        }
        for week_start, data in sorted(bid_weekly.items())[-12:]
    ]
    bid_outcomes = Counter(bid.bid_status for bid in bids)

    recent_activity = []
    for appointment in records[:10]:
        bid = latest_bid_by_appointment.get(appointment.id)
        recent_activity.append({
            "date": _doctor_report_local_datetime(appointment.created_at).strftime("%d %b %Y"),
            "appointment_id": f"APT-{appointment.id}",
            "patient": _doctor_report_patient_name(appointment),
            "purpose": (
                appointment.description
                or next((
                    issue_names[issue_id]
                    for issue_id in (appointment.health_issue_ids or [])
                    if issue_id in issue_names
                ), "Consultation")
            ),
            "mode": _doctor_report_mode_label(appointment.consultation_type),
            "amount": str(
                bid.total_bid_amount if bid
                else appointment.budget if appointment.budget is not None
                else Decimal("0.00")
            ),
            "amount_label": "Bid amount" if bid else "Patient budget",
            "status": appointment.status or "Unknown",
        })

    if range_start and range_end:
        range_label = f"{range_start:%d %b %Y} – {range_end:%d %b %Y}"
    elif records:
        first_date = _doctor_report_local_datetime(records[-1].created_at).date()
        range_label = f"{first_date:%d %b %Y} – {today:%d %b %Y}"
    else:
        range_label = "All dates"

    previous_stats = None
    if range_start and range_end:
        period_days = (range_end - range_start).days + 1
        previous_end = range_start - timedelta(days=1)
        previous_start = previous_end - timedelta(days=period_days - 1)
        previous_appointments = apply_filters(
            base_appointments,
            "custom",
            previous_start.isoformat(),
            previous_end.isoformat(),
        )
        previous_records = list(previous_appointments)
        previous_ids = [appointment.id for appointment in previous_records]
        previous_bids = DoctorBidding.objects.filter(
            doctor=doctor_profile,
            appointment_id__in=previous_ids,
        )
        previous_revenue = previous_bids.filter(
            bid_status=DoctorBidStatus.COMPLETED
        ).aggregate(total=Sum("total_bid_amount"))["total"] or Decimal("0.00")

        def percent_change(current, previous):
            if not previous:
                return None
            return round((current - previous) * 100 / previous, 1)

        previous_stats = {
            "appointments": len(previous_records),
            "revenue": float(previous_revenue),
            "appointments_change_pct": percent_change(
                total_appointments, len(previous_records)
            ),
            "revenue_change_pct": percent_change(
                float(completed_revenue), float(previous_revenue)
            ),
        }

    doctor_name = doctor_profile.full_name or ""
    if not doctor_name:
        try:
            user_profile = doctor_profile.user.userprofile
            doctor_name = " ".join(
                part
                for part in (
                    user_profile.first_name,
                    user_profile.last_name or "",
                )
                if part
            ).strip()
        except ObjectDoesNotExist:
            doctor_name = ""
    doctor_name = doctor_name or str(doctor_profile)
    location_parts = [
        doctor_profile.clinic_name,
        doctor_profile.city.name if doctor_profile.city else "",
        doctor_profile.state.name if doctor_profile.state else "",
    ]
    location = ", ".join(part for part in location_parts if part)
    branch_name = doctor_profile.clinic_name or location or "Doctor clinic"
    collection_types = [
        {"value": value, "label": _doctor_report_mode_label(value)}
        for value in base_appointments.exclude(
            consultation_type__isnull=True
        ).exclude(consultation_type="").values_list(
            "consultation_type", flat=True
        ).distinct().order_by("consultation_type")
    ]
    status_breakdown = [
        {"label": label, "count": status_counts[label]}
        for label in ("Completed", "Scheduled", "Cancelled", "Missed", "Other")
        if status_counts[label]
    ]
    total_bids = len(bids)
    accepted_bid_count = sum(
        1 for bid in bids
        if bid.bid_status in {DoctorBidStatus.ACCEPTED, DoctorBidStatus.COMPLETED}
    )
    top_channel = mode_breakdown[0] if mode_breakdown else None
    stats = {
        "total_appointments": total_appointments,
        "completed_appointments": completed_appointments,
        "scheduled_appointments": scheduled_appointments,
        "cancelled_appointments": cancelled_appointments,
        "missed_appointments": missed_appointments,
        "cancelled_missed_count": cancelled_appointments + missed_appointments,
        "revenue_total": float(completed_revenue),
        "active_bid_value": float(active_bid_value),
        "average_completed_fee": float(average_completed_fee),
        "completion_rate": completion_rate,
        "total_bids": total_bids,
        "completed_bids": len(completed_bids),
        "accepted_bids": accepted_bid_count,
        "active_bids": len(active_bids),
        "unsuccessful_bids": len(rejected_bids),
        "average_bid_amount": (
            float(sum(
                (bid.total_bid_amount or Decimal("0.00") for bid in bids),
                Decimal("0.00"),
            ) / total_bids) if total_bids else 0
        ),
        "bid_acceptance_rate": (
            round(accepted_bid_count * 100 / total_bids, 1)
            if total_bids else 0
        ),
        "top_channel": top_channel["label"] if top_channel else "—",
        "top_channel_share": (
            round(top_channel["count"] * 100 / total_appointments, 1)
            if top_channel and total_appointments else 0
        ),
        "recent_activity_count": len(recent_activity),
        "total_patients": len({appointment.user_id for appointment in records}),
        "birds_received": sum(
            1 for appointment in records
            if (appointment.consultation_type or "").lower() == "home_visit"
        ),
        "quarter_growth": (
            previous_stats["appointments_change_pct"]
            if previous_stats else None
        ),
        "avg_revenue": float(average_completed_fee),
    }

    heatmap_data = []
    for appointment in records:
        state = getattr(getattr(appointment.address, "state", None), "name", "")
        state_id = STATE_HEATMAP_IDS.get((state or "").strip().lower())
        if state_id:
            heatmap_data.append(state_id)
    heatmap_counts = Counter(heatmap_data)

    data = {
        "doctor": {
            "name": doctor_name,
            "clinic": doctor_profile.clinic_name or "",
            "specialty": doctor_profile.specialty.name if doctor_profile.specialty else "",
            "location": location,
            "branch": branch_name,
        },
        "range_label": range_label,
        "range_start": range_start.isoformat() if range_start else "",
        "range_end": range_end.isoformat() if range_end else "",
        "filter": filter_type,
        "collection_types": collection_types,
        "stats": stats,
        "comparison": previous_stats,
        "status_breakdown": status_breakdown,
        "mode_breakdown": mode_breakdown,
        "revenue_trend": revenue_trend,
        "appointment_trend": revenue_trend,
        "bid_trend": bid_trend,
        "bid_outcomes": {
            "Accepted": bid_outcomes[DoctorBidStatus.ACCEPTED]
            + bid_outcomes[DoctorBidStatus.COMPLETED],
            "Pending": bid_outcomes[DoctorBidStatus.PENDING],
            "Rejected": bid_outcomes[DoctorBidStatus.REJECTED],
            "Expired": bid_outcomes[DoctorBidStatus.EXPIRED],
            "Cancelled": bid_outcomes[DoctorBidStatus.CANCELLED],
        },
        "top_issues": top_issues,
        "recent_activity": recent_activity,
        "bid_chart": [
            {
                "day": item["label"],
                "won": item["completed"],
                "lost": item["cancelled"] + item["missed"],
            }
            for item in revenue_trend
        ],
        "consultation_data": [
            {
                "day": item["label"],
                "appointments": item["appointments"],
                "avg_fee": stats["average_completed_fee"],
                "earnings": item["revenue"],
            }
            for item in revenue_trend
        ],
        "heatmap_data": [
            {"id": state_id, "value": count}
            for state_id, count in heatmap_counts.items()
        ],
    }
    return JsonResponse(data)


@dashboard_login_required
@require_GET
def doctor_report_export(request):
    user = request.user_obj
    if getattr(user, "user_type", "") != "doctor":
        return JsonResponse({"error": "Doctor access is required."}, status=403)

    doctor = (
        DoctorProfile.objects.select_related("city", "state", "specialty")
        .filter(user=user)
        .first()
    )
    if not doctor:
        return JsonResponse({"error": "Doctor profile was not found."}, status=404)

    file_format = (request.GET.get("format", "pdf") or "pdf").lower()
    if file_format not in {"pdf", "xlsx", "csv"}:
        return JsonResponse({"error": "Unsupported report format."}, status=400)

    report_type = (request.GET.get("report_type", "full") or "full").lower()
    if report_type not in {"full", "revenue", "appointments", "issues"}:
        return JsonResponse({"error": "Unsupported doctor report type."}, status=400)
    selected_sections = {
        section.strip()
        for section in (request.GET.get("sections", "") or "").split(",")
        if section.strip()
    }
    if report_type != "full":
        selected_sections = {
            "overview",
            "revenue" if report_type == "revenue" else "",
            "appointments" if report_type == "appointments" else "",
            "patients" if report_type == "appointments" else "",
            "issues" if report_type == "issues" else "",
        } - {""}

    start_date = parse_filter_date(request.GET.get("start_date", ""))
    end_date = parse_filter_date(request.GET.get("end_date", ""))
    if start_date and end_date and start_date > end_date:
        start_date, end_date = end_date, start_date
    start_date = start_date or end_date
    end_date = end_date or start_date

    appointments = (
        DoctorAppointment.objects.filter(doctor=doctor)
        .select_related("user__userprofile", "address")
        .order_by("-created_at", "-id")
    )
    if start_date and end_date:
        appointments = appointments.filter(
            created_at__date__gte=start_date,
            created_at__date__lte=end_date,
        )
    visit_type = (request.GET.get("visit_type", "") or "").strip().lower()
    appointments = apply_report_visit_type_filter(
        appointments,
        visit_type,
        exact_unknown=True,
    )
    appointment_records = list(appointments)
    appointment_ids = [appointment.id for appointment in appointment_records]
    bids = list(
        DoctorBidding.objects.filter(
            doctor=doctor,
            appointment_id__in=appointment_ids,
        )
        .select_related("appointment")
        .order_by("-created_at", "-id")
    )
    latest_bid_by_appointment = {
        bid.appointment_id: bid
        for bid in reversed(bids)
    }

    completed_bids = [
        bid for bid in bids if bid.bid_status == DoctorBidStatus.COMPLETED
    ]
    completed_revenue = sum(
        (bid.total_bid_amount or Decimal("0.00") for bid in completed_bids),
        Decimal("0.00"),
    )
    doctor_name = doctor.full_name or str(doctor)
    range_label = (
        f"{start_date:%d %b %Y} – {end_date:%d %b %Y}"
        if start_date and end_date
        else "All dates"
    )
    sections_data = []

    if "overview" in selected_sections:
        sections_data.append((
            "Overview & KPI",
            ["Metric", "Value"],
            [
                ["Appointments", len(appointment_records)],
                ["Completed consultations", sum(
                    1 for appointment in appointment_records
                    if _doctor_report_status_bucket(appointment.status) == "Completed"
                )],
                ["Completed revenue", f"₹{completed_revenue:,.2f}"],
                ["Total bids", len(bids)],
            ],
        ))

    if "revenue" in selected_sections:
        sections_data.append((
            "Completed Revenue",
            ["Bid ID", "Appointment", "Patient", "Amount", "Date"],
            [
                [
                    f"BID-{bid.id}",
                    f"APT-{bid.appointment_id}",
                    _doctor_report_patient_name(bid.appointment),
                    f"₹{bid.total_bid_amount:,.2f}",
                    _doctor_report_local_datetime(bid.created_at).strftime("%d %b %Y"),
                ]
                for bid in completed_bids
            ],
        ))

    if "appointments" in selected_sections:
        sections_data.append((
            "Consultation Log",
            ["Appointment", "Date", "Patient", "Mode", "Service", "Status", "Budget", "Bid Amount"],
            [
                [
                    f"APT-{appointment.id}",
                    _doctor_report_local_datetime(appointment.created_at).strftime(
                        "%d %b %Y, %I:%M %p"
                    ),
                    _doctor_report_patient_name(appointment),
                    _doctor_report_mode_label(appointment.consultation_type),
                    appointment.service_type or "—",
                    appointment.status or "Unknown",
                    f"₹{appointment.budget or 0:,.2f}",
                    f"₹{latest_bid_by_appointment.get(appointment.id).total_bid_amount if latest_bid_by_appointment.get(appointment.id) else 0:,.2f}",
                ]
                for appointment in appointment_records
            ],
        ))

    if "patients" in selected_sections:
        sections_data.append((
            "Patient Activity",
            ["Patient", "Appointments", "Latest Appointment"],
            [
                [
                    patient,
                    len(patient_appointments),
                    _doctor_report_local_datetime(
                        max(
                            appointment.created_at
                            for appointment in patient_appointments
                        )
                    ).strftime("%d %b %Y"),
                ]
                for patient, patient_appointments in sorted(
                    (
                        (name, [
                            appointment for appointment in appointment_records
                            if _doctor_report_patient_name(appointment) == name
                        ])
                        for name in {
                            _doctor_report_patient_name(appointment)
                            for appointment in appointment_records
                        }
                    ),
                    key=lambda item: item[0],
                )
            ],
        ))

    if "bids" in selected_sections:
        sections_data.append((
            "Bid History",
            ["Bid ID", "Appointment", "Amount", "Status", "Date"],
            [
                [
                    f"BID-{bid.id}",
                    f"APT-{bid.appointment_id}",
                    f"₹{bid.total_bid_amount:,.2f}",
                    bid.bid_status,
                    _doctor_report_local_datetime(bid.created_at).strftime("%d %b %Y"),
                ]
                for bid in bids
            ],
        ))

    if "issues" in selected_sections:
        issue_counts = Counter(
            issue_id
            for appointment in appointment_records
            for issue_id in (appointment.health_issue_ids or [])
        )
        sections_data.append((
            "Health Issue Summary",
            ["Issue ID", "Appointments"],
            [
                [issue_id, count]
                for issue_id, count in issue_counts.most_common()
            ],
        ))

    if not sections_data:
        return JsonResponse(
            {"error": "Select at least one report section."},
            status=400,
        )

    return _doctor_report_export_response(
        doctor_name=doctor_name,
        range_label=range_label,
        sections=sections_data,
        file_format=file_format,
    )

from datetime import timedelta
from django.db.models import Sum, Avg, Count
from django.db.models.functions import TruncHour, ExtractWeek
from django.http import JsonResponse
from django.utils import timezone
from appointments.models import LabAppointments, AppointmentStatus
from dashboard.utils import dashboard_login_required


# @dashboard_login_required
# def reports(request):
#     user = request.user_obj
#     context = get_common_context(request, user)
#     if user.user_type == 'pharmacy':
#         return render(request, 'pharmacy_reports.html', context)
#     elif user.user_type == 'lab':
#         return render(request, 'lab_reports.html', context)
#     elif user.user_type == 'doctor':
#         return render(request, 'doctor_reports.html', context)
#     elif user.user_type == 'hospital':
#         return render(request, 'hospital_reports.html', context)
#     else:
#         return render(request, 'reports.html', context)
