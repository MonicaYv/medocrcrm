from django.http import JsonResponse
from django.shortcuts import render
from django.template.loader import render_to_string
from django.core.paginator import Paginator
from django.db import transaction
from django.db.models import Q
from django.db.models import Value
from django.db.models.functions import Concat
from django.utils import timezone
from datetime import date, datetime, timedelta
import re
from registration.models import DoctorProfile, LabProfile, DoctorSpeciality, PharmacyProfile
from services.models import PharmacyBidding, PharmacyBidStatus
from orders.models import UserPurchase
from decimal import Decimal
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
    LabRatePackage,
)
from .models import HealthIssue, SpecializationServiceMap, HealthIssueServiceMap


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

    menu_items = SettingMenu.objects.filter(
        is_active=True,
        user_types__contains=[user_type]
    ).order_by("order")

    context = get_common_context(request, user)
    context["theme_colors"] = get_theme_colors(user_type)
    context["sidebar_menu"] = menu_items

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
        ).filter(id=appointment_id).first()

        if not appointment:
            return JsonResponse({"success": False, "message": "Appointment not found"})

        profile = appointment.user.userprofile
        
        return JsonResponse({
            "success": True,
            "appointment": {
                "id": appointment.id,
                "patient_name": f"{profile.first_name} {profile.last_name or ''}",
                "gender": profile.gender,
                "age": profile.age,
                "phone": appointment.user.phone_number,
                "address": appointment.address.address if appointment.address else "",
                "appointment_date": (
                    appointment.preferred_date_time.strftime("%d/%m/%Y, %I:%M %p")
                    if appointment.preferred_date_time else ""
                ),
                "service_type": appointment.service_type,
                "order_id": f"LAB-{appointment.id}",
                "service_type": appointment.service_type or "",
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

        profile = appointment.user.userprofile
        address = appointment.address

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
                ),
                "gender": profile.gender or "",
                "age": profile.age or "",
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
                "order_id": f"DOC-{appointment.id}",
                "profile_photo": profile.profile_photo_path or "",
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
            "category",
            "description",
            "bed_room",
            "address",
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
                "medical_requirement": appointment.category.name if appointment.category else "",
                "details": appointment.description.description if appointment.description else "",
                "budget": str(appointment.budget) if appointment.budget is not None else "",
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
            "test_type", "test_package"
        ).filter(id=appointment_id, status="Pending").first()

        if not appointment:
            return JsonResponse({"success": False, "message": "Appointment not found or already closed"})

        if LabBidding.objects.filter(
            appointment=appointment,
            lab=lab,
            bid_status__in=[LabBidStatus.PENDING, LabBidStatus.ACCEPTED],
        ).exists():
            return JsonResponse({"success": False, "message": "You already accepted this appointment"})

        # Lab appointments use the legacy ``labtest_packages`` table, while
        # lab rate cards use ``lab_test_package_master``. The IDs therefore
        # are not guaranteed to be the same; prefer the package name and use
        # the ID as a backwards-compatible fallback for old shared data.
        package_name = appointment.test_package.packages if appointment.test_package else ""
        package_label = _normalized_label(package_name)
        description_label = _normalized_label(
            appointment.test_description.description
            if appointment.test_description else ""
        )
        category_label = _normalized_label(
            appointment.test_type.name if appointment.test_type else ""
        )

        # Some installations contain rate cards created before is_active was
        # added. Treat NULL as active, but continue to exclude explicitly
        # disabled cards.
        package_rates = list(
            LabRatePackage.objects.filter(
                lab=lab,
            ).filter(
                Q(is_active=True) | Q(is_active__isnull=True)
            ).select_related("category", "package")
        )

        def package_matches(rate):
            rate_package_label = _normalized_label(rate.package.name)
            return (
                rate_package_label == package_label
                or rate_package_label == description_label
                or (
                    package_label
                    and (
                        package_label in rate_package_label
                        or rate_package_label in package_label
                    )
                )
                or (
                    description_label
                    and (
                        description_label in rate_package_label
                        or rate_package_label in description_label
                    )
                )
            )

        def category_matches(rate):
            return (
                _normalized_label(rate.category.name) == category_label
                or rate.category_id == appointment.test_type_id
            )

        # Prefer the exact package, then legacy shared IDs, then the package
        # category. The category fallback supports appointments created from
        # the older lab master tables whose package IDs cannot be translated.
        package_matches_by_name = [rate for rate in package_rates if package_matches(rate)]
        rate_package = None
        if package_matches_by_name:
            category_package_rates = [
                rate for rate in package_matches_by_name if category_matches(rate)
            ]
            rate_package = min(
                category_package_rates or package_matches_by_name,
                key=lambda rate: rate.price,
            )
        else:
            legacy_id_rates = [
                rate for rate in package_rates
                if rate.package_id == appointment.test_package_id
            ]
            category_rates = [rate for rate in package_rates if category_matches(rate)]
            # The legacy package catalog contains more entries than the
            # current rate-card catalog. If the requested legacy package has
            # no one-to-one translation, use the lab's category rate and then
            # its lowest configured package rate as a final fallback.
            candidates = legacy_id_rates or category_rates or package_rates
            if candidates:
                rate_package = min(candidates, key=lambda rate: rate.price)

        if not rate_package:
            return JsonResponse({
                "success": False,
                "message": "No matching rate package found for this appointment.",
                "missing_ratecard": {
                    "package_id": appointment.test_package_id,
                    "package_name": package_name or None,
                    "category_id": appointment.test_type_id,
                    "category_name": appointment.test_type.name if appointment.test_type else None,
                },
                "action": "Please add this package in your lab rate cards",
            })

        bid_amount = float(rate_package.price)
        bid_gst = bid_amount * 0.18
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
                remarks="Auto-generated based on lab rate card",
                bid_status=LabBidStatus.PENDING,
                is_active=True,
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
                "bid_amount": bid_amount,
                "bid_gst": bid_gst,
                "total_amount": total_amount,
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

        if DoctorBidding.objects.filter(
            appointment=appointment,
            doctor=doctor,
            bid_status__in=[DoctorBidStatus.PENDING, DoctorBidStatus.ACCEPTED],
        ).exists():
            return JsonResponse({"success": False, "message": "You already accepted this appointment"})

        service_rates = list(
            DoctorServiceRate.objects.filter(doctor=doctor)
            .select_related("category", "service")
        )
        if not service_rates:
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
        service_rate = min(
            matching_pair_rates or category_rates or service_only_rates or service_rates,
            key=lambda rate: rate.price,
        )
        match_score = 100

        visit_charge = next(
            (
                charge for charge in DoctorVisitCharge.objects.filter(doctor=doctor).select_related("visit_type")
                if visit_types_match(
                    charge.visit_type.name,
                    appointment.consultation_type,
                )
            ),
            None,
        )
        if not visit_charge:
            visit_type_label = (
                "clinic" if visit_types_match(appointment.consultation_type, "clinic_visit")
                else "home" if visit_types_match(appointment.consultation_type, "home_visit")
                else appointment.consultation_type
            )
            return JsonResponse({
                "success": False,
                "message": (
                    f"No {visit_type_label} visit charge configured. Add and save "
                    "this visit type under Services > Visit Charge, then try again."
                ),
            })

        service_charges = service_rate.price
        visit_charges = visit_charge.price
        total_bid_amount = float(service_charges) + float(visit_charges)

        with transaction.atomic():
            locked_appointment = DoctorAppointment.objects.select_for_update().filter(
                id=appointment.id,
                status=AppointmentStatus.PENDING,
            ).first()
            if not locked_appointment:
                return JsonResponse({"success": False, "message": "Appointment was already accepted or closed"})
            if DoctorBidding.objects.filter(
                appointment=locked_appointment,
                doctor=doctor,
                bid_status__in=[DoctorBidStatus.PENDING, DoctorBidStatus.ACCEPTED],
            ).exists():
                return JsonResponse({"success": False, "message": "This appointment is already in your Pending or Accepted history"})
            bid = DoctorBidding.objects.create(
                appointment=locked_appointment,
                doctor=doctor,
                service_charges=service_charges,
                visit_charges=visit_charges,
                total_bid_amount=total_bid_amount,
                delivery_time=2,
                remarks="Auto-generated based on rate cards",
                bid_status=DoctorBidStatus.PENDING,
                is_active=True,
            )

        return JsonResponse({
            "success": True,
            "message": "Appointment moved to Pending history. Confirm it there to accept.",
            "match_score": match_score,
            "bid": {
                "bid_id": bid.id,
                "service_charges": float(service_charges),
                "visit_charges": float(visit_charges),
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