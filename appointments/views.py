from django.http import JsonResponse
from django.shortcuts import render
from django.template.loader import render_to_string
from django.core.paginator import Paginator
from django.core.files.storage import default_storage
from django.db import transaction
from django.db.models import Prefetch, Q
from django.db.models import Value
from django.db.models.functions import Concat
from django.utils import timezone
from django.conf import settings
from datetime import date, datetime, timedelta
import json
import logging
import re
from pymongo.errors import PyMongoError
from registration.models import DoctorProfile, LabProfile, DoctorSpeciality, PharmacyProfile, UserProfile
from services.models import PharmacyBidding, PharmacyBidStatus
from orders.models import UserPurchase
from decimal import Decimal, InvalidOperation
from django.views.decorators.http import require_GET, require_POST
from dashboard.models import SettingMenu
from dashboard.utils import (
    dashboard_login_required,
    get_common_context,
    get_theme_colors,
)
from appointments.utils import (
    appointment_date_expression,
    apply_appointment_date_filter,
    get_appointment_stats,
    appointment_local_datetime_for_storage,
    parse_filter_date,
    visit_types_match,
)
from .models import (
    DoctorAppointment,
    LabAppointments,
    HospitalAppointments,
    AppointmentStatus,
)
from services.models import HospitalBidding
from registration.models import HospitalProfile
from appointments.models import HospitalAppointments, HospitalAppointmentStatus
from services.models import (
    HospitalBidding,
    HospitalServiceRateCard,
    HospitalRoomRateCard,
    HospitalBidStatus,
    DoctorBidding,
    DoctorBidStatus,
    DoctorServiceRate,
    DoctorVisitCharge,
    LabBidding,
    LabBidStatus,
)
from services.views import resolve_lab_bid_price
from staff.models import LabTechnician
from .models import HealthIssue, SpecializationServiceMap, HealthIssueServiceMap
from offers.models import DoctorBidProposal
from dashboard.notifications import create_notification

logger = logging.getLogger(__name__)


HOSPITAL_BOOKING_WORKFLOW_STATUSES = {
    "Upcoming", "Confirmed", "Checked in", "In progress", "Completed",
    "Missed", "Cancelled", "Reschedule", "Awaiting confirmation",
}


def _normalized_label(value):
    """Normalize labels shared by legacy and newer service master tables."""
    value = str(value or "").strip().lower()
    value = value.replace("_", " ").replace("-", " ")
    value = re.sub(r"[^a-z0-9]+", " ", value)
    return " ".join(value.split())


def _labels_related(left, right):
    """Match equivalent labels from the legacy and current doctor masters."""
    left = _normalized_label(left)
    right = _normalized_label(right)
    if not left or not right:
        return False
    if left == right or left in right or right in left:
        return True

    aliases = {
        "acidity gastric issues": {"acid reflux"},
        "acid reflux": {"acidity gastric issues"},
        "hypertension": {"blood pressure"},
        "blood pressure": {"hypertension"},
        "headache": {"migraine"},
        "migraine": {"headache"},
        "general checkup": {"basic consultation", "general consultation"},
        "basic consultation": {"general checkup", "general consultation"},
        "general consultation": {"general checkup", "basic consultation"},
    }
    if any(
        alias in right or right in alias
        for alias in aliases.get(left, set())
    ) or any(
        alias in left or left in alias
        for alias in aliases.get(right, set())
    ):
        return True

    left_tokens = set(re.findall(r"[a-z0-9]+", left))
    right_tokens = set(re.findall(r"[a-z0-9]+", right))
    generic_tokens = {
        "and", "care", "check", "checkup", "consultation", "evaluation",
        "issues", "issue", "review", "service", "treatment", "visit",
    }
    return bool((left_tokens & right_tokens) - generic_tokens)


def _appointment_date_expression(user_type):
    """Backwards-compatible wrapper over the shared utils helper.

    Appointment rows fall back to ``created_at`` when they carry no appointment
    date so legacy records stay visible in the filtered list.
    """
    return appointment_date_expression(user_type, fallback_to_created=True)


def _hospital_booking_state_collection():
    mongo_db = getattr(settings, "MONGO_DB", None)
    if mongo_db is None:
        raise PyMongoError("Hospital booking state storage is unavailable.")
    return mongo_db["hospital_booking_workflow"]


def _hospital_booking_state_id(hospital_id, appointment_id):
    return "hospital:{}:appointment:{}".format(hospital_id, appointment_id)


def _hospital_booking_local_datetime(value):
    if not value:
        return None
    if timezone.is_naive(value):
        value = timezone.make_aware(value, timezone.get_current_timezone())
    return timezone.localtime(value)


def _hospital_booking_status(appointment, state, now=None):
    hospital_bid = getattr(appointment, "hospital_booking_bid", None)
    if appointment.status == HospitalAppointmentStatus.COMPLETED:
        return "Completed"
    if appointment.status == HospitalAppointmentStatus.CANCELLED or (
        hospital_bid and hospital_bid.bid_status == HospitalBidStatus.CANCELLED
    ):
        return "Cancelled"
    if appointment.status == HospitalAppointmentStatus.NO_SHOW:
        return "Missed"
    if appointment.status == HospitalAppointmentStatus.PENDING and not (
        hospital_bid and hospital_bid.bid_status == HospitalBidStatus.ACCEPTED
    ):
        return "Awaiting confirmation"
    persisted = state.get("status")
    if persisted in HOSPITAL_BOOKING_WORKFLOW_STATUSES:
        return persisted
    scheduled = _hospital_booking_local_datetime(
        appointment.preferred_date_from or appointment.created_at
    )
    today = timezone.localdate(now or timezone.now())
    return "Upcoming" if scheduled and scheduled.date() > today else "Confirmed"


def _serialize_hospital_booking(appointment, state=None, now=None):
    state = state if isinstance(state, dict) else {}
    scheduled = _hospital_booking_local_datetime(
        appointment.preferred_date_from or appointment.created_at
    )
    preferred_end = _hospital_booking_local_datetime(appointment.preferred_date_to)
    try:
        profile = appointment.user.userprofile
    except UserProfile.DoesNotExist:
        profile = None

    address = appointment.address
    address_parts = []
    if address:
        address_parts = [
            address.address,
            address.city.name if address.city else "",
            address.state.name if address.state else "",
            address.pincode,
            address.country,
        ]
    address_text = ", ".join(str(part).strip() for part in address_parts if part)
    name = " ".join(
        part for part in (
            profile.first_name if profile else "",
            (profile.last_name or "") if profile else "",
        ) if part
    ).strip() or "Patient"
    phone = "{}{}".format(
        getattr(appointment.user, "phone_country_code", "") or "",
        getattr(appointment.user, "phone_number", "") or "",
    )
    if not phone and address:
        phone = address.phone_number or ""

    service = (
        appointment.description.description
        if appointment.description else ""
    )
    if not service and appointment.service_type:
        service = appointment.service_type.name
    category = appointment.category.name if appointment.category else ""
    room = appointment.bed_room.name if appointment.bed_room else ""
    amount = appointment.accepted_total_amount
    if amount is None and appointment.accepted_bid:
        amount = appointment.accepted_bid.total_bid_amount
    hospital_bid = getattr(appointment, "hospital_booking_bid", None)
    if amount is None and hospital_bid:
        amount = hospital_bid.total_bid_amount
    activity = state.get("activities", [])
    if not isinstance(activity, list):
        activity = []

    return {
        "id": appointment.id,
        "bid": "BK-HSP-{}".format(appointment.id),
        "date": scheduled.date().isoformat() if scheduled else "",
        "date_label": timezone.localtime(scheduled).strftime("%a, %d %b %Y") if scheduled else "",
        "time": scheduled.strftime("%I:%M %p").lstrip("0") if scheduled else "—",
        "scheduled_at": scheduled.isoformat() if scheduled else "",
        "preferred_from": scheduled.strftime("%d %b %Y") if scheduled else "",
        "preferred_to": preferred_end.strftime("%d %b %Y") if preferred_end else "",
        "name": name,
        "sex": profile.gender if profile and profile.gender else "",
        "age": profile.age if profile and profile.age is not None else "",
        "phone": phone,
        "svc": service or "Hospital appointment",
        "dept": category,
        "visit": (appointment.preferred_mode or "").replace("_", " ").replace("-", " ").title(),
        "status": _hospital_booking_status(appointment, state, now),
        "created_at": appointment.created_at.isoformat() if appointment.created_at else "",
        "pay": "₹{:,.2f}".format(float(amount)) if amount is not None else "Not specified",
        "amount": float(amount) if amount is not None else None,
        "bed": room,
        "address": address_text,
        "requirement": appointment.description.description if appointment.description else "",
        "budget": str(appointment.budget) if appointment.budget is not None else "",
        "arrival": state.get("arrival", ""),
        "department": state.get("department", category),
        "bed_assignment": state.get("bed_assignment", room),
        "bed_rate_id": state.get("bed_rate_id", ""),
        "queue": state.get("queue", ""),
        "completion_time": state.get("completion_time", ""),
        "completion_note": state.get("completion_note", ""),
        "reason": state.get("reason", ""),
        "activities": activity,
    }


def _append_hospital_booking_activity(state, title, detail, timestamp=None):
    activities = state.get("activities", [])
    if not isinstance(activities, list):
        activities = []
    activities.append({
        "title": title,
        "detail": detail,
        "created_at": (timestamp or timezone.now()).isoformat(),
    })
    state["activities"] = activities[-100:]


def _save_hospital_booking_state(collection, hospital_id, appointment_id, state):
    state["updated_at"] = timezone.now().isoformat()
    collection.update_one(
        {"_id": _hospital_booking_state_id(hospital_id, appointment_id)},
        {"$set": {
            "hospital_id": hospital_id,
            "appointment_id": appointment_id,
            "state": state,
            "updated_at": state["updated_at"],
        }},
        upsert=True,
    )


def _parse_hospital_booking_payload(request):
    try:
        payload = json.loads(request.body.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError):
        return None
    return payload if isinstance(payload, dict) else None


@dashboard_login_required
def hospital_bookings_api(request):
    user = request.user_obj
    if user.user_type != "hospital":
        return JsonResponse({"success": False, "message": "Hospital access is required."}, status=403)
    hospital = HospitalProfile.objects.select_related("city", "state").filter(user=user).first()
    if not hospital:
        return JsonResponse({"success": False, "message": "Hospital profile not found."}, status=404)

    try:
        collection = _hospital_booking_state_collection()
        if request.method == "GET":
            appointments = list(
                HospitalAppointments.objects.filter(
                    Q(accepted_hospital=hospital)
                    | Q(accepted_bid__hospital=hospital)
                    | Q(
                        bids__hospital=hospital,
                        bids__bid_status__in=[HospitalBidStatus.ACCEPTED, HospitalBidStatus.CANCELLED],
                    )
                ).distinct()
                .select_related(
                    "user__userprofile", "service_type", "description", "category",
                    "bed_room", "address__city", "address__state", "accepted_bid",
                )
                .prefetch_related(
                    Prefetch(
                        "bids",
                        queryset=HospitalBidding.objects.filter(hospital=hospital).order_by("-created_at"),
                        to_attr="hospital_booking_bids",
                    )
                )
                .order_by("preferred_date_from", "id")
            )
            for appointment in appointments:
                appointment.hospital_booking_bid = (
                    appointment.accepted_bid
                    if appointment.accepted_bid_id and appointment.accepted_bid.hospital_id == hospital.id
                    else next(iter(appointment.hospital_booking_bids), None)
                )
            booking_ids = [appointment.id for appointment in appointments]
            state_by_id = {}
            if booking_ids:
                for document in collection.find({
                    "hospital_id": hospital.id,
                    "appointment_id": {"$in": booking_ids},
                }):
                    state = document.get("state", {})
                    if isinstance(state, dict):
                        state_by_id[document["appointment_id"]] = state
            today = timezone.localdate()
            bookings = [
                _serialize_hospital_booking(
                    appointment, state_by_id.get(appointment.id, {})
                )
                for appointment in appointments
            ]
            from history.views import get_hospital_bed_inventory
            bed_inventory, _, _ = get_hospital_bed_inventory(hospital)
            allocated_bed_ids = {
                str((document.get("state") or {}).get("bed_rate_id"))
                for document in collection.find({
                    "hospital_id": hospital.id,
                    "state.status": {"$in": ["Checked in", "In progress"]},
                })
                if isinstance(document.get("state"), dict)
                and document["state"].get("bed_rate_id")
            }
            return JsonResponse({
                "success": True,
                "today": today.isoformat(),
                "hospital_name": hospital.hospital_name or "Hospital",
                "hospital_location": ", ".join(
                    part for part in (
                        hospital.city.name if hospital.city else "",
                        hospital.state.name if hospital.state else "",
                    ) if part
                ),
                "bookings": bookings,
                "services": sorted({
                    booking["svc"] for booking in bookings if booking["svc"]
                }),
                "departments": sorted({
                    appointment.category.name for appointment in appointments
                    if appointment.category and appointment.category.name
                }),
                "beds": [
                    {
                        "id": bed.id,
                        "label": "{} · Bed {}".format(
                            bed.bed_room.name, bed.bed_no
                        ),
                    }
                    for bed in bed_inventory
                    if not bed.is_occupied
                    and getattr(bed, "operational_status", "Available") == "Available"
                    and str(bed.id) not in allocated_bed_ids
                ],
            })

        if request.method != "POST":
            return JsonResponse({"success": False, "message": "Method not allowed."}, status=405)
        payload = _parse_hospital_booking_payload(request)
        if payload is None:
            return JsonResponse({"success": False, "message": "Invalid request data."}, status=400)
        try:
            appointment_id = int(payload.get("appointment_id"))
        except (TypeError, ValueError):
            return JsonResponse({"success": False, "message": "A valid booking is required."}, status=400)

        with transaction.atomic():
            appointment = HospitalAppointments.objects.select_for_update(
                of=("self",),
            ).filter(
                id=appointment_id,
                accepted_hospital=hospital,
            ).select_related("accepted_bid").first()
            if not appointment:
                return JsonResponse({"success": False, "message": "Booking not found."}, status=404)
            state_id = _hospital_booking_state_id(hospital.id, appointment.id)
            document = collection.find_one({"_id": state_id}) or {}
            state = document.get("state", {})
            if not isinstance(state, dict):
                logger.error(
                    "Stored hospital booking state is invalid for hospital %s, appointment %s",
                    hospital.id,
                    appointment.id,
                )
                return JsonResponse({
                    "success": False,
                    "message": "Stored booking workflow data is invalid.",
                }, status=500)
            action = str(payload.get("action", "")).strip()
            now = timezone.now()
            booking_status = _hospital_booking_status(appointment, state, now)

            if action == "check_in":
                if appointment.status != HospitalAppointmentStatus.ACCEPTED or booking_status not in {
                    "Upcoming", "Confirmed", "Reschedule"
                }:
                    return JsonResponse({"success": False, "message": "This booking cannot be checked in."}, status=409)
                arrival = str(payload.get("arrival", "")).strip()
                department = str(payload.get("department", "")).strip()
                if not arrival or not re.fullmatch(r"\d{2}:\d{2}", arrival):
                    return JsonResponse({"success": False, "message": "Enter a valid arrival time."}, status=400)
                raw_bed_id = str(payload.get("bed_id", "")).strip()
                bed_rate_id = None
                bed_label = ""
                if raw_bed_id:
                    try:
                        bed_rate_id = int(raw_bed_id)
                    except ValueError:
                        return JsonResponse({"success": False, "message": "Choose a valid bed."}, status=400)
                    bed_rate = HospitalRoomRateCard.objects.filter(
                        id=bed_rate_id,
                        hospital=hospital,
                        is_active=True,
                    ).select_related("bed_room").first()
                    if not bed_rate:
                        return JsonResponse({"success": False, "message": "The selected bed is unavailable."}, status=409)
                    from history.views import get_hospital_bed_inventory
                    available_bed_ids = {
                        bed.id for bed in get_hospital_bed_inventory(hospital)[0]
                        if not bed.is_occupied
                        and getattr(bed, "operational_status", "Available") == "Available"
                    }
                    allocated = collection.find_one({
                        "hospital_id": hospital.id,
                        "state.bed_rate_id": str(bed_rate_id),
                        "state.status": {"$in": ["Checked in", "In progress"]},
                    })
                    if bed_rate_id not in available_bed_ids or allocated:
                        return JsonResponse({"success": False, "message": "The selected bed is no longer available."}, status=409)
                    bed_label = "{} · Bed {}".format(bed_rate.bed_room.name, bed_rate.bed_no)
                state.update({
                    "status": "Checked in",
                    "arrival": arrival,
                    "department": department[:150],
                    "bed_assignment": bed_label,
                    "bed_rate_id": str(bed_rate_id) if bed_rate_id else "",
                    "queue": str(payload.get("queue", "")).strip()[:30],
                })
                _append_hospital_booking_activity(state, "Patient checked in", department or "Check-in completed", now)
            elif action == "start_service":
                if appointment.status != HospitalAppointmentStatus.ACCEPTED or booking_status != "Checked in":
                    return JsonResponse({"success": False, "message": "Check in the patient before starting service."}, status=409)
                state["status"] = "In progress"
                _append_hospital_booking_activity(state, "Service started", state.get("department", ""), now)
            elif action == "complete":
                if appointment.status != HospitalAppointmentStatus.ACCEPTED or booking_status != "In progress":
                    return JsonResponse({"success": False, "message": "Only an in-progress booking can be completed."}, status=409)
                completion_time = str(payload.get("completion_time", "")).strip()
                if not completion_time or not re.fullmatch(r"\d{2}:\d{2}", completion_time):
                    return JsonResponse({"success": False, "message": "Enter a valid completion time."}, status=400)
                appointment.status = HospitalAppointmentStatus.COMPLETED
                appointment.save(update_fields=["status", "updated_at"])
                if appointment.accepted_bid_id:
                    HospitalBidding.objects.filter(
                        id=appointment.accepted_bid_id,
                        hospital=hospital,
                        bid_status=HospitalBidStatus.ACCEPTED,
                    ).update(bid_status=HospitalBidStatus.COMPLETED)
                state.update({
                    "status": "Completed",
                    "completion_time": completion_time,
                    "completion_note": str(payload.get("note", "")).strip()[:1000],
                })
                _append_hospital_booking_activity(state, "Booking completed", completion_time, now)
            elif action == "reschedule":
                was_missed = (
                    appointment.status == HospitalAppointmentStatus.NO_SHOW
                    or booking_status == "Missed"
                )
                can_reschedule = (
                    appointment.status == HospitalAppointmentStatus.ACCEPTED
                    or (
                        was_missed
                        and appointment.status == HospitalAppointmentStatus.NO_SHOW
                    )
                )
                if not can_reschedule or booking_status in {
                    "Checked in", "In progress", "Completed", "Cancelled"
                }:
                    return JsonResponse({"success": False, "message": "This booking cannot be rescheduled."}, status=409)
                try:
                    new_date = date.fromisoformat(str(payload.get("date", "")))
                    new_time = datetime.strptime(str(payload.get("time", "")), "%H:%M").time()
                except ValueError:
                    return JsonResponse({"success": False, "message": "Choose a valid date and time."}, status=400)
                new_datetime = timezone.make_aware(
                    datetime.combine(new_date, new_time),
                    timezone.get_current_timezone(),
                )
                if new_datetime <= now:
                    return JsonResponse({"success": False, "message": "The new booking time must be in the future."}, status=400)
                storage_datetime = appointment_local_datetime_for_storage(new_datetime)
                conflicting_booking = HospitalAppointments.objects.filter(
                    accepted_hospital=hospital,
                    status=HospitalAppointmentStatus.ACCEPTED,
                    preferred_date_from=storage_datetime,
                    category_id=appointment.category_id,
                ).exclude(id=appointment.id).exists()
                if conflicting_booking:
                    return JsonResponse({"success": False, "message": "This department already has a booking at that time."}, status=409)
                if was_missed:
                    appointment.status = HospitalAppointmentStatus.ACCEPTED
                    if appointment.accepted_bid_id:
                        HospitalBidding.objects.filter(
                            id=appointment.accepted_bid_id,
                            hospital=hospital,
                        ).update(bid_status=HospitalBidStatus.ACCEPTED)
                appointment.preferred_date_from = storage_datetime
                update_fields = ["preferred_date_from", "updated_at"]
                if was_missed:
                    update_fields.append("status")
                appointment.save(update_fields=update_fields)
                reason = str(payload.get("reason", "")).strip()[:150]
                state.update({"status": "Reschedule", "reason": reason})
                _append_hospital_booking_activity(
                    state, "Booking rescheduled",
                    timezone.localtime(new_datetime).strftime("%d %b %Y, %I:%M %p"),
                    now,
                )
            else:
                return JsonResponse({"success": False, "message": "Unsupported booking action."}, status=400)

            _save_hospital_booking_state(collection, hospital.id, appointment.id, state)
            create_notification(
                user,
                f"Booking {action.replace('_', ' ').title()}",
                "Hospital booking {} was updated successfully.".format(
                    action.replace("_", " ").lower()
                ),
                "hospital_booking",
                appointment.id,
                preference_field="booking_updates",
            )
            booking = _serialize_hospital_booking(
                appointment, state, now
            )
        return JsonResponse({"success": True, "message": "Booking updated.", "booking": booking})
    except PyMongoError:
        logger.exception("Hospital booking state storage failed for hospital %s", hospital.id)
        return JsonResponse({"success": False, "message": "Booking workflow storage is unavailable."}, status=503)


# Date-filtering lives in appointments.utils so the history views can share the
# exact same (timezone-aware) behaviour. These aliases keep the local call sites
# below unchanged.
_parse_filter_date = parse_filter_date
_apply_appointment_date_filter = apply_appointment_date_filter

# ======================================================
# MAIN APPOINTMENT PAGE
# ======================================================

@dashboard_login_required
def appointment_view(request):
    user = request.user_obj
    user_type = user.user_type

    context = get_common_context(request, user)
    context["theme_colors"] = get_theme_colors(user_type)

    children_qs = SettingMenu.objects.filter(
        is_active=True,
        user_types__contains=[user_type],
    ).order_by("order", "id")

    context["sidebar_menu"] = (
        SettingMenu.objects.filter(
            is_active=True,
            parent__isnull=True,
            user_types__contains=[user_type],
        )
        .prefetch_related(
            Prefetch("children", queryset=children_qs, to_attr="active_children")
        )
        .order_by("order", "id")
    )

    stats = get_appointment_stats(user_type, user)

    context.update({
        "total_appointments": stats.get("total", 0),
        "pending_appointments": stats.get("pending", 0),
        "accepted_appointments": stats.get("accepted", 0),
        "completed_appointments": stats.get("completed", 0),
        "cancelled_appointments": stats.get("cancelled", 0),
        "accepted_appointed_appointments": stats.get("accepted_appointed", 0),
    })

    if user_type == "lab":
        template = "lab/lab_appointment.html"
    elif user_type == "doctor":
        template = "doctor/doctor_appointment.html"
    elif user_type == "hospital":
        template = "hospital/hospital_appointment.html"
    else:
        template = "dashboard/layout.html"

    return render(request, template, context)


def _lab_order_workflow_collection():
    mongo_db = getattr(settings, "MONGO_DB", None)
    return mongo_db["lab_appointment_workflow"] if mongo_db is not None else None


@require_GET
@dashboard_login_required
def lab_appointments_data(request):
    """Return real appointments assigned to the current lab and their workflow state."""
    user = request.user_obj
    if user.user_type != "lab":
        return JsonResponse({"success": False, "message": "Lab access required."}, status=403)

    lab = LabProfile.objects.filter(user=user).select_related("city", "state", "lab_timing").first()
    if not lab:
        return JsonResponse({"success": True, "orders": [], "lab": {"name": "", "location": ""}})

    qs = LabAppointments.objects.filter(accepted_lab=lab).select_related(
        "user__userprofile", "test_type", "test_package", "address__city", "address__state"
    ).order_by("-preferred_date_time", "-created_at")
    collection = _lab_order_workflow_collection()
    workflow = {}
    if collection is not None:
        try:
            workflow = {
                str(item.get("appointment_id")): item
                for item in collection.find({"lab_id": lab.id})
            }
        except PyMongoError:
            logger.exception("Lab appointment workflow storage unavailable for lab %s", lab.id)

    orders = []
    for appointment in qs:
        profile = getattr(appointment.user, "userprofile", None)
        name = " ".join(filter(None, [getattr(profile, "first_name", ""), getattr(profile, "last_name", "")])).strip()
        address = appointment.address
        tests = [x for x in [getattr(appointment.test_package, "packages", None), getattr(appointment.test_type, "name", None), appointment.service_type] if x]
        state = workflow.get(str(appointment.id), {})
        status = (appointment.status or "").lower()
        stage = state.get("stage") or ("completed" if status == "completed" else "cancelled" if status == "cancelled" else "scheduled")
        scheduled_at = appointment.preferred_date_time or appointment.created_at
        scheduled = timezone.localtime(scheduled_at) if scheduled_at else None
        orders.append({
            "id": f"LAB-{appointment.id}", "appointmentId": appointment.id,
            "name": name or appointment.user.email, "age": getattr(profile, "age", None),
            "phone": getattr(address, "phone_number", "") if address else "",
            "address": ", ".join(filter(None, [
                getattr(address, "address", "") if address else "",
                getattr(getattr(address, "city", None), "name", "") if address else "",
                getattr(getattr(address, "state", None), "name", "") if address else "",
                getattr(address, "pincode", "") if address else "",
            ])),
            "tests": tests[0] if tests else "Test details unavailable", "testItems": [{"name": item} for item in tests],
            "visit": "Home Collection" if (appointment.preferred_mode or "").strip().lower().replace("-", "_").replace(" ", "_") in {"home", "home_collection", "home_service"} else "Lab Visit",
            "collector": state.get("collector", ""),
            "date": state.get("date") or (scheduled.strftime("%Y-%m-%d") if scheduled else ""),
            "time": state.get("time") or (scheduled.strftime("%I:%M %p").lstrip("0") if scheduled else "Time not set"),
            "event": state.get("event") or appointment.get_status_display(), "stage": stage,
            "stageDetail": state.get("stage_detail", ""), "action": {
                "scheduled": "Record Collection", "sample-collected": "Record Receipt",
                "processing": "Upload Report", "completed": "View Report", "cancelled": "View Details",
            }.get(stage, "View Details"),
            "sampleReference": state.get("sample_reference", ""), "collectionNote": state.get("collection_note", ""),
            "receiptNote": state.get("receipt_note", ""), "processingNote": state.get("processing_note", ""),
            "processingTeam": state.get("processing_team", ""), "reportDraft": state.get("report_draft"),
            "history": state.get("history", []),
            "assignmentNote": state.get("assignment_note", ""),
            "collectionTimeLabel": state.get("collection_time_label", ""),
            "identityVerified": state.get("identity_verified", False),
            "labelsVerified": state.get("labels_verified", False),
            "receiptStaff": state.get("receipt_staff", ""),
            "receiptTimeLabel": state.get("receipt_time_label", ""),
            "processingTimeLabel": state.get("processing_time_label", ""),
            "rescheduleReason": state.get("reschedule_reason", ""),
            "reportDraftSavedAtLabel": state.get("report_draft_saved_at", ""),
            "reportFileUrl": default_storage.url(state["report_file"]) if state.get("report_file") else "",
        })

    collectors = list(
        LabTechnician.objects.filter(lab=lab, status__iexact="active")
        .order_by("full_name").values_list("full_name", flat=True)
    )
    processing_teams = list(
        LabTechnician.objects.filter(lab=lab, status__iexact="active", specialization__isnull=False, specialization__is_active=True)
        .order_by("specialization__name").values_list("specialization__name", flat=True).distinct()
    )
    if lab.owner_name:
        collectors.insert(0, lab.owner_name)

    return JsonResponse({"success": True, "orders": orders, "lab": {
        "name": lab.lab_name or "", "location": ", ".join(filter(None, [getattr(lab.city, "name", ""), getattr(lab.state, "name", "")])),
        "collectors": collectors,
        "processingTeams": processing_teams,
        "openTime": lab.lab_timing.open_time.strftime("%H:%M") if lab.lab_timing and lab.lab_timing.open_time else "",
        "closeTime": lab.lab_timing.close_time.strftime("%H:%M") if lab.lab_timing and lab.lab_timing.close_time else "",
    }})


@require_POST
@dashboard_login_required
def update_lab_appointment_workflow(request):
    """Persist collection and processing details without changing the relational schema."""
    user = request.user_obj
    if user.user_type != "lab":
        return JsonResponse({"success": False, "message": "Lab access required."}, status=403)
    try:
        if request.content_type == "multipart/form-data":
            payload = json.loads(request.POST.get("workflow", "{}"))
            report_file = request.FILES.get("report_file")
        else:
            payload = json.loads(request.body or b"{}")
            report_file = None
        appointment_id = int(payload.get("appointment_id"))
    except (TypeError, ValueError, json.JSONDecodeError):
        return JsonResponse({"success": False, "message": "Invalid appointment update."}, status=400)
    lab = LabProfile.objects.filter(user=user).first()
    if not lab or not LabAppointments.objects.filter(id=appointment_id, accepted_lab=lab).exists():
        return JsonResponse({"success": False, "message": "Appointment not found."}, status=404)
    allowed = {
        "stage", "collector", "event", "stage_detail", "sample_reference",
        "collection_note", "collection_time_label", "identity_verified", "labels_verified",
        "receipt_note", "receipt_staff", "receipt_time_label", "processing_note",
        "processing_team", "processing_time_label", "report_draft", "report_draft_saved_at",
        "assignment_note", "reschedule_reason", "date", "time",
    }
    update = {key: value for key, value in payload.items() if key in allowed}
    if update.get("stage") not in {None, "scheduled", "sample-collected", "processing", "completed", "cancelled"}:
        return JsonResponse({"success": False, "message": "Invalid appointment stage."}, status=400)
    rescheduled_at = None
    if "date" in update or "time" in update:
        appointment = LabAppointments.objects.filter(id=appointment_id, accepted_lab=lab).first()
        if not appointment:
            return JsonResponse({"success": False, "message": "Appointment not found."}, status=404)
        existing_at = timezone.localtime(appointment.preferred_date_time or appointment.created_at)
        date_value = update.get("date") or existing_at.strftime("%Y-%m-%d")
        time_value = update.get("time") or existing_at.strftime("%I:%M %p")
        try:
            rescheduled_at = timezone.make_aware(
                datetime.strptime(f"{date_value} {time_value}", "%Y-%m-%d %I:%M %p"),
                timezone.get_current_timezone(),
            )
        except (TypeError, ValueError):
            return JsonResponse({"success": False, "message": "Choose a valid appointment date and time."}, status=400)
    collection = _lab_order_workflow_collection()
    if collection is None:
        return JsonResponse({"success": False, "message": "Appointment workflow storage is unavailable."}, status=503)
    if report_file:
        if not report_file.name.lower().endswith(".pdf") or report_file.size > 2 * 1024 * 1024:
            return JsonResponse({"success": False, "message": "Upload a PDF no larger than 2 MB."}, status=400)
        update["report_file"] = default_storage.save(
            f"lab-reports/{lab.id}/{appointment_id}/{report_file.name}", report_file
        )
    try:
        existing_workflow = collection.find_one(
            {"lab_id": lab.id, "appointment_id": str(appointment_id)},
            {"sample_collected_at": 1, "report_completed_at": 1},
        ) or {}
        if update.get("stage") == "sample-collected" and not existing_workflow.get("sample_collected_at"):
            update["sample_collected_at"] = timezone.now().isoformat()
        if update.get("stage") == "completed" and not existing_workflow.get("report_completed_at"):
            update["report_completed_at"] = timezone.now().isoformat()
        collection.update_one(
            {"lab_id": lab.id, "appointment_id": str(appointment_id)},
            {
                "$set": update,
                "$push": {
                    "history": {
                        "event": update.get("event", "Appointment updated"),
                        "at": timezone.now().isoformat(),
                    }
                },
            },
            upsert=True,
        )
    except PyMongoError:
        logger.exception("Lab appointment workflow save failed for lab %s", lab.id)
        return JsonResponse({"success": False, "message": "Could not save appointment update."}, status=503)
    if update.get("stage") == "completed":
        LabAppointments.objects.filter(id=appointment_id, accepted_lab=lab).update(status=AppointmentStatus.COMPLETED)
    elif update.get("stage") == "cancelled":
        LabAppointments.objects.filter(id=appointment_id, accepted_lab=lab).update(status=AppointmentStatus.CANCELLED)
    if rescheduled_at:
        LabAppointments.objects.filter(id=appointment_id, accepted_lab=lab).update(preferred_date_time=rescheduled_at)
    return JsonResponse({"success": True})


# ======================================================
# AJAX APPOINTMENTS ENDPOINT
# ======================================================

@dashboard_login_required
def ajax_appointments(request):
    user = request.user_obj
    user_type = user.user_type

    status = request.GET.get("status", "all").strip().lower()
    page_number = request.GET.get("page", 1)
    search = request.GET.get("search", "").strip()
    date_filter = request.GET.get("date_filter", "").strip().lower()
    selected_date = (
        request.GET.get("date", "")
        or request.GET.get("selected_date", "")
        or request.GET.get("filter_date", "")
    ).strip()
    start_date = (
        request.GET.get("start_date", "")
        or request.GET.get("start", "")
    ).strip()
    end_date = (
        request.GET.get("end_date", "")
        or request.GET.get("end", "")
    ).strip()

    if search:
       search = search.strip()

    # Remove Pt. prefix
       if search.lower().startswith("pt."):
            search = search[3:].strip()

       elif search.lower().startswith("pt"):
            search = search[2:].strip()

    if status == "canceled":
        status = "cancelled"

    if user_type == "lab":
        lab_profile = LabProfile.objects.filter(user=user).first()

        qs = LabAppointments.objects.select_related(
            "user__userprofile",
            "test_package",
            "test_type",
            "test_description",
            "address",
            "user",
        ).filter(
            status=AppointmentStatus.PENDING
        )

        if lab_profile:
            qs = qs.exclude(
                lab_bids__lab=lab_profile,
                lab_bids__bid_status__in=[LabBidStatus.PENDING, LabBidStatus.ACCEPTED],
            ).distinct()
        

        qs = qs.annotate(
           full_name=Concat(
            "user__userprofile__first_name",
             Value(" "),
            "user__userprofile__last_name",
            )
        )

    elif user_type == "doctor":
        doctor_profile = DoctorProfile.objects.filter(user=user).first()
        qs = DoctorAppointment.objects.select_related(
            "user__userprofile",
            "address",
            "user",
        ).filter(status="Pending")
        if doctor_profile:
            qs = qs.exclude(
                bids__doctor=doctor_profile,
                bids__bid_status__in=[DoctorBidStatus.PENDING, DoctorBidStatus.ACCEPTED],
            ).distinct()

    elif user_type == "hospital":
        hospital_profile = HospitalProfile.objects.filter(user=user).first()
        qs = HospitalAppointments.objects.select_related(
            "user__userprofile",
            "service_type",
            "description",
            "category",
            "bed_room",
            "address",
            "user",
        ).filter(status=HospitalAppointmentStatus.PENDING)

        if hospital_profile:
            qs = qs.exclude(
                bids__hospital=hospital_profile,
                bids__bid_status__in=[HospitalBidStatus.PENDING, HospitalBidStatus.ACCEPTED],
            ).distinct()
    else:
        qs = HospitalAppointments.objects.none()

    if status != "all":
        if status == "missed":
            qs = qs.none()
        else:
            qs = qs.filter(status__iexact=status)

    if date_filter:
        if date_filter == "custom" and not (
            selected_date or start_date or end_date
        ):
            # Custom opened but no date picked yet — don't 400, just show all
            # until onSelect sends a date.
            pass
        else:
            qs = _apply_appointment_date_filter(
                qs, user_type, date_filter, selected_date,
                start_date=start_date, end_date=end_date,
            ).distinct()
    if search:

        if user_type == "lab":
            qs = qs.filter(
                # Q(user__userprofile__first_name__icontains=search) |
                # Q(user__userprofile__last_name__icontains=search) |
                Q(full_name__icontains=search) |
                Q(user__userprofile__first_name__icontains=search) |
                Q(user__userprofile__last_name__icontains=search) |
                Q(test_type__name__icontains=search) |
                Q(test_package__packages__icontains=search) |
                Q(service_type__icontains=search) |
                Q(preferred_mode__icontains=search) |
                Q(status__icontains=search)
            )

        elif user_type == "doctor":
            qs = qs.filter(
                Q(user__userprofile__first_name__icontains=search) |
                Q(user__userprofile__last_name__icontains=search) |
                Q(consultation_type__icontains=search) |
                Q(service_type__icontains=search) |
                Q(status__icontains=search)
            )

        elif user_type == "hospital":
            qs = qs.filter(
               Q(user__userprofile__first_name__icontains=search) |
               Q(user__userprofile__last_name__icontains=search) |
               Q(preferred_mode__icontains=search) |
               Q(service_mode__icontains=search) |
               Q(service_type__name__icontains=search) |
               Q(status__icontains=search)
            )

    qs = qs.order_by("-created_at")

    paginator = Paginator(qs, 5)
    page_obj = paginator.get_page(page_number)

    html = render_to_string(
        "partials/appointment-cards-list.html",
        {"appointments": page_obj, "page_obj": page_obj},
        request=request,
    )

    return JsonResponse({
        "html": html,
        "has_next": page_obj.has_next(),
        "has_prev": page_obj.has_previous(),
        "current_page": page_obj.number,
        "total_pages": paginator.num_pages,
    })


@require_GET
@dashboard_login_required
def doctor_appointments_data(request):
    """Return this doctor's appointment records for the appointments page."""
    user = request.user_obj
    if user.user_type != "doctor":
        return JsonResponse({"success": False, "message": "Unauthorized"}, status=403)

    doctor = DoctorProfile.objects.filter(user=user).first()
    if not doctor:
        return JsonResponse(
            {"success": False, "message": "Doctor profile not found"}, status=404
        )

    bids = list(
        DoctorBidding.objects.select_related(
            "appointment__user__userprofile",
            "appointment__address__city",
            "appointment__address__state",
        )
        .filter(doctor=doctor)
        .order_by("appointment_id", "-created_at", "-id")
    )
    latest_by_appointment = {}
    for bid in bids:
        latest_by_appointment.setdefault(bid.appointment_id, bid)

    today = timezone.localdate()
    appointment_rows = []
    issue_ids = {
        issue_id
        for bid in latest_by_appointment.values()
        for issue_id in (bid.appointment.health_issue_ids or [])
    }
    issue_names_by_id = dict(
        HealthIssue.objects.filter(id__in=issue_ids).values_list("id", "name")
    )
    for bid in latest_by_appointment.values():
        appointment = bid.appointment
        patient = getattr(appointment.user, "userprofile", None)
        patient_name = (
            f"{patient.first_name} {patient.last_name or ''}".strip()
            if patient else "Patient"
        )
        scheduled = appointment.preferred_date_time
        if scheduled and timezone.is_naive(scheduled):
            scheduled = timezone.make_aware(scheduled, timezone.get_current_timezone())
        local_scheduled = timezone.localtime(scheduled) if scheduled else None
        appointment_status = (appointment.status or "").lower()
        bid_status = (bid.bid_status or "").lower()

        if bid_status == DoctorBidStatus.COMPLETED or appointment_status == "completed":
            bucket, label = "completed", "Completed"
        elif (
            appointment_status == "cancelled"
            or bid_status in {
                DoctorBidStatus.REJECTED,
                DoctorBidStatus.CANCELLED,
                DoctorBidStatus.EXPIRED,
            }
        ):
            bucket = "cancelled"
            label = (
                "Cancelled"
                if appointment_status == "cancelled"
                else bid.get_bid_status_display()
            )
        elif bid_status == DoctorBidStatus.ACCEPTED:
            if appointment_status in {"on route", "arrived", "in progress"}:
                bucket, label = "in_progress", appointment.status
            elif local_scheduled and local_scheduled.date() < today:
                bucket, label = "past_due", "Past due"
            elif local_scheduled and local_scheduled.date() == today:
                bucket = "today"
                label = appointment.status if appointment_status in {
                    "on route", "arrived", "in progress"
                } else "Today"
            else:
                bucket = "upcoming"
                label = appointment.status if appointment_status in {
                    "on route", "arrived", "in progress"
                } else "Upcoming"
        else:
            bucket, label = "pending", "Pending"

        address = appointment.address
        location = ", ".join(
            value for value in (
                address.address if address else "",
                address.city.name if address and address.city else "",
                address.state.name if address and address.state else "",
            ) if value
        )
        issue_ids = appointment.health_issue_ids or []
        issue_names = [issue_names_by_id[issue_id] for issue_id in issue_ids if issue_id in issue_names_by_id]
        appointment_rows.append({
            "id": appointment.id,
            "appointment_id": f"APT-{appointment.id}",
            "patient_name": patient_name,
            "age": patient.age if patient and patient.age is not None else "",
            "gender": patient.gender if patient else "",
            "phone": "".join(filter(None, (
                appointment.user.phone_country_code,
                appointment.user.phone_number,
            ))),
            "email": appointment.user.email or "",
            "issue": ", ".join(issue_names) or appointment.description or "Consultation",
            "description": appointment.description or "",
            "priority": appointment.service_type or "",
            "date": local_scheduled.date().isoformat() if local_scheduled else "",
            "time": local_scheduled.strftime("%H:%M") if local_scheduled else "",
            "mode": appointment.consultation_type or "",
            "budget": str(appointment.budget) if appointment.budget is not None else "",
            "fee": str(bid.total_bid_amount),
            "status": label,
            "bucket": bucket,
            "location": location,
            "bid_status": bid_status,
        })

    appointment_rows.sort(key=lambda row: (row["date"], row["time"]), reverse=False)
    counts = {key: 0 for key in ("today", "upcoming", "pending", "in_progress", "completed", "cancelled", "past_due")}
    for row in appointment_rows:
        counts[row["bucket"]] += 1

    doctor_name = doctor.full_name or " ".join(
        filter(None, (
            getattr(getattr(user, "userprofile", None), "first_name", ""),
            getattr(getattr(user, "userprofile", None), "last_name", ""),
        ))
    )
    return JsonResponse({
        "success": True,
        "doctor_name": doctor_name,
        "doctor_location": ", ".join(
            value for value in (
                doctor.city.name if doctor.city else "",
                doctor.state.name if doctor.state else "",
            ) if value
        ),
        "today": today.isoformat(),
        "appointments": appointment_rows,
        "counts": counts,
    })


@require_POST
@dashboard_login_required
def update_doctor_appointment_status(request):
    """Persist the accepted doctor's visit progress without a schema change."""
    user = request.user_obj
    if user.user_type != "doctor":
        return JsonResponse({"success": False, "message": "Unauthorized"}, status=403)

    doctor = DoctorProfile.objects.filter(user=user).first()
    if not doctor:
        return JsonResponse(
            {"success": False, "message": "Doctor profile not found"}, status=404
        )

    try:
        appointment_id = int(request.POST.get("appointment_id", ""))
    except (TypeError, ValueError):
        return JsonResponse(
            {"success": False, "message": "A valid appointment is required"}, status=400
        )

    next_status = (request.POST.get("status") or "").strip().lower()
    status_labels = {
        "on route": "On Route",
        "arrived": "Arrived",
        "start consultation": "In Progress",
        "in progress": "In Progress",
    }
    if next_status not in status_labels:
        return JsonResponse(
            {"success": False, "message": "Choose a valid appointment status"}, status=400
        )

    with transaction.atomic():
        appointment = DoctorAppointment.objects.select_for_update().filter(
            id=appointment_id
        ).first()
        accepted_bid = DoctorBidding.objects.select_for_update().filter(
            appointment_id=appointment_id,
            doctor=doctor,
            bid_status=DoctorBidStatus.ACCEPTED,
        ).order_by("-created_at", "-id").first()
        if not appointment or not accepted_bid:
            return JsonResponse(
                {"success": False, "message": "Accepted appointment not found"},
                status=404,
            )

        current = (appointment.status or "").strip().lower()
        allowed_from = {
            "on route": {"", "pending", "accepted", "on route"},
            "arrived": {"on route", "arrived"},
            "start consultation": {"arrived", "in progress"},
            "in progress": {"arrived", "in progress"},
        }
        if current not in allowed_from[next_status]:
            return JsonResponse({
                "success": False,
                "message": "Appointment statuses must move from On Route to Arrived to In Progress.",
            }, status=409)

        appointment.status = status_labels[next_status]
        appointment.save(update_fields=["status"])

    return JsonResponse({
        "success": True,
        "appointment_id": appointment.id,
        "status": appointment.status,
    })


# ======================================================
# UNIFIED APPOINTMENT DETAILS
# ======================================================

@require_GET
@dashboard_login_required
def appointment_details(request, appointment_id):
    user = request.user_obj
    user_type = user.user_type

    # ── LAB ───────────────────────────────────────────
    if user_type == "lab":
        appointment = LabAppointments.objects.select_related(
            "user__userprofile",
            "address",
            "address__city",
            "address__state",
            "test_type",
            "test_description",
            "test_package",
        ).filter(id=appointment_id).first()

        if not appointment:
            return JsonResponse({"success": False, "message": "Appointment not found"})

        profile = getattr(appointment.user, "userprofile", None)
        test_name = (
            appointment.test_type.name
            if appointment.test_type
            else appointment.test_package.packages
            if appointment.test_package
            else "Diagnostic Test"
        )
        address = appointment.address
        full_address = ", ".join(
            str(value)
            for value in [
                address.address if address else "",
                address.city.name if address and address.city else "",
                address.state.name if address and address.state else "",
                address.pincode if address else "",
            ]
            if value
        )
        
        return JsonResponse({
            "success": True,
            "appointment": {
                "id": appointment.id,
                "patient_name": (
                    f"{profile.first_name} {profile.last_name or ''}".strip()
                    if profile else ""
                ),
                "gender": profile.gender or "" if profile else "",
                "age": profile.age or "" if profile else "",
                "phone": " ".join(
                    part
                    for part in (
                        appointment.user.phone_country_code,
                        appointment.user.phone_number,
                    )
                    if part
                ),
                "address": full_address,
                "appointment_date": (
                    appointment.preferred_date_time.strftime("%d/%m/%Y, %I:%M %p")
                    if appointment.preferred_date_time else ""
                ),
                "service_type": appointment.preferred_mode or appointment.service_type or "",
                "preferred_mode": appointment.preferred_mode or "",
                "visit_type": appointment.preferred_mode or appointment.service_type or "",
                "medical_requirement": test_name,
                "details": (
                    appointment.test_description.description
                    if appointment.test_description
                    else test_name
                ),
                "budget": (
                    str(appointment.budget)
                    if appointment.budget is not None
                    else ""
                ),
                "status": appointment.status,
                "created_at": appointment.created_at.isoformat(),
                "order_id": f"LAB-{appointment.id}",
            }
        })

    # ── DOCTOR ────────────────────────────────────────
    elif user_type == "doctor":
        appointment = DoctorAppointment.objects.select_related(
            "user__userprofile",
            "address__city",
            "address__state",
        ).filter(id=appointment_id).first()

        if not appointment:
            return JsonResponse({
                "success": False,
                "message": "Appointment not found"
            })

        # Some imported/test appointments predate creation of a patient
        # profile. Keep the details endpoint usable for those records too.
        profile = getattr(appointment.user, "userprofile", None)
        address = appointment.address
        doctor_profile = DoctorProfile.objects.filter(user=user).first()
        own_bid = (
            DoctorBidding.objects.filter(
                appointment=appointment,
                doctor=doctor_profile,
                is_active=True,
            )
            .order_by("-created_at")
            .first()
            if doctor_profile else None
        )

        full_address = ""

        if address:
            full_address = ", ".join(
                str(value) for value in [
                    address.address,
                    address.city.name if address.city else "",
                    address.state.name if address.state else "",
                    address.pincode,
                    address.country,
                ] if value
            )

        return JsonResponse({
            "success": True,
            "appointment": {
                "id": appointment.id,
                "patient_name": (
                    f"{profile.first_name} {profile.last_name or ''}".strip()
                    if profile else ""
                ),
                "gender": profile.gender or "" if profile else "",
                "age": profile.age or "" if profile else "",
                "phone": (
                    f"{appointment.user.phone_country_code or ''}"
                    f"{appointment.user.phone_number or ''}"
                ),
                "address": full_address,
                "consultation_type": appointment.consultation_type or "",
                "service_type": appointment.service_type or "",
                "appointment_date": (
                    appointment.preferred_date_time.strftime(
                        "%d/%m/%Y, %I:%M %p"
                    )
                    if appointment.preferred_date_time else ""
                ),
                "details": appointment.description or "",
                "budget": float(appointment.budget or 0),
                "status": appointment.status or "",
                "your_bid": ({
                    "amount": float(own_bid.total_bid_amount),
                    "status": own_bid.bid_status,
                    "remarks": own_bid.remarks or "",
                    "updated_at": own_bid.updated_at.strftime("%d/%m/%Y, %I:%M %p"),
                } if own_bid else None),
                "order_id": f"DOC-{appointment.id}",
                "profile_photo": profile.profile_photo_path or "" if profile else "",
            }
        })


    # ── HOSPITAL ──────────────────────────────────────
    elif user_type == "hospital":
        hospital_profile = HospitalProfile.objects.filter(user=user).first()
        if not hospital_profile:
            return JsonResponse({
                "success": False,
                "message": "Hospital profile not found",
            })

        appointment = HospitalAppointments.objects.select_related(
            "user__userprofile",
            "service_type",
            "category",
            "description",
            "bed_room",
            "address__city",
            "address__state",
        ).filter(
            id=appointment_id,
        ).filter(
            Q(status=HospitalAppointmentStatus.PENDING)
            | Q(accepted_hospital=hospital_profile)
        ).first()

        if not appointment:
            return JsonResponse({"success": False, "message": "Appointment not found"})

        profile = getattr(appointment.user, "userprofile", None)
        address = appointment.address
        latest_hospital_bid = HospitalBidding.objects.filter(
            appointment=appointment,
            hospital=hospital_profile,
        ).order_by("-created_at").first()
        can_bid = (
            appointment.status == HospitalAppointmentStatus.PENDING
            and (
                not latest_hospital_bid
                or latest_hospital_bid.bid_status
                in [HospitalBidStatus.REJECTED, HospitalBidStatus.CANCELLED]
            )
        )

        return JsonResponse({
            "success": True,
            "appointment": {
                "id": appointment.id,
                "patient_name": (
                    f"{profile.first_name} {profile.last_name or ''}".strip()
                    if profile
                    else ""
                ),
                "gender": profile.gender if profile else "",
                "age": profile.age if profile else "",
                "phone": appointment.user.phone_number,
                "service_type": appointment.service_type.name if appointment.service_type else "",
                "priority": appointment.service_mode or "",
                "bed_room": str(appointment.bed_room) if appointment.bed_room else "",
                "address": (
                    f"{address.address}, "
                    f"{address.city.name if address.city else ''}, "
                    f"{address.state.name if address.state else ''}, "
                    f"{address.pincode}"
                    if address else ""
                ),
                "visit_type": appointment.preferred_mode.title() if appointment.preferred_mode else "",
                "appointment_date": (
                    appointment.preferred_date_from.strftime("%d/%m/%Y, %I:%M %p")
                    if appointment.preferred_date_from else ""
                ),
                "preferred_date_to": (
                    appointment.preferred_date_to.strftime("%d/%m/%Y, %I:%M %p")
                    if appointment.preferred_date_to else ""
                ),
                "medical_requirement": appointment.category.name if appointment.category else "",
                "details": appointment.description.description if appointment.description else "",
                "budget": str(appointment.budget) if appointment.budget is not None else "",
                "created_at": appointment.created_at.isoformat(),
                "order_id": f"APT-{appointment.id}",
                "status": appointment.status,
                "can_bid": can_bid,
                "hospital_bid_id": (
                    latest_hospital_bid.id if latest_hospital_bid else None
                ),
            }
        })

    elif user_type == "pharmacy":
        pharmacy_profile = PharmacyProfile.objects.filter(user=user).first()
        if not pharmacy_profile:
            return JsonResponse({"success": False, "message": "Pharmacy profile not found"})

        order_id = request.POST.get("order_id") or appointment_id
        if not order_id:
            return JsonResponse({"success": False, "message": "Order ID is required"})

        order = UserPurchase.objects.defer("prescriptions", "doctor_name", "patient_name").filter(id=order_id).first()
        if not order:
            return JsonResponse({"success": False, "message": "Order not found"})

        if PharmacyBidding.objects.filter(order=order, pharmacy=pharmacy_profile, is_active=True).exists():
            return JsonResponse({"success": False, "message": "You have already submitted a bid for this order."})

        raw_bid_amount = request.POST.get("bid_amount", "").strip()
        bid_amount = Decimal(raw_bid_amount) if raw_bid_amount else (order.final_amount or order.total_amount or Decimal("0.00"))
        raw_delivery_time = request.POST.get("delivery_time", "30").strip()
        delivery_time = int(raw_delivery_time) if raw_delivery_time.isdigit() else 30
        remarks = request.POST.get("remarks", "").strip() or None

        bid_gst = (bid_amount * Decimal("0.18")).quantize(Decimal("0.01"))
        total_amount = (bid_amount + bid_gst).quantize(Decimal("0.01"))

        with transaction.atomic():
            bid = PharmacyBidding.objects.create(
                order=order,
                pharmacy=pharmacy_profile,
                bid_amount=bid_amount,
                bid_gst=bid_gst,
                total_amount=total_amount,
                delivery_time=delivery_time,
                remarks=remarks,
                bid_status=PharmacyBidStatus.PENDING,
                is_active=True,
            )

        return JsonResponse({
            "success": True,
            "message": "Bid submitted successfully!",
            "bid": {
                "bid_id": bid.id,
                "bid_amount": float(bid.bid_amount),
                "bid_gst": float(bid.bid_gst),
                "total_amount": float(bid.total_amount),
                "delivery_time": bid.delivery_time,
            }
        })

    return JsonResponse({"success": False, "message": "Invalid user type"})


# ======================================================
# UNIFIED BID / APPOINTMENT ACTIONS
# ======================================================

HOSPITAL_BID_RESPONSE_WINDOW = timedelta(minutes=15)


def _hospital_bid_is_expired(appointment):
    if (appointment.service_mode or "").strip().lower() != "emergency":
        return False
    created_at = appointment.created_at
    if timezone.is_naive(created_at):
        created_at = timezone.make_aware(created_at, timezone.get_current_timezone())
    return created_at + HOSPITAL_BID_RESPONSE_WINDOW <= timezone.now()

@require_POST
@dashboard_login_required
def place_bid(request):
    user = request.user_obj
    user_type = user.user_type

    appointment_id = request.POST.get("appointment_id")

    # ── LAB ───────────────────────────────────────────
    if user_type == "lab":
        lab = LabProfile.objects.filter(user=user).first()
        if not lab:
            return JsonResponse({"success": False, "message": "Lab profile not found"})

        appointment = LabAppointments.objects.select_related(
            "test_type", "test_description", "test_package"
        ).filter(id=appointment_id, status="Pending").first()

        if not appointment:
            return JsonResponse({"success": False, "message": "Appointment not found or already closed"})

        if LabBidding.objects.filter(
            appointment=appointment,
            lab=lab,
            bid_status__in=[LabBidStatus.PENDING, LabBidStatus.ACCEPTED],
        ).exists():
            return JsonResponse({"success": False, "message": "You already accepted this appointment"})

        bid_amount, pricing_source = resolve_lab_bid_price(lab, appointment)
        if bid_amount is None:
            return JsonResponse({
                "success": False,
                "message": "No matching rate package or customer budget is available.",
                "missing_ratecard": {
                    "package_id": appointment.test_package_id,
                    "package_name": (
                        appointment.test_package.packages
                        if appointment.test_package else None
                    ),
                    "category_id": appointment.test_type_id,
                    "category_name": appointment.test_type.name if appointment.test_type else None,
                },
                "action": "Add a matching package to the lab rate cards or set a customer budget.",
            })

        bid_amount = Decimal(bid_amount)
        bid_gst = (bid_amount * Decimal("0.18")).quantize(Decimal("0.01"))
        total_amount = bid_amount + bid_gst

        with transaction.atomic():
            locked_appointment = LabAppointments.objects.select_for_update().filter(
                id=appointment.id,
                status=AppointmentStatus.PENDING,
            ).first()
            if not locked_appointment:
                return JsonResponse({"success": False, "message": "Appointment was already accepted or closed"})
            if LabBidding.objects.filter(
                appointment=locked_appointment,
                lab=lab,
                bid_status__in=[LabBidStatus.PENDING, LabBidStatus.ACCEPTED],
            ).exists():
                return JsonResponse({"success": False, "message": "This appointment is already in your Pending or Accepted history"})
            bid = LabBidding.objects.create(
                appointment=locked_appointment,
                lab=lab,
                bid_amount=bid_amount,
                bid_gst=bid_gst,
                total_amount=total_amount,
                delivery_time=24,
                remarks=(
                    "Auto-generated based on lab rate card"
                    if pricing_source == "rate_card"
                    else "Auto-generated using appointment budget"
                ),
                bid_status=LabBidStatus.PENDING,
                is_active=True,
            )
            create_notification(
                user,
                "Bid submitted",
                "Your lab bid was submitted successfully.",
                "lab_bid",
                bid.id,
                preference_field="offer_notifications",
            )
        appointment.refresh_from_db()
        print(
            appointment.id,
            appointment.status,
            appointment.accepted_lab_id,
            appointment.accepted_bid_id,
        )
        return JsonResponse({
            "success": True,
            "message": "Appointment moved to Pending history. Confirm it there to accept.",
            "bid": {
                "bid_id": bid.id,
                "bid_amount": float(bid_amount),
                "bid_gst": float(bid_gst),
                "total_amount": float(total_amount),
                "delivery_time": 24,
            },
        })

    # ── HOSPITAL ──────────────────────────────────────
    elif user_type == "hospital":
        hospital = HospitalProfile.objects.filter(user=user).first()
        if not hospital:
            return JsonResponse({"success": False, "message": "Hospital profile not found"})

        appointment = HospitalAppointments.objects.select_related(
            "category", "description", "bed_room"
        ).filter(id=appointment_id, status=HospitalAppointmentStatus.PENDING).first()

        if not appointment:
            return JsonResponse({"success": False, "message": "Appointment not found or already closed"})

        if _hospital_bid_is_expired(appointment):
            return JsonResponse({
                "success": False,
                "message": "This emergency request has expired and can no longer receive bids.",
            }, status=409)

        if HospitalBidding.objects.filter(
            appointment=appointment,
            hospital=hospital,
            bid_status__in=[HospitalBidStatus.PENDING, HospitalBidStatus.ACCEPTED],
        ).exists():
            return JsonResponse({"success": False, "message": "You already accepted this appointment"})

        active_rate_cards = Q(is_active=True) | Q(is_active__isnull=True)
        service_rates = list(
            HospitalServiceRateCard.objects.filter(
                hospital=hospital,
            ).filter(active_rate_cards).select_related("category", "description")
        )
        room_rates = list(
            HospitalRoomRateCard.objects.filter(
                hospital=hospital,
            ).filter(active_rate_cards).select_related("bed_room")
        )

        # Match IDs first, then labels for records created against an older
        # copy of the hospital master data. The category and description must
        # still come from the same rate card.
        category_label = _normalized_label(
            appointment.category.name if appointment.category else ""
        )
        description_label = _normalized_label(
            appointment.description.description if appointment.description else ""
        )
        service_rate = next(
            (
                rate for rate in service_rates
                if rate.category_id == appointment.category_id
                and rate.description_id == appointment.description_id
            ),
            None,
        )
        if service_rate is None:
            service_rate = next(
                (
                    rate for rate in service_rates
                    if _normalized_label(rate.category.name) == category_label
                    and _normalized_label(rate.description.description) == description_label
                ),
                None,
            )
        if service_rate is None:
            category_rates = [
                rate for rate in service_rates
                if rate.category_id == appointment.category_id
                or _normalized_label(rate.category.name) == category_label
            ]
            description_rates = [
                rate for rate in service_rates
                if rate.description_id == appointment.description_id
                or _normalized_label(rate.description.description) == description_label
            ]
            # Preserve the requested category whenever possible. This keeps
            # old appointments usable even when their description was saved
            # from a different version of the hospital master data.
            candidates = category_rates or description_rates or service_rates
            if candidates:
                service_rate = min(candidates, key=lambda rate: rate.price)
        # A missing or inactive rate card should not block a hospital from
        # responding to a request. Use the patient's budget as the generated
        # bid amount when available; otherwise keep the service amount at zero
        # so the hospital can still move the request into Pending history.
        service_charges = (
            service_rate.price if service_rate else (appointment.budget or 0)
        )

        room_rate = None
        if appointment.bed_room:
            room_rate = next(
                (
                    rate for rate in room_rates
                    if rate.bed_room_id == appointment.bed_room_id
                    or _normalized_label(rate.bed_room.name)
                    == _normalized_label(appointment.bed_room.name)
                ),
                None,
            )

        room_charges = room_rate.price if room_rate else 0
        total_bid_amount = service_charges + room_charges
        match_score = 80 + (20 if room_rate else 0)
        if request.POST.get("action") == "save_draft":
            with transaction.atomic():
                locked_appointment = HospitalAppointments.objects.select_for_update().filter(
                   id=appointment.id,
                   status=HospitalAppointmentStatus.PENDING,
                ).first()

                if not locked_appointment:
                    return JsonResponse({
                       "success": False,
                        "message": "Appointment not found or already closed"
                    }, status=409)

                bid = HospitalBidding.objects.filter(
                    appointment=locked_appointment,
                    hospital=hospital,
                    bid_status=HospitalBidStatus.DRAFT,
                ).first()

                if bid:
                   bid.service_charges = service_charges
                   bid.room_charges = room_charges
                   bid.total_bid_amount = total_bid_amount
                   bid.save()
                else:
                   bid = HospitalBidding.objects.create(
                        appointment=locked_appointment,
                        hospital=hospital,
                        service_charges=service_charges,
                        room_charges=room_charges,
                        total_bid_amount=total_bid_amount,
                        delivery_time=30,
                        remarks="Hospital bid saved as draft",
                        bid_status=HospitalBidStatus.DRAFT,
                        is_active=True,
                    )

            return JsonResponse({
               "success": True,
               "message": "Draft saved successfully",
               "bid_id": bid.id,
            })

        if request.POST.get("preview") == "true":
            return JsonResponse({
                "success": True,
                "quote": {
                    "service_charges": str(service_charges),
                    "room_charges": str(room_charges),
                    "total_bid_amount": str(total_bid_amount),
                    "pricing_source": (
                        "rate_card" if service_rate else "request_budget"
                    ),
                },
            })

        with transaction.atomic():
            locked_appointment = HospitalAppointments.objects.select_for_update().filter(
                id=appointment.id,
                status=HospitalAppointmentStatus.PENDING,
            ).first()
            if not locked_appointment:
                return JsonResponse({"success": False, "message": "Appointment was already accepted or closed"})
            if HospitalBidding.objects.filter(
                appointment=locked_appointment,
                hospital=hospital,
                bid_status__in=[HospitalBidStatus.PENDING, HospitalBidStatus.ACCEPTED],
            ).exists():
                return JsonResponse({"success": False, "message": "This appointment is already in your Pending or Accepted history"})
            bid = HospitalBidding.objects.create(
                appointment=locked_appointment,
                hospital=hospital,
                service_charges=service_charges,
                room_charges=room_charges,
                total_bid_amount=total_bid_amount,
                delivery_time=30,
                remarks=(
                    "Auto-generated based on rate cards"
                    if service_rate else "Auto-generated using appointment budget"
                ),
                bid_status=HospitalBidStatus.PENDING,
                is_active=True,
            )
            create_notification(
                user,
                "Bid submitted",
                "Your hospital bid was submitted successfully.",
                "hospital_bid",
                bid.id,
                preference_field="offer_notifications",
            )

        return JsonResponse({
            "success": True,
            "message": "Appointment moved to Pending history. Confirm it there to accept.",
            "match_score": match_score,
            "bid": {
                "bid_id": bid.id,
                "service_charges": float(service_charges),
                "room_charges": float(room_charges),
                "total_bid_amount": float(total_bid_amount),
                "delivery_time": 30,
            },
        })

    # ── DOCTOR ────────────────────────────────────────
    elif user_type == "doctor":
        doctor = DoctorProfile.objects.filter(user=user).first()
        if not doctor:
            return JsonResponse({"success": False, "message": "Doctor profile not found"})

        appointment = DoctorAppointment.objects.filter(id=appointment_id, status="Pending").first()
        if not appointment:
            return JsonResponse({"success": False, "message": "Appointment not found or already closed"})

        existing_bid_id = request.POST.get("bid_id", "").strip()
        existing_bid = None
        if existing_bid_id:
            existing_bid = DoctorBidding.objects.filter(
                id=existing_bid_id,
                appointment=appointment,
                doctor=doctor,
                bid_status=DoctorBidStatus.PENDING,
                is_active=True,
            ).first()
            if not existing_bid:
                return JsonResponse({
                    "success": False,
                    "message": "Pending bid not found or no longer editable",
                }, status=404)
        elif DoctorBidding.objects.filter(
            appointment=appointment,
            doctor=doctor,
            bid_status__in=[DoctorBidStatus.PENDING, DoctorBidStatus.ACCEPTED],
            is_active=True,
        ).exists():
            return JsonResponse({"success": False, "message": "You already accepted this appointment"})

        submitted_service_charge = request.POST.get("service_charges", "").strip()
        has_offer_details = bool(
            submitted_service_charge
            or request.POST.get("proposed_date", "").strip()
            or request.POST.get("proposed_time", "").strip()
        )
        if has_offer_details and request.POST.get("reviewed") != "true":
            return JsonResponse({
                "success": False,
                "message": "Confirm that you reviewed the offer and your availability",
            }, status=400)
        if submitted_service_charge:
            try:
                submitted_service_charge = Decimal(submitted_service_charge)
            except (InvalidOperation, ValueError):
                return JsonResponse({
                    "success": False,
                    "message": "Enter a valid consultation fee",
                }, status=400)
            if (
                not submitted_service_charge.is_finite()
                or submitted_service_charge <= 0
                or submitted_service_charge >= Decimal("100000000")
                or submitted_service_charge
                != submitted_service_charge.quantize(Decimal("0.01"))
            ):
                return JsonResponse({
                    "success": False,
                    "message": "Consultation fee must be positive and have no more than two decimal places",
                }, status=400)
            submitted_service_charge = submitted_service_charge.quantize(
                Decimal("0.01")
            )

        service_rates = list(
            DoctorServiceRate.objects.filter(doctor=doctor)
            .select_related("category", "service")
        )
        if not service_rates and not submitted_service_charge:
            return JsonResponse({"success": False, "message": "Doctor has no service rates configured"})

        appointment_specialization_ids = {
            int(value) for value in (appointment.specialization_ids or [])
            if str(value).isdigit()
        }
        appointment_health_issue_ids = {
            int(value) for value in (appointment.health_issue_ids or [])
            if str(value).isdigit()
        }

        # Appointment IDs and rate-card IDs belong to different master tables.
        # Resolve them through the mappings created for this purpose.
        mapped_category_ids = set(
            SpecializationServiceMap.objects.filter(
                specialization_id__in=appointment_specialization_ids
            ).values_list("service_category_id", flat=True)
        )
        mapped_service_ids = set(
            HealthIssueServiceMap.objects.filter(
                health_issue_id__in=appointment_health_issue_ids
            ).values_list("service_id", flat=True)
        )

        specialization_names = {
            _normalized_label(name)
            for name in DoctorSpeciality.objects.filter(
                id__in=appointment_specialization_ids
            ).values_list("name", flat=True)
        }
        health_issue_names = {
            _normalized_label(name)
            for name in HealthIssue.objects.filter(
                id__in=appointment_health_issue_ids
            ).values_list("name", flat=True)
        }

        rate_category_ids = {rate.category_id for rate in service_rates}
        rate_service_ids = {rate.service_id for rate in service_rates}
        # Backwards compatibility for installations that predate the mapping
        # rows, without treating unrelated IDs as a match.
        mapped_category_ids.update(appointment_specialization_ids & rate_category_ids)
        mapped_service_ids.update(appointment_health_issue_ids & rate_service_ids)

        matching_category_ids = {
            rate.category_id
            for rate in service_rates
            if rate.category_id in mapped_category_ids
            or any(
                _labels_related(rate.category.name, name)
                for name in specialization_names
            )
        }
        matching_service_ids = {
            rate.service_id
            for rate in service_rates
            if rate.service_id in mapped_service_ids
            or any(
                _labels_related(rate.service.name, name)
                for name in health_issue_names
            )
        }

        matching_pair_rates = [
            rate for rate in service_rates
            if rate.category_id in matching_category_ids
            and rate.service_id in matching_service_ids
        ]
        category_rates = [
            rate for rate in service_rates
            if rate.category_id in matching_category_ids
        ]
        service_only_rates = [
            rate for rate in service_rates
            if rate.service_id in matching_service_ids
        ]

        # Prefer an exact category/service pair. If legacy mappings only
        # identify one side, still use the doctor's configured rate rather
        # than rejecting the bid with a misleading score error.
        service_rate = (
            min(
                matching_pair_rates
                or category_rates
                or service_only_rates
                or service_rates,
                key=lambda rate: rate.price,
            )
            if service_rates else None
        )
        match_score = 100

        proposed_mode = request.POST.get("consultation_mode", "").strip()
        configured_visit_charges = list(
            DoctorVisitCharge.objects.filter(doctor=doctor).select_related("visit_type")
        )
        # The appointment's requested mode is authoritative. The form's mode
        # is a fallback for legacy requests that have no stored consultation
        # type, and may use a different display label.
        visit_charge = next(
            (
                charge for mode in (appointment.consultation_type or "", proposed_mode)
                if mode
                for charge in configured_visit_charges
                if visit_types_match(charge.visit_type.name, mode)
            ),
            None,
        )
        if not visit_charge:
            return JsonResponse({
                "success": False,
                "message": "Select a consultation mode configured under Services > Visit Charge.",
            }, status=400)

        service_charges = (
            submitted_service_charge
            if submitted_service_charge
            else Decimal(str(service_rate.price))
        )
        visit_charges = Decimal(str(visit_charge.price)).quantize(
            Decimal("0.01")
        )
        total_bid_amount = service_charges + visit_charges

        proposed_date = request.POST.get("proposed_date", "").strip()
        proposed_time = request.POST.get("proposed_time", "").strip()
        if has_offer_details and not (proposed_date and proposed_time):
            return JsonResponse({
                "success": False,
                "message": "Choose a proposed date and time",
            }, status=400)
        if proposed_date or proposed_time:
            try:
                proposed_date_time = datetime.strptime(
                    f"{proposed_date} {proposed_time}",
                    "%Y-%m-%d %H:%M",
                )
            except ValueError:
                return JsonResponse({
                    "success": False,
                    "message": "Enter a valid proposed date and time",
                }, status=400)
            proposed_date_time = timezone.make_aware(
                proposed_date_time,
                timezone.get_current_timezone(),
            )
        elif appointment.preferred_date_time:
            proposed_date_time = appointment.preferred_date_time
            if timezone.is_naive(proposed_date_time):
                proposed_date_time = timezone.make_aware(
                    proposed_date_time,
                    timezone.get_current_timezone(),
                )
        else:
            proposed_date_time = None
        note_to_patient = request.POST.get("note_to_patient", "").strip()
        if len(note_to_patient) > 4000:
            return JsonResponse({
                "success": False,
                "message": "The note to the patient must be 4,000 characters or fewer",
            }, status=400)

        with transaction.atomic():
            locked_appointment = DoctorAppointment.objects.select_for_update().filter(
                id=appointment.id,
                status=AppointmentStatus.PENDING,
            ).first()
            if not locked_appointment:
                return JsonResponse({"success": False, "message": "Appointment was already accepted or closed"})
            locked_bid = None
            if existing_bid:
                locked_bid = DoctorBidding.objects.select_for_update().filter(
                    id=existing_bid.id,
                    appointment=locked_appointment,
                    doctor=doctor,
                    bid_status=DoctorBidStatus.PENDING,
                    is_active=True,
                ).first()
                if not locked_bid:
                    return JsonResponse({
                        "success": False,
                        "message": "Pending bid not found or no longer editable",
                    }, status=409)
            elif DoctorBidding.objects.filter(
                appointment=locked_appointment,
                doctor=doctor,
                bid_status__in=[DoctorBidStatus.PENDING, DoctorBidStatus.ACCEPTED],
                is_active=True,
            ).exists():
                return JsonResponse({"success": False, "message": "This appointment is already in your Pending or Accepted history"})
            bid = locked_bid or DoctorBidding(
                appointment=locked_appointment,
                doctor=doctor,
                delivery_time="2",
                bid_status=DoctorBidStatus.PENDING,
                is_active=True,
            )
            bid.service_charges = service_charges
            bid.visit_charges = visit_charges
            bid.total_bid_amount = total_bid_amount
            bid.remarks = note_to_patient[:255] or "Doctor offer"
            bid.save()
            DoctorBidProposal.objects.update_or_create(
                bid=bid,
                defaults={
                    "consultation_mode": visit_charge.visit_type.name,
                    "proposed_date_time": proposed_date_time,
                    "note_to_patient": note_to_patient,
                },
            )
        create_notification(
            user,
            "Bid submitted" if not existing_bid else "Bid updated",
            "Your doctor bid was submitted or updated successfully.",
            "doctor_bid",
            bid.id,
            preference_field="offer_notifications",
        )

        return JsonResponse({
            "success": True,
            "message": (
                "Bid updated successfully"
                if existing_bid else "Bid submitted successfully"
            ),
            "match_score": match_score,
            "bid": {
                "bid_id": bid.id,
                "service_charges": str(service_charges),
                "visit_charges": str(visit_charges),
                "total_bid_amount": float(total_bid_amount),
                "delivery_time": bid.delivery_time,
            },
        })

    return JsonResponse({"success": False, "message": "Invalid user type"})
@require_POST
@dashboard_login_required
def reject_doctor_bid(request):
    user = request.user_obj

    if user.user_type != "doctor":
        return JsonResponse({
            "success": False,
            "message": "Unauthorized action"
        }, status=403)

    doctor = DoctorProfile.objects.filter(user=user).first()

    if not doctor:
        return JsonResponse({
            "success": False,
            "message": "Doctor profile not found"
        })

    appointment_id = request.POST.get("appointment_id")

    with transaction.atomic():
        appointment = DoctorAppointment.objects.select_for_update().filter(
            id=appointment_id,
            status=AppointmentStatus.PENDING
        ).first()

        if not appointment:
            return JsonResponse({
                "success": False,
                "message": "Appointment not found or already closed"
            })

        bid = DoctorBidding.objects.filter(
            appointment=appointment,
            doctor=doctor
        ).order_by("-updated_at", "-id").first()

        if bid:
            if bid.bid_status == DoctorBidStatus.REJECTED:
                return JsonResponse({
                    "success": True,
                    "message": "Appointment already rejected"
                })

            if bid.bid_status not in {
                DoctorBidStatus.PENDING,
                DoctorBidStatus.CANCELLED,
                DoctorBidStatus.EXPIRED,
            }:
                return JsonResponse({
                    "success": False,
                    "message": "This appointment cannot be rejected"
                })

            bid.bid_status = DoctorBidStatus.REJECTED
            bid.is_active = False
            bid.remarks = "Rejected by doctor"

            bid.save(update_fields=[
                "bid_status",
                "is_active",
                "remarks",
                "updated_at"
            ])

        else:
            DoctorBidding.objects.create(
                appointment=appointment,
                doctor=doctor,
                service_charges=0,
                visit_charges=0,
                total_bid_amount=0,
                delivery_time="0",
                remarks="Rejected by doctor",
                is_active=False,
                bid_status=DoctorBidStatus.REJECTED
            )

    return JsonResponse({
        "success": True,
        "message": "Appointment rejected successfully"
    })
