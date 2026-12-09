import json
from datetime import datetime, timedelta
from decimal import Decimal, InvalidOperation

from django.db import transaction
from django.http import JsonResponse
from django.middleware.csrf import get_token
from django.shortcuts import render
from django.utils import timezone
from django.views.decorators.http import require_http_methods

from appointments.models import (
    HospitalAppointmentStatus,
    HospitalAppointments,
)
from dashboard.utils import dashboard_login_required, get_common_context
from registration.models import HospitalProfile, UserProfile
from services.models import HospitalBidStatus, HospitalBidding
from settings.models import SellerSubscription, SellerType

from .models import (
    HospitalAutoBidSettings,
    HospitalBidDraft,
    HospitalBidMetadata,
)


# Create your views here.
@dashboard_login_required
def offers_view(request):
    user = request.user_obj
    context = get_common_context(request, user)
    if user.user_type == "pharmacy":
        return render(request, "pharmacy_offers.html", context)

    elif user.user_type == "doctor":
        return render(request, "doctor_offers.html", context)

    elif user.user_type == "hospital":
        context["csrf_token"] = get_token(request)
        return render(request, "hospital_offers.html", context)

    elif user.user_type == "lab":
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
        "status": appointment.status,
        "service_mode": appointment.service_mode or "",
        "room": appointment.bed_room.name if appointment.bed_room else "",
        "address": ", ".join(part for part in address_parts if part),
        "requirement": appointment.description.description
        if appointment.description
        else "",
        "created_at": appointment.created_at.isoformat(),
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
            "expired": 0,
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
        department, _ = details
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
