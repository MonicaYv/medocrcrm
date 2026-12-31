import csv
import hashlib
import io
import json
import re
from datetime import date, timedelta
from decimal import Decimal

from django.conf import settings as django_settings
from django.core.exceptions import ObjectDoesNotExist
from django.db import transaction
from django.db.models import Count, Sum
from django.db.models.functions import TruncDate
from django.http import HttpResponse, HttpResponseForbidden, JsonResponse
from django.shortcuts import render
from django.urls import reverse
from django.utils import timezone
from django.views.decorators.http import require_http_methods

from appointments.models import HospitalAppointmentStatus, HospitalAppointments,LabAppointments,AppointmentStatus
from dashboard.utils import dashboard_login_required, get_common_context

from registration.models import UserProfile, LabProfile
from reports.revenue import (
    hospital_cancelled_revenue_appointments,
    hospital_revenue_appointments,
)
from services.models import DoctorBidding, DoctorBidStatus

from .models import DoctorPayoutMethod, HospitalPayoutMethod, LabPayoutMethod
from django.http import JsonResponse
from django.shortcuts import get_object_or_404
from django.contrib.auth.decorators import login_required
from appointments.models import LabAppointments


STATUS_LABELS = {
    HospitalAppointmentStatus.PENDING: "Pending",
    HospitalAppointmentStatus.ACCEPTED: "Accepted",
    HospitalAppointmentStatus.COMPLETED: "Completed",
    HospitalAppointmentStatus.CANCELLED: "Cancelled",
    HospitalAppointmentStatus.NO_SHOW: "No Show",
}

STATUS_COLORS = {
    HospitalAppointmentStatus.COMPLETED: "#10b981",
    HospitalAppointmentStatus.ACCEPTED: "#2563eb",
    HospitalAppointmentStatus.PENDING: "#f59e0b",
    HospitalAppointmentStatus.CANCELLED: "#c4b5fd",
    HospitalAppointmentStatus.NO_SHOW: "#ef4444",
}

DEMO_COMMISSION_RATE = Decimal("0.12")


@dashboard_login_required
def payout_view(request):
    user = request.user_obj
    context = get_common_context(request, user)

    if user.user_type == "pharmacy":
        return render(request, "pharmacy_payout.html", context)
    if user.user_type == "doctor":
        try:
            doctor = user.doctor_profile
        except (AttributeError, ObjectDoesNotExist):
            doctor = None
        context["doctor_name"] = (
            doctor.full_name if doctor and doctor.full_name else "Doctor"
        )
        primary_clinic_name = ""
        if doctor:
            extra_doc = {}
            try:
                extra_doc = django_settings.MONGO_DB["doctor_profile_settings"].find_one({"doctor_id": int(doctor.pk)}) or {}
            except Exception:
                extra_doc = {}
            practice_locations = extra_doc.get("practice_locations") if isinstance(extra_doc.get("practice_locations"), list) else []
            primary_loc = next(
                (loc for loc in practice_locations if isinstance(loc, dict) and str(loc.get("badge") or "").strip().casefold() == "primary"),
                next((loc for loc in practice_locations if isinstance(loc, dict)), None),
            )
            if primary_loc and str(primary_loc.get("name") or "").strip():
                primary_clinic_name = str(primary_loc.get("name")).strip()
            elif doctor.clinic_name and str(doctor.clinic_name).strip():
                primary_clinic_name = str(doctor.clinic_name).strip()
        context["clinic_name"] = primary_clinic_name
        return render(request, "doctor_payout.html", context)
    if user.user_type == "hospital":
        try:
            hospital = user.hospital_profile
        except (AttributeError, ObjectDoesNotExist):
            hospital = None
        context["hospital_name"] = (
            hospital.hospital_name if hospital and hospital.hospital_name else "Hospital"
        )
        return render(request, "hospital_payout.html", context)
    if user.user_type == "lab":
        lab = LabProfile.objects.filter(user=user).only("lab_name").first()
        context["lab_name"] = lab.lab_name if lab and lab.lab_name else "Lab"
        return render(request, "lab_payout.html", context)
    return HttpResponseForbidden("Payouts are not available for this account type.")


def _hospital_for_request(request):
    user = getattr(request, "user_obj", None)
    if not user or not user.is_active or user.user_type != "hospital":
        return None
    try:
        return user.hospital_profile
    except (AttributeError, ObjectDoesNotExist):
        return None

def _doctor_for_request(request):
    user = getattr(request, "user_obj", None)
    if not user or not user.is_active or user.user_type != "doctor":
        return None
    try:
        return user.doctor_profile
    except (AttributeError, ObjectDoesNotExist):
        return None

def _lab_for_request(request):
    user = getattr(request, "user_obj", None)

    if not user or not user.is_active or user.user_type != "lab":
        return None

    return LabProfile.objects.filter(user=user).first()



def _serialize_lab_payout_method(method):
    return {
        "id": method.pk,
        "bank": method.bank_name,
        "holder": method.account_holder_name,
        "last4": method.account_last4,
        "ifsc": method.ifsc_code,
        "type": method.account_type,
        "status": method.status,
        "isDefault": method.is_default,
    }


def _lab_payout_methods_for(lab_id):
    return [
        _serialize_lab_payout_method(method)
        for method in LabPayoutMethod.objects.filter(lab_id=lab_id)
    ]


DUPLICATE_LAB_ACCOUNT_MSG = "This bank account is already added to your payment methods."
DUPLICATE_DOCTOR_ACCOUNT_MSG = "This bank account is already added to your account."


def _hash_payout_account_number(entity_id, account_number, scope_prefix=""):
    digits = re.sub(r"\D", "", str(account_number or ""))
    if not digits:
        return None
    raw = f"{scope_prefix}{int(entity_id)}:{digits}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def _get_payout_account_hashes(collection_name, id_field, entity_id):
    try:
        doc = django_settings.MONGO_DB[collection_name].find_one({id_field: int(entity_id)}) or {}
        hashes = doc.get("payout_account_hashes")
        return dict(hashes) if isinstance(hashes, dict) else {}
    except Exception:
        return {}


def _save_payout_account_hash(collection_name, id_field, entity_id, method_id, account_hash):
    if not account_hash:
        return
    try:
        django_settings.MONGO_DB[collection_name].update_one(
            {id_field: int(entity_id)},
            {"$set": {f"payout_account_hashes.{int(method_id)}": account_hash}},
            upsert=True,
        )
    except Exception:
        pass


def _delete_payout_account_hash(collection_name, id_field, entity_id, method_id):
    try:
        django_settings.MONGO_DB[collection_name].update_one(
            {id_field: int(entity_id)},
            {"$unset": {f"payout_account_hashes.{int(method_id)}": ""}},
        )
    except Exception:
        pass


def _has_duplicate_payout_account(
    collection_name,
    id_field,
    entity_id,
    existing_methods,
    last4,
    acct_hash=None,
    exclude_id=None,
):
    hashes = _get_payout_account_hashes(collection_name, id_field, entity_id)
    for existing in existing_methods:
        if exclude_id is not None and existing.pk == exclude_id:
            continue
        existing_hash = hashes.get(str(existing.pk))
        if acct_hash and existing_hash:
            if acct_hash == existing_hash:
                return True
        elif existing.account_last4 == last4:
            return True
    return False


def _hash_lab_account_number(lab_id, account_number):
    return _hash_payout_account_number(lab_id, account_number)


def _delete_lab_account_hash(lab_id, method_id):
    _delete_payout_account_hash("lab_profile_settings", "lab_id", lab_id, method_id)


def _save_lab_account_hash(lab_id, method_id, account_hash):
    _save_payout_account_hash("lab_profile_settings", "lab_id", lab_id, method_id, account_hash)


def _has_duplicate_lab_account(lab_id, existing_methods, last4, acct_hash=None, exclude_id=None):
    return _has_duplicate_payout_account(
        "lab_profile_settings",
        "lab_id",
        lab_id,
        existing_methods,
        last4,
        acct_hash=acct_hash,
        exclude_id=exclude_id,
    )


@dashboard_login_required
@require_http_methods(["GET", "POST"])
def lab_payout_methods(request):
    lab = _lab_for_request(request)

    if not lab:
        return JsonResponse(
            {"error": "An active lab account is required."},
            status=403
        )

    if request.method == "GET":
        response = JsonResponse({
            "methods": _lab_payout_methods_for(lab.pk)
        })
        response["Cache-Control"] = "no-store"
        return response

    try:
        payload = json.loads(request.body.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError):
        return JsonResponse({"error": "Send valid JSON data."}, status=400)

    if not isinstance(payload, dict):
        return JsonResponse({"error": "Invalid request data."}, status=400)

    action = payload.get("action")
    method_data = payload.get("method", {})

    if not isinstance(action, str) or not isinstance(method_data, dict):
        return JsonResponse({"error": "Invalid payout method details."}, status=400)

    # if action not in {"add", "update"}:
    #     return JsonResponse({"error": "Choose add or update."}, status=400)


    if action in {"remove", "set_default"}:
        try:
            method_id = int(payload.get("id"))
        except (TypeError, ValueError):
            return JsonResponse(
               {"error": "Select a valid payout method."},
               status=400
            )

        with transaction.atomic():

            try:
                method = LabPayoutMethod.objects.select_for_update().get(
                  pk=method_id,
                  lab_id=lab.pk
                )
            except LabPayoutMethod.DoesNotExist:
                return JsonResponse(
                   {"error": "Payout method not found."},
                   status=404
                )

            if action == "remove":
                was_default = method.is_default
                removed_pk = method.pk
                method.delete()
                _delete_lab_account_hash(lab.pk, removed_pk)

                if was_default:
                    replacement = LabPayoutMethod.objects.filter(
                       lab_id=lab.pk
                    ).first()

                    if replacement:
                       replacement.is_default = True
                       replacement.save(update_fields=["is_default", "updated_at"])

            else:
                LabPayoutMethod.objects.filter(
                   lab_id=lab.pk
                ).update(is_default=False)

                method.is_default = True
                method.save(update_fields=["is_default", "updated_at"])

        return JsonResponse({
            "methods": _lab_payout_methods_for(lab.pk)
        })

    if action not in {"add", "update"}:
        return JsonResponse(
            {"error": "Choose add, update, remove, or set_default."},
            status=400
        )

    holder = str(method_data.get("holder", "")).strip()
    bank = str(method_data.get("bank", "")).strip()
    ifsc = str(method_data.get("ifsc", "")).strip().upper()
    account_type = str(method_data.get("type", "")).strip()
    last4 = str(method_data.get("last4", "")).strip()
    raw_account_number = str(method_data.get("accountNumber") or "").strip()
    acct_digits = re.sub(r"\D", "", raw_account_number)
    if raw_account_number:
        if not re.fullmatch(r"\d{9,18}", acct_digits):
            return JsonResponse({"error": "Enter a valid account number (9–18 digits)."}, status=400)
        last4 = acct_digits[-4:]
    acct_hash = _hash_lab_account_number(lab.pk, acct_digits) if acct_digits else None

    if not holder or len(holder) > 180:
        return JsonResponse({"error": "Enter a valid account holder name."}, status=400)

    if not bank or len(bank) > 120:
        return JsonResponse({"error": "Enter a valid bank name."}, status=400)

    if not re.fullmatch(r"[A-Z]{4}0[A-Z0-9]{6}", ifsc):
        return JsonResponse({"error": "Enter a valid IFSC code."}, status=400)

    if account_type not in LabPayoutMethod.AccountType.values:
        return JsonResponse({"error": "Choose a valid account type."}, status=400)

    with transaction.atomic():
        existing_methods = list(
            LabPayoutMethod.objects.select_for_update().filter(lab_id=lab.pk)
        )

        if action == "add":
            if not re.fullmatch(r"\d{4}", last4):
                return JsonResponse({"error": "Enter last 4 account digits."}, status=400)

            if _has_duplicate_lab_account(lab.pk, existing_methods, last4, acct_hash=acct_hash):
                return JsonResponse({"error": DUPLICATE_LAB_ACCOUNT_MSG}, status=400)

            is_default = not existing_methods

            if method_data.get("isDefault") is True:
                LabPayoutMethod.objects.filter(
                    lab_id=lab.pk
                ).update(is_default=False)
                is_default = True

            created = LabPayoutMethod.objects.create(
                lab_id=lab.pk,
                bank_name=bank,
                account_holder_name=holder,
                account_last4=last4,
                ifsc_code=ifsc,
                account_type=account_type,
                status="Pending verification",
                is_default=is_default,
            )
            _save_lab_account_hash(lab.pk, created.pk, acct_hash)

        else:
            try:
                method_id = int(method_data.get("id"))
                method = next((m for m in existing_methods if m.pk == method_id), None)
                if method is None:
                    raise LabPayoutMethod.DoesNotExist()
            except (TypeError, ValueError, LabPayoutMethod.DoesNotExist):
                return JsonResponse({"error": "Payout method not found."}, status=404)

            if not last4:
                last4 = method.account_last4

            if not re.fullmatch(r"\d{4}", last4):
                return JsonResponse({"error": "Enter valid account digits."}, status=400)

            if acct_hash or last4 != method.account_last4:
                if _has_duplicate_lab_account(
                    lab.pk,
                    existing_methods,
                    last4,
                    acct_hash=acct_hash,
                    exclude_id=method.pk,
                ):
                    return JsonResponse({"error": DUPLICATE_LAB_ACCOUNT_MSG}, status=400)

            changed = (
                method.bank_name != bank
                or method.account_holder_name != holder
                or method.account_last4 != last4
                or method.ifsc_code != ifsc
                or method.account_type != account_type
            )

            method.bank_name = bank
            method.account_holder_name = holder
            method.account_last4 = last4
            method.ifsc_code = ifsc
            method.account_type = account_type

            if changed:
                method.status = "Pending verification"

            method.save()
            if acct_hash:
                _save_lab_account_hash(lab.pk, method.pk, acct_hash)

    response = JsonResponse({
        "methods": _lab_payout_methods_for(lab.pk)
    })
    response["Cache-Control"] = "no-store"
    return response







def _earnings_range(request):
    today = timezone.localdate()
    start_value = request.GET.get("start") or request.GET.get("from")
    end_value = request.GET.get("end") or request.GET.get("to")

    if start_value or end_value:
        if not start_value or not end_value:
            raise ValueError("Provide both start and end dates.")
        try:
            start_date = date.fromisoformat(start_value)
            end_date = date.fromisoformat(end_value)
        except ValueError as error:
            raise ValueError("Select valid earnings dates.") from error
        if start_date > end_date:
            start_date, end_date = end_date, start_date
        return start_date, end_date, "Custom Range"

    preset = request.GET.get("range", "month").strip().lower()
    if preset == "today":
        start_date = today
        label = "Today"
    elif preset in {"7", "week"}:
        start_date = today - timedelta(days=6)
        label = "Last 7 days"
    elif preset == "month":
        start_date = today.replace(day=1)
        label = "This Month"
    elif preset in {"30", "30days", "90"}:
        days = 30 if preset == "30days" else int(preset)
        start_date = today - timedelta(days=days - 1)
        label = f"Last {days} days"
    else:
        raise ValueError("Choose Today, Last 7, 30 or 90 Days, This Month, or a custom range.")
    return start_date, today, label


def _period_buckets(start_date, end_date, max_count):
    days = (end_date - start_date).days + 1
    count = min(max_count, days)
    buckets = []
    for index in range(count):
        first_offset = index * days // count
        last_offset = ((index + 1) * days // count) - 1
        first = start_date + timedelta(days=first_offset)
        last = start_date + timedelta(days=max(last_offset, first_offset))
        label = (
            first.strftime("%d %b").lstrip("0")
            if first == last
            else f"{first.day}–{last.day} {last:%b}"
        )
        buckets.append((first, last, label))
    return buckets


def _amounts_by_bucket(queryset, buckets):
    amounts = [Decimal("0")] * len(buckets)
    rows = (
        queryset.annotate(earning_date=TruncDate("created_at"))
        .values("earning_date")
        .annotate(amount=Sum("accepted_total_amount"))
    )
    for row in rows:
        earning_date = row["earning_date"]
        if earning_date is None:
            continue
        for index, (first, last, _) in enumerate(buckets):
            if first <= earning_date <= last:
                amounts[index] += row["amount"] or Decimal("0")
                break
    return [float(amount) for amount in amounts]


def _amount_rows(queryset, group_field):
    rows = (
        queryset.values(group_field)
        .annotate(amount=Sum("accepted_total_amount"))
        .order_by("-amount", group_field)
    )
    return [
        {
            "name": row[group_field] or "Other services",
            "amount": float(row["amount"] or 0),
        }
        for row in rows
    ]


def _patient_name(appointment):
    try:
        profile = appointment.user.userprofile
    except UserProfile.DoesNotExist:
        return f"Patient #{appointment.user_id}"
    name = " ".join(
        part for part in (profile.first_name, profile.last_name or "") if part
    ).strip()
    return name or f"Patient #{appointment.user_id}"


def _hospital_booking_payment_amount(appointment):
    amount = appointment.accepted_total_amount
    if amount is None and appointment.accepted_bid:
        amount = appointment.accepted_bid.total_bid_amount
    return amount


def _serialize_earning(appointment):
    service = (
        appointment.service_type.name
        if appointment.service_type
        else appointment.description.description
        if appointment.description
        else appointment.category.name
        if appointment.category
        else "Healthcare service"
    )
    event_time = appointment.updated_at
    local_event_time = (
        timezone.localtime(event_time) if timezone.is_aware(event_time) else event_time
    )
    booking = f"BK-HSP-{appointment.pk:06d}"
    payment_amount = _hospital_booking_payment_amount(appointment)
    return {
        "id": f"APT-{appointment.pk:06d}",
        "ts": local_event_time.isoformat(),
        "desc": f"{service} service booking",
        "service": service,
        "patient": _patient_name(appointment),
        "amount": float(payment_amount or 0),
        "status": "Cleared" if payment_amount and payment_amount > 0 else "Pending clearance",
        "type": "Hospital service booking",
        "booking": booking,
    }

def _serialize_lab_earning(appointment):
    if appointment.test_type:
        service = appointment.test_type.name
    elif appointment.test_description:
        service = appointment.test_description.description
    elif appointment.test_package:
        service = appointment.test_package.packages
    else:
        service = "Lab Test"

    event_time = appointment.updated_at
    local_event_time = (
        timezone.localtime(event_time)
        if timezone.is_aware(event_time)
        else event_time
    )

    status_labels = {
        AppointmentStatus.PENDING: "Pending",
        AppointmentStatus.ACCEPTED: "Accepted",
        AppointmentStatus.COMPLETED: "Completed",
        AppointmentStatus.CANCELLED: "Cancelled",
    }

    return {
        "id": f"APT-{appointment.pk:06d}",
        "ts": local_event_time.isoformat(),
        "desc": f"{service} booking",
        "service": service,
        "patient": _patient_name(appointment),
        "amount": float(appointment.accepted_total_amount or 0),
        "status": status_labels.get(
            appointment.status, appointment.status
        ),
        "type": "Lab test booking",
        "booking": f"BK-LAB-{appointment.pk:06d}",
    }




def _earnings_dates(start_date, end_date):
    if start_date == end_date:
        return f"{end_date.day} {end_date:%b %Y}"
    elif start_date.year == end_date.year and start_date.month == end_date.month:
        return f"{start_date.day}–{end_date.day} {end_date:%b %Y}"
    elif start_date.year == end_date.year:
        return (
            f"{start_date.day} {start_date:%b} – "
            f"{end_date.day} {end_date:%b %Y}"
        )
    return (
        f"{start_date.day} {start_date:%b %Y} – "
        f"{end_date.day} {end_date:%b %Y}"
    )


def _earnings_range_display(start_date, end_date, range_label):
    return f"{range_label}: {_earnings_dates(start_date, end_date)}"


def _lab_earnings_data(lab, start_date, end_date, range_label):
    appointments = LabAppointments.objects.filter(
        accepted_lab=lab,
        created_at__date__range=(start_date, end_date),
    ).select_related(
        "test_type",
        "test_description",
        "test_package",
        "user__userprofile",
    )

    completed = appointments.filter(
        status=AppointmentStatus.COMPLETED
    )

    gross = (
        completed.aggregate(total=Sum("accepted_total_amount"))["total"]
        or Decimal("0")
    )

    completed_count = completed.count()
    total_appointments = appointments.count()

    trend_buckets = _period_buckets(start_date, end_date, 7)
    line_buckets = _period_buckets(start_date, end_date, 4)

    trend_values = _amounts_by_bucket(completed, trend_buckets)
    line_values = _amounts_by_bucket(completed, line_buckets)

    status_colors = {
        AppointmentStatus.COMPLETED: "#10b981",
        AppointmentStatus.ACCEPTED: "#2563eb",
        AppointmentStatus.PENDING: "#f59e0b",
        AppointmentStatus.CANCELLED: "#ef4444",
    }

    status_counts = dict(
        appointments.values("status")
        .annotate(total=Count("pk"))
        .values_list("status", "total")
    )

    status_order = [
        AppointmentStatus.COMPLETED,
        AppointmentStatus.ACCEPTED,
        AppointmentStatus.PENDING,
        AppointmentStatus.CANCELLED,
    ]

    status = [
        {
            "name": status_value,
            "count": status_counts.get(status_value, 0),
            "amount": f"{status_counts.get(status_value, 0)} bookings",
            "pct": round(
                status_counts.get(status_value, 0) / total_appointments * 100,
                1,
            ) if total_appointments else 0,
            "color": status_colors[status_value],
        }
        for status_value in status_order
    ]

    service_totals = {}

    for appointment in completed:
        if appointment.test_type:
            service = appointment.test_type.name
        elif appointment.test_description:
            service = appointment.test_description.description
        elif appointment.test_package:
            service = appointment.test_package.packages
        else:
            service = "Other services"

        service_totals[service] = (
            service_totals.get(service, Decimal("0"))
            + (appointment.accepted_total_amount or Decimal("0"))
        )

    service_rows = [
        {"name": name, "amount": float(amount)}
        for name, amount in sorted(
            service_totals.items(),
            key=lambda item: item[1],
            reverse=True,
        )
    ]

    transactions = [
        _serialize_lab_earning(appointment)
        for appointment in appointments.filter(
            accepted_total_amount__gt=0
        ).order_by("-updated_at", "-pk")
    ]

    now = timezone.localdate()
    month_buckets = _period_buckets(now - timedelta(days=89), now, 4)

    history_bookings = LabAppointments.objects.filter(
        accepted_lab=lab,
        status=AppointmentStatus.COMPLETED,
        created_at__date__range=(month_buckets[0][0], now),
    )

    return {
        "labName": getattr(lab, "lab_name", None) or "Lab",
        "range": {
            "start": start_date.isoformat(),
            "end": end_date.isoformat(),
            "label": _earnings_range_display(
                start_date, end_date, range_label
            ),
        },
        "stats": {
            "gross": float(gross),
            "reportedRevenue": float(gross),
            "cancelledRevenue": 0,
            "netRecorded": None,
            "revenueBookingCount": completed_count,
            "completedCount": completed_count,
            "averageRevenuePerBooking": (
                float(gross / completed_count) if completed_count else 0
            ),
            "appointmentCount": total_appointments,
        },
        "paymentTrackingAvailable": False,
        "settlementTrackingAvailable": False,
        "trend": {
            "labels": [label for _, _, label in trend_buckets],
            "values": trend_values,
        },
        "line": {
            "labels": [label for _, _, label in line_buckets],
            "revenue": [amount / 100000 for amount in line_values],
            "completed": [amount / 100000 for amount in line_values],
        },
        "topServices": [
            {
                "name": row["name"],
                "value": row["amount"],
                "label": f"₹{row['amount']:,.0f}",
            }
            for row in service_rows[:5]
        ],
        "categories": [
            {
                "name": row["name"],
                "pct": round(
                    row["amount"] / float(gross) * 100, 1
                ) if gross else 0,
                "color": ["#2563eb", "#7c3aed", "#10b981", "#f59e0b"][
                    index % 4
                ],
            }
            for index, row in enumerate(service_rows)
        ],
        "status": status,
        "history": {
            "labels": [label for _, _, label in month_buckets],
            "values": _amounts_by_bucket(
                history_bookings, month_buckets
            ),
        },
        "transactions": transactions,
        "serviceRows": service_rows,
        "categoryRows": service_rows,
    }


def _hospital_earnings_data(hospital, start_date, end_date, range_label):
    appointments = HospitalAppointments.objects.filter(
        accepted_hospital=hospital,
        created_at__date__range=(start_date, end_date),
    ).select_related(
        "service_type", "category", "user__userprofile"
    )
    revenue_bookings = hospital_revenue_appointments(appointments, hospital)
    cancelled_bookings = hospital_cancelled_revenue_appointments(appointments, hospital)
    completed = appointments.filter(status=HospitalAppointmentStatus.COMPLETED)
    gross = completed.aggregate(total=Sum("accepted_total_amount"))["total"] or Decimal("0")
    reported_revenue = (
        revenue_bookings.aggregate(total=Sum("accepted_total_amount"))["total"]
        or Decimal("0")
    )
    revenue_booking_count = revenue_bookings.count()
    completed_count = completed.count()
    cancelled_revenue = (
        cancelled_bookings.aggregate(total=Sum("accepted_total_amount"))["total"]
        or Decimal("0")
    )

    trend_buckets = _period_buckets(start_date, end_date, 7)
    line_buckets = _period_buckets(start_date, end_date, 4)
    trend_values = _amounts_by_bucket(completed, trend_buckets)
    completed_line = _amounts_by_bucket(completed, line_buckets)
    revenue_line = _amounts_by_bucket(revenue_bookings, line_buckets)

    service_rows = _amount_rows(completed, "service_type__name")
    category_rows = _amount_rows(completed, "category__name")
    total_category_revenue = sum(row["amount"] for row in category_rows)
    colors = ["#2563eb", "#7c3aed", "#10b981", "#f59e0b", "#c4b5fd", "#ef4444"]
    categories = [
        {
            "name": row["name"],
            "pct": round(row["amount"] / total_category_revenue * 100, 1)
            if total_category_revenue
            else 0,
            "color": colors[index % len(colors)],
        }
        for index, row in enumerate(category_rows)
    ]

    status_counts = dict(
        appointments.values("status")
        .annotate(total=Count("pk"))
        .values_list("status", "total")
    )
    status_order = [
        HospitalAppointmentStatus.COMPLETED,
        HospitalAppointmentStatus.ACCEPTED,
        HospitalAppointmentStatus.PENDING,
        HospitalAppointmentStatus.CANCELLED,
        HospitalAppointmentStatus.NO_SHOW,
    ]
    total_appointments = sum(status_counts.values())
    status = [
        {
            "name": STATUS_LABELS.get(status_value, status_value),
            "count": status_counts.get(status_value, 0),
            "amount": f"{status_counts.get(status_value, 0)} bookings",
            "pct": round(status_counts.get(status_value, 0) / total_appointments * 100, 1)
            if total_appointments
            else 0,
            "color": STATUS_COLORS[status_value],
        }
        for status_value in status_order
    ]

    now = timezone.localdate()
    month_buckets = _period_buckets(now - timedelta(days=89), now, 4)
    history_bookings = HospitalAppointments.objects.filter(
        accepted_hospital=hospital,
        status=HospitalAppointmentStatus.COMPLETED,
        created_at__date__range=(month_buckets[0][0], now),
    )
    history = {
        "labels": [label for _, _, label in month_buckets],
        "values": _amounts_by_bucket(history_bookings, month_buckets),
    }
    transactions = [
        _serialize_earning(appointment)
        for appointment in revenue_bookings.select_related(
            "accepted_bid"
        ).order_by("-updated_at", "-pk")
    ]

    return {
        "hospitalName": hospital.hospital_name or "Hospital",
        "range": {
            "start": start_date.isoformat(),
            "end": end_date.isoformat(),
            "label": _earnings_range_display(start_date, end_date, range_label),
            "rangeLabel": range_label,
            "dateLabel": _earnings_dates(start_date, end_date),
        },
        "stats": {
            "gross": float(gross),
            "reportedRevenue": float(reported_revenue),
            "cancelledRevenue": float(cancelled_revenue),
            "netRecorded": None,
            "revenueBookingCount": revenue_booking_count,
            "completedCount": completed_count,
            "averageRevenuePerBooking": (
                float(gross / completed_count) if completed_count else 0
            ),
            "appointmentCount": total_appointments,
        },
        "paymentTrackingAvailable": False,
        "settlementTrackingAvailable": False,
        "trend": {
            "labels": [label for _, _, label in trend_buckets],
            "values": trend_values,
        },
        "line": {
            "labels": [label for _, _, label in line_buckets],
            "revenue": [amount / 100000 for amount in revenue_line],
            "completed": [amount / 100000 for amount in completed_line],
        },
        "topServices": [
            {
                "name": row["name"],
                "value": row["amount"],
                "label": f"₹{row['amount']:,.0f}",
            }
            for row in service_rows[:5]
        ],
        "categories": categories,
        "status": status,
        "history": history,
        "transactions": transactions,
        "serviceRows": service_rows,
        "categoryRows": category_rows,
    }


def _doctor_mode_label(value):
    normalized = str(value or "").strip().lower().replace("-", "_").replace(" ", "_")
    labels = {
        "clinic_visit": "Clinic Visit",
        "home_visit": "Home Visit",
        "video_call": "Video Call",
        "voice_call": "Voice Call",
        "audio_call": "Audio Call",
        "chat": "Chat",
    }
    return labels.get(normalized, str(value or "Unspecified").replace("_", " ").title())


def _doctor_patient_name(appointment):
    try:
        profile = appointment.user.userprofile
    except UserProfile.DoesNotExist:
        return f"Patient #{appointment.user_id}"
    name = " ".join(
        part for part in (profile.first_name, profile.last_name or "") if part
    ).strip()
    return name or f"Patient #{appointment.user_id}"


def _doctor_pdf_response(
    filename,
    title,
    subtitle,
    rows,
    headers,
    landscape_page=False,
):
    from html import escape

    from reportlab.lib import colors
    from reportlab.lib.enums import TA_LEFT
    from reportlab.lib.pagesizes import A4, landscape
    from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
    from reportlab.lib.units import mm
    from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

    buffer = io.BytesIO()
    page_size = landscape(A4) if landscape_page else A4
    document = SimpleDocTemplate(
        buffer,
        pagesize=page_size,
        rightMargin=14 * mm,
        leftMargin=14 * mm,
        topMargin=14 * mm,
        bottomMargin=14 * mm,
    )
    styles = getSampleStyleSheet()
    cell_style = ParagraphStyle(
        "DoctorStatementCell",
        parent=styles["BodyText"],
        fontName="Helvetica",
        fontSize=8,
        leading=10,
        alignment=TA_LEFT,
    )
    table_data = [
        [Paragraph(escape(str(value)), cell_style) for value in headers]
    ] + [
        [Paragraph(escape(str(value)), cell_style) for value in row]
        for row in rows
    ]
    table = Table(table_data, repeatRows=1, hAlign="LEFT")
    table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#eaf2ff")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.HexColor("#172b4d")),
                ("GRID", (0, 0), (-1, -1), 0.35, colors.HexColor("#d5dce7")),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 5),
                ("RIGHTPADDING", (0, 0), (-1, -1), 5),
                ("TOPPADDING", (0, 0), (-1, -1), 4),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
            ]
        )
    )
    story = [
        Paragraph(escape(title), styles["Title"]),
        Paragraph(escape(subtitle), styles["Normal"]),
        Spacer(1, 8 * mm),
        table,
    ]
    document.build(story)

    response = HttpResponse(buffer.getvalue(), content_type="application/pdf")
    response["Content-Disposition"] = f'attachment; filename="{filename}"'
    response["Cache-Control"] = "no-store"
    return response


def _doctor_transaction(bid):
    appointment = bid.appointment
    local_updated = (
        timezone.localtime(bid.updated_at)
        if timezone.is_aware(bid.updated_at)
        else bid.updated_at
    )
    appointment_status = (
        str(getattr(appointment, "status", "") or "")
        .strip()
        .lower()
        .replace("_", " ")
        .replace("-", " ")
    )
    is_demo = str(getattr(appointment, "description", "") or "").startswith(
        "[PAYOUT-DEMO:"
    )
    status = (
        "Settled"
        if is_demo and bid.bid_status == DoctorBidStatus.COMPLETED
        else "Completed"
        if bid.bid_status == DoctorBidStatus.COMPLETED
        else "Missed"
        if appointment_status == "no show"
        else "Accepted"
        if bid.bid_status == DoctorBidStatus.ACCEPTED
        else "Cancelled"
        if bid.bid_status in {
            DoctorBidStatus.CANCELLED,
            DoctorBidStatus.REJECTED,
            DoctorBidStatus.EXPIRED,
        }
        else "Pending"
    )
    amount = (
        bid.total_bid_amount or Decimal("0")
        if bid.bid_status == DoctorBidStatus.COMPLETED
        else Decimal("0")
    )
    commission = (
        (amount * DEMO_COMMISSION_RATE).quantize(Decimal("0.01"))
        if is_demo
        else None
    )
    return {
        "id": f"TXN-DOC-{bid.pk:06d}",
        "appointmentId": f"APT-{appointment.pk:06d}",
        "ts": local_updated.isoformat(),
        "date": local_updated.strftime("%d %b %Y"),
        "dateShort": local_updated.strftime("%d %b"),
        "patient": _doctor_patient_name(appointment),
        "mode": _doctor_mode_label(appointment.consultation_type),
        "gross": float(amount),
        "commission": float(commission) if commission is not None else None,
        "net": float(amount - commission) if commission is not None else None,
        "isDemo": is_demo,
        "status": status,
        "booking": f"BK-DOC-{appointment.pk:06d}",
        "receiptUrl": reverse(
            "doctor_earnings_receipt", kwargs={"bid_id": bid.pk}
        ),
    }


def _doctor_earnings_data(doctor, start_date, end_date, range_label):
    bids = DoctorBidding.objects.filter(
        doctor=doctor,
        updated_at__date__range=(start_date, end_date),
    ).select_related("appointment__user__userprofile")
    completed_bids = bids.filter(bid_status=DoctorBidStatus.COMPLETED)
    gross = completed_bids.aggregate(total=Sum("total_bid_amount"))["total"] or Decimal("0")
    completed_count = completed_bids.count()
    all_bid_count = bids.count()

    trend_buckets = _period_buckets(start_date, end_date, 7)
    trend_values = [Decimal("0")] * len(trend_buckets)
    completed_rows = (
        completed_bids.annotate(earning_date=TruncDate("updated_at"))
        .values("earning_date")
        .annotate(amount=Sum("total_bid_amount"))
    )
    for row in completed_rows:
        earning_date = row["earning_date"]
        for index, (first, last, _) in enumerate(trend_buckets):
            if first <= earning_date <= last:
                trend_values[index] += row["amount"] or Decimal("0")
                break

    mode_totals = {}
    for bid in completed_bids:
        mode = _doctor_mode_label(bid.appointment.consultation_type)
        mode_totals[mode] = mode_totals.get(mode, Decimal("0")) + (
            bid.total_bid_amount or Decimal("0")
        )
    total_mode_amount = sum(mode_totals.values(), Decimal("0"))
    mode_rows = [
        {
            "name": mode,
            "amount": float(amount),
            "pct": round(float(amount) / float(total_mode_amount) * 100, 1)
            if total_mode_amount
            else 0,
        }
        for mode, amount in sorted(
            mode_totals.items(), key=lambda item: (-item[1], item[0])
        )
    ]

    day_totals = {}
    for bid in completed_bids:
        updated_at = (
            timezone.localtime(bid.updated_at)
            if timezone.is_aware(bid.updated_at)
            else bid.updated_at
        )
        day = updated_at.strftime("%A")
        day_totals[day] = day_totals.get(day, Decimal("0")) + (
            bid.total_bid_amount or Decimal("0")
        )
    top_day = max(day_totals, key=day_totals.get) if day_totals else "No earnings"

    raw_status_counts = dict(
        bids.values("appointment__status")
        .annotate(total=Count("pk"))
        .values_list("appointment__status", "total")
    )
    status_counts = {}
    for status_value, count in raw_status_counts.items():
        normalized = (
            str(status_value or "")
            .strip()
            .lower()
            .replace("_", " ")
            .replace("-", " ")
        )
        status_name = {
            "completed": "Completed",
            "accepted": "Accepted",
            "pending": "Pending",
            "cancelled": "Cancelled",
            "no show": "No Show",
        }.get(normalized)
        if status_name:
            status_counts[status_name] = status_counts.get(status_name, 0) + count
    status_rows = []
    colors = {
        "Completed": "#10b981",
        "Accepted": "#2563eb",
        "Pending": "#f59e0b",
        "Cancelled": "#c4b5fd",
        "No Show": "#ef4444",
    }
    for status_name in ("Completed", "Accepted", "Pending", "Cancelled", "No Show"):
        count = status_counts.get(status_name, 0)
        status_rows.append(
            {
                "name": status_name,
                "count": count,
                "pct": round(count / all_bid_count * 100, 1)
                if all_bid_count
                else 0,
                "color": colors[status_name],
            }
        )

    period_days = (end_date - start_date).days + 1
    previous_end = start_date - timedelta(days=1)
    previous_start = previous_end - timedelta(days=period_days - 1)
    previous_gross = (
        DoctorBidding.objects.filter(
            doctor=doctor,
            bid_status=DoctorBidStatus.COMPLETED,
            updated_at__date__range=(previous_start, previous_end),
        ).aggregate(total=Sum("total_bid_amount"))["total"]
        or Decimal("0")
    )
    gross_change = (
        round(float((gross - previous_gross) / previous_gross * 100), 1)
        if previous_gross
        else None
    )

    transactions = [
        _doctor_transaction(bid)
        for bid in bids.order_by("-updated_at", "-pk")
    ]
    history_buckets = _period_buckets(
        timezone.localdate() - timedelta(days=89),
        timezone.localdate(),
        4,
    )
    history_bids = DoctorBidding.objects.filter(
        doctor=doctor,
        bid_status=DoctorBidStatus.COMPLETED,
        updated_at__date__range=(history_buckets[0][0], timezone.localdate()),
    )
    history_values = [Decimal("0")] * len(history_buckets)
    for row in (
        history_bids.annotate(earning_date=TruncDate("updated_at"))
        .values("earning_date")
        .annotate(amount=Sum("total_bid_amount"))
    ):
        for index, (first, last, _) in enumerate(history_buckets):
            if first <= row["earning_date"] <= last:
                history_values[index] += row["amount"] or Decimal("0")
                break

    return {
        "doctorName": doctor.full_name or "Doctor",
        "range": {
            "start": start_date.isoformat(),
            "end": end_date.isoformat(),
            "label": _earnings_range_display(start_date, end_date, range_label),
        },
        "stats": {
            "gross": float(gross),
            "commission": None,
            "net": None,
            "paid": None,
            "average": float(gross / completed_count) if completed_count else 0,
            "completedCount": completed_count,
            "bidCount": all_bid_count,
            "acceptedBidCount": bids.filter(
                bid_status__in=(
                    DoctorBidStatus.ACCEPTED,
                    DoctorBidStatus.COMPLETED,
                )
            ).count(),
            "noShowCount": status_counts.get("No Show", 0),
            "grossChangePct": gross_change,
        },
        "paymentTrackingAvailable": False,
        "commissionTrackingAvailable": False,
        "trend": {
            "labels": [label for _, _, label in trend_buckets],
            "values": [float(value) for value in trend_values],
        },
        "modeRows": mode_rows,
        "topDay": top_day,
        "statusRows": status_rows,
        "history": {
            "labels": [label for _, _, label in history_buckets],
            "values": [float(value) for value in history_values],
        },
        "transactions": transactions,
    }


@dashboard_login_required
@require_http_methods(["GET"])
def doctor_earnings_data(request):
    doctor = _doctor_for_request(request)
    if not doctor:
        return JsonResponse({"error": "An active doctor account is required."}, status=403)
    try:
        start_date, end_date, range_label = _earnings_range(request)
    except ValueError as error:
        return JsonResponse({"error": str(error)}, status=400)
    response = JsonResponse(
        _doctor_earnings_data(doctor, start_date, end_date, range_label)
    )
    response["Cache-Control"] = "no-store"
    return response


@dashboard_login_required
@require_http_methods(["GET"])
def doctor_earnings_export(request):
    doctor = _doctor_for_request(request)
    if not doctor:
        return JsonResponse({"error": "An active doctor account is required."}, status=403)
    try:
        start_date, end_date, range_label = _earnings_range(request)
    except ValueError as error:
        return JsonResponse({"error": str(error)}, status=400)

    file_format = request.GET.get("format", "csv").strip().lower()
    if file_format not in {"csv", "pdf"}:
        return JsonResponse({"error": "Choose PDF or CSV."}, status=400)

    data = _doctor_earnings_data(doctor, start_date, end_date, range_label)
    filename = (
        f"doctor-earnings-{start_date.isoformat()}-{end_date.isoformat()}"
    )
    if file_format == "pdf":
        rows = [
            [
                transaction["id"],
                transaction["appointmentId"],
                transaction["date"],
                transaction["patient"],
                transaction["mode"],
                f"INR {transaction['gross']:,.2f}",
                "Not tracked"
                if transaction["commission"] is None
                else f"INR {transaction['commission']:,.2f}",
                "Not tracked"
                if transaction["net"] is None
                else f"INR {transaction['net']:,.2f}",
                transaction["status"],
            ]
            for transaction in data["transactions"]
        ]
        return _doctor_pdf_response(
            filename=f"{filename}.pdf",
            title="Doctor Earnings Statement",
            subtitle=f"{data['doctorName']} · {data['range']['label']}",
            headers=[
                "Transaction",
                "Appointment",
                "Date",
                "Patient",
                "Mode",
                "Gross",
                "Commission",
                "Net",
                "Status",
            ],
            rows=rows,
            landscape_page=True,
        )

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(
        [
            "Doctor earnings statement",
            data["doctorName"],
            data["range"]["label"],
        ]
    )
    writer.writerow([])
    writer.writerow(
        [
            "Transaction",
            "Appointment",
            "Date",
            "Patient",
            "Mode",
            "Gross",
            "Commission",
            "Net",
            "Status",
        ]
    )
    for transaction in data["transactions"]:
        writer.writerow(
            [
                transaction["id"],
                transaction["appointmentId"],
                transaction["date"],
                transaction["patient"],
                transaction["mode"],
                transaction["gross"],
                transaction["commission"]
                if transaction["commission"] is not None
                else "Not tracked",
                transaction["net"]
                if transaction["net"] is not None
                else "Not tracked",
                transaction["status"],
            ]
        )
    response = HttpResponse(
        "\ufeff" + output.getvalue(),
        content_type="text/csv; charset=utf-8",
    )
    response["Content-Disposition"] = (
        f'attachment; filename="{filename}.csv"'
    )
    response["Cache-Control"] = "no-store"
    return response


@dashboard_login_required
@require_http_methods(["GET"])
def doctor_earnings_receipt(request, bid_id):
    doctor = _doctor_for_request(request)
    if not doctor:
        return JsonResponse({"error": "An active doctor account is required."}, status=403)

    bid = get_object_or_404(
        DoctorBidding.objects.select_related("appointment__user__userprofile"),
        pk=bid_id,
        doctor=doctor,
    )
    receipt = _doctor_transaction(bid)
    doctor_name = doctor.full_name or "Doctor"
    rows = [
        ["Doctor", doctor_name],
        ["Transaction", receipt["id"]],
        ["Appointment", receipt["appointmentId"]],
        ["Patient", receipt["patient"]],
        ["Date", receipt["date"]],
        ["Appointment mode", receipt["mode"]],
        ["Gross amount", f"INR {receipt['gross']:,.2f}"],
        [
            "Platform commission",
            "Not tracked"
            if receipt["commission"] is None
            else f"INR {receipt['commission']:,.2f}",
        ],
        [
            "Net earnings",
            "Not tracked"
            if receipt["net"] is None
            else f"INR {receipt['net']:,.2f}",
        ],
        ["Status", receipt["status"]],
    ]
    return _doctor_pdf_response(
        filename="receipt.pdf",
        title="Receipt",
        subtitle=f"{doctor_name} · {receipt['id']} · {receipt['date']}",
        headers=["Detail", "Value"],
        rows=rows,
    )


@dashboard_login_required
@require_http_methods(["GET"])
def hospital_earnings_data(request):
    hospital = _hospital_for_request(request)
    if not hospital:
        return JsonResponse({"error": "An active hospital account is required."}, status=403)
    try:
        start_date, end_date, range_label = _earnings_range(request)
    except ValueError as error:
        return JsonResponse({"error": str(error)}, status=400)
    response = JsonResponse(
        _hospital_earnings_data(hospital, start_date, end_date, range_label)
    )
    response["Cache-Control"] = "no-store"
    return response


@dashboard_login_required
@require_http_methods(["GET"])
def lab_earnings_data(request):
    lab = _lab_for_request(request)

    if not lab:
        return JsonResponse(
            {"error": "An active lab account is required."},
            status=403
        )

    try:
        start_date, end_date, range_label = _earnings_range(request)
    except ValueError as error:
        return JsonResponse({"error": str(error)}, status=400)

    response = JsonResponse(
        _lab_earnings_data(lab, start_date, end_date, range_label)
    )
    response["Cache-Control"] = "no-store"
    return response


def _serialize_payout_method(method):
    return {
        "id": method.pk,
        "bank": method.bank_name,
        "holder": method.account_holder_name,
        "last4": method.account_last4,
        "ifsc": method.ifsc_code,
        "type": method.account_type,
        "status": method.status,
        "isDefault": method.is_default,
    }


def _serialize_doctor_payout_method(method):
    return {
        "id": method.pk,
        "bank": method.bank_name,
        "holder": method.account_holder_name,
        "last4": method.account_last4,
        "ifsc": method.ifsc_code,
        "type": method.account_type,
        "status": method.status,
        "isDefault": method.is_default,
    }


def _doctor_payout_methods_for(doctor_id):
    return [
        _serialize_doctor_payout_method(method)
        for method in DoctorPayoutMethod.objects.filter(doctor_id=doctor_id)
    ]


@dashboard_login_required
@require_http_methods(["GET", "POST"])
def doctor_payout_methods(request):
    doctor = _doctor_for_request(request)
    if not doctor:
        return JsonResponse({"error": "An active doctor account is required."}, status=403)
    if request.method == "GET":
        response = JsonResponse({"methods": _doctor_payout_methods_for(doctor.pk)})
        response["Cache-Control"] = "no-store"
        return response

    try:
        payload = json.loads(request.body.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError):
        return JsonResponse({"error": "Send valid JSON data."}, status=400)
    if not isinstance(payload, dict):
        return JsonResponse({"error": "Send a payout method action."}, status=400)

    action = payload.get("action")
    method_data = payload.get("method", {})
    if not isinstance(action, str) or not isinstance(method_data, dict):
        return JsonResponse({"error": "Send valid payout method details."}, status=400)

    if action in {"remove", "set_default"}:
        try:
            method_id = int(payload.get("id"))
        except (TypeError, ValueError):
            return JsonResponse({"error": "Select a valid payout method."}, status=400)
        with transaction.atomic():
            try:
                method = DoctorPayoutMethod.objects.select_for_update().get(
                    pk=method_id, doctor_id=doctor.pk
                )
            except DoctorPayoutMethod.DoesNotExist:
                return JsonResponse({"error": "Payout method not found."}, status=404)
            if action == "remove":
                was_default = method.is_default
                removed_pk = method.pk
                method.delete()
                _delete_payout_account_hash("doctor_profile_settings", "doctor_id", doctor.pk, removed_pk)
            else:
                DoctorPayoutMethod.objects.filter(doctor_id=doctor.pk).update(
                    is_default=False
                )
                method.is_default = True
                method.save(update_fields=["is_default", "updated_at"])
                was_default = False
            if action == "remove" and was_default:
                replacement = DoctorPayoutMethod.objects.filter(
                    doctor_id=doctor.pk
                ).first()
                if replacement:
                    replacement.is_default = True
                    replacement.save(update_fields=["is_default", "updated_at"])
        response = JsonResponse({"methods": _doctor_payout_methods_for(doctor.pk)})
        response["Cache-Control"] = "no-store"
        return response

    if action not in {"add", "update"}:
        return JsonResponse(
            {"error": "Choose add, update, remove, or set_default."}, status=400
        )

    holder = method_data.get("holder", "")
    bank = method_data.get("bank", "")
    ifsc = method_data.get("ifsc", "")
    account_type = method_data.get("type", "")
    last4 = method_data.get("last4")
    holder = holder.strip() if isinstance(holder, str) else ""
    bank = bank.strip() if isinstance(bank, str) else ""
    ifsc = ifsc.strip().upper() if isinstance(ifsc, str) else ""
    account_type = account_type.strip() if isinstance(account_type, str) else ""
    last4 = str(last4).strip() if last4 is not None else ""
    raw_account_number = str(method_data.get("accountNumber") or "").strip()
    acct_digits = re.sub(r"\D", "", raw_account_number)
    if raw_account_number:
        if not re.fullmatch(r"\d{9,18}", acct_digits):
            return JsonResponse({"error": "Enter a valid account number (9–18 digits)."}, status=400)
        last4 = acct_digits[-4:]
    acct_hash = _hash_payout_account_number(doctor.pk, acct_digits, scope_prefix="doctor:") if acct_digits else None
    if not holder or len(holder) > 180:
        return JsonResponse({"error": "Enter a valid account holder name."}, status=400)
    if not bank or len(bank) > 120:
        return JsonResponse({"error": "Enter a valid bank name."}, status=400)
    if not re.fullmatch(r"[A-Z]{4}0[A-Z0-9]{6}", ifsc):
        return JsonResponse({"error": "Enter a valid IFSC code."}, status=400)
    if account_type not in DoctorPayoutMethod.AccountType.values:
        return JsonResponse({"error": "Choose a valid account type."}, status=400)

    with transaction.atomic():
        existing_methods = list(
            DoctorPayoutMethod.objects.select_for_update().filter(doctor_id=doctor.pk)
        )
        if action == "add":
            if not re.fullmatch(r"\d{4}", last4):
                return JsonResponse({"error": "Enter a valid account number."}, status=400)
            if _has_duplicate_payout_account(
                "doctor_profile_settings",
                "doctor_id",
                doctor.pk,
                existing_methods,
                last4,
                acct_hash=acct_hash,
            ):
                return JsonResponse({"error": DUPLICATE_DOCTOR_ACCOUNT_MSG}, status=400)
            is_default = not existing_methods
            if method_data.get("isDefault") is True:
                DoctorPayoutMethod.objects.filter(doctor_id=doctor.pk).update(
                    is_default=False
                )
                is_default = True
            created = DoctorPayoutMethod.objects.create(
                doctor_id=doctor.pk,
                bank_name=bank,
                account_holder_name=holder,
                account_last4=last4,
                ifsc_code=ifsc,
                account_type=account_type,
                status="Pending verification",
                is_default=is_default,
            )
            _save_payout_account_hash(
                "doctor_profile_settings",
                "doctor_id",
                doctor.pk,
                created.pk,
                acct_hash,
            )
        else:
            try:
                method_id = int(method_data.get("id"))
            except (TypeError, ValueError):
                return JsonResponse({"error": "Select a valid payout method."}, status=400)
            method = next((m for m in existing_methods if m.pk == method_id), None)
            if method is None:
                return JsonResponse({"error": "Payout method not found."}, status=404)
            last4 = last4 or method.account_last4
            if not re.fullmatch(r"\d{4}", last4):
                return JsonResponse({"error": "Enter a valid account number."}, status=400)
            if acct_hash or last4 != method.account_last4:
                if _has_duplicate_payout_account(
                    "doctor_profile_settings",
                    "doctor_id",
                    doctor.pk,
                    existing_methods,
                    last4,
                    acct_hash=acct_hash,
                    exclude_id=method.pk,
                ):
                    return JsonResponse({"error": DUPLICATE_DOCTOR_ACCOUNT_MSG}, status=400)
            changed = (
                method.bank_name != bank
                or method.account_holder_name != holder
                or method.account_last4 != last4
                or method.ifsc_code != ifsc
                or method.account_type != account_type
            )
            method.bank_name = bank
            method.account_holder_name = holder
            method.account_last4 = last4
            method.ifsc_code = ifsc
            method.account_type = account_type
            if changed:
                method.status = "Pending verification"
            method.save()
            if acct_hash:
                _save_payout_account_hash(
                    "doctor_profile_settings",
                    "doctor_id",
                    doctor.pk,
                    method.pk,
                    acct_hash,
                )

    response = JsonResponse({"methods": _doctor_payout_methods_for(doctor.pk)})
    response["Cache-Control"] = "no-store"
    return response


def _payout_methods_for(hospital_id):
    return [
        _serialize_payout_method(method)
        for method in HospitalPayoutMethod.objects.filter(hospital_id=hospital_id)
    ]


@dashboard_login_required
@require_http_methods(["GET", "POST"])
def hospital_payout_methods(request):
    hospital = _hospital_for_request(request)
    if not hospital:
        return JsonResponse({"error": "An active hospital account is required."}, status=403)
    if request.method == "GET":
        response = JsonResponse({"methods": _payout_methods_for(hospital.pk)})
        response["Cache-Control"] = "no-store"
        return response

    try:
        payload = json.loads(request.body.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError):
        return JsonResponse({"error": "Send valid JSON data."}, status=400)
    if not isinstance(payload, dict):
        return JsonResponse({"error": "Send a payout method action."}, status=400)

    action = payload.get("action")
    if not isinstance(action, str):
        return JsonResponse({"error": "Choose a payout method action."}, status=400)
    method_data = payload.get("method", {})
    if not isinstance(method_data, dict):
        return JsonResponse({"error": "Send valid payout method details."}, status=400)

    if action in {"remove", "set_default"}:
        try:
            method_id = int(payload.get("id"))
        except (TypeError, ValueError):
            return JsonResponse({"error": "Select a valid payout method."}, status=400)
        with transaction.atomic():
            try:
                method = HospitalPayoutMethod.objects.select_for_update().get(
                    pk=method_id, hospital_id=hospital.pk
                )
            except HospitalPayoutMethod.DoesNotExist:
                return JsonResponse({"error": "Payout method not found."}, status=404)
            if action == "remove":
                was_default = method.is_default
                method.delete()
            else:
                HospitalPayoutMethod.objects.filter(hospital_id=hospital.pk).update(
                    is_default=False
                )
                method.is_default = True
                method.save(update_fields=["is_default", "updated_at"])
                was_default = False
            if action == "remove" and was_default:
                replacement = HospitalPayoutMethod.objects.filter(
                    hospital_id=hospital.pk
                ).first()
                if replacement:
                    replacement.is_default = True
                    replacement.save(update_fields=["is_default", "updated_at"])
        response = JsonResponse({"methods": _payout_methods_for(hospital.pk)})
        response["Cache-Control"] = "no-store"
        return response

    if action not in {"add", "update"}:
        return JsonResponse(
            {"error": "Choose add, update, remove, or set_default."}, status=400
        )

    holder_value = method_data.get("holder", "")
    bank_value = method_data.get("bank", "")
    ifsc_value = method_data.get("ifsc", "")
    type_value = method_data.get("type", "")
    last4_value = method_data.get("last4", "")
    holder = holder_value.strip() if isinstance(holder_value, str) else ""
    bank = bank_value.strip() if isinstance(bank_value, str) else ""
    ifsc = ifsc_value.strip().upper() if isinstance(ifsc_value, str) else ""
    account_type = type_value.strip() if isinstance(type_value, str) else ""
    last4 = str(last4_value).strip() if last4_value is not None else ""
    if not holder or len(holder) > 180:
        return JsonResponse({"error": "Enter a valid account holder name."}, status=400)
    if not bank or len(bank) > 120:
        return JsonResponse({"error": "Enter a valid bank name."}, status=400)
    if not re.fullmatch(r"[A-Z]{4}0[A-Z0-9]{6}", ifsc):
        return JsonResponse({"error": "Enter a valid IFSC code."}, status=400)
    if account_type not in HospitalPayoutMethod.AccountType.values:
        return JsonResponse({"error": "Choose a valid account type."}, status=400)

    with transaction.atomic():
        if action == "add":
            if not re.fullmatch(r"\d{4}", last4):
                return JsonResponse({"error": "Enter a valid account number."}, status=400)
            is_default = not HospitalPayoutMethod.objects.filter(
                hospital_id=hospital.pk
            ).exists()
            if method_data.get("isDefault") is True:
                HospitalPayoutMethod.objects.filter(
                    hospital_id=hospital.pk
                ).update(is_default=False)
                is_default = True
            HospitalPayoutMethod.objects.create(
                hospital_id=hospital.pk,
                bank_name=bank,
                account_holder_name=holder,
                account_last4=last4,
                ifsc_code=ifsc,
                account_type=account_type,
                status="Pending verification",
                is_default=is_default,
            )
        else:
            try:
                method_id = int(method_data.get("id"))
            except (TypeError, ValueError):
                return JsonResponse({"error": "Select a valid payout method."}, status=400)
            try:
                method = HospitalPayoutMethod.objects.select_for_update().get(
                    pk=method_id, hospital_id=hospital.pk
                )
            except HospitalPayoutMethod.DoesNotExist:
                return JsonResponse({"error": "Payout method not found."}, status=404)
            if not last4:
                last4 = method.account_last4
            if not re.fullmatch(r"\d{4}", last4):
                return JsonResponse({"error": "Enter a valid account number."}, status=400)
            changed = (
                method.bank_name != bank
                or method.account_holder_name != holder
                or method.account_last4 != last4
                or method.ifsc_code != ifsc
                or method.account_type != account_type
            )
            method.bank_name = bank
            method.account_holder_name = holder
            method.account_last4 = last4
            method.ifsc_code = ifsc
            method.account_type = account_type
            if changed:
                method.status = "Pending verification"
            method.save()

    response = JsonResponse({"methods": _payout_methods_for(hospital.pk)})
    response["Cache-Control"] = "no-store"
    return response


def _export_sections(data, report_type, included):
    transactions = data["transactions"]
    transaction_headers = [
        "Reference",
        "Date",
        "Patient",
        "Service",
        "Service value",
        "Booking status",
        "Booking ID",
    ]
    transaction_rows = [
        [
            row["id"],
            row["ts"],
            row["patient"],
            row["service"],
            row["amount"],
            row["status"],
            row["booking"],
        ]
        for row in transactions
    ]
    if report_type == "transactions":
        return [("Transactions", transaction_headers, transaction_rows)]

    sections = []
    stats = data["stats"]
    if "total" in included:
        sections.append(
            (
                "Earnings Summary",
                ["Metric", "Value"],
                [
                    ["Completed service earnings", stats["gross"]],
                    ["Average completed earnings per booking", stats["averageRevenuePerBooking"]],
                    ["Completed bookings", stats["completedCount"]],
                    ["Reported revenue (accepted + completed)", stats["reportedRevenue"]],
                    ["Revenue bookings", stats["revenueBookingCount"]],
                    ["Customer payment status", "Not tracked"],
                    ["Net after fees and settlement", "Not tracked"],
                ],
            )
        )
    if "department" in included:
        sections.append(
            (
                "Earnings by Department",
                ["Department", "Service value"],
                [[row["name"], row["amount"]] for row in data["categoryRows"]],
            )
        )
    if "service" in included:
        sections.append(
            (
                "Earnings by Service",
                ["Service", "Service value"],
                [[row["name"], row["amount"]] for row in data["serviceRows"]],
            )
        )
    if "summary" in included:
        sections.append(("Transactions", transaction_headers, transaction_rows))
    return sections


def _safe_spreadsheet_cell(value):
    if isinstance(value, str) and re.match(r"^[\x00-\x20\u00a0\ufeff]*[=+\-@]", value):
        return "'" + value
    return value


@dashboard_login_required
@require_http_methods(["GET"])
def hospital_earnings_export(request):
    hospital = _hospital_for_request(request)
    if not hospital:
        return JsonResponse({"error": "An active hospital account is required."}, status=403)
    try:
        start_date, end_date, range_label = _earnings_range(request)
    except ValueError as error:
        return JsonResponse({"error": str(error)}, status=400)

    report_type = request.GET.get("type", "earnings").strip().lower()
    file_format = request.GET.get("format", "pdf").strip().lower()
    if report_type not in {"earnings", "transactions"}:
        return JsonResponse({"error": "Choose earnings or transactions."}, status=400)
    if file_format not in {"pdf", "xlsx", "csv"}:
        return JsonResponse({"error": "Choose PDF, XLSX, or CSV."}, status=400)
    included = set(request.GET.getlist("include"))
    if report_type == "earnings" and not included:
        return JsonResponse({"error": "Select at least one earnings detail."}, status=400)

    data = _hospital_earnings_data(hospital, start_date, end_date, range_label)
    sections = _export_sections(data, report_type, included)
    filename = f"hospital-earnings-{start_date.isoformat()}-{end_date.isoformat()}"
    title = "Hospital Transaction Statement" if report_type == "transactions" else "Hospital Earnings Statement"

    if file_format == "csv":
        output = io.StringIO()
        writer = csv.writer(output)
        writer.writerow(
            [
                _safe_spreadsheet_cell(title),
                _safe_spreadsheet_cell(data["hospitalName"]),
                _safe_spreadsheet_cell(data["range"]["label"]),
            ]
        )
        writer.writerow([])
        for section_title, headers, rows in sections:
            writer.writerow([section_title])
            writer.writerow([_safe_spreadsheet_cell(value) for value in headers])
            for row in rows:
                writer.writerow([_safe_spreadsheet_cell(value) for value in row])
            writer.writerow([])
        response = HttpResponse("\ufeff" + output.getvalue(), content_type="text/csv; charset=utf-8")
        extension = "csv"
    elif file_format == "xlsx":
        from openpyxl import Workbook

        workbook = Workbook()
        workbook.remove(workbook.active)
        for section_title, headers, rows in sections:
            sheet = workbook.create_sheet(section_title[:31] or "Statement")
            sheet.append([_safe_spreadsheet_cell(value) for value in headers])
            for row in rows:
                sheet.append([_safe_spreadsheet_cell(value) for value in row])
            sheet.freeze_panes = "A2"
            sheet.auto_filter.ref = sheet.dimensions
            for column in sheet.columns:
                max_length = min(
                    48,
                    max(len(str(cell.value or "")) for cell in column) + 2,
                )
                sheet.column_dimensions[column[0].column_letter].width = max(12, max_length)
        buffer = io.BytesIO()
        workbook.save(buffer)
        response = HttpResponse(
            buffer.getvalue(),
            content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )
        extension = "xlsx"
    else:
        from html import escape

        from reportlab.lib import colors
        from reportlab.lib.enums import TA_LEFT
        from reportlab.lib.pagesizes import A4, landscape
        from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
        from reportlab.lib.units import mm
        from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

        buffer = io.BytesIO()
        document = SimpleDocTemplate(
            buffer,
            pagesize=landscape(A4),
            rightMargin=14 * mm,
            leftMargin=14 * mm,
            topMargin=14 * mm,
            bottomMargin=14 * mm,
        )
        styles = getSampleStyleSheet()
        body_style = ParagraphStyle(
            "StatementCell",
            parent=styles["BodyText"],
            fontName="Helvetica",
            fontSize=8,
            leading=10,
            alignment=TA_LEFT,
        )
        story = [
            Paragraph(escape(title), styles["Title"]),
            Paragraph(
                f"{escape(data['hospitalName'])} · {escape(data['range']['label'])}",
                styles["Normal"],
            ),
            Spacer(1, 8 * mm),
        ]
        for section_title, headers, rows in sections:
            story.append(Paragraph(escape(section_title), styles["Heading2"]))
            table_data = [
                [Paragraph(escape(str(value)), body_style) for value in headers]
            ] + [
                [Paragraph(escape(str(value)), body_style) for value in row]
                for row in rows
            ]
            table = Table(table_data, repeatRows=1, hAlign="LEFT")
            table.setStyle(
                TableStyle(
                    [
                        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#eaf2ff")),
                        ("TEXTCOLOR", (0, 0), (-1, 0), colors.HexColor("#172b4d")),
                        ("GRID", (0, 0), (-1, -1), 0.35, colors.HexColor("#d5dce7")),
                        ("VALIGN", (0, 0), (-1, -1), "TOP"),
                        ("LEFTPADDING", (0, 0), (-1, -1), 5),
                        ("RIGHTPADDING", (0, 0), (-1, -1), 5),
                        ("TOPPADDING", (0, 0), (-1, -1), 4),
                        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                    ]
                )
            )
            story.extend([table, Spacer(1, 5 * mm)])
        document.build(story)
        response = HttpResponse(buffer.getvalue(), content_type="application/pdf")
        extension = "pdf"

    response["Content-Disposition"] = f'attachment; filename="{filename}.{extension}"'
    response["Cache-Control"] = "no-store"
    return response





@login_required
def lab_transaction_details(request, appointment_id):
    lab = get_object_or_404(
        LabAppointments.objects.select_related(
            "user",
            "test_type",
            "test_description",
            "test_package",
            "accepted_lab"
        ),
        id=appointment_id,
        accepted_lab__user=request.user
    )

    test_name = (
        lab.test_type.name if lab.test_type
        else lab.test_package.packages if lab.test_package
        else "Lab Test"
    )

    return JsonResponse({
        "success": True,
        "transaction": {
            "transaction_id": f"LAB-{lab.id}",
            "appointment_id": lab.id,
            "customer": lab.user.get_full_name() or lab.user.email,
            "test_name": test_name,
            "date": lab.created_at.strftime("%d %b %Y"),
            "amount": str(lab.accepted_total_amount or lab.budget or 0),
            "status": lab.status,
        }
    })
