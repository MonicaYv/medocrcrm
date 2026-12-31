import json
import logging
from datetime import datetime, timedelta
from decimal import Decimal, InvalidOperation
from math import isfinite
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from django.core.exceptions import ObjectDoesNotExist
from django.db import transaction
from django.db.models import Q, Sum
from django.http import JsonResponse
from django.middleware.csrf import get_token
from django.shortcuts import render
from django.utils import timezone
from django.views.decorators.http import require_GET, require_http_methods

from appointments.models import (
    AppointmentStatus,
    DoctorAppointment,
    HealthIssue,
    HospitalAppointmentStatus,
    HospitalAppointments,
)
from dashboard.utils import dashboard_login_required, get_common_context
from registration.models import (
    DoctorProfile,
    DoctorSpeciality,
    HospitalProfile,
    LabProfile,
    PharmacyProfile,
    UserProfile,
)
from orders.models import (
    OrderStatusChoices,
    PurchaseMedicine,
    UserPurchase,
)
from services.models import (
    DoctorBidStatus,
    DoctorBidding,
    DoctorVisitCharge,
    HospitalBidStatus,
    HospitalBidding,
    PharmacyBidding,
    PharmacyBidStatus,
)
from settings.models import SellerSubscription, SellerType


HOSPITAL_BID_RESPONSE_WINDOW = timedelta(minutes=15)
logger = logging.getLogger(__name__)


def _reverse_geocode_city(latitude, longitude):
    query = urlencode({
        "lat": latitude,
        "lon": longitude,
        "format": "jsonv2",
        "addressdetails": 1,
        "zoom": 10,
    })
    request = Request(
        f"https://nominatim.openstreetmap.org/reverse?{query}",
        headers={
            "User-Agent": "MedOCRCRM/1.0",
            "Accept-Language": "en",
        },
    )
    try:
        with urlopen(request, timeout=5) as response:
            result = json.loads(response.read().decode("utf-8"))
    except (OSError, TimeoutError, UnicodeDecodeError, json.JSONDecodeError) as error:
        logger.warning("Nominatim city lookup failed: %s", error)
        return None, "City lookup is temporarily unavailable."

    address = result.get("address") if isinstance(result, dict) else None
    if not isinstance(address, dict):
        return None, "No city name was found for this GPS location."

    city = next(
        (
            address.get(key)
            for key in ("city", "town", "village", "municipality", "locality")
            if address.get(key)
        ),
        None,
    )
    district = address.get("state_district") or address.get("county")
    if not city:
        city = district
        district = None
    if not city:
        return None, "No city name was found for this GPS location."
    if district and district.casefold() != city.casefold():
        return f"{city}, {district}", None
    return city, None


def _pharmacy_location_name(pharmacy):
    if pharmacy.latitude is None or pharmacy.longitude is None:
        return None, None
    if pharmacy.gps_city_lookup_at is None:
        city_name, _error = _reverse_geocode_city(
            pharmacy.latitude,
            pharmacy.longitude,
        )
        pharmacy.gps_city_name = city_name or ""
        pharmacy.gps_city_lookup_at = timezone.now()
        pharmacy.save(update_fields=["gps_city_name", "gps_city_lookup_at"])
    if pharmacy.gps_city_name:
        return pharmacy.gps_city_name, None
    return None, "City lookup is unavailable for this GPS location."


def _pharmacy_offers_payload(user):
    pharmacy = PharmacyProfile.objects.filter(user=user).first()
    if not pharmacy:
        return [], {}

    bids = list(
        PharmacyBidding.objects.filter(pharmacy=pharmacy)
        .select_related("order", "order__user", "order__address")
        .defer(
            "order__prescriptions",
            "order__doctor_name",
            "order__patient_name",
        )
        .order_by("-created_at", "-id")
    )

    def customer_details(order):
        profile = None
        try:
            if order.user_id:
                profile = order.user.userprofile
        except ObjectDoesNotExist:
            pass
        address = order.address
        first = (
            getattr(profile, "first_name", None)
            or getattr(address, "first_name", None)
            or ""
        )
        last = (
            getattr(profile, "last_name", None)
            or getattr(address, "last_name", None)
            or ""
        )
        name = f"{first} {last}".strip() or f"Customer #{order.id}"
        phone = getattr(address, "phone_number", None) or getattr(order.user, "phone_number", "") or ""
        city = getattr(getattr(address, "city", None), "name", "")
        state = getattr(getattr(address, "state", None), "name", "")
        location = city or state or "Location not available"
        address_text = getattr(address, "address", "") or location
        return name, phone, location, address_text

    def prescription_label(medicines):
        return "Pending Review" if any(
            medicine.requires_prescription for medicine in medicines
        ) else "Not Required"

    def serialize(order, bid=None, tab=""):
        medicines = list(
            PurchaseMedicine.objects.filter(purchase=order)
            .defer("mongo_snapshot")
            .order_by("id")
        )
        med_items = [
            {
                "n": medicine.product_name or f"Medicine #{medicine.id}",
                "u": medicine.medicine_id or "",
                "q": medicine.quantity or 1,
                "p": float(medicine.price or 0),
                "ok": 1,
            }
            for medicine in medicines
        ]
        name, phone, location, address_text = customer_details(order)
        rx = prescription_label(medicines)
        stock = "Available" if med_items else "Unavailable"
        delivery_type = str(order.delivery_type or "regular").lower()
        fulfilment = "Store Pickup" if "pickup" in delivery_type else "Home Delivery"

        now = timezone.now()
        created_at = order.created_at
        if timezone.is_aware(now) and timezone.is_naive(created_at):
            created_at = timezone.make_aware(
                created_at, timezone.get_current_timezone()
            )
        elapsed = max(0, int((now - created_at).total_seconds() // 60))
        left = max(0, 60 - elapsed)
        if bid:
            left = max(0, bid.delivery_time - elapsed)

        status = "Open"
        if bid:
            if bid.bid_status == PharmacyBidStatus.PENDING:
                status = "Submitted"
            elif bid.bid_status == PharmacyBidStatus.ACCEPTED:
                status = "Submitted"
            elif bid.bid_status == PharmacyBidStatus.REJECTED:
                status = "Rejected"
            elif bid.bid_status == PharmacyBidStatus.CANCELLED:
                status = "Withdrawn"
            elif bid.bid_status == PharmacyBidStatus.EXPIRED:
                status = "Expired"

        if tab == "accepted":
            status = "In progress"
            if order.order_status == OrderStatusChoices.SHIPPED:
                status = "Out for Delivery"
            elif order.order_status == OrderStatusChoices.DELIVERED:
                status = "Won"

        budget = float(order.final_amount or order.total_amount or 0)
        bid_amount = float(bid.total_amount) if bid else None
        local_created = (
            timezone.localtime(created_at)
            if timezone.is_aware(created_at)
            else created_at
        )
        tags = [
            [rx, "g" if rx == "Verified" or rx == "Not Required" else "a"],
            [stock, "g" if stock == "Available" else "a"],
        ]

        reason = ""
        if bid and bid.bid_status == PharmacyBidStatus.REJECTED:
            reason = bid.remarks or "Customer selected another quotation."
        elif bid and bid.bid_status == PharmacyBidStatus.EXPIRED:
            reason = "The automatic bid expired after its configured validity period."

        return {
            "id": f"BID-{bid.id}" if bid else f"REQ-{order.id}",
            "order_id": order.id,
            "bid_id": bid.id if bid else None,
            "time": local_created.strftime("%I:%M %p"),
            "name": name,
            "loc": location,
            "km": 0,
            "ph": phone,
            "call_phone": phone,
            "note": order.notes or "",
            "med": med_items[0]["n"] if med_items else "No medicines listed",
            "sub": ", ".join(item["n"] for item in med_items[1:3]) if len(med_items) > 1 else "",
            "tags": tags,
            "meds": med_items,
            "svc": fulfilment,
            "budget": budget,
            "bid": bid_amount,
            "left": left,
            "status": status,
            "tab": tab,
            "rx": rx,
            "timing": f"{bid.delivery_time} min" if bid else "Pending quote",
            "stock": stock,
            "address": address_text,
            "accepted_at": local_created.strftime("%d %b %Y, %I:%M %p")
            if tab == "accepted" and bid
            else "",
            "orderStatus": (
                "Out for Delivery"
                if order.order_status == OrderStatusChoices.SHIPPED
                else "Delivered"
                if order.order_status == OrderStatusChoices.DELIVERED
                else "Preparing Order"
            ),
            "reason": reason,
        }

    active_order_ids = set(
        bid.order_id
        for bid in bids
        if bid.bid_status in (
            PharmacyBidStatus.PENDING,
            PharmacyBidStatus.ACCEPTED,
        )
    )
    new_orders = (
        UserPurchase.objects.filter(order_status=OrderStatusChoices.PENDING)
        .filter(Q(assigned_pharmacy=pharmacy) | Q(assigned_pharmacy__isnull=True))
        .exclude(id__in=active_order_ids)
        .select_related("user", "address", "address__city", "address__state")
        .defer("prescriptions", "doctor_name", "patient_name")
        .prefetch_related("medicines")
        .order_by("-created_at", "-id")
    )
    new_requests = [serialize(order, tab="new") for order in new_orders]

    mine_bids = [
        serialize(bid.order, bid=bid, tab="mine")
        for bid in bids
        if bid.bid_status in (PharmacyBidStatus.PENDING,)
    ]
    accepted_bids = [
        serialize(bid.order, bid=bid, tab="accepted")
        for bid in bids
        if bid.bid_status == PharmacyBidStatus.ACCEPTED
    ]
    rejected_bids = [
        serialize(bid.order, bid=bid, tab="rejected")
        for bid in bids
        if bid.bid_status in (
            PharmacyBidStatus.REJECTED,
            PharmacyBidStatus.CANCELLED,
            PharmacyBidStatus.EXPIRED,
        )
    ]

    settings_row = PharmacyAutoBidSettings.objects.filter(pharmacy_id=pharmacy.id).first()
    auto_bid_settings = settings_row.settings if settings_row else {}
    return (
        new_requests + mine_bids + accepted_bids + rejected_bids,
        auto_bid_settings,
    )


def _hospital_bid_deadline(appointment):
    """Return the response deadline for time-limited hospital requests."""
    if (appointment.service_mode or "").strip().lower() != "emergency":
        return None
    created_at = appointment.created_at
    if timezone.is_naive(created_at):
        created_at = timezone.make_aware(created_at, timezone.get_current_timezone())
    return created_at + HOSPITAL_BID_RESPONSE_WINDOW


def _hospital_request_is_expired(appointment, now=None):
    deadline = _hospital_bid_deadline(appointment)
    return bool(deadline and deadline <= (now or timezone.now()))

from .models import (
    HospitalAutoBidSettings,
    HospitalBidDraft,
    HospitalBidMetadata,
    DoctorBidProposal,
    PharmacyAutoBidSettings,
)
from .pharmacy_autobid import (
    _read_auto_settings,
    enforce_pharmacy_autobid_subscription,
    pharmacy_autobid_subscription_active,
    process_pharmacy_auto_bids,
)


# Create your views here.
@dashboard_login_required
def offers_view(request):
    user = request.user_obj
    context = get_common_context(request, user)
    if user.user_type == "pharmacy":
        pharmacy_profile = PharmacyProfile.objects.filter(user=user).first()
        context["csrf_token"] = get_token(request)
        context["offer_requests"] = _pharmacy_offers_payload(user)[0]
        context["pharmacy_profile"] = pharmacy_profile
        return render(request, "pharmacy_offers.html", context)

    elif user.user_type == "doctor":
        context["doctor_profile"] = DoctorProfile.objects.filter(
            user=user
        ).first()
        context["auto_bid_enabled"] = _autobid_is_enabled(
            context["doctor_profile"]
        )
        return render(request, "doctor_offers.html", context)

    elif user.user_type == "hospital":
        context["csrf_token"] = get_token(request)
        return render(request, "hospital_offers.html", context)

    elif user.user_type == "lab":
        lab_profile = LabProfile.objects.select_related("city", "state").filter(
            user=user
        ).first()
        context["lab_profile"] = lab_profile
        return render(request, "lab_offers.html", context)


def _hospital_for_request(request):
    if request.user_obj.user_type != "hospital":
        return None
    return HospitalProfile.objects.filter(user=request.user_obj).first()


def _parse_bid_fields(data):
    try:
        amount_value = data.get("bid_amount")
        amount = Decimal(str(amount_value)) if amount_value not in (None, "") else None
    except (InvalidOperation, TypeError, ValueError):
        return None, None, None, None, "Enter a valid bid amount."

    if amount is not None and (
        not amount.is_finite()
        or amount <= 0
        or amount > Decimal("99999999.99")
    ):
        return None, None, None, None, "Bid amount must be greater than zero."

    date_value = data.get("available_date") or None
    time_value = data.get("available_time") or None
    try:
        available_date = (
            datetime.strptime(date_value, "%Y-%m-%d").date()
            if date_value
            else None
        )
    except (TypeError, ValueError):
        return None, None, None, None, "Choose a valid available date."

    try:
        available_time = None
        if time_value:
            for time_format in ("%H:%M", "%I:%M %p"):
                try:
                    available_time = datetime.strptime(time_value, time_format).time()
                    break
                except ValueError:
                    continue
            if available_time is None:
                return None, None, None, None, "Choose a valid available time."
    except TypeError:
        return None, None, None, None, "Choose a valid available time."

    department = str(data.get("department") or "").strip()
    remarks = str(data.get("remarks") or "").strip()
    if len(department) > 150 or len(remarks) > 255:
        return None, None, None, None, "Bid details are too long."
    return amount, available_date, available_time, (department, remarks), None


def _local_datetime(value):
    return timezone.localtime(value) if timezone.is_aware(value) else value


def _dialable_phone(phone, country_code=""):
    value = str(phone or "").strip()
    digits = "".join(character for character in value if character.isdigit())
    if not 7 <= len(digits) <= 15:
        return ""
    if value.startswith("+"):
        return f"+{digits}"

    country_digits = "".join(
        character for character in str(country_code or "") if character.isdigit()
    )
    if country_digits and len(digits) <= 10:
        digits = f"{country_digits}{digits}"
        return f"+{digits}" if len(digits) <= 15 else ""
    if country_digits and digits.startswith(country_digits):
        return f"+{digits}"
    if not 7 <= len(digits) <= 15:
        return ""
    return digits


def _customer_call_phone(
    phone,
    country_code="",
    bid_status="",
    appointment_status="",
):
    if appointment_status != HospitalAppointmentStatus.PENDING and bid_status not in (
        HospitalBidStatus.ACCEPTED,
        HospitalBidStatus.COMPLETED,
    ):
        return ""
    return _dialable_phone(phone, country_code)


def _serialize_appointment(appointment, bid=None, draft=None):
    patient = None
    try:
        patient = appointment.user.userprofile
    except UserProfile.DoesNotExist:
        pass

    address = appointment.address
    customer_name = " ".join(
        part
        for part in (
            getattr(patient, "first_name", None)
            or getattr(address, "first_name", None),
            getattr(patient, "last_name", None)
            or getattr(address, "last_name", None),
        )
        if part
    ) or "Customer"
    phone = getattr(address, "phone_number", None) or appointment.user.phone_number or ""
    masked_phone = f"xxxx-xx-{phone[-4:]}" if phone else "Not provided"
    call_phone = _customer_call_phone(
        phone,
        getattr(appointment.user, "phone_country_code", ""),
        bid.bid_status if bid else "",
        appointment.status,
    )
    address_parts = [
        getattr(address, "address", None),
        getattr(getattr(address, "city", None), "name", None),
        getattr(getattr(address, "state", None), "name", None),
        getattr(address, "pincode", None),
    ]
    appointment_date = appointment.preferred_date_from or appointment.created_at
    local_appointment_date = _local_datetime(appointment_date)
    date_to = appointment.preferred_date_to
    local_date_to = _local_datetime(date_to) if date_to else date_to
    bid_deadline = _hospital_bid_deadline(appointment)
    is_expired = bool(bid_deadline and bid_deadline <= timezone.now())
    service_name = (
        appointment.description.description
        if appointment.description
        else appointment.category.name
        if appointment.category
        else appointment.service_type.name
        if appointment.service_type
        else "Healthcare service"
    )
    category_name = appointment.category.name if appointment.category else "General"
    service_mode = (appointment.service_mode or "").strip().lower()
    priority = "Urgent" if service_mode in ("emergency", "urgent") else "Standard"
    preferred_mode = (appointment.preferred_mode or "").strip().lower()
    mode_label = (
        "Home Visit"
        if preferred_mode in ("home", "home-service", "home visit")
        else "Hospital Visit"
    )
    amount = (
        bid.total_bid_amount
        if bid
        else draft.bid_amount
        if draft and draft.bid_amount is not None
        else None
    )
    metadata = HospitalBidMetadata.objects.filter(bid_id=bid.id).first() if bid else None
    return {
        "id": appointment.id,
        "request_id": f"REQ-H{appointment.id}",
        "customer": customer_name,
        "initials": "".join(part[0] for part in customer_name.split()[:2]).upper(),
        "age": getattr(patient, "age", None),
        "gender": getattr(patient, "gender", "") or "",
        "phone": masked_phone,
        "call_phone": call_phone,
        "service": service_name,
        "category": category_name,
        "mode": mode_label,
        "priority": priority,
        "date": local_appointment_date.date().isoformat(),
        "date_to": local_date_to.date().isoformat()
        if local_date_to
        else "",
        "time": local_appointment_date.strftime("%I:%M %p"),
        "date_label": local_appointment_date.strftime("%d %b %Y"),
        "budget": str(appointment.budget) if appointment.budget is not None else None,
        "status": "Old" if not bid and is_expired else appointment.status,
        "service_mode": appointment.service_mode or "",
        "room": appointment.bed_room.name if appointment.bed_room else "",
        "address": ", ".join(part for part in address_parts if part),
        "requirement": appointment.description.description
        if appointment.description
        else "",
        "created_at": appointment.created_at.isoformat(),
        "bid_deadline": bid_deadline.isoformat() if bid_deadline else "",
        "is_expired": is_expired,
        "updated_at": appointment.updated_at.isoformat(),
        "bid_id": bid.id if bid else None,
        "bid_amount": str(amount) if amount is not None else None,
        "bid_status": bid.bid_status if bid else "",
        "bid_created_at": bid.created_at.isoformat() if bid else "",
        "available_date": (
            metadata.available_date.isoformat()
            if metadata and metadata.available_date
            else draft.available_date.isoformat()
            if draft and draft.available_date
            else ""
        ),
        "available_time": (
            metadata.available_time.strftime("%H:%M")
            if metadata and metadata.available_time
            else draft.available_time.strftime("%H:%M")
            if draft and draft.available_time
            else ""
        ),
        "department": (
            metadata.department
            if metadata
            else draft.department
            if draft
            else ""
        ),
        "remarks": bid.remarks if bid else draft.remarks if draft else "",
        "final_amount": (
            str(appointment.accepted_total_amount)
            if appointment.accepted_total_amount is not None
            else str(appointment.accepted_bid.total_bid_amount)
            if appointment.accepted_bid_id
            else None
        ),
        "completed_at": appointment.updated_at.isoformat()
        if appointment.status == HospitalAppointmentStatus.COMPLETED
        else "",
    }


def _hospital_offers_payload(hospital):
    bid_rows = list(
        HospitalBidding.objects.filter(hospital=hospital)
        .select_related(
            "appointment__user__userprofile",
            "appointment__address__city",
            "appointment__address__state",
            "appointment__description",
            "appointment__category",
            "appointment__service_type",
            "appointment__bed_room",
            "appointment__accepted_bid",
        )
        .order_by("-created_at", "-id")
    )
    drafts = {
        draft.appointment_id: draft
        for draft in HospitalBidDraft.objects.filter(hospital_id=hospital.id)
    }
    active_bid_by_appointment = {}
    for bid in bid_rows:
        if (
            bid.appointment_id not in active_bid_by_appointment
            and bid.bid_status
            in (HospitalBidStatus.PENDING, HospitalBidStatus.ACCEPTED)
        ):
            active_bid_by_appointment[bid.appointment_id] = bid

    new_appointments = HospitalAppointments.objects.filter(
        status=HospitalAppointmentStatus.PENDING
    ).select_related(
        "user__userprofile",
        "address__city",
        "address__state",
        "description",
        "category",
        "service_type",
        "bed_room",
        "accepted_bid",
    ).order_by("-created_at", "-id")
    new_requests = [
        _serialize_appointment(
            appointment,
            draft=drafts.get(appointment.id),
        )
        for appointment in new_appointments
        if appointment.id not in active_bid_by_appointment
    ]

    my_bids = [
        _serialize_appointment(bid.appointment, bid=bid)
        for bid in bid_rows
    ]
    accepted_appointments = HospitalAppointments.objects.filter(
        accepted_hospital=hospital,
        status=HospitalAppointmentStatus.ACCEPTED,
    ).select_related(
        "user__userprofile",
        "address__city",
        "address__state",
        "description",
        "category",
        "service_type",
        "bed_room",
        "accepted_bid",
    ).order_by("-updated_at", "-id")
    completed_appointments = HospitalAppointments.objects.filter(
        accepted_hospital=hospital,
        status=HospitalAppointmentStatus.COMPLETED,
    ).select_related(
        "user__userprofile",
        "address__city",
        "address__state",
        "description",
        "category",
        "service_type",
        "bed_room",
        "accepted_bid",
    ).order_by("-updated_at", "-id")
    accepted = [
        _serialize_appointment(appointment, bid=appointment.accepted_bid)
        for appointment in accepted_appointments
    ]
    completed = [
        _serialize_appointment(appointment, bid=appointment.accepted_bid)
        for appointment in completed_appointments
    ]

    today = timezone.localdate()
    week_start = today - timedelta(days=today.weekday())
    submitted_today = sum(
        1 for bid in bid_rows if _local_datetime(bid.created_at).date() == today
    )
    week_bids = [
        bid
        for bid in bid_rows
        if _local_datetime(bid.created_at).date() >= week_start
    ]
    answered_bids = [
        bid
        for bid in week_bids
        if bid.bid_status
        in (
            HospitalBidStatus.ACCEPTED,
            HospitalBidStatus.REJECTED,
            HospitalBidStatus.CANCELLED,
            HospitalBidStatus.COMPLETED,
        )
    ]
    won_bids = sum(
        1
        for bid in answered_bids
        if bid.bid_status in (HospitalBidStatus.ACCEPTED, HospitalBidStatus.COMPLETED)
    )
    lost_bids = sum(
        1
        for bid in answered_bids
        if bid.bid_status in (HospitalBidStatus.REJECTED, HospitalBidStatus.CANCELLED)
    )
    awaiting_bids = sum(
        1 for bid in bid_rows if bid.bid_status == HospitalBidStatus.PENDING
    )
    settings_record = HospitalAutoBidSettings.objects.filter(
        hospital_id=hospital.id
    ).first()
    subscription = (
        SellerSubscription.objects.filter(
            seller_type=SellerType.HOSPITAL,
            seller_profile_id=hospital.id,
            is_active=True,
        )
        .order_by("-created_at")
        .first()
    )
    auto_bid_enabled = bool(
        subscription
        and subscription.autobid_enabled
        and not subscription.is_expired
    )
    return {
        "new_requests": new_requests,
        "my_bids": my_bids,
        "accepted": accepted,
        "completed": completed,
        "drafts": [
            {
                "appointment_id": draft.appointment_id,
                "bid_amount": str(draft.bid_amount) if draft.bid_amount else "",
                "available_date": draft.available_date.isoformat()
                if draft.available_date
                else "",
                "available_time": draft.available_time.strftime("%H:%M")
                if draft.available_time
                else "",
                "department": draft.department,
                "remarks": draft.remarks,
            }
            for draft in drafts.values()
        ],
        "settings": settings_record.settings if settings_record else {},
        "auto_bid_enabled": auto_bid_enabled,
        "stats": {
            "new_requests": len(new_requests),
            "my_bids": len(my_bids),
            "accepted": len(accepted),
            "completed": len(completed),
            "submitted_today": submitted_today,
            "awaiting": awaiting_bids,
            "unattended": sum(
                1 for appointment in new_requests
                if appointment["id"] not in drafts
            ),
            "answered": len(answered_bids),
            "wins": won_bids,
            "lost": lost_bids,
            "withdrawn": sum(
                1
                for bid in bid_rows
                if bid.bid_status == HospitalBidStatus.CANCELLED
            ),
            "win_rate": round(won_bids * 100 / len(answered_bids), 1)
            if answered_bids
            else 0,
        },
        "hospital_name": hospital.hospital_name or "Hospital",
        "hospital_location": ", ".join(
            part for part in (
                hospital.city.name if hospital.city else "",
                hospital.state.name if hospital.state else "",
            ) if part
        ),
        "today": today.isoformat(),
    }


def _validate_auto_bid_settings(settings_data):
    boolean_keys = {
        "visitHospital",
        "homeVisit",
        "patientMatchesSpecialty",
        "regularService",
        "quickService",
        "consultationModeSupported",
        "withinServiceRadius",
        "matchesRequestedSlot",
        "onlyVerifiedPatients",
        "budgetAcceptable",
        "excludeBlacklistedUsers",
        "allRulesMustMatch",
        "notifySubmitted",
        "notifyAccepted",
        "notifySkipped",
        "notifyPaused",
    }
    allowed_keys = boolean_keys | {
        "radiusKm",
        "startTime",
        "endTime",
        "availableDays",
        "maxDailyBids",
    }
    if set(settings_data) - allowed_keys:
        return None, "Auto Bid settings contain an unknown option."
    for key in boolean_keys & settings_data.keys():
        if type(settings_data[key]) is not bool:
            return None, "Auto Bid checkboxes must be true or false."

    radius = settings_data.get("radiusKm")
    if radius is not None and (type(radius) is not int or not 1 <= radius <= 100):
        return None, "Service radius must be between 1 and 100 km."
    daily_limit = settings_data.get("maxDailyBids")
    if daily_limit is not None and (
        type(daily_limit) is not int or not 1 <= daily_limit <= 50
    ):
        return None, "Maximum auto bids per day must be between 1 and 50."

    days = settings_data.get("availableDays")
    if days is not None and (
        not isinstance(days, list)
        or len(days) > 7
        or not all(isinstance(day, str) for day in days)
        or len(set(days)) != len(days)
        or not set(days).issubset({"Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"})
    ):
        return None, "Choose valid availability days."
    for key in ("startTime", "endTime"):
        value = settings_data.get(key)
        if value is not None:
            try:
                datetime.strptime(value, "%I:%M %p")
            except (TypeError, ValueError):
                return None, "Choose a valid daily availability time."
    return settings_data, None


@require_http_methods(["GET", "POST"])
@dashboard_login_required
def hospital_offers_api(request):
    hospital = _hospital_for_request(request)
    if hospital is None:
        return JsonResponse(
            {"success": False, "message": "A hospital profile is required."},
            status=403,
        )

    if request.method == "GET":
        return JsonResponse({"success": True, **_hospital_offers_payload(hospital)})

    try:
        data = json.loads(request.body or "{}")
    except (json.JSONDecodeError, UnicodeDecodeError):
        return JsonResponse(
            {"success": False, "message": "Request body must be valid JSON."},
            status=400,
        )
    if not isinstance(data, dict):
        return JsonResponse(
            {"success": False, "message": "Request body must be a JSON object."},
            status=400,
        )

    action = data.get("action")
    if action == "save_settings":
        settings_data = data.get("settings")
        if not isinstance(settings_data, dict):
            return JsonResponse(
                {"success": False, "message": "Settings must be a JSON object."},
                status=400,
            )
        settings_data, error = _validate_auto_bid_settings(settings_data)
        if error:
            return JsonResponse({"success": False, "message": error}, status=400)
        with transaction.atomic():
            record, _ = HospitalAutoBidSettings.objects.select_for_update().get_or_create(
                hospital_id=hospital.id,
            )
            record.settings = settings_data
            record.save(update_fields=["settings", "updated_at"])
        return JsonResponse({"success": True, "message": "Auto Bid rules saved."})

    if action == "save_bid_metadata":
        try:
            bid_id = int(data.get("bid_id"))
        except (TypeError, ValueError):
            return JsonResponse(
                {"success": False, "message": "A valid bid is required."},
                status=400,
            )
        _, available_date, available_time, details, error = _parse_bid_fields(data)
        if error:
            return JsonResponse({"success": False, "message": error}, status=400)
        department, remarks = details
        bid = HospitalBidding.objects.filter(
            id=bid_id,
            hospital=hospital,
        ).first()
        if bid is None:
            return JsonResponse(
                {"success": False, "message": "This bid could not be found."},
                status=404,
            )
        HospitalBidMetadata.objects.update_or_create(
            bid_id=bid.id,
            defaults={
                "available_date": available_date,
                "available_time": available_time,
                "department": department,
            },
        )
        if remarks:
            bid.remarks = remarks
            bid.save(update_fields=["remarks"])
        HospitalBidDraft.objects.filter(
            hospital_id=hospital.id,
            appointment_id=bid.appointment_id,
        ).delete()
        return JsonResponse({"success": True, "message": "Bid details saved."})

    if action != "save_draft":
        return JsonResponse(
            {"success": False, "message": "Choose a valid Offers action."},
            status=400,
        )

    try:
        appointment_id = int(data.get("appointment_id"))
    except (TypeError, ValueError):
        return JsonResponse(
            {"success": False, "message": "A valid request is required."},
            status=400,
        )

    amount, available_date, available_time, details, error = _parse_bid_fields(data)
    if error:
        return JsonResponse({"success": False, "message": error}, status=400)
    department, remarks = details
    with transaction.atomic():
        appointment = HospitalAppointments.objects.select_for_update().filter(
            id=appointment_id,
            status=HospitalAppointmentStatus.PENDING,
        ).first()
        if appointment is None:
            return JsonResponse(
                {"success": False, "message": "This request is no longer available."},
                status=404,
            )
        if _hospital_request_is_expired(appointment):
            return JsonResponse(
                {"success": False, "message": "This emergency request has expired and can no longer receive bids."},
                status=409,
            )
        HospitalBidDraft.objects.update_or_create(
            hospital_id=hospital.id,
            appointment_id=appointment.id,
            defaults={
                "bid_amount": amount,
                "available_date": available_date,
                "available_time": available_time,
                "department": department,
                "remarks": remarks,
            },
        )
    return JsonResponse({"success": True, "message": "Bid draft saved."})


def _patient_name(appointment):
    try:
        profile = appointment.user.userprofile
    except ObjectDoesNotExist:
        return "Patient"
    return " ".join(
        part for part in [profile.first_name, profile.last_name] if part
    ).strip() or "Patient"


def _appointment_purpose(appointment, issues, specialities):
    details = (appointment.description or "").strip()
    if details:
        return details

    issue_names = [
        issues[issue_id]
        for issue_id in appointment.health_issue_ids or []
        if issue_id in issues
    ]
    if issue_names:
        return ", ".join(issue_names)

    speciality_names = [
        specialities[speciality_id]
        for speciality_id in appointment.specialization_ids or []
        if speciality_id in specialities
    ]
    return ", ".join(speciality_names) or "Consultation"


def _doctor_format_datetime(value):
    if not value:
        return "", "", ""
    if timezone.is_naive(value):
        value = timezone.make_aware(value, timezone.get_current_timezone())
    local_value = timezone.localtime(value)
    return (
        local_value.strftime("%d %b %Y, %I:%M %p"),
        local_value.strftime("%Y-%m-%d"),
        local_value.strftime("%H:%M"),
    )


def _doctor_address_label(address):
    if not address:
        return ""
    pieces = [
        address.address,
        address.city.name if address.city else "",
        address.state.name if address.state else "",
    ]
    return ", ".join(piece for piece in pieces if piece)


def _serialize_doctor_appointment(appointment, issues, specialities):
    scheduled, scheduled_date, scheduled_time = _doctor_format_datetime(
        appointment.preferred_date_time
    )
    patient_name = _patient_name(appointment)
    purpose = _appointment_purpose(appointment, issues, specialities)
    address = appointment.address
    return {
        "id": appointment.id,
        "request_id": f"REQ-{appointment.id}",
        "patient_name": patient_name,
        "username": patient_name,
        "initials": "".join(
            word[0] for word in patient_name.split()[:2] if word
        ).upper(),
        "purpose": purpose,
        "description": appointment.description or purpose,
        "health_issue": ", ".join(
            issues[issue_id]
            for issue_id in appointment.health_issue_ids or []
            if issue_id in issues
        ) or purpose,
        "speciality": ", ".join(
            specialities[speciality_id]
            for speciality_id in appointment.specialization_ids or []
            if speciality_id in specialities
        ),
        "budget": str(appointment.budget or Decimal("0.00")),
        "consultation_mode": appointment.consultation_type or "",
        "service_type": appointment.service_type or "",
        "scheduled_at": scheduled,
        "scheduled_date": scheduled_date,
        "scheduled_time": scheduled_time,
        "requested_at": _doctor_format_datetime(appointment.created_at)[0],
        "location": _doctor_address_label(address),
        "status": appointment.status,
        "created_at": appointment.created_at.isoformat(),
    }


def _serialize_doctor_bid(bid, issues, specialities, proposal=None):
    item = _serialize_doctor_appointment(
        bid.appointment, issues, specialities
    )
    item.update({
        "bid_id": bid.id,
        "bid_number": f"BID-{bid.id}",
        "service_charges": str(bid.service_charges),
        "visit_charges": str(bid.visit_charges),
        "total_bid_amount": str(bid.total_bid_amount),
        "remarks": bid.remarks or "",
        "bid_status": bid.bid_status,
        "status": (
            bid.get_bid_status_display()
            if bid.bid_status == DoctorBidStatus.ACCEPTED
            and (bid.appointment.status or "").lower() == "pending"
            else bid.appointment.status or bid.get_bid_status_display()
        ),
        "submitted_at": _doctor_format_datetime(bid.created_at)[0],
        "proposal_mode": (
            proposal.consultation_mode
            if proposal else item["consultation_mode"]
        ),
        "proposal_date": (
            _doctor_format_datetime(proposal.proposed_date_time)[1]
            if proposal else item["scheduled_date"]
        ),
        "proposal_time": (
            _doctor_format_datetime(proposal.proposed_date_time)[2]
            if proposal else item["scheduled_time"]
        ),
        "proposed_at": (
            _doctor_format_datetime(proposal.proposed_date_time)[0]
            if proposal else item["scheduled_at"]
        ),
        "note_to_patient": proposal.note_to_patient if proposal else "",
        "is_editable": (
            bid.bid_status == DoctorBidStatus.PENDING and bid.is_active
        ),
        "accepted_at": (
            _doctor_format_datetime(bid.updated_at)[0]
            if bid.bid_status == DoctorBidStatus.ACCEPTED else ""
        ),
        "completed_at": (
            _doctor_format_datetime(bid.updated_at)[0]
            if bid.bid_status == DoctorBidStatus.COMPLETED else ""
        ),
    })
    return item


def _doctor_offers_payload(doctor):
    pending_bids = DoctorBidding.objects.filter(
        doctor=doctor,
        is_active=True,
        bid_status__in=[DoctorBidStatus.PENDING, DoctorBidStatus.ACCEPTED],
    )
    request_queryset = (
        DoctorAppointment.objects.select_related(
            "user__userprofile",
            "address__city",
            "address__state",
        )
        .filter(status=AppointmentStatus.PENDING)
        .exclude(id__in=pending_bids.values("appointment_id"))
        .order_by("-created_at")
    )
    my_bids_queryset = DoctorBidding.objects.filter(doctor=doctor).exclude(
        bid_status__in=[
            DoctorBidStatus.ACCEPTED,
            DoctorBidStatus.COMPLETED,
        ]
    )
    accepted_queryset = DoctorBidding.objects.filter(
        doctor=doctor,
        bid_status=DoctorBidStatus.ACCEPTED,
    )
    completed_queryset = DoctorBidding.objects.filter(
        doctor=doctor,
        bid_status=DoctorBidStatus.COMPLETED,
    )
    rejected_queryset = DoctorBidding.objects.filter(
        doctor=doctor,
        bid_status=DoctorBidStatus.REJECTED,
    )
    counts = {
        "new_requests": request_queryset.count(),
        "my_bids": my_bids_queryset.count(),
        "accepted": accepted_queryset.count(),
        "rejected": rejected_queryset.count(),
        "completed": completed_queryset.count(),
    }
    requests = list(request_queryset)
    bids = list(
        DoctorBidding.objects.select_related(
            "appointment__user__userprofile",
            "appointment__address__city",
            "appointment__address__state",
        )
        .filter(doctor=doctor)
        .order_by("-created_at", "-id")
    )
    appointments = requests + [bid.appointment for bid in bids]
    issue_ids = {
        issue_id
        for appointment in appointments
        for issue_id in (appointment.health_issue_ids or [])
    }
    speciality_ids = {
        speciality_id
        for appointment in appointments
        for speciality_id in (appointment.specialization_ids or [])
    }
    issues = dict(
        HealthIssue.objects.filter(id__in=issue_ids).values_list("id", "name")
    )
    specialities = dict(
        DoctorSpeciality.objects.filter(id__in=speciality_ids).values_list(
            "id", "name"
        )
    )
    proposal_by_bid_id = {
        proposal.bid_id: proposal
        for proposal in DoctorBidProposal.objects.filter(
            bid_id__in=[bid.id for bid in bids]
        )
    }

    my_bids = [
        bid for bid in bids
        if bid.bid_status not in {
            DoctorBidStatus.ACCEPTED,
            DoctorBidStatus.COMPLETED,
        }
    ]
    accepted = [
        bid for bid in bids
        if bid.bid_status == DoctorBidStatus.ACCEPTED
    ]
    completed = [
        bid for bid in bids
        if bid.bid_status == DoctorBidStatus.COMPLETED
    ]
    rejected = [
        bid for bid in bids
        if bid.bid_status == DoctorBidStatus.REJECTED
    ]

    def serialize_bid(bid):
        return _serialize_doctor_bid(
            bid, issues, specialities, proposal_by_bid_id.get(bid.id)
        )

    available_modes = [
        charge.visit_type.name
        for charge in DoctorVisitCharge.objects.filter(doctor=doctor)
        .select_related("visit_type")
        .order_by("visit_type__name")
    ]

    today = timezone.localdate()
    week_start = today - timedelta(days=today.weekday())
    week_end = week_start + timedelta(days=7)
    doctor_bids = DoctorBidding.objects.filter(doctor=doctor)
    completed_amount = doctor_bids.filter(
        bid_status=DoctorBidStatus.COMPLETED
    ).aggregate(total=Sum("total_bid_amount"))["total"] or Decimal("0.00")
    bid_total = doctor_bids.count()
    accepted_total = doctor_bids.filter(
        bid_status__in=[
            DoctorBidStatus.ACCEPTED,
            DoctorBidStatus.COMPLETED,
        ]
    ).count()

    return {
        "requests": [
            _serialize_doctor_appointment(row, issues, specialities)
            for row in requests
        ],
        "my_bids": [serialize_bid(bid) for bid in my_bids],
        "accepted": [serialize_bid(bid) for bid in accepted],
        "rejected": [serialize_bid(bid) for bid in rejected],
        "completed": [serialize_bid(bid) for bid in completed],
        "available_modes": list(dict.fromkeys(available_modes)),
        "counts": counts,
        "stats": {
            "active_requests": counts["new_requests"],
            "submitted_today": doctor_bids.filter(
                created_at__date=today
            ).count(),
            "won_this_week": doctor_bids.filter(
                bid_status__in=[
                    DoctorBidStatus.ACCEPTED,
                    DoctorBidStatus.COMPLETED,
                ],
                updated_at__date__gte=week_start,
                updated_at__date__lt=week_end,
            ).count(),
            "lost_expired": doctor_bids.filter(
                bid_status__in=[
                    DoctorBidStatus.REJECTED,
                    DoctorBidStatus.EXPIRED,
                    DoctorBidStatus.CANCELLED,
                ]
            ).count(),
            "completed_amount": str(completed_amount),
            "win_rate": round(
                accepted_total * 100 / bid_total, 1
            ) if bid_total else 0,
        },
    }


def _autobid_is_enabled(doctor):
    if not doctor:
        return False
    subscription = SellerSubscription.objects.filter(
        seller_type=SellerType.DOCTOR,
        seller_profile_id=doctor.id,
        is_active=True,
    ).order_by("-created_at").first()
    if not subscription or not subscription.autobid_enabled:
        return False
    expiry_date = subscription.expiry_date
    if expiry_date is None:
        return True
    if timezone.is_naive(expiry_date):
        expiry_date = timezone.make_aware(
            expiry_date, timezone.get_current_timezone()
        )
    return expiry_date >= timezone.now()


@require_GET
@dashboard_login_required
def doctor_offers_data(request):
    user = request.user_obj
    if user.user_type != "doctor":
        return JsonResponse(
            {"success": False, "message": "Unauthorized"},
            status=403,
        )
    doctor = DoctorProfile.objects.filter(user=user).first()
    if not doctor:
        return JsonResponse(
            {"success": False, "message": "Doctor profile not found"},
            status=404,
        )
    payload = _doctor_offers_payload(doctor)
    payload["success"] = True
    payload["auto_bid_enabled"] = _autobid_is_enabled(doctor)
    return JsonResponse(payload)


@require_http_methods(["GET", "POST"])
@dashboard_login_required
def pharmacy_offers_api(request):
    user = request.user_obj
    if user.user_type != "pharmacy":
        return JsonResponse(
            {"success": False, "message": "Only pharmacies can access this page."},
            status=403,
        )

    pharmacy = PharmacyProfile.objects.filter(user=user).first()
    if not pharmacy:
        return JsonResponse(
            {"success": False, "message": "Pharmacy profile not found."},
            status=404,
        )

    if request.method == "GET":
        subscription_active = enforce_pharmacy_autobid_subscription(pharmacy.id)
        if request.GET.get("skip_auto_bid") != "1" and subscription_active:
            process_pharmacy_auto_bids(pharmacy.id)
        requests, settings = _pharmacy_offers_payload(user)
        settings_record = PharmacyAutoBidSettings.objects.filter(
            pharmacy_id=pharmacy.id
        ).first()
        return JsonResponse({
            "success": True,
            "requests": requests,
            "settings": settings,
            "auto_bid_enabled": bool(settings.get("enabled")),
            "auto_bid_subscription_active": subscription_active,
            "location_configured": (
                pharmacy.latitude is not None and pharmacy.longitude is not None
            ),
            "latitude": pharmacy.latitude,
            "longitude": pharmacy.longitude,
            "location_name": pharmacy.gps_city_name or None,
            "location_lookup_error": None,
        })

    if request.content_type and "application/json" in request.content_type:
        try:
            data = json.loads(request.body or "{}")
        except json.JSONDecodeError:
            return JsonResponse(
                {"success": False, "message": "Invalid JSON payload."},
                status=400,
            )
    else:
        data = request.POST.dict()

    action = str(data.get("action") or "").strip().lower()

    if action in ("settings", "toggle"):
        settings_record = PharmacyAutoBidSettings.objects.filter(
            pharmacy_id=pharmacy.id
        ).first()
        if action == "toggle":
            stored_settings = (
                settings_record.settings
                if settings_record and isinstance(settings_record.settings, dict)
                else {}
            )
            settings = dict(stored_settings)
            settings["enabled"] = data.get("enabled") is True
        else:
            settings = data.get("settings")
            if isinstance(settings, str):
                try:
                    settings = json.loads(settings)
                except json.JSONDecodeError:
                    settings = None
            if not isinstance(settings, dict):
                return JsonResponse(
                    {"success": False, "message": "Invalid settings payload."},
                    status=400,
                )

        if settings.get("enabled") is True:
            if not pharmacy_autobid_subscription_active(pharmacy.id):
                return JsonResponse(
                    {
                        "success": False,
                        "message": "An active subscription that includes Auto Bid is required.",
                    },
                    status=403,
                )
            if pharmacy.latitude is None or pharmacy.longitude is None:
                return JsonResponse(
                    {
                        "success": False,
                        "message": "Allow GPS access and save your current location before enabling Auto Bid.",
                    },
                    status=400,
                )

        was_enabled = (
            _read_auto_settings(settings_record.settings)["enabled"]
            if settings_record
            else False
        )
        enabled = settings.get("enabled") is True
        enabled_since = settings_record.enabled_since if settings_record else None
        if enabled and (not was_enabled or enabled_since is None):
            enabled_since = timezone.now()
        elif not enabled:
            enabled_since = None
        settings_record, _ = PharmacyAutoBidSettings.objects.update_or_create(
            pharmacy_id=pharmacy.id,
            defaults={
                "settings": settings,
                "enabled_since": enabled_since,
            },
        )
        return JsonResponse({
            "success": True,
            "message": (
                "Auto Bid state saved."
                if action == "toggle"
                else "Auto Bid settings saved."
            ),
            "settings": settings_record.settings,
        })

    if action == "submit":
        try:
            order_id = int(data.get("order_id"))
            bid_amount = Decimal(str(data.get("bid_amount")))
            delivery_time = int(data.get("delivery_time"))
        except (InvalidOperation, TypeError, ValueError):
            return JsonResponse(
                {"success": False, "message": "Enter valid bid details."},
                status=400,
            )
        if bid_amount <= 0 or delivery_time <= 0:
            return JsonResponse(
                {"success": False, "message": "Bid amount and delivery time must be greater than zero."},
                status=400,
            )

        order = (
            UserPurchase.objects
            .defer("prescriptions", "doctor_name", "patient_name")
            .filter(id=order_id)
            .first()
        )
        if not order:
            return JsonResponse(
                {"success": False, "message": "Order not found."},
                status=404,
            )
        if order.order_status != OrderStatusChoices.PENDING:
            return JsonResponse(
                {"success": False, "message": "This order is no longer open for bids."},
                status=400,
            )
        if order.assigned_pharmacy and order.assigned_pharmacy_id != pharmacy.id:
            return JsonResponse(
                {"success": False, "message": "This order is assigned to another pharmacy."},
                status=400,
            )
        if PharmacyBidding.objects.filter(
            order=order,
            pharmacy=pharmacy,
            is_active=True,
        ).exists():
            return JsonResponse(
                {"success": False, "message": "A bid already exists for this order."},
                status=400,
            )

        bid_gst = Decimal("0.00")
        total_amount = bid_amount.quantize(Decimal("0.01"))
        remarks = str(data.get("remarks") or "").strip()[:255]
        with transaction.atomic():
            bid = PharmacyBidding.objects.create(
                order=order,
                pharmacy=pharmacy,
                bid_amount=bid_amount,
                bid_gst=bid_gst,
                total_amount=total_amount,
                delivery_time=delivery_time,
                remarks=remarks or None,
                bid_status=PharmacyBidStatus.PENDING,
                is_active=True,
            )
        requests, settings = _pharmacy_offers_payload(user)
        return JsonResponse({
            "success": True,
            "message": "Bid submitted successfully.",
            "bid_id": bid.id,
            "requests": requests,
        })

    if action == "withdraw":
        try:
            bid_id = int(data.get("bid_id"))
        except (TypeError, ValueError):
            return JsonResponse(
                {"success": False, "message": "Invalid bid."},
                status=400,
            )
        bid = PharmacyBidding.objects.filter(
            id=bid_id,
            pharmacy=pharmacy,
            is_active=True,
        ).first()
        if not bid:
            return JsonResponse(
                {"success": False, "message": "Bid not found."},
                status=404,
            )
        bid.bid_status = PharmacyBidStatus.CANCELLED
        bid.is_active = False
        bid.remarks = str(data.get("reason") or bid.remarks or "")[:255]
        bid.save(update_fields=["bid_status", "is_active", "remarks", "updated_at"])
        requests, settings = _pharmacy_offers_payload(user)
        return JsonResponse({
            "success": True,
            "message": "Bid withdrawn.",
            "requests": requests,
        })

    if action == "update_status":
        try:
            order_id = int(data.get("order_id"))
        except (TypeError, ValueError):
            return JsonResponse(
                {"success": False, "message": "Invalid order."},
                status=400,
            )
        bid = (
            PharmacyBidding.objects
            .filter(
                order_id=order_id,
                pharmacy=pharmacy,
                bid_status=PharmacyBidStatus.ACCEPTED,
                is_active=True,
            )
            .select_related("order")
            .defer(
                "order__prescriptions",
                "order__doctor_name",
                "order__patient_name",
            )
            .first()
        )
        if not bid:
            return JsonResponse(
                {"success": False, "message": "Accepted bid not found."},
                status=404,
            )
        order = bid.order
        if order.order_status == OrderStatusChoices.PENDING:
            order.order_status = OrderStatusChoices.CONFIRMED
        elif order.order_status == OrderStatusChoices.CONFIRMED:
            order.order_status = OrderStatusChoices.SHIPPED
        elif order.order_status == OrderStatusChoices.SHIPPED:
            order.order_status = OrderStatusChoices.DELIVERED
            bid.bid_status = PharmacyBidStatus.ACCEPTED
        else:
            return JsonResponse({
                "success": True,
                "message": "Order is already delivered.",
                "requests": _pharmacy_offers_payload(user)[0],
            })
        order.save(update_fields=["order_status", "updated_at"])
        requests, settings = _pharmacy_offers_payload(user)
        return JsonResponse({
            "success": True,
            "message": "Order status updated.",
            "status": order.order_status,
            "requests": requests,
        })

    return JsonResponse(
        {"success": False, "message": "Choose a valid pharmacy offers action."},
        status=400,
    )


@require_http_methods(["GET", "POST"])
@dashboard_login_required
def pharmacy_location_api(request):
    user = request.user_obj
    if user.user_type != "pharmacy":
        return JsonResponse(
            {"success": False, "message": "Only pharmacies can update this location."},
            status=403,
        )
    pharmacy = PharmacyProfile.objects.filter(user=user).first()
    if not pharmacy:
        return JsonResponse(
            {"success": False, "message": "Pharmacy profile not found."},
            status=404,
        )
    if request.method == "GET":
        return JsonResponse({
            "success": True,
            "latitude": pharmacy.latitude,
            "longitude": pharmacy.longitude,
            "location_name": pharmacy.gps_city_name or None,
            "location_lookup_error": None,
        })

    try:
        payload = json.loads(request.body or "{}")
        latitude = float(payload["latitude"])
        longitude = float(payload["longitude"])
    except (json.JSONDecodeError, KeyError, TypeError, ValueError):
        return JsonResponse(
            {"success": False, "message": "Enter valid latitude and longitude coordinates."},
            status=400,
        )
    if (
        not isfinite(latitude)
        or not isfinite(longitude)
        or not -90 <= latitude <= 90
        or not -180 <= longitude <= 180
    ):
        return JsonResponse(
            {"success": False, "message": "Coordinates are outside the valid range."},
            status=400,
        )
    cached_city_is_nearby = (
        pharmacy.gps_city_name
        and pharmacy.gps_city_lookup_at
        and pharmacy.latitude is not None
        and pharmacy.longitude is not None
        and round(pharmacy.latitude, 3) == round(latitude, 3)
        and round(pharmacy.longitude, 3) == round(longitude, 3)
    )
    pharmacy.latitude = latitude
    pharmacy.longitude = longitude
    if not cached_city_is_nearby:
        pharmacy.gps_city_name = ""
        pharmacy.gps_city_lookup_at = None
    pharmacy.save(
        update_fields=[
            "latitude",
            "longitude",
            "gps_city_name",
            "gps_city_lookup_at",
        ]
    )
    location_name, location_lookup_error = _pharmacy_location_name(pharmacy)
    return JsonResponse({
        "success": True,
        "latitude": pharmacy.latitude,
        "longitude": pharmacy.longitude,
        "location_name": location_name,
        "location_lookup_error": location_lookup_error,
    })
