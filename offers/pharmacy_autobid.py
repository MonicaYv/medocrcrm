import logging
import re
from datetime import timedelta
from decimal import Decimal, InvalidOperation
from math import atan2, cos, isfinite, radians, sin, sqrt

from django.db import transaction
from django.db.models import Q, Sum
from django.utils import timezone

from dashboard.notifications import (
    create_notification,
    stable_notification_reference_id,
)
from orders.models import OrderStatusChoices, PurchaseMedicine, UserPurchase
from registration.models import PharmacyProfile
from settings.models import SellerSubscription, SellerType
from services.models import (
    PharmacyBidStatus,
    PharmacyBidding,
    PharmacyMedicine,
)

from .models import PharmacyAutoBidSettings

logger = logging.getLogger(__name__)

DEFAULT_RULES = {
    "home_delivery": True,
    "store_pickup": False,
    "radius_km": 5,
    "min_budget": 100,
    "max_budget": 2000,
    "require_full_quantity": True,
    "exclude_inactive_inventory": True,
    "max_overlapping_bids": 5,
    "business_hours_only": False,
    "delivery_estimate_minutes": 45,
    "bid_validity_minutes": 30,
    "max_bids_per_day": 20,
    "max_total_exposure": 5000,
}
DEFAULT_NOTIFICATIONS = {
    "notify_submitted": False,
    "notify_won": False,
    "notify_skipped": False,
    "notify_paused": False,
}
LEGACY_CONTROL_KEYS = [
    "home_delivery",
    "store_pickup",
    "radius_km",
    "min_budget",
    "max_budget",
    "require_full_quantity",
    "exclude_inactive_inventory",
    "max_overlapping_bids",
    "business_hours_only",
    "delivery_estimate_minutes",
    "bid_validity_minutes",
    "max_bids_per_day",
    "max_total_exposure",
    "notify_submitted",
    "notify_won",
    "notify_skipped",
    "notify_paused",
]


def _read_auto_settings(value):
    value = value if isinstance(value, dict) else {}
    rules = value.get("rules")
    notifications = value.get("notifications")
    if not isinstance(rules, dict) and isinstance(value.get("controls"), list):
        controls = value["controls"]
        rules = {}
        notifications = {}
        for key, control in zip(LEGACY_CONTROL_KEYS, controls):
            if not isinstance(control, dict):
                continue
            item = control.get("checked") if control.get("type") == "checkbox" else control.get("value")
            (notifications if key.startswith("notify_") else rules)[key] = item
    rules = rules if isinstance(rules, dict) else {}
    notifications = notifications if isinstance(notifications, dict) else {}
    normalized_rules = dict(DEFAULT_RULES)
    for key, default in DEFAULT_RULES.items():
        candidate = rules.get(key)
        if isinstance(default, bool):
            if type(candidate) is bool:
                normalized_rules[key] = candidate
        elif candidate is not None:
            try:
                number = Decimal(str(candidate))
                if number.is_finite() and number >= 0:
                    normalized_rules[key] = int(number) if number == number.to_integral_value() else number
            except (InvalidOperation, TypeError, ValueError):
                pass
    normalized_notifications = dict(DEFAULT_NOTIFICATIONS)
    for key in normalized_notifications:
        candidate = notifications.get(key)
        if type(candidate) is bool:
            normalized_notifications[key] = candidate
    return {
        "enabled": value.get("enabled") is True,
        "rules": normalized_rules,
        "notifications": normalized_notifications,
    }


def _normalized_name(value):
    return re.sub(r"[^a-z0-9]+", "", str(value or "").lower())


def _distance_km(lat1, lon1, lat2, lon2):
    lat1, lon1, lat2, lon2 = map(float, (lat1, lon1, lat2, lon2))
    latitude_delta = radians(lat2 - lat1)
    longitude_delta = radians(lon2 - lon1)
    haversine = (
        sin(latitude_delta / 2) ** 2
        + cos(radians(lat1))
        * cos(radians(lat2))
        * sin(longitude_delta / 2) ** 2
    )
    return 6371 * 2 * atan2(sqrt(haversine), sqrt(max(0, 1 - haversine)))


def _inventory_quote(pharmacy_id, order):
    requested_items = list(
        PurchaseMedicine.objects.filter(purchase_id=order.id)
        .defer("mongo_snapshot")
        .order_by("id")
    )
    if not requested_items:
        return None, "Order has no medicine line items."

    inventory = list(
        PharmacyMedicine.objects.filter(
            pharmacy_id=pharmacy_id,
            is_active=True,
        ).order_by("price", "id")
    )
    inventory_by_name = {}
    for item in inventory:
        normalized = _normalized_name(item.name)
        if normalized:
            inventory_by_name.setdefault(normalized, []).append(item)

    total = Decimal("0.00")
    for requested in requested_items:
        name = _normalized_name(requested.product_name)
        quantity = requested.quantity or 0
        if not name or quantity <= 0:
            return None, "A requested medicine has missing name or quantity."
        matched = None
        for item in inventory_by_name.get(name, []):
            try:
                available_quantity = int(str(item.quantity).strip())
            except (TypeError, ValueError):
                continue
            if available_quantity >= quantity:
                matched = item
                break
        if matched is None:
            return None, f"Insufficient active stock for {requested.product_name or 'a requested medicine'}."
        try:
            unit_price = Decimal(str(matched.price))
        except (InvalidOperation, TypeError, ValueError):
            return None, f"Inventory price is invalid for {requested.product_name or 'a requested medicine'}."
        if not unit_price.is_finite() or unit_price <= 0:
            return None, f"Inventory price is missing for {requested.product_name or 'a requested medicine'}."
        total += unit_price * quantity

    home_delivery = "pickup" not in str(order.delivery_type or "").lower()
    if home_delivery:
        total += Decimal("30.00")
    return total.quantize(Decimal("0.01")), ""


def pharmacy_autobid_subscription_active(pharmacy_id):
    subscription = (
        SellerSubscription.objects.filter(
            seller_type=SellerType.PHARMACY,
            seller_profile_id=pharmacy_id,
            is_active=True,
        )
        .order_by("-created_at")
        .first()
    )
    return bool(
        subscription
        and subscription.autobid_enabled
        and not subscription.is_expired
    )


def enforce_pharmacy_autobid_subscription(pharmacy_id):
    if pharmacy_autobid_subscription_active(pharmacy_id):
        return True

    settings_row = PharmacyAutoBidSettings.objects.filter(
        pharmacy_id=pharmacy_id
    ).first()
    if settings_row and (
        _read_auto_settings(settings_row.settings)["enabled"]
        or settings_row.enabled_since is not None
    ):
        settings = (
            dict(settings_row.settings)
            if isinstance(settings_row.settings, dict)
            else {}
        )
        settings["enabled"] = False
        settings_row.settings = settings
        settings_row.enabled_since = None
        settings_row.save(update_fields=["settings", "enabled_since", "updated_at"])
    return False


def process_pharmacy_auto_bids(pharmacy_id, order_id=None):
    if not enforce_pharmacy_autobid_subscription(pharmacy_id):
        return 0

    settings_row = PharmacyAutoBidSettings.objects.filter(
        pharmacy_id=pharmacy_id
    ).first()
    if not settings_row:
        return 0
    auto_settings = _read_auto_settings(settings_row.settings)
    if not auto_settings["enabled"]:
        return 0

    pharmacy = PharmacyProfile.objects.filter(pk=pharmacy_id).select_related("user").first()
    if not pharmacy:
        return 0

    now = timezone.now()
    if settings_row.enabled_since is None:
        settings_row.enabled_since = now
        settings_row.save(update_fields=["enabled_since", "updated_at"])
        return 0
    PharmacyBidding.objects.filter(
        pharmacy_id=pharmacy_id,
        is_auto_bid=True,
        is_active=True,
        bid_status=PharmacyBidStatus.PENDING,
        expires_at__lte=now,
    ).update(
        bid_status=PharmacyBidStatus.EXPIRED,
        is_active=False,
        updated_at=now,
    )

    orders = (
        UserPurchase.objects.filter(order_status=OrderStatusChoices.PENDING)
        .filter(
            Q(assigned_pharmacy_id=pharmacy_id)
            | Q(assigned_pharmacy__isnull=True)
        )
        .defer("prescriptions", "doctor_name", "patient_name")
        .select_related("address")
        .filter(created_at__gt=settings_row.enabled_since)
        .order_by("created_at", "id")
    )
    if order_id is not None:
        orders = orders.filter(pk=order_id)

    submitted = 0
    rules = auto_settings["rules"]
    notifications = auto_settings["notifications"]
    for candidate in orders.iterator():
        try:
            with transaction.atomic():
                locked_settings = (
                    PharmacyAutoBidSettings.objects.select_for_update()
                    .filter(pharmacy_id=pharmacy_id)
                    .first()
                )
                if not locked_settings:
                    return submitted
                auto_settings = _read_auto_settings(locked_settings.settings)
                if not auto_settings["enabled"] or locked_settings.enabled_since is None:
                    return submitted
                rules = auto_settings["rules"]
                notifications = auto_settings["notifications"]

                order = (
                    UserPurchase.objects.select_for_update(of=("self",))
                    .filter(pk=candidate.pk, order_status=OrderStatusChoices.PENDING)
                    .filter(
                        Q(assigned_pharmacy_id=pharmacy_id)
                        | Q(assigned_pharmacy__isnull=True)
                    )
                    .filter(created_at__gt=locked_settings.enabled_since)
                    .defer("prescriptions", "doctor_name", "patient_name")
                    .select_related("address")
                    .first()
                )
                if not order:
                    continue
                if PharmacyBidding.objects.filter(
                    pharmacy_id=pharmacy_id,
                    order_id=order.id,
                ).exists():
                    continue

                def notify_skip(message, paused=False):
                    notification_key = "notify_paused" if paused else "notify_skipped"
                    if not notifications[notification_key]:
                        return
                    try:
                        create_notification(
                            pharmacy.user,
                            "Auto Bid paused" if paused else "Auto Bid request skipped",
                            message,
                            "pharmacy_auto_bid_skip",
                            stable_notification_reference_id(pharmacy_id, order.id),
                            preference_field="offer_notifications",
                        )
                    except Exception:
                        logger.exception(
                            "Unable to notify pharmacy about skipped Auto Bid for order %s.",
                            order.id,
                        )

                delivery = str(order.delivery_type or "").lower()
                is_pickup = "pickup" in delivery
                if is_pickup and not rules["store_pickup"]:
                    notify_skip("Store pickup is disabled in Auto Bid settings.")
                    continue
                if not is_pickup and not rules["home_delivery"]:
                    notify_skip("Home delivery is disabled in Auto Bid settings.")
                    continue

                address = order.address
                if (
                    pharmacy.latitude is None
                    or pharmacy.longitude is None
                    or not address
                    or address.latitude is None
                    or address.longitude is None
                ):
                    logger.info("Auto Bid skipped order %s: location coordinates are missing.", order.id)
                    notify_skip("A pharmacy or customer location is missing; the delivery radius could not be checked.")
                    continue
                if not all(isfinite(float(value)) for value in (
                    pharmacy.latitude,
                    pharmacy.longitude,
                    address.latitude,
                    address.longitude,
                )):
                    logger.info("Auto Bid skipped order %s: location coordinates are invalid.", order.id)
                    notify_skip("A pharmacy or customer location is invalid; the delivery radius could not be checked.")
                    continue
                distance = _distance_km(
                    pharmacy.latitude,
                    pharmacy.longitude,
                    address.latitude,
                    address.longitude,
                )
                if Decimal(str(distance)) > Decimal(str(rules["radius_km"])):
                    notify_skip("The customer is outside the configured delivery radius.")
                    continue

                order_budget = order.final_amount or order.total_amount
                if order_budget is None:
                    notify_skip("The order has no customer budget.")
                    continue
                try:
                    order_budget = Decimal(str(order_budget))
                except (InvalidOperation, TypeError, ValueError):
                    notify_skip("The order budget is invalid.")
                    continue
                if not order_budget.is_finite():
                    notify_skip("The order budget is invalid.")
                    continue
                min_budget = Decimal(str(rules["min_budget"]))
                max_budget = Decimal(str(rules["max_budget"]))
                if order_budget < min_budget or order_budget > max_budget:
                    notify_skip("The customer budget is outside the configured Auto Bid range.")
                    continue

                if rules["business_hours_only"]:
                    local_time = timezone.localtime(now).time().replace(tzinfo=None)
                    if local_time.hour < 9 or local_time.hour >= 21:
                        notify_skip("Auto Bid is outside the configured business hours.")
                        continue

                overlapping = PharmacyBidding.objects.filter(
                    pharmacy_id=pharmacy_id,
                    is_active=True,
                    bid_status__in=[
                        PharmacyBidStatus.PENDING,
                        PharmacyBidStatus.ACCEPTED,
                    ],
                )
                if overlapping.filter(bid_status=PharmacyBidStatus.PENDING).count() >= int(rules["max_overlapping_bids"]):
                    notify_skip("Maximum overlapping bids reached.", paused=True)
                    continue
                if PharmacyBidding.objects.filter(
                    pharmacy_id=pharmacy_id,
                    is_auto_bid=True,
                    created_at__date=timezone.localdate(now),
                ).count() >= int(rules["max_bids_per_day"]):
                    notify_skip("Maximum Auto Bids per day reached.", paused=True)
                    continue

                quote, skip_reason = _inventory_quote(pharmacy_id, order)
                if quote is None or quote > order_budget:
                    if skip_reason:
                        logger.info("Auto Bid skipped order %s: %s", order.id, skip_reason)
                    notify_skip(skip_reason or "The inventory quote exceeds the customer budget.")
                    continue
                current_exposure = overlapping.aggregate(total=Sum("total_amount"))["total"] or Decimal("0.00")
                if current_exposure + quote > Decimal(str(rules["max_total_exposure"])):
                    notify_skip("Maximum total Auto Bid exposure reached.", paused=True)
                    continue

                bid = PharmacyBidding.objects.create(
                    order=order,
                    pharmacy=pharmacy,
                    bid_amount=quote,
                    bid_gst=Decimal("0.00"),
                    total_amount=quote,
                    delivery_time=int(rules["delivery_estimate_minutes"]),
                    remarks="Auto Bid · matched active inventory.",
                    bid_status=PharmacyBidStatus.PENDING,
                    is_active=True,
                    is_auto_bid=True,
                    expires_at=now + timedelta(minutes=int(rules["bid_validity_minutes"])),
                )
                submitted += 1
            if notifications["notify_submitted"]:
                try:
                    create_notification(
                        pharmacy.user,
                        "Auto Bid submitted",
                        f"An automatic bid was submitted for order #{order.id}.",
                        "pharmacy_auto_bid",
                        bid.id,
                        preference_field="offer_notifications",
                    )
                except Exception:
                    logger.exception("Unable to notify pharmacy about Auto Bid %s.", bid.id)
        except Exception:
            logger.exception(
                "Pharmacy Auto Bid processing failed for pharmacy %s and order %s.",
                pharmacy_id,
                candidate.pk,
            )
    return submitted


def process_auto_bids_for_order(order_id):
    for settings_row in PharmacyAutoBidSettings.objects.all().iterator():
        if _read_auto_settings(settings_row.settings)["enabled"]:
            process_pharmacy_auto_bids(settings_row.pharmacy_id, order_id=order_id)
