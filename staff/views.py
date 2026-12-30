import re
from django.shortcuts import render
from dashboard.utils import dashboard_login_required, get_common_context
import json
from django.http import JsonResponse
from django.views.decorators.http import require_POST
from registration.models import (
    DoctorSpeciality,
    DoctorEducation,
    DoctorExperience,
)
from staff.models import DoctorsProfile, DoctorAvailability
import os
from datetime import date, timedelta
from django.conf import settings
from django.core.files.storage import FileSystemStorage
from django.http import JsonResponse
from django.db.models import TextField
from django.db.models.functions import Cast
from django.utils import timezone
from registration.models import LabProfile, HospitalProfile
from staff.models import LabTechnician
from .models import LabSpecialization 

# Create your views here.


def _doctor_attendance_data(doctor, raw=None):
    """Return the structured values stored in DoctorsProfile.attendance_details.

    Older records stored attendance as a bare list, so keep reading that shape
    while writing the newer object shape with fees and attendance together.
    """
    if raw is None:
        raw = getattr(doctor, "_attendance_details_raw", None)
    if raw is None:
        raw = doctor.attendance_details
    if isinstance(raw, str):
        try:
            raw = json.loads(raw)
        except json.JSONDecodeError:
            raw = None
    if isinstance(raw, dict):
        fees = raw.get("fees") or {}
        records = raw.get("attendance") or []
    elif isinstance(raw, list):
        fees = {}
        records = raw
    else:
        fees = {}
        records = []

    if not isinstance(fees, dict):
        fees = {}
    if not isinstance(records, (list, tuple)):
        records = []

    clean_records = []
    for record in records:
        if not isinstance(record, dict):
            continue
        record_date = str(record.get("date") or "")
        status = str(record.get("status") or "").strip().title()
        if record_date and status in {"Present", "Absent"}:
            clean_records.append({"date": record_date, "status": status})

    return {
        "fees": {
            "home_visit": fees.get("home_visit", ""),
            "hospital_visit": fees.get("hospital_visit", ""),
        },
        "attendance": sorted(clean_records, key=lambda item: item["date"], reverse=True),
    }


def _doctor_image_url(path):
    path = str(path or "").replace("\\", "/").strip()
    if not path:
        return "/static/images/avatar.svg"
    if path.startswith(("http://", "https://", "/")):
        return path
    return f"/document/{path.lstrip('/')}"


def _doctor_attendance_raw(doctor_id):
    """Read attendance as text so legacy JSON arrays bypass JSONField parsing."""
    return (
        DoctorsProfile.objects.filter(id=doctor_id)
        .annotate(_attendance_details_raw=Cast("attendance_details", TextField()))
        .values_list("_attendance_details_raw", flat=True)
        .first()
    )

@dashboard_login_required
def staffs(request):

    user = request.user_obj

    context = get_common_context(request, user)

    # ✅ SEND SPECIALIZATIONS TO HTML
    context["specializations"] = LabSpecialization.objects.all()

    if user.user_type == "lab":
        return render(request, 'lab/technicians.html', context)

    elif user.user_type == "hospital":
        hospital_profile = HospitalProfile.objects.filter(user=user).only("hospital_name").first()
        context["hospital_name"] = (
            str(getattr(hospital_profile, "hospital_name", "") or "").strip()
            or str(context.get("user_display_name") or "").strip()
            or "Hospital"
        )
        context["doctor_specialties"] = DoctorSpeciality.objects.filter(is_active=True).order_by("name")
        context["doctor_educations"] = DoctorEducation.objects.filter(is_active=True).order_by("name")
        return render(request, 'hospital/doctors.html', context)
    
@dashboard_login_required
@require_POST
def save_hospital_doctor(request):
    if request.user_obj.user_type != "hospital":
        return JsonResponse({"success": False, "error": "Unauthorized"}, status=403)

    # FormData se data aayega
    data = request.POST
    photo = request.FILES.get("photo")

    name = data.get("name", "").strip()
    phone = data.get("phone", "").strip()
    gender = data.get("gender", "").strip()
    age = data.get("age")
    specialty_name = data.get("specialty", "").strip()
    education_name = data.get("education", "").strip()
    experience_years = data.get("experience", 0)
    home_visit_fee = data.get("home_visit_fee", "").strip()
    hospital_visit_fee = data.get("hospital_visit_fee", "").strip()

    # availability JSON string me aayegi, isliye parse karna hai
    try:
        availability = json.loads(data.get("availability", "[]"))
    except json.JSONDecodeError:
        availability = []

    if not name or not phone or not specialty_name:
        return JsonResponse({"success": False, "error": "Required fields missing"}, status=400)

    clean_name = re.sub(r"^Dr\.?\s*", "", name, flags=re.IGNORECASE).strip()
    name_parts = clean_name.split(" ", 1)
    first_name = name_parts[0]
    last_name = name_parts[1] if len(name_parts) > 1 else ""

    specialty, _ = DoctorSpeciality.objects.get_or_create(name=specialty_name)
    if not specialty.is_active:
        specialty.is_active = True
        specialty.save(update_fields=["is_active"])
    education, _ = DoctorEducation.objects.get_or_create(name=education_name)
    if not education.is_active:
        education.is_active = True
        education.save(update_fields=["is_active"])
    experience, _ = DoctorExperience.objects.get_or_create(
        years=int(experience_years or 0)
    )

    # image save
    photo_path = None

    if photo:
        upload_dir = os.path.join(settings.MEDIA_ROOT, "doctor_photos")
        os.makedirs(upload_dir, exist_ok=True)

        fs = FileSystemStorage(location=upload_dir)
        filename = fs.save(photo.name, photo)

        photo_path = "/document/doctor_photos/" + filename

    doctor_id = data.get("doctor_id")
    if doctor_id:
        doctor = DoctorsProfile.objects.filter(
            id=doctor_id, user=request.user_obj, is_active=True
        ).defer("attendance_details").first()
        if not doctor:
            return JsonResponse({"success": False, "error": "Doctor not found"}, status=404)
        doctor.first_name, doctor.last_name = first_name, last_name
        doctor.gender, doctor.age, doctor.phone_number = gender, age or None, phone
        doctor.specialties, doctor.specialization = specialty_name, specialty
        doctor.education, doctor.experience = education, experience
        if photo_path:
            doctor.profile_pic_path = photo_path
        doctor_data = _doctor_attendance_data(doctor, _doctor_attendance_raw(doctor.id))
        doctor_data["fees"] = {
            "home_visit": home_visit_fee,
            "hospital_visit": hospital_visit_fee,
        }
        doctor.attendance_details = doctor_data
        doctor.save()
        doctor.availability.all().delete()
    else:
        doctor = DoctorsProfile.objects.create(
            user=request.user_obj, first_name=first_name, last_name=last_name,
            gender=gender, age=age or None, phone_number=phone,
            phone_country_code="+91", specialties=specialty_name,
            specialization=specialty, education=education, experience=experience,
            profile_pic_path=photo_path, created_by_hospital=True,
            attendance_details={
                "fees": {
                    "home_visit": home_visit_fee,
                    "hospital_visit": hospital_visit_fee,
                },
                "attendance": [],
            },
        )

    for item in availability:
        DoctorAvailability.objects.create(
            doctor=doctor,
            day_of_week=item.get("day"),
            is_available=True,
            start_time=item.get("start_time"),
            end_time=item.get("end_time"),
        )

    return JsonResponse({
        "success": True,
        "doctor": {
            "id": doctor.id,
            "name": f"Dr. {doctor.first_name} {doctor.last_name}".strip(),
            "phone": f"+91 {doctor.phone_number}",
            "specialty": doctor.specialties,
            "rating": "0.0",
            "image": _doctor_image_url(doctor.profile_pic_path),
        }
    })


@dashboard_login_required
@require_POST
def delete_hospital_doctor(request, doctor_id):
    if request.user_obj.user_type != "hospital":
        return JsonResponse({"success": False, "error": "Unauthorized"}, status=403)
    deleted_count = DoctorsProfile.objects.filter(
        id=doctor_id,
        user=request.user_obj,
        created_by_hospital=True,
        is_active=True,
    ).update(is_active=False)
    if not deleted_count:
        return JsonResponse({"success": False, "error": "Doctor not found"}, status=404)
    return JsonResponse({"success": True})

# @dashboard_login_required
# def get_hospital_doctors(request):
#     if request.user_obj.user_type != "hospital":
#         return JsonResponse({"success": False, "error": "Unauthorized"}, status=403)
    
#     doctors = DoctorsProfile.objects.filter(
#         user = request.user_obj,
#         created_by_hospital=True,
#         is_active=True
#     ).annotate(
#         _attendance_details_raw=Cast("attendance_details", TextField())
#     ).values(
#         "id",
#         "first_name",
#         "last_name",
#         "phone_number",
#         "specialties",
#         "profile_pic_path",
#         "created_at",
#         "_attendance_details_raw",
#     ).order_by("-created_at")

#     data = []
#     today = timezone.localdate().isoformat()
#     for d in doctors:
#         attendance_raw = d["_attendance_details_raw"]
#         if isinstance(attendance_raw, str):
#             try:
#                 attendance_raw = json.loads(attendance_raw)
#             except json.JSONDecodeError:
#                 attendance_raw = None
#         if isinstance(attendance_raw, dict):
#             records = attendance_raw.get("attendance") or []
#         elif isinstance(attendance_raw, list):
#             records = attendance_raw
#         else:
#             records = []
#         attendance = []
#         for record in records:
#             if not isinstance(record, dict):
#                 continue
#             record_date = str(record.get("date") or "")
#             status = str(record.get("status") or "").strip().title()
#             if record_date and status in {"Present", "Absent"}:
#                 attendance.append({"date": record_date, "status": status})
#         today_record = next((item for item in attendance if item["date"] == today), None)
#         latest_record = max(attendance, key=lambda item: item["date"], default=None)
#         data.append({
#             "id": d["id"],
#             "name": f"Dr. {d['first_name']} {d['last_name'] or ''}".strip(),
#             "phone": f"+91 {d['phone_number']}" if d["phone_number"] else "",
#             "specialty": d["specialties"] or "",
#             "rating": "0.0",
#             "image": _doctor_image_url(d["profile_pic_path"]),
#             "created_at": d["created_at"].isoformat() if d["created_at"] else "",
#             # Status filters should still find a doctor whose latest marked
#             # attendance is older than today; today takes precedence when it
#             # exists.
#             "attendance_status": (
#                 today_record or latest_record or {}
#             ).get("status", ""),
#         })

#     return JsonResponse({
#         "success": True,
#         "doctors": data
#     })  


# @dashboard_login_required
# def get_hospital_doctors(request):
#     if request.user_obj.user_type != "hospital":
#         return JsonResponse(
#             {"success": False, "error": "Unauthorized"},
#             status=403
#         )

#     # Get custom date range from AJAX request
#     start_date = request.GET.get("start_date")
#     end_date = request.GET.get("end_date")

#     doctors = DoctorsProfile.objects.filter(
#         user=request.user_obj,
#         created_by_hospital=True,
#         is_active=True
#     )

#     # Apply date filter only when both dates are provided
#     if start_date and end_date:
#         try:
#             start = date.fromisoformat(start_date)
#             end = date.fromisoformat(end_date)

#             # Ensure start date is not after end date
#             if start > end:
#                 start, end = end, start

#             doctors = doctors.filter(
#                 created_at__date__range=(start, end)
#             )

#         except (ValueError, TypeError):
#             return JsonResponse(
#                 {
#                     "success": False,
#                     "error": "Invalid date format. Use YYYY-MM-DD."
#                 },
#                 status=400
#             )

#     doctors = doctors.annotate(
#         _attendance_details_raw=Cast(
#             "attendance_details",
#             TextField()
#         )
#     ).values(
#         "id",
#         "first_name",
#         "last_name",
#         "phone_number",
#         "specialties",
#         "profile_pic_path",
#         "created_at",
#         "_attendance_details_raw",
#     ).order_by("-created_at")

#     data = []
#     today = timezone.localdate().isoformat()

#     for d in doctors:
#         attendance_raw = d["_attendance_details_raw"]

#         if isinstance(attendance_raw, str):
#             try:
#                 attendance_raw = json.loads(attendance_raw)
#             except json.JSONDecodeError:
#                 attendance_raw = None

#         if isinstance(attendance_raw, dict):
#             records = attendance_raw.get("attendance") or []
#         elif isinstance(attendance_raw, list):
#             records = attendance_raw
#         else:
#             records = []

#         attendance = []

#         for record in records:
#             if not isinstance(record, dict):
#                 continue

#             record_date = str(record.get("date") or "")
#             status = str(record.get("status") or "").strip().title()

#             if record_date and status in {"Present", "Absent"}:
#                 attendance.append({
#                     "date": record_date,
#                     "status": status
#                 })

#         today_record = next(
#             (item for item in attendance if item["date"] == today),
#             None
#         )

#         latest_record = max(
#             attendance,
#             key=lambda item: item["date"],
#             default=None
#         )

#         data.append({
#             "id": d["id"],
#             "name": f"Dr. {d['first_name']} {d['last_name'] or ''}".strip(),
#             "phone": f"+91 {d['phone_number']}" if d["phone_number"] else "",
#             "specialty": d["specialties"] or "",
#             "rating": "0.0",
#             "image": _doctor_image_url(d["profile_pic_path"]),
#             "created_at": (
#                 d["created_at"].isoformat()
#                 if d["created_at"] else ""
#             ),
#             "attendance_status": (
#                 today_record or latest_record or {}
#             ).get("status", ""),
#         })

#     return JsonResponse({
#         "success": True,
#         "doctors": data
#     })


@dashboard_login_required
def get_hospital_doctors(request):
    if request.user_obj.user_type != "hospital":
        return JsonResponse(
            {"success": False, "error": "Unauthorized"},
            status=403
        )

    start_date = request.GET.get("start_date", "").strip()
    end_date = request.GET.get("end_date", "").strip()
    status_filter = request.GET.get("status", "").strip().title()

    if status_filter and status_filter not in {"Present", "Absent"}:
        return JsonResponse(
            {"success": False, "error": "Invalid attendance status"},
            status=400
        )

    doctors = DoctorsProfile.objects.filter(
        user=request.user_obj,
        created_by_hospital=True,
        is_active=True
    )

    # Week, Month and Custom date filters
    if start_date or end_date:
        if not start_date or not end_date:
            return JsonResponse(
                {"success": False, "error": "Both dates are required"},
                status=400
            )

        try:
            start = date.fromisoformat(start_date)
            end = date.fromisoformat(end_date)

            if start > end:
                start, end = end, start

            available_days = {
                (start + timedelta(days=offset)).strftime("%A")
                for offset in range((end - start).days + 1)
            }
            doctors = doctors.filter(
                availability__is_available=True,
                availability__day_of_week__in=available_days,
            ).distinct()

        except ValueError:
            return JsonResponse(
                {
                    "success": False,
                    "error": "Invalid date format. Use YYYY-MM-DD."
                },
                status=400
            )

    doctors = doctors.annotate(
        _attendance_details_raw=Cast(
            "attendance_details",
            TextField()
        )
    ).values(
        "id",
        "first_name",
        "last_name",
        "phone_number",
        "specialties",
        "profile_pic_path",
        "created_at",
        "_attendance_details_raw",
    ).order_by("-created_at")

    data = []
    today = timezone.localdate().isoformat()

    for doctor in doctors:
        raw = doctor["_attendance_details_raw"]

        if isinstance(raw, str):
            try:
                raw = json.loads(raw)
            except (json.JSONDecodeError, TypeError):
                raw = None

        if isinstance(raw, dict):
            records = raw.get("attendance") or []
        elif isinstance(raw, list):
            records = raw
        else:
            records = []

        attendance = []

        for record in records:
            if not isinstance(record, dict):
                continue

            record_date = str(record.get("date") or "")
            record_status = str(
                record.get("status") or ""
            ).strip().title()

            if (
                record_date
                and record_status in {"Present", "Absent"}
            ):
                attendance.append({
                    "date": record_date,
                    "status": record_status
                })

        today_record = next(
            (item for item in attendance if item["date"] == today),
            None
        )

        latest_record = max(
            attendance,
            key=lambda item: item["date"],
            default=None
        )

        current_status = (
            today_record or latest_record or {}
        ).get("status", "")

        # Filter by attendance status
        if status_filter and current_status != status_filter:
            continue

        data.append({
            "id": doctor["id"],
            "name": (
                f"Dr. {doctor['first_name']} "
                f"{doctor['last_name'] or ''}"
            ).strip(),
            "phone": (
                f"+91 {doctor['phone_number']}"
                if doctor["phone_number"] else ""
            ),
            "specialty": doctor["specialties"] or "",
            "rating": "0.0",
            "image": _doctor_image_url(
                doctor["profile_pic_path"]
            ),
            "created_at": (
                doctor["created_at"].isoformat()
                if doctor["created_at"] else ""
            ),
            "attendance_status": current_status,
        })

    return JsonResponse({
        "success": True,
        "doctors": data
    })


@dashboard_login_required
def doctor_details(request, doctor_id):

    doctor = DoctorsProfile.objects.select_related(
        "education",
        "experience",
        "specialization"
    ).prefetch_related(
        "availability"
    ).filter(
        id=doctor_id,
        user=request.user_obj,
        created_by_hospital=True,
        is_active=True
    ).defer("attendance_details").first()

    if not doctor:
        return JsonResponse({
            "success": False,
            "message": "Doctor not found"
        })

    availability = []

    for item in doctor.availability.all():
        availability.append({
            "day": item.day_of_week,
            "start_time": item.start_time,
            "end_time": item.end_time
        })

    doctor_data = _doctor_attendance_data(doctor, _doctor_attendance_raw(doctor.id))

    return JsonResponse({
        "success": True,
        "doctor": {
            "id": doctor.id,
            "name": f"Dr. {doctor.first_name} {doctor.last_name}",
            "gender": doctor.gender,
            "age": doctor.age,
            "phone": f"{doctor.phone_country_code or ''} {doctor.phone_number or ''}",
            "phone_number": doctor.phone_number or "",
            "specialty": doctor.specialization.name if doctor.specialization else "",
            "education": doctor.education.name if doctor.education else "",
            "experience": doctor.experience.years if doctor.experience else 0,
            "image": _doctor_image_url(doctor.profile_pic_path),
            "availability": availability,
            "home_visit_fee": doctor_data["fees"]["home_visit"],
            "hospital_visit_fee": doctor_data["fees"]["hospital_visit"],
            "attendance": doctor_data["attendance"],
        }
    })


@dashboard_login_required
@require_POST
def update_doctor_attendance(request):
    if request.user_obj.user_type != "hospital":
        return JsonResponse({"success": False, "error": "Unauthorized"}, status=403)

    doctor = DoctorsProfile.objects.filter(
        id=request.POST.get("doctor_id"),
        user=request.user_obj,
        created_by_hospital=True,
        is_active=True,
    ).defer("attendance_details").first()
    if not doctor:
        return JsonResponse({"success": False, "error": "Doctor not found"}, status=404)

    status = str(request.POST.get("status") or "").strip().title()
    if status not in {"Present", "Absent"}:
        return JsonResponse({"success": False, "error": "Invalid attendance status"}, status=400)

    record_date = str(request.POST.get("date") or timezone.localdate().isoformat()).strip()
    try:
        date.fromisoformat(record_date)
    except ValueError:
        return JsonResponse({"success": False, "error": "Invalid attendance date"}, status=400)

    doctor_data = _doctor_attendance_data(doctor, _doctor_attendance_raw(doctor.id))
    records = [item for item in doctor_data["attendance"] if item["date"] != record_date]
    records.append({"date": record_date, "status": status})
    doctor_data["attendance"] = sorted(records, key=lambda item: item["date"], reverse=True)
    doctor.attendance_details = doctor_data
    doctor.save(update_fields=["attendance_details", "updated_at"])

    return JsonResponse({
        "success": True,
        "date": record_date,
        "status": status,
        "attendance": doctor_data["attendance"],
    })


# ✅ ADD TECHNICIAN
@dashboard_login_required
def add_technician(request):

    if request.method == "POST":

        try:
            user = request.user

            lab = LabProfile.objects.filter(user_id=user.id).first()

            if not lab:
                lab = LabProfile.objects.create(user_id=user.id)

            full_name = request.POST.get("full_name")
            phone = request.POST.get("phone_number")
            gender = request.POST.get("gender")
            age = request.POST.get("age")
            education = request.POST.get("education")
            experience = request.POST.get("experience")

            specialization_id = request.POST.get("specialization")

            specialization = None

            if specialization_id:
                specialization = LabSpecialization.objects.filter(
                    id=specialization_id
                ).first()

            # ✅ IMAGE SAVE FIX
            profile_image = request.FILES.get("profile_image")

            image_path = ""

            if profile_image:

                fs = FileSystemStorage()

                filename = fs.save(
                    f"technicians/{profile_image.name}",
                    profile_image
                )

                image_path = filename

            technician = LabTechnician.objects.create(
                lab=lab,
                full_name=full_name,
                phone_number=phone,
                gender=gender,
                age=age,
                education=education,
                experience_years=experience,
                specialization=specialization,
                profile_photo_path=image_path
            )

            print("✅ SAVED:", technician.id)

            return JsonResponse({
                "success": True
            })

        except Exception as e:

            print("❌ ERROR:", str(e))

            return JsonResponse({
                "success": False,
                "message": str(e)
            })


@dashboard_login_required
def get_technicians(request):

    try:
        user = request.user_obj

        lab = LabProfile.objects.filter(user_id=user.id).first()

        if not lab:
            return JsonResponse({
                "success": False,
                "message": "Lab not found"
            })

        technicians = LabTechnician.objects.filter(lab=lab)

        if request.method == "POST":
            try:
                filter_data = json.loads(request.body or "{}")
                start_date = date.fromisoformat(filter_data.get("from_date", ""))
                end_date = date.fromisoformat(filter_data.get("to_date", ""))
            except (TypeError, ValueError, json.JSONDecodeError):
                return JsonResponse({"success": False, "message": "Valid start and end dates are required."}, status=400)

            if start_date > end_date:
                return JsonResponse({"success": False, "message": "Start date must be on or before end date."}, status=400)

            technicians = technicians.filter(created_at__date__range=(start_date, end_date)).order_by("-created_at")

        data = []

        for t in technicians:

            # ✅ IMAGE URL FIX
            if t.profile_photo_path:
                image_url = settings.MEDIA_URL + str(t.profile_photo_path)
            else:
                image_url = "/static/images/dummy.jpg"

            # data.append({
            #     "id": t.id,
            #     "full_name": t.full_name,
            #     "phone_number": t.phone_number,
            #     "specialization": t.specialization.name if t.specialization else "Technician",
            #     "experience_years": t.experience_years or 0,
            #     "image": image_url
            # })
            data.append({
                # "id": t.id,
                # "full_name": t.full_name,
                
                "id": t.id,
                "technician_id": f"TECH-{t.id:05d}",
                "full_name": t.full_name,
                "phone_number": t.phone_number,
                "specialization": t.specialization.name if t.specialization else "Technician",
                "experience_years": t.experience_years or 0,
                "image": image_url,
                "created_at": t.created_at.isoformat() if t.created_at else None,

                "gender": t.gender,
                "age": t.age,
                "education": t.education,
                "status": t.status,
            })

        return JsonResponse(data, safe=False)

    except Exception as e:

        print("❌ ERROR:", str(e))

        return JsonResponse({
            "success": False,
            "message": str(e)
        })
    
