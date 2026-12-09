import csv
import io
import json
import re
from datetime import date, timedelta
from decimal import Decimal

from django.core.exceptions import ObjectDoesNotExist
from django.db import transaction
from django.db.models import Count, Sum
from django.db.models.functions import TruncDate
from django.http import HttpResponse, HttpResponseForbidden, JsonResponse
from django.shortcuts import render
from django.utils import timezone
from django.views.decorators.http import require_http_methods

from appointments.models import HospitalAppointmentStatus, HospitalAppointments
from dashboard.utils import dashboard_login_required, get_common_context
from registration.models import UserProfile
from reports.revenue import (
    hospital_cancelled_revenue_appointments,
    hospital_revenue_appointments,
)

from .models import HospitalPayoutMethod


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


@dashboard_login_required
def payout_view(request):
    user = request.user_obj
    context = get_common_context(request, user)

    if user.user_type == "pharmacy":
        return render(request, "pharmacy_payout.html", context)
    if user.user_type == "doctor":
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
    return {
        "id": f"APT-{appointment.pk:06d}",
        "ts": local_event_time.isoformat(),
        "desc": f"{service} service booking",
        "service": service,
        "patient": _patient_name(appointment),
        "amount": float(appointment.accepted_total_amount or 0),
        "status": STATUS_LABELS.get(appointment.status, appointment.status),
        "type": "Hospital service booking",
        "booking": booking,
    }


def _earnings_range_display(start_date, end_date, range_label):
    if start_date == end_date:
        dates = f"{end_date.day} {end_date:%b %Y}"
    elif start_date.year == end_date.year and start_date.month == end_date.month:
        dates = f"{start_date.day}–{end_date.day} {end_date:%b %Y}"
    elif start_date.year == end_date.year:
        dates = (
            f"{start_date.day} {start_date:%b} – "
            f"{end_date.day} {end_date:%b %Y}"
        )
    else:
        dates = (
            f"{start_date.day} {start_date:%b %Y} – "
            f"{end_date.day} {end_date:%b %Y}"
        )
    return f"{range_label}: {dates}"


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
        for appointment in revenue_bookings.filter(
            accepted_total_amount__gt=0
        ).order_by("-updated_at", "-pk")
    ]

    return {
        "hospitalName": hospital.hospital_name or "Hospital",
        "range": {
            "start": start_date.isoformat(),
            "end": end_date.isoformat(),
            "label": _earnings_range_display(start_date, end_date, range_label),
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
