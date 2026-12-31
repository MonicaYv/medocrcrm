import csv
import io
import json
import os
import logging
import math
import csv
import io
import re
from datetime import datetime, time, timedelta
from django.http import HttpResponse
from decimal import Decimal, InvalidOperation
from pymongo.errors import PyMongoError
from django.db import transaction
from django.urls import reverse
from django.db.models import Max, Q, Sum
from django.http import JsonResponse
from django.shortcuts import get_object_or_404, render
from django.views.decorators.http import require_POST
from django.http import HttpResponse
from django.utils import timezone
from dashboard.utils import dashboard_login_required, get_common_context
import json
from decimal import Decimal, InvalidOperation
from .models import (
    LabAutoBidSettings,
    LabBidding,
    LabBidStatus,
    LabRatePackage, 
    LabTestCategory, 
    LabTestDetails,
    LabTestPackageMaster, 
    LabModeType, 
    LabRegion, 
    LabDays, 
    LabRateMode,
    ServiceCategory,
    ServiceDescription, 
    VisitType,
    DoctorServiceRate,
    DoctorVisitCharge,
    MedicineType,
    PharmacyMedicine,
)
from registration.models import DoctorProfile, LabProfile, HospitalProfile, UserProfile
from settings.models import SellerSubscription
from core.settings import MONGO_COLLECTIONS
from django.conf import settings
from dashboard.notifications import create_notification
from appointments.models import (
    LabAppointments,
    AppointmentStatus,
    HospitalCategory,
    HospitalServiceDescription,
    HospitalBedRoom,
    HospitalAppointments,
    HospitalAppointmentStatus,
)
from .models import HospitalServiceRateCard, HospitalRoomRateCard
from staff.models import LabCollectionAssignment, LabTechnician


logger = logging.getLogger(__name__)


def build_media_url(path, default_subdir=""):
    if not path:
        return ""

    path = str(path).replace("\\", "/").strip()
    if path.startswith(("http://", "https://", "/")):
        return path

    media_url = settings.MEDIA_URL.rstrip("/")
    media_prefix = settings.MEDIA_URL.strip("/")
    media_root = str(settings.MEDIA_ROOT).replace("\\", "/").rstrip("/")

    if media_prefix and path.startswith(f"{media_prefix}/"):
        path = path[len(media_prefix) + 1:]

    if media_root and path.startswith(f"{media_root}/"):
        path = path[len(media_root) + 1:]

    if default_subdir and "/" not in path:
        path = f"{default_subdir.strip('/')}/{os.path.basename(path)}"

    return f"{media_url}/{path.lstrip('/')}"


@dashboard_login_required
def services(request):
    user = request.user_obj
    context = get_common_context(request, user)

    if user.user_type == 'pharmacy':
        pharmacy_profile = user.pharmacyprofile
        medicines = PharmacyMedicine.objects.filter(
            pharmacy=pharmacy_profile,
            is_active=True
        ).order_by("-updated_at", "-created_at")

        master_medicine = MONGO_COLLECTIONS["master_medicine"]
        pipeline = [
            {
                "$group": {
                    "_id": "$sub_category",
                    "medicines": { "$addToSet": "$product_name" }
                }
            },
            {
                "$limit": 10
            },
            {
                "$project": {
                    "_id": 0,
                    "category": "$_id",
                    "medicines": 1
                }
            }
        ]

        try:
            result = list(master_medicine.aggregate(pipeline, maxTimeMS=2500))
            medicine_catalog_available = True
        except PyMongoError as error:
            # The medicine catalogue is an enhancement, not a prerequisite for
            # viewing or maintaining this pharmacy's own services.
            logger.warning("Master medicine catalogue is unavailable; using manual entry: %s", error)
            result = []
            medicine_catalog_available = False
        medicine_map = {}
        categories = []

        for row in result:
            if row["category"]:
                categories.append(row["category"])
                medicine_map[row["category"]] = sorted(row["medicines"])

        # Keep the add flow usable during a catalogue outage for pharmacies
        # which have medicines configured already.
        if not medicine_catalog_available:
            for medicine in medicines:
                if medicine.category:
                    categories.append(medicine.category)
                    medicine_map.setdefault(medicine.category, []).append(medicine.name)
            medicine_map = {
                category: sorted(set(names))
                for category, names in medicine_map.items()
            }

        context["medicine_categories"] = sorted(categories)
        context["medicine_map"] = json.dumps(medicine_map)

        types = MedicineType.objects.filter(is_active=True).values_list("name", flat=True)
        context["medicine_types"] = list(types)

        sub = SellerSubscription.objects.filter(
            seller_type="pharmacy",
            seller_profile_id=pharmacy_profile.id,
            is_active=True,
            is_enabled=True
        ).first()

        context.update({
            "pharmacy_profile": pharmacy_profile,
            "medicine_catalog_available": medicine_catalog_available,
            "pharmacy_storefront_image_url": build_media_url(
                pharmacy_profile.storefront_image_path,
                "pharmacy_docs/store_front"
            ),
            "pharmacy_medicines": medicines,
            "has_pharmacy_medicines": medicines.exists(),
            "has_premium": bool(sub and not sub.is_expired),
            "subscription": sub,
        })
        return render(request, 'pharmacy/services.html', context)
    
    elif user.user_type == 'lab':
        lab_profile = LabProfile.objects.defer("latitude", "longitude").get(user=user)

        sub = SellerSubscription.objects.filter(
            seller_type="lab",
            seller_profile_id=lab_profile.id,
            is_active=True,
            is_enabled=True
        ).first()

        package_count = LabRatePackage.objects.filter(
            lab=lab_profile,
            is_active=True
        ).count()

        mode_count = LabRateMode.objects.filter(
            lab=lab_profile,
            is_active=True
        ).count()
    

        has_services = package_count > 0 or mode_count > 0

        context.update({
            "lab_profile": lab_profile,
            "lab_dashboard_image_url": build_media_url(
                lab_profile.lab_photo_path,
                "lab_docs/lab_photo"
            ),
            "lab_categories": LabTestCategory.objects.all(),
            "lab_categories_json": list(
                LabTestCategory.objects.values("id", "name")
            ),
            "lab_services_data": {
                "categories": list(
                    LabTestCategory.objects.order_by("name").values("id", "name")
                ),
                "packages": list(
                    LabTestPackageMaster.objects.order_by("name").values(
                        "id", "name", "category_id"
                    )
                ),
                "mode_types": list(
                    LabModeType.objects.order_by("name").values("id", "name")
                ),
                "regions": list(
                    LabRegion.objects.order_by("name").values("id", "name")
                ),
                "days": list(LabDays.objects.order_by("id").values("id", "name")),
            },
            "lab_packages": LabTestPackageMaster.objects.select_related("category"),
            "lab_modes": LabModeType.objects.all(),
            "lab_regions": LabRegion.objects.all(),
            "lab_days": LabDays.objects.all(),

            "has_services": has_services,
            "package_count": package_count,
            "mode_count": mode_count,

            "has_premium": bool(sub and not sub.is_expired),
            "subscription": sub,
            "button_text": "Get Started Now",
            "subscription_url": "/settings/?tab=subscription",

        })

        return render(request, 'lab/services.html', context)
    
    elif user.user_type == 'doctor':
        doctor_profile = DoctorProfile.objects.filter(user=user).select_related("city", "state").first()
        extra_doc = {}
        if doctor_profile:
            try:
                extra_doc = settings.MONGO_DB["doctor_profile_settings"].find_one({"doctor_id": int(doctor_profile.pk)}) or {}
            except Exception:
                extra_doc = {}

        practice_locations = extra_doc.get("practice_locations") if isinstance(extra_doc.get("practice_locations"), list) else []
        primary_loc = next(
            (loc for loc in practice_locations if isinstance(loc, dict) and str(loc.get("badge") or "").strip().casefold() == "primary"),
            next((loc for loc in practice_locations if isinstance(loc, dict)), None),
        )

        doctor_banner_name = (
            (doctor_profile.full_name if doctor_profile and doctor_profile.full_name else "")
            or context.get("user_display_name")
            or getattr(user, "email", "")
            or "Doctor"
        )
        doctor_banner_clinic_name = ""
        if primary_loc and str(primary_loc.get("name") or "").strip():
            doctor_banner_clinic_name = str(primary_loc.get("name")).strip()
        elif doctor_profile and str(doctor_profile.clinic_name or "").strip():
            doctor_banner_clinic_name = str(doctor_profile.clinic_name).strip()

        base_addr = ""
        if primary_loc:
            base_addr = str(primary_loc.get("address") or primary_loc.get("fullAddress") or "").strip()
        if not base_addr:
            base_addr = str(extra_doc.get("address_area") or (doctor_profile.full_address if doctor_profile else "") or "").strip()

        city_name = doctor_profile.city.name.strip() if doctor_profile and doctor_profile.city and doctor_profile.city.name else ""
        state_name = doctor_profile.state.name.strip() if doctor_profile and doctor_profile.state and doctor_profile.state.name else ""
        pin_val = str((primary_loc.get("pin") if primary_loc else "") or (doctor_profile.pincode if doctor_profile else "") or "").strip()

        addr_parts = []
        for part in (base_addr, city_name, state_name):
            if part and part.casefold() not in ", ".join(addr_parts).casefold():
                addr_parts.append(part)
        doctor_banner_address = ", ".join(addr_parts)
        if pin_val and pin_val not in doctor_banner_address:
            doctor_banner_address = f"{doctor_banner_address} - {pin_val}" if doctor_banner_address else pin_val

        doctor_banner_image_url = None
        if doctor_profile:
            media_root = os.path.abspath(settings.MEDIA_ROOT)
            for raw_img_path in (doctor_profile.clinic_photo_path, doctor_profile.profile_photo_path):
                clean_rel = str(raw_img_path or "").replace("\\", "/").strip().lstrip("/")
                if not clean_rel:
                    continue
                abs_img = os.path.abspath(os.path.join(media_root, clean_rel.replace("/", os.sep)))
                if os.path.commonpath([media_root, abs_img]) == media_root and os.path.isfile(abs_img):
                    doctor_banner_image_url = reverse("doctor_settings_document", kwargs={"path": clean_rel})
                    break

        context.update({
            "doctor_profile": doctor_profile,
            "doctor_banner_name": doctor_banner_name,
            "doctor_banner_clinic_name": doctor_banner_clinic_name,
            "doctor_banner_address": doctor_banner_address,
            "doctor_banner_image_url": doctor_banner_image_url,
            "doctor_data": {
                "categories": list(ServiceCategory.objects.order_by("name").values("id", "name")),
                "services": list(
                    ServiceDescription.objects.select_related("category")
                    .order_by("name")
                    .values("id", "name", "category_id")
                ),
                "visit_types": list(VisitType.objects.order_by("name").values("id", "name")),
            },
        })
        return render(request, 'doctor/services.html', context)

    elif user.user_type == 'hospital':


        hospital_profile = user.hospital_profile
        categories = HospitalCategory.objects.values("id", "name")
        services = HospitalServiceDescription.objects.exclude(
            description__iregex=r"^\s*(review now|ui test|review now ui test)\s*$"
        ).values("id", "description")
        bed_rooms = HospitalBedRoom.objects.values("id", "name")

        service_cards = list(
            HospitalServiceRateCard.objects.filter(
                hospital=hospital_profile,
            ).select_related("category", "description").order_by("-updated_at", "-created_at")
        )
        room_cards = list(
            HospitalRoomRateCard.objects.filter(
                hospital=hospital_profile,
                is_active=True
            ).select_related("bed_room").order_by("-updated_at", "-created_at")
        )

        sub = SellerSubscription.objects.filter(
            seller_type="hospital",
            seller_profile_id=hospital_profile.id,
            is_active=True,
            is_enabled=True
        ).first()
        service_count = len(service_cards)
        room_count = len(room_cards)
        has_services = service_count > 0 or room_count > 0
        photo_path = str(hospital_profile.hospital_photo_path or "").replace("\\", "/").lstrip("/")
        photo_full_path = os.path.abspath(os.path.join(settings.MEDIA_ROOT, photo_path.replace("/", os.sep))) if photo_path else ""
        hospital_image_url = (
            reverse("hospital_settings_document", kwargs={"path": photo_path})
            if photo_path and os.path.isfile(photo_full_path)
            else ""
        )
        context.update({
            "hospital_profile": hospital_profile,
            "hospital_image_url": hospital_image_url,
            "hospital_categories": list(categories),
            "hospital_services": list(services),
            "hospital_bed_rooms": list(bed_rooms),
            "hospital_service_cards": service_cards,
            "hospital_room_cards": room_cards,
            "has_hospital_cards": bool(service_cards or room_cards),
            "has_premium": bool(sub and not sub.is_expired),
            "has_services": has_services,
            "subscription": sub,
        })

        return render(request, 'hospital/hospital_services.html', context)

@dashboard_login_required
def beds_facilities_view(request):
    user = request.user_obj
    context = get_common_context(request, user)
    return render(request, 'hospital/bed_and_facilities.html', context)


@dashboard_login_required
@require_POST
def import_lab_tests(request):
    lab = request.user_obj.lab_profile

    uploaded_file = request.FILES.get("file")
    import_type = request.POST.get("type", "tests")

    if not uploaded_file:
        return JsonResponse({
            "success": False,
            "message": "Please select a CSV file"
        }, status=400)

    if not uploaded_file.name.lower().endswith(".csv"):
        return JsonResponse({
            "success": False,
            "message": "Only CSV files are supported"
        }, status=400)

    try:
        content = uploaded_file.read().decode("utf-8-sig")
        reader = csv.DictReader(io.StringIO(content))

        required_columns = {
            "name", "code", "category_id", "description",
            "price", "status"
        }

        if not reader.fieldnames or not required_columns.issubset(
            set(reader.fieldnames)
        ):
            return JsonResponse({
                "success": False,
                "message": "CSV columns are missing. Please use the correct template."
            }, status=400)

        imported = 0
        errors = []

        for row_number, row in enumerate(reader, start=2):
            try:
                name = (row.get("name") or "").strip()
                code = (row.get("code") or "").strip()

                if not name or not code:
                    raise ValueError("Test name and code are required")

                category = LabTestCategory.objects.get(
                    id=row.get("category_id")
                )

                markers_raw = row.get("markers") or ""
                markers = [
                    item.strip()
                    for item in markers_raw.split("|")
                    if item.strip()
                ]

                obj = LabTestDetails.objects.create(
                    lab=lab,
                    category=category,
                    package=None,
                    name=name,
                    code=code,
                    description=row.get("description") or "",
                    markers=markers,
                    prep_required=(row.get("prep_required") or "").lower() in ("true", "1", "yes"),
                    price=Decimal(row.get("price") or "0"),
                    compare_price=(
                        Decimal(row["compare_price"])
                        if row.get("compare_price")
                        else None
                    ),
                    lab_visit=(row.get("lab_visit") or "").lower() in ("true", "1", "yes"),
                    home_collection=(row.get("home_collection") or "").lower() in ("true", "1", "yes"),
                    radius=row.get("radius") or "5 km",
                    home_fee=Decimal(row.get("home_fee") or "0"),
                    status=row.get("status") or "draft",
                    created_at=timezone.now(),
                    updated_at=timezone.now()
                )

                imported += 1

            except (LabTestCategory.DoesNotExist, InvalidOperation, ValueError, TypeError) as exc:
                errors.append({
                    "row": row_number,
                    "message": str(exc)
                })

        return JsonResponse({
            "success": True,
            "message": f"{imported} tests imported successfully",
            "imported": imported,
            "errors": errors
        })

    except Exception as exc:
        return JsonResponse({
            "success": False,
            "message": str(exc)
        }, status=400)
    
# @dashboard_login_required
# def save_lab_services(request):
#     if request.method != "POST":
#         return JsonResponse({"error": "Invalid request"}, status=400)

#     data = json.loads(request.body)

#     services    = data.get("services", [])
#     collections = data.get("collections", [])

#     lab = request.user_obj.lab_profile

#     saved_services    = []
#     saved_collections = []

#     for s in services:
#         try:
#             category = LabTestCategory.objects.get(id=s["category_id"])
#             package  = LabTestPackageMaster.objects.get(id=s["package_id"])
#         except (LabTestCategory.DoesNotExist, LabTestPackageMaster.DoesNotExist):
#             continue

#         day_obj = None
#         if s.get("days"):
#             try:
#                 day_obj = LabDays.objects.get(id=s["days"])
#             except LabDays.DoesNotExist:
#                 pass

#         if not day_obj:
#             day_obj = LabDays.objects.first()

#         if not day_obj:
#             return JsonResponse({
#                 "success": False,
#                 "error": "No LabDays found. Please add at least one day."
#             }, status=400)

#         obj = LabRatePackage.objects.create(
#             lab=lab,
#             category=category,
#             package=package,
#             days=day_obj,
#             price=s.get("price") or 0
#         )

#         saved_services.append({
#             "category_name": category.name,
#             "package_name": package.name,
#             "days_name": obj.days.name if obj.days else "",
#             "price": str(obj.price)
#         })

#     for c in collections:
#         try:
#             mode = LabModeType.objects.get(id=c["mode_id"])
#         except LabModeType.DoesNotExist:
#             continue

#         region = None
#         if c.get("region_id"):
#             try:
#                 region = LabRegion.objects.get(id=c["region_id"])
#             except LabRegion.DoesNotExist:
#                 pass

#         obj, created = LabRateMode.objects.update_or_create(
#             lab=lab,
#             mode_type=mode,
#             region=region,
#             defaults={
#                 "price": c.get("price") or 0,
#                 "is_active": True
#             }
#         )

#         saved_collections.append({
#             "mode_name": obj.mode_type.name,
#             "region_name": obj.region.name if obj.region else None,
#             "price": str(obj.price)
#         })

#     return JsonResponse({
#         "success": True,
#         "data": saved_services,
#         "collection_data": saved_collections
#     })


# @dashboard_login_required
# def get_lab_services(request):
#     lab = request.user_obj.lab_profile

#     # check premium
#     sub = SellerSubscription.objects.filter(
#         seller_type="lab",
#         seller_profile_id=lab.id,
#         is_active=True,
#         is_enabled=True
#     ).first()

#     has_premium = bool(sub and not sub.is_expired)

#     packages = LabRatePackage.objects.filter(lab=lab).select_related(
#         "category", "package", "days"
#     )

#     test_packages = []
#     for p in packages:
#         test_packages.append({
#             "id": p.id,
#             "type": "test-package",
#             "category_id": p.category.id,
#             "package_id": p.package.id,
#             "days_id": p.days.id if p.days else None,
#             "category": p.category.name,
#             "package": p.package.name if p.package else "",
#             "days": p.days.name if p.days else "",
#             "price": str(p.price)
#         })

#     modes = LabRateMode.objects.filter(lab=lab).select_related(
#         "mode_type", "region"
#     )

#     collection_modes = []
#     for m in modes:
#         collection_modes.append({
#             "id": m.id,
#             "type": "collection-mode",
#             "mode_id": m.mode_type.id,
#             "region_id": m.region.id if m.region else None,
#             "mode": m.mode_type.name,
#             "region": m.region.name if m.region else "",
#             "price": str(m.price)
#         })

#     return JsonResponse({
#         "success": True,
#         "has_premium": has_premium,
#         "test_packages": test_packages,
#         "collection_modes": collection_modes
#     })
@dashboard_login_required
@require_POST
def save_lab_services(request):
    try:
        data = json.loads(request.body or "{}")
    except (json.JSONDecodeError, TypeError):
        return JsonResponse({
            "success": False,
            "message": "Invalid JSON data"
        }, status=400)

    try:
        lab = request.user_obj.lab_profile

        services = data.get("services", [])
        collections = data.get("collections", [])

        saved_services = []
        saved_collections = []

        # SAVE LAB TESTS
        for s in services:

            name = str(s.get("name") or "").strip()
            code = str(s.get("code") or "").strip()

            if not name or not code:
                return JsonResponse({
                    "success": False,
                    "message": "Test name and code are required"
                }, status=400)

            # Category can be ID or category name
            category_value = (
                s.get("category_id") or s.get("category")
            )

            if not category_value:
                return JsonResponse({
                    "success": False,
                    "message": "Please select a category"
                }, status=400)

            if str(category_value).isdigit():
                category = LabTestCategory.objects.filter(
                    id=int(category_value)
                ).first()
            else:
                category = LabTestCategory.objects.filter(
                    name__iexact=str(category_value).strip()
                ).first()

            if not category:
                return JsonResponse({
                    "success": False,
                    "message": f"Category '{category_value}' not found"
                }, status=400)

            # Package is optional for standalone tests
            package = None
            package_id = s.get("package_id")

            if package_id:
                package = LabTestPackageMaster.objects.filter(
                    id=package_id
                ).first()

                if not package:
                    return JsonResponse({
                        "success": False,
                        "message": "Selected package not found"
                    }, status=400)

            # Validate prices
            price = Decimal(str(s.get("price") or "0"))

            compare_price = (
                Decimal(str(s["compare_price"]))
                if s.get("compare_price") not in (None, "")
                else None
            )

            home_fee = Decimal(str(s.get("home_fee") or "0"))

            if not price.is_finite() or price < 0:
                raise InvalidOperation

            if compare_price is not None:
                if not compare_price.is_finite() or compare_price < 0:
                    raise InvalidOperation

            if not home_fee.is_finite() or home_fee < 0:
                raise InvalidOperation

            # Create test in lab_test_details
            obj = LabTestDetails.objects.create(
                lab=lab,
                category=category,
                package=package,
                name=name,
                code=code,
                description=s.get("description") or "",
                markers=s.get("markers") or [],
                prep_required=bool(s.get("prep_required", False)),
                price=price,
                compare_price=compare_price,
                lab_visit=bool(s.get("lab_visit", False)),
                home_collection=bool(s.get("home_collection", False)),
                radius=s.get("radius") or "5 km",
                home_fee=home_fee,
                status=s.get("status") or "draft",
                created_at=timezone.now(),
                updated_at=timezone.now()
            )

            saved_services.append({
                "id": obj.id,
                "type": "test",
                "name": obj.name,
                "code": obj.code,
                "category": category.name,
                "category_id": category.id,
                "package": package.name if package else "",
                "package_id": package.id if package else None,
                "price": str(obj.price),
                "status": obj.status
            })

        # SAVE COLLECTION MODES
        for c in collections:

            mode = LabModeType.objects.filter(
                id=c.get("mode_id")
            ).first()

            if not mode:
                continue

            region = None

            if c.get("region_id"):
                region = LabRegion.objects.filter(
                    id=c.get("region_id")
                ).first()

            obj, created = LabRateMode.objects.update_or_create(
                lab=lab,
                mode_type=mode,
                region=region,
                defaults={
                    "price": c.get("price") or 0,
                    "is_active": True
                }
            )

            saved_collections.append({
                "id": obj.id,
                "mode_name": obj.mode_type.name,
                "region_name": obj.region.name if obj.region else "",
                "price": str(obj.price)
            })

        return JsonResponse({
            "success": True,
            "message": "Lab services saved successfully",
            "data": saved_services,
            "collection_data": saved_collections
        })

    except (InvalidOperation, ValueError, TypeError) as e:
        return JsonResponse({
            "success": False,
            "message": f"Invalid test details: {str(e)}"
        }, status=400)

    except Exception as e:
        logger.exception("Error saving lab services")

        return JsonResponse({
            "success": False,
            "message": str(e)
        }, status=500)


@dashboard_login_required
def get_lab_services(request):
    try:
        lab = request.user_obj.lab_profile

        # Check premium subscription
        sub = SellerSubscription.objects.filter(
            seller_type="lab",
            seller_profile_id=lab.id,
            is_active=True,
            is_enabled=True
        ).first()

        has_premium = bool(sub and not sub.is_expired)

        # Fetch tests from lab_test_details
        tests = LabTestDetails.objects.filter(
            lab=lab
        ).select_related(
            "category", "package"
        ).order_by("-id")

        test_packages = []

        for p in tests:
            test_packages.append({
                "id": p.id,
                "type": "test",
                "name": p.name,
                "code": p.code or "",
                "category_id": p.category_id,
                "category": p.category.name if p.category else "",
                "package_id": p.package_id,
                "package": p.package.name if p.package else "",
                "description": p.description or "",
                "markers": p.markers or [],
                "prep_required": p.prep_required,
                "price": str(p.price or 0),
                "compare_price": (
                    str(p.compare_price)
                    if p.compare_price is not None else ""
                ),
                "lab_visit": p.lab_visit,
                "home_collection": p.home_collection,
                "radius": p.radius or "5 km",
                "home_fee": str(p.home_fee or 0),
                "status": p.status or "draft",
                "updated_at": (
                    p.updated_at.isoformat()
                    if p.updated_at else ""
                )
            })

        # Fetch collection modes
        modes = LabRateMode.objects.filter(
            lab=lab
        ).select_related(
            "mode_type", "region"
        )

        collection_modes = []

        for m in modes:
            collection_modes.append({
                "id": m.id,
                "type": "collection-mode",
                "mode_id": m.mode_type.id,
                "region_id": m.region.id if m.region else None,
                "mode": m.mode_type.name,
                "region": m.region.name if m.region else "",
                "price": str(m.price)
            })

        return JsonResponse({
            "success": True,
            "has_premium": has_premium,
            "test_packages": test_packages,
            "collection_modes": collection_modes
        })

    except Exception as e:
        logger.exception("Error fetching lab services")

        return JsonResponse({
            "success": False,
            "message": str(e)
        }, status=500)
    


# @dashboard_login_required
# @require_POST
# def delete_lab_service(request, service_type, service_id):
#     lab = request.user_obj.lab_profile

#     if service_type == "test-package":
#         obj = get_object_or_404(
#             LabRatePackage,
#             id=service_id,
#             lab=lab
#         )
#         obj.delete()
#         return JsonResponse({"success": True})

#     if service_type == "collection-mode":
#         obj = get_object_or_404(
#             LabRateMode,
#             id=service_id,
#             lab=lab
#         )
#         obj.delete()
#         return JsonResponse({"success": True})

#     return JsonResponse({
#         "success": False,
#         "error": "Invalid service type"
#     }, status=400)

@dashboard_login_required
@require_POST
def delete_lab_service(request, service_type, service_id):
    lab = request.user_obj.lab_profile

    if service_type == "test-package":
        obj = get_object_or_404(
            LabTestDetails,
            id=service_id,
            lab=lab
        )
        obj.delete()

        return JsonResponse({
            "success": True,
            "message": "Test deleted successfully"
        })

    if service_type == "collection-mode":
        obj = get_object_or_404(
            LabRateMode,
            id=service_id,
            lab=lab
        )
        obj.delete()

        return JsonResponse({
            "success": True,
            "message": "Collection mode deleted successfully"
        })

    return JsonResponse({
        "success": False,
        "message": "Invalid service type"
    }, status=400)




# @dashboard_login_required
# @require_POST
# def update_lab_service(request, service_type, service_id):
#     lab = request.user_obj.lab_profile
#     data = json.loads(request.body)

#     price = data.get("price") or 0

#     if service_type == "test-package":
#         obj = get_object_or_404(
#             LabRatePackage,
#             id=service_id,
#             lab=lab
#         )

#         category = LabTestCategory.objects.get(id=data.get("category_id"))
#         package = LabTestPackageMaster.objects.get(id=data.get("package_id"))

#         obj.category = category
#         obj.package = package
#         obj.price = price
#         obj.save()

#         return JsonResponse({"success": True})

#     if service_type == "collection-mode":
#         obj = get_object_or_404(
#             LabRateMode,
#             id=service_id,
#             lab=lab
#         )

#         mode = LabModeType.objects.get(id=data.get("mode_id"))
#         region = LabRegion.objects.get(id=data.get("region_id"))

#         obj.mode_type = mode
#         obj.region = region
#         obj.price = price
#         obj.save()

#         return JsonResponse({"success": True})

#     return JsonResponse({"success": False}, status=400)
@dashboard_login_required
@require_POST
def update_lab_service(request, service_type, service_id):
    lab = request.user_obj.lab_profile

    try:
        data = json.loads(request.body or "{}")
    except json.JSONDecodeError:
        return JsonResponse({
            "success": False,
            "message": "Invalid JSON data"
        }, status=400)

    if service_type == "test-package":
        obj = get_object_or_404(
            LabTestDetails,
            id=service_id,
            lab=lab
        )

        try:
            category_id = data.get("category_id")
            if not category_id:
                return JsonResponse({
                    "success": False,
                    "message": "Please select a category"
                }, status=400)

            category = LabTestCategory.objects.get(id=category_id)

            package = None
            if data.get("package_id"):
                package = LabTestPackageMaster.objects.get(
                    id=data["package_id"]
                )

            obj.name = data.get("name", obj.name).strip()
            obj.code = data.get("code", obj.code).strip()
            obj.category = category
            obj.package = package
            obj.description = data.get("description", "")
            obj.markers = data.get("markers", [])
            obj.prep_required = bool(data.get("prep_required", False))

            obj.price = Decimal(str(data.get("price") or "0"))

            compare_price = data.get("compare_price")
            obj.compare_price = (
                Decimal(str(compare_price))
                if compare_price not in (None, "")
                else None
            )

            obj.lab_visit = bool(data.get("lab_visit", False))
            obj.home_collection = bool(data.get("home_collection", False))
            obj.radius = data.get("radius") or "5 km"
            obj.home_fee = Decimal(str(data.get("home_fee") or "0"))
            obj.status = data.get("status") or obj.status
            obj.updated_at = timezone.now()

            obj.save()

            return JsonResponse({
                "success": True,
                "message": "Test updated successfully"
            })

        except LabTestCategory.DoesNotExist:
            return JsonResponse({
                "success": False,
                "message": "Invalid category"
            }, status=400)

        except LabTestPackageMaster.DoesNotExist:
            return JsonResponse({
                "success": False,
                "message": "Invalid package"
            }, status=400)

        except (InvalidOperation, ValueError, TypeError):
            return JsonResponse({
                "success": False,
                "message": "Invalid price or field value"
            }, status=400)

    if service_type == "collection-mode":
        obj = get_object_or_404(
            LabRateMode,
            id=service_id,
            lab=lab
        )

        try:
            mode = LabModeType.objects.get(id=data.get("mode_id"))

            region = None
            if data.get("region_id"):
                region = LabRegion.objects.get(id=data["region_id"])

            obj.mode_type = mode
            obj.region = region
            obj.price = data.get("price") or 0
            obj.save()

            return JsonResponse({"success": True})

        except (LabModeType.DoesNotExist, LabRegion.DoesNotExist):
            return JsonResponse({
                "success": False,
                "message": "Invalid collection mode or region"
            }, status=400)

    return JsonResponse({
        "success": False,
        "message": "Invalid service type"
    }, status=400)

@dashboard_login_required
@require_POST
def save_doctor_services(request):
    try:
        data = json.loads(request.body)
    except json.JSONDecodeError:
        return JsonResponse(
            {"success": False, "error": "Invalid JSON"},
            status=400
        )

    services = data.get("services", [])
    visits   = data.get("visits", [])
    edit_id = data.get("edit_id")
    edit_type = data.get("edit_type")

    doctor = getattr(request.user_obj, "doctor_profile", None)
    if doctor is None:
        return JsonResponse({"success": False, "error": "Doctor profile was not found."}, status=400)

    if not edit_id and not services and not visits:
        return JsonResponse({"success": False, "error": "Add at least one service or visit charge."}, status=400)
    if edit_id and edit_type not in {"service", "visit"}:
        return JsonResponse({"success": False, "error": "Invalid service edit request."}, status=400)

    saved_services = []
    saved_visits   = []

    # ----------------------------
    # SAVE DOCTOR SERVICES
    # ----------------------------
    if edit_id and edit_type == "service":
        if not services:
            return JsonResponse({"success": False, "error": "Service details are required."}, status=400)
        s = services[0]
        try:
            category = ServiceCategory.objects.get(id=s["category_id"])
            service  = ServiceDescription.objects.get(id=s["service_id"])
            obj = get_object_or_404(DoctorServiceRate, id=edit_id, doctor=doctor)
            price = float(s.get("price") or 0)
        except (ServiceCategory.DoesNotExist, ServiceDescription.DoesNotExist, KeyError, ValueError, TypeError):
            return JsonResponse({"success": False, "error": "Selected service is invalid."}, status=400)
        if service.category_id != category.id:
            return JsonResponse({"success": False, "error": "Selected service does not belong to this category."}, status=400)
        obj.category, obj.service, obj.price = category, service, price
        obj.save()

        saved_services.append({
            "category": category.name,
            "service": service.name,
            "price": str(obj.price)
        })

    # ----------------------------
    # SAVE VISIT CHARGES
    # ----------------------------
    elif edit_id and edit_type == "visit":
        if not visits:
            return JsonResponse({"success": False, "error": "Visit charge details are required."}, status=400)
        v = visits[0]
        try:
            visit_type = VisitType.objects.get(id=v["visit_type_id"])
            obj = get_object_or_404(DoctorVisitCharge, id=edit_id, doctor=doctor)
            price = float(v.get("price") or 0)
        except (VisitType.DoesNotExist, KeyError, ValueError, TypeError):
            return JsonResponse({"success": False, "error": "Selected visit type is invalid."}, status=400)
        obj.visit_type, obj.price = visit_type, price
        obj.save()

        saved_visits.append({
            "visit_type": visit_type.name,
            "price": str(obj.price)
        })
    else:
        for s in services:
            try:
                category = ServiceCategory.objects.get(id=s["category_id"])
                service  = ServiceDescription.objects.get(id=s["service_id"])
                price = float(s.get("price") or 0)
            except (ServiceCategory.DoesNotExist, ServiceDescription.DoesNotExist, KeyError, ValueError, TypeError):
                return JsonResponse({"success": False, "error": "Choose a valid category, service and price."}, status=400)
            if service.category_id != category.id:
                return JsonResponse({"success": False, "error": "Selected service does not belong to this category."}, status=400)

            obj = DoctorServiceRate.objects.filter(
                doctor=doctor, category=category, service=service
            ).order_by("id").first()
            if obj:
                obj.price = price
                obj.save(update_fields=["price"])
            else:
                obj = DoctorServiceRate.objects.create(
                    doctor=doctor, category=category, service=service, price=price
                )
            saved_services.append({"category": category.name, "service": service.name, "price": str(obj.price)})

        for v in visits:
            try:
                visit_type = VisitType.objects.get(id=v["visit_type_id"])
                price = float(v.get("price") or 0)
            except (VisitType.DoesNotExist, KeyError, ValueError, TypeError):
                return JsonResponse({"success": False, "error": "Choose a valid visit type and price."}, status=400)
            obj = DoctorVisitCharge.objects.filter(
                doctor=doctor, visit_type=visit_type
            ).order_by("id").first()
            if obj:
                obj.price = price
                obj.save(update_fields=["price"])
            else:
                obj = DoctorVisitCharge.objects.create(
                    doctor=doctor, visit_type=visit_type, price=price
                )
            saved_visits.append({"visit_type": visit_type.name, "price": str(obj.price)})

    return JsonResponse({
        "success": True,
        "services": saved_services,
        "visits": saved_visits
    })

@dashboard_login_required
def get_doctor_services(request):
    doctor = getattr(request.user_obj, "doctor_profile", None)
    if doctor is None:
        return JsonResponse({"success": False, "error": "Doctor profile was not found."}, status=400)

    services = DoctorServiceRate.objects.filter(
        doctor=doctor
    ).select_related("category", "service")

    visits = DoctorVisitCharge.objects.filter(
        doctor=doctor
    ).select_related("visit_type")

    service_data = []
    for s in services:
        service_data.append({
            "id": s.id,
            "category": s.category.name,
            "service": s.service.name,
            "price": str(s.price),
            "category_id": s.category.id,
            "service_id": s.service.id,
        })

    visit_data = []
    for v in visits:
        visit_data.append({
            "id": v.id,
            "visit_type": v.visit_type.name,
            "price": str(v.price),
            "visit_type_id": v.visit_type.id,
        })
        

    return JsonResponse({
        "success": True,
        "services": service_data,
        "visits": visit_data,
    })

@dashboard_login_required
@require_POST
def delete_doctor_service(request, service_type, service_id):
    doctor = request.user_obj.doctor_profile

    if service_type == "service":
        obj = get_object_or_404(DoctorServiceRate, id=service_id, doctor=doctor)
        obj.delete()
        return JsonResponse({"success": True})

    if service_type == "visit":
        obj = get_object_or_404(DoctorVisitCharge, id=service_id, doctor=doctor)
        obj.delete()
        return JsonResponse({"success": True})

    return JsonResponse({"success": False}, status=400)

@dashboard_login_required
def get_pharmacy_medicines(request):
    pharmacy = request.user_obj.pharmacyprofile

    medicines = PharmacyMedicine.objects.filter(
        pharmacy=pharmacy,
        is_active=True
    )

    data = []
    for m in medicines:
        data.append({
            "id": m.id,
            "category": m.category,
            "name": m.name,
            "type": m.type,
            "quantity": m.quantity,
            "price": str(m.price)
        })

    return JsonResponse({
        "success": True,
        "medicines": data
    })

@dashboard_login_required
@require_POST
def save_pharmacy_medicines(request):
    try:
        data = json.loads(request.body)
    except json.JSONDecodeError:
        return JsonResponse({"success": False}, status=400)

    pharmacy = request.user_obj.pharmacyprofile
    services = data.get("services", [])

    if not isinstance(services, list):
        return JsonResponse({"success": False, "error": "Invalid services"}, status=400)

    saved = []
    for s in services:
        category = str(s.get("category", "")).strip()
        name = str(s.get("name", "")).strip()
        med_type = str(s.get("type", "")).strip()
        quantity = str(s.get("quantity", "")).strip()
        price = s.get("price") or 0

        if not all([category, name, med_type, quantity]):
            continue
        if not quantity.isdigit():
            return JsonResponse({
                "success": False,
                "error": "Quantity should contain numbers only."
            }, status=400)

        obj = PharmacyMedicine.objects.create(
            pharmacy=pharmacy,
            category=category,
            name=name,
            type=med_type,
            quantity=quantity,
            price=price
        )
        saved.append({
            "id": obj.id,
            "category": obj.category,
            "name": obj.name,
            "type": obj.type,
            "quantity": obj.quantity,
            "price": str(obj.price),
        })

    return JsonResponse({"success": True, "medicines": saved})


@dashboard_login_required
@require_POST
def update_pharmacy_medicine(request, medicine_id):
    """Update one active medicine belonging to the signed-in pharmacy."""
    try:
        data = json.loads(request.body)
    except json.JSONDecodeError:
        return JsonResponse({"success": False, "error": "Invalid request data."}, status=400)

    pharmacy = request.user_obj.pharmacyprofile
    medicine = get_object_or_404(
        PharmacyMedicine,
        id=medicine_id,
        pharmacy=pharmacy,
        is_active=True,
    )

    category = str(data.get("category", "")).strip()
    name = str(data.get("name", "")).strip()
    med_type = str(data.get("type", "")).strip()
    quantity = str(data.get("quantity", "")).strip()
    price = str(data.get("price", "")).strip()

    if not all([category, name, med_type, quantity, price]):
        return JsonResponse({"success": False, "error": "Please fill in all medicine details."}, status=400)
    if not quantity.isdigit():
        return JsonResponse({"success": False, "error": "Quantity should contain numbers only."}, status=400)

    try:
        price_value = Decimal(price)
        if not price_value.is_finite() or price_value < 0:
            raise InvalidOperation
    except (InvalidOperation, ValueError):
        return JsonResponse({"success": False, "error": "Please enter a valid price."}, status=400)

    medicine.category = category
    medicine.name = name
    medicine.type = med_type
    medicine.quantity = quantity
    medicine.price = price_value
    medicine.save(update_fields=["category", "name", "type", "quantity", "price", "updated_at"])

    return JsonResponse({
        "success": True,
        "medicine": {
            "id": medicine.id,
            "category": medicine.category,
            "name": medicine.name,
            "type": medicine.type,
            "quantity": medicine.quantity,
            "price": str(medicine.price),
        },
    })


@dashboard_login_required
@require_POST
def delete_pharmacy_medicine(request, medicine_id):
    pharmacy = request.user_obj.pharmacyprofile
    medicine = get_object_or_404(
        PharmacyMedicine,
        id=medicine_id,
        pharmacy=pharmacy,
        is_active=True
    )
    medicine.is_active = False
    medicine.save(update_fields=["is_active", "updated_at"])
    return JsonResponse({"success": True})

@dashboard_login_required
def pharmacy_dropdowns(request):
    pharmacy = request.user_obj.pharmacyprofile

    medicines = PharmacyMedicine.objects.filter(
        pharmacy=pharmacy,
        is_active=True
    ).values(
        "id", "category", "name", "type", "quantity", "price"
    )

    categories = (
        PharmacyMedicine.objects
        .filter(pharmacy=pharmacy, is_active=True)
        .values_list("category", flat=True)
        .distinct()
    )

    types = (
        PharmacyMedicine.objects
        .filter(pharmacy=pharmacy, is_active=True)
        .values_list("type", flat=True)
        .distinct()
    )

    return JsonResponse({
        "categories": list(categories),
        "types": list(types),
        "medicines": list(medicines)
    })


BED_OPERATIONAL_STATUSES = {"Available", "Occupied", "Cleaning", "Maintenance"}
BED_EDITABLE_STATUSES = {"Available", "Cleaning", "Maintenance"}
BED_ACTIVITY_LIMIT = 500

BED_FACILITY_CATEGORIES = {
    "General Ward": {
        "aliases": ("general ward", "standard bed", "semi private bed"),
        "room_names": ("general ward",),
        "icon": "bed",
        "wing": "North Wing",
        "floor": 1,
        "types": ["Standard Bed", "Semi-Private Bed"],
        "tariff": 1800,
    },
    "Private Rooms": {
        "aliases": ("private rooms", "private room", "semi private room", "deluxe room"),
        "room_names": ("private rooms", "private room", "semi private room", "deluxe room"),
        "icon": "meeting_room",
        "wing": "Private Wing",
        "floor": 2,
        "types": ["Private Room", "Deluxe Room"],
        "tariff": 3200,
    },
    "ICU": {
        "aliases": ("icu", "icu bed", "ventilator bed", "critical care"),
        "room_names": ("icu", "icu bed", "critical care", "ventilator bed"),
        "icon": "show_chart",
        "wing": "Critical Care",
        "floor": 3,
        "types": ["ICU Bed", "Ventilator Bed"],
        "tariff": 8500,
    },
}


class BedFacilitiesError(Exception):
    def __init__(self, message, status=400):
        self.message = message
        self.status = status
        super().__init__(message)


def _bed_facility_collection():
    mongo_db = getattr(settings, "MONGO_DB", None)
    if mongo_db is None:
        raise BedFacilitiesError("Bed-facility storage is unavailable.", status=503)
    return mongo_db["hospital_bed_facility_state"]


def _bed_timestamp(value=None):
    if value is None:
        value = timezone.now()
    if isinstance(value, datetime):
        return value.isoformat()
    return str(value)


def _latest_bed_timestamp(saved_value, model_value):
    values = [value for value in (saved_value, model_value) if value]
    if not values:
        return timezone.now()
    def as_datetime(value):
        if isinstance(value, datetime):
            parsed = value
        else:
            try:
                parsed = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
            except (TypeError, ValueError):
                return None
        return timezone.make_aware(parsed, timezone.get_current_timezone()) if timezone.is_naive(parsed) else parsed
    parsed_values = [(as_datetime(value), value) for value in values]
    valid = [pair for pair in parsed_values if pair[0] is not None]
    return max(valid, key=lambda pair: pair[0])[1] if valid else values[-1]


def _bed_display_time(value):
    if not value:
        return "—"
    if isinstance(value, datetime):
        parsed = value
    else:
        try:
            parsed = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
        except (TypeError, ValueError):
            return str(value)
    if timezone.is_naive(parsed):
        parsed = timezone.make_aware(parsed, timezone.get_current_timezone())
    return timezone.localtime(parsed).strftime("%d %b %Y, %I:%M %p")


def _bed_activity(bed_id, title, detail, category, status, icon="bed", color="text-shazam-blue"):
    now = timezone.now()
    return {
        "bed_id": str(bed_id),
        "title": title,
        "sub": detail,
        "unit": category,
        "status": status,
        "icon": icon,
        "color": color,
        "created_at": now.isoformat(),
    }


def _persist_bed_updates(collection, hospital_id, updates, activities):
    update = {}
    for rate_id, bed_state in updates.items():
        update["beds." + str(rate_id)] = bed_state
    mongo_update = {"$set": update}
    if activities:
        mongo_update["$push"] = {
            "activities": {
                "$each": activities,
                "$slice": -BED_ACTIVITY_LIMIT,
            }
        }
    collection.update_one({"_id": hospital_id}, mongo_update, upsert=True)


def _patient_from_bed_state(bed_state, assignment):
    patient = bed_state.get("patient")
    if isinstance(patient, dict):
        return patient
    if isinstance(assignment, dict):
        return {
            "name": assignment.get("patient_name", ""),
            "id": assignment.get("patient_id", ""),
            "age": assignment.get("age", ""),
            "type": assignment.get("admission_type", ""),
            "billing": assignment.get("billing_mode", ""),
            "admitted": assignment.get("admitted_at", ""),
            "days": assignment.get("days", ""),
            "note": assignment.get("note", ""),
            "disease": assignment.get("disease", ""),
        }
    return None


def _normalized_bed_room_name(name):
    name = re.sub(r"^\s*demo\s+\d+\s*-\s*", "", str(name), flags=re.IGNORECASE)
    return re.sub(r"[^a-z0-9]+", " ", name.lower()).strip()


def _bed_facility_category_name(room_name):
    normalized = _normalized_bed_room_name(room_name)
    for category_name, definition in BED_FACILITY_CATEGORIES.items():
        if normalized in definition["aliases"]:
            return category_name
    return None


def _bed_facility_category_catalog(rooms):
    catalog = {}
    for category_name, definition in BED_FACILITY_CATEGORIES.items():
        candidates = [
            room for room in rooms
            if _bed_facility_category_name(room.name) == category_name
        ]
        if not candidates:
            continue
        aliases = {
            alias: position
            for position, alias in enumerate(definition["room_names"])
        }
        representative = min(
            candidates,
            key=lambda room: (
                0 if room.name.strip().casefold() == category_name.casefold() else 1,
                aliases.get(_normalized_bed_room_name(room.name), len(aliases)),
                room.id,
            ),
        )
        catalog[category_name] = {
            "id": representative.id,
            "icon": definition["icon"],
            "wing": definition["wing"],
            "floor": definition["floor"],
            "types": list(definition["types"]),
            "tariff": definition["tariff"],
        }
    return catalog


def _hospital_bed_facilities_csv_response(beds):
    output = io.StringIO(newline="")
    writer = csv.writer(output)
    writer.writerow([
        "Bed ID", "Category", "Bed Type", "Location", "Room",
        "Price/Day", "Status", "Last Updated",
    ])
    for bed in beds:
        if bed["archived"]:
            continue
        location = []
        if bed["wing"]:
            location.append(bed["wing"])
        if bed["floor"] is not None:
            location.append("Floor {}".format(bed["floor"]))
        writer.writerow([
            bed["id"],
            bed["category"],
            bed["type"],
            " · ".join(location) or "Location not specified",
            bed["room"],
            bed["tariff"],
            bed["status"],
            bed["updated"],
        ])

    response = HttpResponse(
        "\ufeff" + output.getvalue(),
        content_type="text/csv; charset=utf-8",
    )
    response["Content-Disposition"] = 'attachment; filename="beds-facilities.csv"'
    return response


def _build_hospital_bed_data(hospital, request, collection):
    from history.views import get_hospital_bed_inventory

    state_document = collection.find_one({"_id": hospital.id}) or {}
    state_beds = state_document.get("beds", {})
    if not isinstance(state_beds, dict):
        raise BedFacilitiesError("Bed-facility state is invalid.", status=500)

    rate_cards = list(
        HospitalRoomRateCard.objects.filter(hospital=hospital)
        .select_related("bed_room")
        .order_by("bed_room__name", "bed_no", "id")
    )
    inventory, _, warning = get_hospital_bed_inventory(
        hospital,
        request.session.get("hospital_bed_assignments", {}),
    )
    inventory_by_id = {bed.id: bed for bed in inventory}

    bed_rooms = list(HospitalBedRoom.objects.order_by("name", "id"))
    category_meta = _bed_facility_category_catalog(bed_rooms)
    missing_categories = [
        name for name in BED_FACILITY_CATEGORIES if name not in category_meta
    ]
    if missing_categories:
        raise BedFacilitiesError(
            "Bed categories are not configured: {}.".format(", ".join(missing_categories)),
            status=503,
        )

    beds = []
    category_map = {
        name: {
            "id": meta["id"],
            "room_ids": {meta["id"]},
            "name": name,
            "total": 0,
            "occupied": 0,
            "available": 0,
            "cleaning": 0,
            "maintenance": 0,
            "percent": 0,
            "tariff": meta["tariff"],
            "wing": meta["wing"],
            "floor": meta["floor"],
            "types": meta["types"],
            "meta": meta,
        }
        for name, meta in category_meta.items()
    }
    wing_names = {meta["wing"] for meta in category_meta.values()}
    patient_map = {}
    for rate_card in rate_cards:
        room_name = rate_card.bed_room.name
        room_id = rate_card.bed_room_id
        category_name = _bed_facility_category_name(room_name)
        if category_name not in category_map:
            raise BedFacilitiesError(
                "Bed category '{}' is not mapped to General Ward, Private Rooms, or ICU.".format(
                    room_name
                ),
                status=409,
            )
        saved = state_beds.get(str(rate_card.id), {})
        if not isinstance(saved, dict):
            raise BedFacilitiesError(
                "Bed-facility state contains an invalid bed record.",
                status=500,
            )

        inventory_bed = inventory_by_id.get(rate_card.id)
        is_occupied = bool(inventory_bed and inventory_bed.is_occupied)
        status = "Occupied" if is_occupied else saved.get("status", "Available")
        if status not in BED_OPERATIONAL_STATUSES:
            status = "Available"
        assignment = getattr(inventory_bed, "assignment", None)
        patient = _patient_from_bed_state(saved, assignment)
        if is_occupied and patient is None and assignment:
            patient = _patient_from_bed_state({}, assignment)

        bed_label = str(saved.get("bed_id") or "BED-" + str(rate_card.id))
        floor = saved.get("floor")
        try:
            floor = int(floor) if floor not in (None, "") else None
        except (TypeError, ValueError):
            floor = None
        wing = str(saved.get("wing") or "")
        if wing:
            wing_names.add(wing)

        timeline = saved.get("timeline", [])
        if not isinstance(timeline, list):
            timeline = []
        configured_types = category_meta[category_name]["types"]
        saved_type = str(saved.get("type") or "")
        bed_type = next(
            (item for item in configured_types if item.casefold() == saved_type.casefold()),
            configured_types[0],
        )
        bed = {
            "id": bed_label,
            "rate_id": rate_card.id,
            "room_id": room_id,
            "category": category_name,
            "bed_no": rate_card.bed_no,
            "type": bed_type,
            "wing": wing,
            "floor": floor,
            "room": str(saved.get("room") or rate_card.bed_no),
            "tariff": float(rate_card.price),
            "days": rate_card.days,
            "ac": rate_card.ac,
            "tax": float(saved.get("tax") or 0),
            "extra": float(saved.get("extra") or 0),
            "note": str(saved.get("note") or ""),
            "status": status,
            "updated": _bed_display_time(_latest_bed_timestamp(saved.get("updated_at"), rate_card.updated_at)),
            "updated_at": _bed_timestamp(_latest_bed_timestamp(saved.get("updated_at"), rate_card.updated_at)),
            "patient": patient,
            "protected": bool(is_occupied and not assignment),
            "archived": not rate_card.is_active,
            "maintNote": str(saved.get("maint_note") or ""),
            "timeline": timeline,
        }
        beds.append(bed)

        category = category_map[category_name]
        category["room_ids"].add(room_id)
        if rate_card.is_active:
            category["total"] += 1
            category[status.lower()] += 1

        if patient and patient.get("name"):
            patient_map[str(patient.get("id") or patient["name"])] = {
                "name": patient["name"],
                "id": str(patient.get("id") or ""),
                "age": patient.get("age", ""),
            }

    categories = list(category_map.values())
    for category in categories:
        category["percent"] = (
            round(category["occupied"] * 100 / category["total"])
            if category["total"] else 0
        )
        category["room_ids"] = sorted(category["room_ids"])

    appointment_patient_ids = HospitalAppointments.objects.filter(
        accepted_hospital=hospital,
        status=HospitalAppointmentStatus.ACCEPTED,
    ).values_list("user_id", flat=True).distinct()
    for profile in UserProfile.objects.filter(
        user_id__in=appointment_patient_ids
    ).only("user_id", "first_name", "last_name", "age"):
        full_name = " ".join(
            part for part in (profile.first_name, profile.last_name or "") if part
        ).strip()
        if full_name:
            patient_map.setdefault(str(profile.user_id), {
                "name": full_name,
                "id": "PAT-{}".format(profile.user_id),
                "age": profile.age if profile.age is not None else "",
            })

    activities = state_document.get("activities", [])
    if not isinstance(activities, list):
        raise BedFacilitiesError("Bed-facility activity data is invalid.", status=500)
    if any(not isinstance(activity, dict) for activity in activities):
        raise BedFacilitiesError("Bed-facility activity data is invalid.", status=500)
    activities = sorted(
        activities,
        key=lambda activity: str(activity.get("created_at", "")),
        reverse=True,
    )[:BED_ACTIVITY_LIMIT]
    normalized_activities = []
    for activity in activities:
        activity = dict(activity)
        category_name = _bed_facility_category_name(activity.get("unit", ""))
        detail_category = _bed_facility_category_name(activity.get("sub", ""))
        if category_name:
            activity["unit"] = category_name
        if detail_category:
            activity["sub"] = detail_category
        normalized_activities.append(activity)
    return {
        "success": True,
        "beds": beds,
        "categories": categories,
        "category_meta": category_meta,
        "wings": ["Not specified"] + sorted(wing_names),
        "floors": sorted({
            bed["floor"] for bed in beds if bed["floor"] is not None
        }),
        "patients": sorted(patient_map.values(), key=lambda patient: patient["name"].lower()),
        "activities": normalized_activities,
        "warning": warning,
    }


def _bed_input_text(data, key, required=False, maximum=150):
    value = data.get(key, "")
    if value is None:
        value = ""
    value = str(value).strip()
    if required and not value:
        raise BedFacilitiesError("{} is required.".format(key.replace("_", " ").capitalize()))
    if len(value) > maximum:
        raise BedFacilitiesError("{} is too long.".format(key.replace("_", " ").capitalize()))
    return value


def _bed_input_decimal(data, key, default="0", minimum=Decimal("0"), maximum=None):
    try:
        value = Decimal(str(data.get(key, default)))
    except (InvalidOperation, TypeError, ValueError):
        raise BedFacilitiesError("{} must be a valid number.".format(key.replace("_", " ").capitalize()))
    if not value.is_finite() or value < minimum or (maximum is not None and value > maximum):
        raise BedFacilitiesError("{} is outside the allowed range.".format(key.replace("_", " ").capitalize()))
    return value


def _bed_input_floor(data):
    value = data.get("floor")
    if value in (None, "", "Not specified"):
        return None
    try:
        floor = int(value)
    except (TypeError, ValueError):
        raise BedFacilitiesError("Floor must be a whole number.")
    if floor < 0 or floor > 100:
        raise BedFacilitiesError("Floor must be between 0 and 100.")
    return floor


def _bed_input_days(data, default=1):
    value = data.get("days", default)
    if value in (None, ""):
        value = default
    try:
        days = int(value)
    except (TypeError, ValueError):
        raise BedFacilitiesError("Days must be a positive whole number.")
    if days < 1:
        raise BedFacilitiesError("Days must be a positive whole number.")
    return days


def _bed_input_number(data):
    field = "bed_no" if "bed_no" in data else "room"
    value = _bed_input_text(data, field, maximum=50)
    if not value:
        return None
    if not re.fullmatch(r"\d+", value):
        raise BedFacilitiesError("Bed No must be a positive whole number.")
    number = int(value)
    if number < 1:
        raise BedFacilitiesError("Bed No must be a positive whole number.")
    return number


def _bed_record_from_rate_card(rate_card, saved=None):
    saved = saved or {}
    timeline = saved.get("timeline", [])
    if not isinstance(timeline, list):
        raise BedFacilitiesError("Bed-facility timeline is invalid.", status=500)
    return {
        "bed_id": str(saved.get("bed_id") or "BED-" + str(rate_card.id)),
        "bed_no": rate_card.bed_no,
        "bed_room_id": rate_card.bed_room_id,
        "status": saved.get("status", "Available"),
        "wing": str(saved.get("wing") or ""),
        "floor": saved.get("floor"),
        "room": str(saved.get("room") or rate_card.bed_no),
        "type": str(saved.get("type") or rate_card.bed_room.name),
        "tax": saved.get("tax", 0),
        "extra": saved.get("extra", 0),
        "note": str(saved.get("note") or ""),
        "maint_note": str(saved.get("maint_note") or ""),
        "patient": saved.get("patient"),
        "timeline": timeline,
        "updated_at": _bed_timestamp(_latest_bed_timestamp(saved.get("updated_at"), rate_card.updated_at)),
    }


def _new_timeline_entry(status, detail, timestamp):
    color = {
        "Available": "green",
        "Occupied": "blue",
        "Cleaning": "orange",
        "Maintenance": "red",
    }.get(status, "blue")
    return {"c": color, "t": detail, "s": _bed_display_time(timestamp)}


def _next_bed_number(hospital, bed_label, room):
    for source in (room, bed_label):
        match = re.search(r"(\d+)$", str(source or ""))
        if match:
            return int(match.group(1))
    current_max = HospitalRoomRateCard.objects.filter(
        hospital=hospital
    ).aggregate(max_bed_no=Max("bed_no"))["max_bed_no"]
    return (current_max or 0) + 1


def _handle_hospital_bed_action(request, hospital, collection, data):
    action = _bed_input_text(data, "action", required=True, maximum=30)
    state_document = collection.find_one({"_id": hospital.id}) or {}
    state_beds = state_document.get("beds", {})
    if not isinstance(state_beds, dict):
        raise BedFacilitiesError("Bed-facility state is invalid.", status=500)

    if action == "create":
        bed_label = _bed_input_text(data, "bed_id", required=True, maximum=60).upper()
        if not re.fullmatch(r"[A-Z0-9][A-Z0-9_-]{0,59}", bed_label):
            raise BedFacilitiesError("Bed ID may contain only letters, numbers, hyphens, and underscores.")
        try:
            category_id = int(data.get("category_id"))
        except (TypeError, ValueError):
            raise BedFacilitiesError("Choose a bed category.")
        bed_room = HospitalBedRoom.objects.filter(id=category_id).first()
        if not bed_room:
            raise BedFacilitiesError("The selected bed category was not found.", status=404)
        price = _bed_input_decimal(
            data, "tariff", minimum=Decimal("0.01"), maximum=Decimal("99999999.99")
        )
        days = _bed_input_days(data)
        tax = _bed_input_decimal(data, "tax", maximum=Decimal("100"))
        extra = _bed_input_decimal(data, "extra", maximum=Decimal("100"))
        wing = _bed_input_text(data, "wing", maximum=100)
        if wing == "Not specified":
            wing = ""
        floor = _bed_input_floor(data)
        room = _bed_input_text(data, "room", maximum=50)
        requested_bed_no = _bed_input_number(data)
        if requested_bed_no is not None and HospitalRoomRateCard.objects.filter(
            hospital=hospital,
            bed_no=requested_bed_no,
        ).exists():
            raise BedFacilitiesError("That bed number is already in use.")
        bed_type = _bed_input_text(data, "type", required=True, maximum=100)
        category_name = _bed_facility_category_name(bed_room.name)
        if category_name is None or bed_type not in BED_FACILITY_CATEGORIES[category_name]["types"]:
            raise BedFacilitiesError("Choose a valid bed type for the selected category.")
        note = _bed_input_text(data, "note", maximum=120)
        status = _bed_input_text(data, "status", required=True, maximum=20)
        if status not in BED_EDITABLE_STATUSES:
            raise BedFacilitiesError("Choose a valid initial bed status.")

        existing_data = _build_hospital_bed_data(hospital, request, collection)
        if any(bed["id"].lower() == bed_label.lower() for bed in existing_data["beds"]):
            raise BedFacilitiesError("A bed with this ID already exists.", status=409)

        # Allocate an unused hospital-wide number when none was entered.
        bed_no = requested_bed_no or _next_bed_number(hospital, "", "")
        timestamp = timezone.now()
        record = {
            "bed_id": bed_label,
            "bed_no": bed_no,
            "bed_room_id": bed_room.id,
            "status": status,
            "wing": wing,
            "floor": floor,
            "room": room or str(bed_no),
            "type": bed_type,
            "tax": float(tax),
            "extra": float(extra),
            "note": note,
            "maint_note": "",
            "patient": None,
            "timeline": [_new_timeline_entry(status, "Bed created", timestamp)],
            "updated_at": timestamp.isoformat(),
        }
        activity = _bed_activity(
            bed_label,
            "New bed added to inventory",
            bed_room.name,
            bed_room.name,
            status,
        )
        with transaction.atomic():
            rate_card = HospitalRoomRateCard.objects.create(
                hospital=hospital,
                bed_room=bed_room,
                ac=False,
                days=days,
                price=price,
                bed_no=bed_no,
                is_active=True,
            )
            try:
                _persist_bed_updates(collection, hospital.id, {rate_card.id: record}, [activity])
            except PyMongoError:
                logger.exception("Unable to persist bed state for hospital %s", hospital.id)
                raise
        return {"success": True, "message": "Bed added."}

    if action == "snapshot":
        requested = data.get("categories")
        if not isinstance(requested, list):
            raise BedFacilitiesError("Bed-status counts are required.")
        current_data = _build_hospital_bed_data(hospital, request, collection)
        current_categories = {int(item["id"]): item for item in current_data["categories"]}
        beds_by_room = {}
        for bed in current_data["beds"]:
            if bed["archived"]:
                continue
            beds_by_room.setdefault(int(bed["room_id"]), []).append(bed)
        updates = {}
        activities = []
        seen_room_ids = set()
        timestamp = timezone.now()
        for item in requested:
            if not isinstance(item, dict):
                raise BedFacilitiesError("Invalid bed-status category.")
            try:
                room_id = int(item.get("room_id"))
            except (TypeError, ValueError):
                raise BedFacilitiesError("Invalid bed-status category.")
            category = current_categories.get(room_id)
            if not category or room_id in seen_room_ids:
                raise BedFacilitiesError("A bed category is invalid or duplicated.")
            seen_room_ids.add(room_id)
            counts = {}
            for name in ("available", "cleaning", "maintenance"):
                try:
                    value = int(item.get(name))
                except (TypeError, ValueError):
                    raise BedFacilitiesError("Bed-status counts must be whole numbers.")
                if value < 0:
                    raise BedFacilitiesError("Bed-status counts cannot be negative.")
                counts[name] = value
            non_occupied = category["total"] - category["occupied"]
            if sum(counts.values()) != non_occupied:
                raise BedFacilitiesError(
                    "{}: Available, Cleaning, and Maintenance must total {}.".format(
                        category["name"], non_occupied
                    )
                )
            if all(counts[name] == category[name] for name in counts):
                continue
            room_ids = set(category.get("room_ids", [room_id]))
            adjustable = [
                bed
                for bed in sorted(
                    (
                        bed
                        for category_room_id in room_ids
                        for bed in beds_by_room.get(int(category_room_id), [])
                    ),
                    key=lambda row: row["rate_id"],
                )
                if bed["status"] != "Occupied" and not bed["protected"]
            ]
            if len(adjustable) != non_occupied:
                raise BedFacilitiesError(
                    "{} has beds reserved by an active appointment and cannot be changed in a snapshot.".format(
                        category["name"]
                    ),
                    status=409,
                )
            position = 0
            changed = False
            for status, key in (
                ("Available", "available"),
                ("Cleaning", "cleaning"),
                ("Maintenance", "maintenance"),
            ):
                for bed in adjustable[position:position + counts[key]]:
                    saved = state_beds.get(str(bed["rate_id"]), {})
                    rate_card = HospitalRoomRateCard.objects.get(
                        id=bed["rate_id"], hospital=hospital
                    )
                    record = _bed_record_from_rate_card(rate_card, saved)
                    if record["status"] != status:
                        changed = True
                        record["status"] = status
                        record["updated_at"] = timestamp.isoformat()
                        record["timeline"] = list(record["timeline"] or [])
                        record["timeline"].append(
                            _new_timeline_entry(status, "Bed status updated", timestamp)
                        )
                        updates[rate_card.id] = record
                position += counts[key]
            if changed:
                activities.append(_bed_activity(
                    category["name"],
                    "Bed counts updated",
                    category["name"],
                    category["name"],
                    "Available",
                    icon="sync",
                ))
        if seen_room_ids != set(current_categories):
            raise BedFacilitiesError("All active bed categories must be included in the update.")
        if updates:
            _persist_bed_updates(collection, hospital.id, updates, activities)
        return {
            "success": True,
            "message": "Bed status updated." if updates else "No changes to save.",
        }

    try:
        rate_id = int(data.get("rate_id"))
    except (TypeError, ValueError):
        raise BedFacilitiesError("Bed identifier is invalid.")
    rate_card = HospitalRoomRateCard.objects.filter(
        id=rate_id,
        hospital=hospital,
    ).select_related("bed_room").first()
    if not rate_card:
        raise BedFacilitiesError("Bed not found.", status=404)
    saved = state_beds.get(str(rate_id), {})
    current_record = _bed_record_from_rate_card(rate_card, saved)
    current_data = _build_hospital_bed_data(hospital, request, collection)
    current_bed = next(
        (bed for bed in current_data["beds"] if bed["rate_id"] == rate_id),
        None,
    )
    if not current_bed:
        raise BedFacilitiesError("Bed not found.", status=404)
    now = timezone.now()

    if action == "update":
        if not rate_card.is_active:
            raise BedFacilitiesError("Deleted beds cannot be edited.", status=409)
        try:
            category_id = int(data.get("category_id"))
        except (TypeError, ValueError):
            raise BedFacilitiesError("Choose a bed category.")
        bed_room = HospitalBedRoom.objects.filter(id=category_id).first()
        if not bed_room:
            raise BedFacilitiesError("The selected bed category was not found.", status=404)
        price = _bed_input_decimal(
            data, "tariff", minimum=Decimal("0.01"), maximum=Decimal("99999999.99")
        )
        days = _bed_input_days(data, default=rate_card.days)
        tax = _bed_input_decimal(data, "tax", maximum=Decimal("100"))
        extra = _bed_input_decimal(data, "extra", maximum=Decimal("100"))
        wing = _bed_input_text(data, "wing", maximum=100)
        floor = _bed_input_floor(data)
        bed_no_submitted = "bed_no" in data
        room = current_record["room"] if bed_no_submitted else _bed_input_text(data, "room", maximum=50)
        requested_bed_no = _bed_input_number(data)
        if current_bed["status"] == "Occupied" and (
            bed_room.id != rate_card.bed_room_id
            or (
                requested_bed_no is not None
                and requested_bed_no != rate_card.bed_no
            )
            or (not bed_no_submitted and room != current_record["room"])
        ):
            raise BedFacilitiesError("The location of an occupied bed cannot be changed.", status=409)
        bed_type = _bed_input_text(data, "type", required=True, maximum=100)
        category_name = _bed_facility_category_name(bed_room.name)
        if category_name is None or bed_type not in BED_FACILITY_CATEGORIES[category_name]["types"]:
            raise BedFacilitiesError("Choose a valid bed type for the selected category.")
        note = _bed_input_text(data, "note", maximum=120)
        if wing == "Not specified":
            wing = ""
        record = _bed_record_from_rate_card(rate_card, saved)
        new_bed_no = rate_card.bed_no
        if bed_no_submitted:
            if requested_bed_no is not None:
                new_bed_no = requested_bed_no
        elif room != current_record["room"] or bed_room.id != rate_card.bed_room_id:
            new_bed_no = _next_bed_number(hospital, current_bed["id"], room)
        if new_bed_no != rate_card.bed_no and HospitalRoomRateCard.objects.filter(
            hospital=hospital,
            bed_no=new_bed_no,
        ).exclude(id=rate_card.id).exists():
            raise BedFacilitiesError("That bed number is already in use.")
        record.update({
            "bed_room_id": bed_room.id,
            "bed_no": new_bed_no,
            "wing": wing,
            "floor": floor,
            "room": room if bed_no_submitted else room or str(new_bed_no),
            "type": bed_type,
            "tax": float(tax),
            "extra": float(extra),
            "note": note,
            "updated_at": now.isoformat(),
        })
        record["timeline"] = list(record["timeline"] or [])
        record["timeline"].append(_new_timeline_entry(current_bed["status"], "Bed details updated", now))
        activity = _bed_activity(
            current_bed["id"],
            "Bed details updated",
            bed_room.name,
            bed_room.name,
            current_bed["status"],
        )
        with transaction.atomic():
            rate_card.bed_room = bed_room
            rate_card.days = days
            rate_card.price = price
            rate_card.bed_no = new_bed_no
            rate_card.save(update_fields=["bed_room", "days", "price", "bed_no", "updated_at"])
            try:
                _persist_bed_updates(collection, hospital.id, {rate_card.id: record}, [activity])
            except PyMongoError:
                logger.exception("Unable to persist bed state for hospital %s", hospital.id)
                raise
        return {"success": True, "message": "Bed updated."}

    if action == "assign":
        if not rate_card.is_active:
            raise BedFacilitiesError("Deleted beds cannot be assigned.", status=409)
        if current_bed["status"] == "Occupied":
            raise BedFacilitiesError("This bed is already occupied.", status=409)
        patient_name = _bed_input_text(data, "patient_name", required=True, maximum=150)
        patient_id = _bed_input_text(data, "patient_id", required=True, maximum=80)
        admitted_at = _bed_input_text(data, "admitted_at", required=True, maximum=40)
        try:
            admitted = datetime.fromisoformat(admitted_at)
        except ValueError:
            raise BedFacilitiesError("Choose a valid admission date and time.")
        if timezone.is_naive(admitted):
            admitted = timezone.make_aware(admitted, timezone.get_current_timezone())
        try:
            days = int(data.get("days"))
            age = int(data.get("age")) if data.get("age") not in (None, "") else None
        except (TypeError, ValueError):
            raise BedFacilitiesError("Age and length of stay must be whole numbers.")
        if days < 1 or (age is not None and age < 0):
            raise BedFacilitiesError("Age and length of stay are invalid.")
        patient = {
            "name": patient_name,
            "id": patient_id,
            "age": age if age is not None else "",
            "type": _bed_input_text(data, "admission_type", maximum=60),
            "billing": _bed_input_text(data, "billing_mode", maximum=60),
            "admitted": _bed_display_time(admitted),
            "days": days,
            "note": _bed_input_text(data, "note", maximum=120),
        }
        record = _bed_record_from_rate_card(rate_card, saved)
        record.update({
            "status": "Occupied",
            "patient": patient,
            "updated_at": now.isoformat(),
        })
        record["timeline"] = list(record["timeline"] or [])
        record["timeline"].append(_new_timeline_entry("Occupied", "Patient admitted · " + patient["admitted"], now))
        activity = _bed_activity(
            current_bed["id"],
            "Bed marked as occupied",
            patient_name + " admitted",
            rate_card.bed_room.name,
            "Occupied",
            icon="bed",
        )
        _persist_bed_updates(collection, hospital.id, {rate_id: record}, [activity])
        return {"success": True, "message": "Bed assigned to {}.".format(patient_name)}

    if action == "discharge":
        if current_bed["status"] != "Occupied" or current_bed["protected"]:
            raise BedFacilitiesError(
                "This bed is not a manually assigned admission and cannot be discharged here.",
                status=409,
            )
        if data.get("confirmed") is not True:
            raise BedFacilitiesError("Confirm the discharge before continuing.")
        discharged_at = _bed_input_text(data, "discharged_at", required=True, maximum=40)
        try:
            discharged_time = datetime.fromisoformat(discharged_at)
        except ValueError:
            raise BedFacilitiesError("Choose a valid discharge date and time.")
        if timezone.is_naive(discharged_time):
            discharged_time = timezone.make_aware(
                discharged_time, timezone.get_current_timezone()
            )
        discharge_note = _bed_input_text(data, "note", maximum=120)
        record = _bed_record_from_rate_card(rate_card, saved)
        record.update({
            "status": "Cleaning",
            "patient": None,
            "updated_at": now.isoformat(),
        })
        record["timeline"] = list(record["timeline"] or [])
        record["timeline"].append(_new_timeline_entry(
            "Cleaning",
            "Patient discharged, cleaning initiated · " + _bed_display_time(discharged_time),
            now,
        ))
        if discharge_note:
            record["timeline"].append(_new_timeline_entry(
                "Cleaning", "Discharge note: " + discharge_note, now
            ))
        activity = _bed_activity(
            current_bed["id"],
            "Patient discharged, cleaning initiated",
            discharge_note or "Bed cleaning started after discharge",
            rate_card.bed_room.name,
            "Cleaning",
            icon="cleaning_services",
            color="text-yellow-500",
        )
        _persist_bed_updates(collection, hospital.id, {rate_id: record}, [activity])
        return {"success": True, "message": "Patient discharged; bed moved to cleaning."}

    if action == "status":
        status = _bed_input_text(data, "status", required=True, maximum=20)
        if status not in BED_EDITABLE_STATUSES:
            raise BedFacilitiesError("Choose a valid operational status.")
        if not rate_card.is_active or current_bed["protected"]:
            raise BedFacilitiesError("This bed cannot be changed.", status=409)
        if current_bed["status"] == "Occupied":
            raise BedFacilitiesError("Discharge the patient before changing bed status.", status=409)
        if current_bed["status"] == "Cleaning" and status == "Available" and data.get("available_confirmed") is not True:
            raise BedFacilitiesError("Confirm that cleaning has been completed.")
        if current_bed["status"] == "Maintenance" and status == "Available" and data.get("maintenance_complete_confirmed") is not True:
            raise BedFacilitiesError("Confirm that maintenance has been completed.")
        maintenance_note = _bed_input_text(data, "maintenance_note", maximum=120)
        record = _bed_record_from_rate_card(rate_card, saved)
        record.update({
            "status": status,
            "maint_note": maintenance_note if status == "Maintenance" else "",
            "updated_at": now.isoformat(),
        })
        record["timeline"] = list(record["timeline"] or [])
        detail = {
            "Available": "Marked available",
            "Cleaning": "Marked for cleaning",
            "Maintenance": "Marked for maintenance",
        }[status]
        record["timeline"].append(_new_timeline_entry(status, detail, now))
        activity = _bed_activity(
            current_bed["id"],
            detail,
            maintenance_note if status == "Maintenance" else rate_card.bed_room.name,
            rate_card.bed_room.name,
            status,
            icon="build" if status == "Maintenance" else ("cleaning_services" if status == "Cleaning" else "bed"),
            color="text-red-500" if status == "Maintenance" else ("text-yellow-500" if status == "Cleaning" else "text-shazam-blue"),
        )
        _persist_bed_updates(collection, hospital.id, {rate_id: record}, [activity])
        return {"success": True, "message": "Bed status updated."}

    if action == "delete":
        if not rate_card.is_active:
            raise BedFacilitiesError("This bed is already deleted.", status=409)
        if current_bed["status"] == "Occupied" or current_bed["protected"]:
            raise BedFacilitiesError("Discharge or complete the active appointment before deleting this bed.", status=409)
        record = _bed_record_from_rate_card(rate_card, saved)
        record.update({"archived": True, "updated_at": now.isoformat()})
        record["timeline"] = list(record["timeline"] or [])
        record["timeline"].append(_new_timeline_entry(current_bed["status"], "Bed removed from inventory", now))
        activity = _bed_activity(
            current_bed["id"],
            "Bed removed from inventory",
            rate_card.bed_room.name,
            rate_card.bed_room.name,
            current_bed["status"],
            icon="delete",
            color="text-red-500",
        )
        with transaction.atomic():
            rate_card.is_active = False
            rate_card.save(update_fields=["is_active", "updated_at"])
            try:
                _persist_bed_updates(collection, hospital.id, {rate_id: record}, [activity])
            except PyMongoError:
                logger.exception("Unable to persist bed state for hospital %s", hospital.id)
                raise
        return {"success": True, "message": "Bed removed from inventory."}

    raise BedFacilitiesError("Unsupported bed-facility action.")


def _build_hospital_bed_data_without_state(hospital, request):
    from history.views import get_hospital_bed_inventory

    bed_rooms = list(HospitalBedRoom.objects.order_by("name", "id"))
    category_meta = _bed_facility_category_catalog(bed_rooms)
    inventory, _, warning = get_hospital_bed_inventory(
        hospital,
        request.session.get("hospital_bed_assignments", {}),
    )
    inventory_by_id = {bed.id: bed for bed in inventory}
    beds = []
    for rate_card in HospitalRoomRateCard.objects.filter(
        hospital=hospital,
        is_active=True,
    ).select_related("bed_room").order_by("bed_room__name", "bed_no", "id"):
        category_name = _bed_facility_category_name(rate_card.bed_room.name)
        if not category_name:
            continue
        category = category_meta.get(category_name)
        if not category:
            continue
        inventory_bed = inventory_by_id.get(rate_card.id)
        status = getattr(inventory_bed, "operational_status", "Available")
        assignment = getattr(inventory_bed, "assignment", None)
        patient = _patient_from_bed_state({}, assignment)
        beds.append({
            "id": "BED-" + str(rate_card.id),
            "rate_id": rate_card.id,
            "room_id": rate_card.bed_room_id,
            "category": category_name,
            "bed_no": rate_card.bed_no,
            "type": category["types"][0],
            "wing": category["wing"],
            "floor": category["floor"],
            "room": str(rate_card.bed_no),
            "tariff": float(rate_card.price),
            "days": rate_card.days,
            "ac": rate_card.ac,
            "tax": 0,
            "extra": 0,
            "note": "",
            "status": status if status in BED_OPERATIONAL_STATUSES else "Available",
            "updated": _bed_display_time(rate_card.updated_at),
            "updated_at": _bed_timestamp(rate_card.updated_at),
            "patient": patient,
            "protected": status == "Occupied",
            "archived": False,
            "maintNote": "",
            "timeline": [],
        })

    categories = []
    for name, item in category_meta.items():
        category_beds = [bed for bed in beds if bed["category"] == name]
        counts = {
            status.lower(): sum(bed["status"] == status for bed in category_beds)
            for status in BED_OPERATIONAL_STATUSES
        }
        categories.append({
            "id": item["id"],
            "name": name,
            "room_ids": [item["id"]],
            "total": len(category_beds),
            "occupied": counts["occupied"],
            "available": counts["available"],
            "cleaning": counts["cleaning"],
            "maintenance": counts["maintenance"],
            "percent": round(counts["occupied"] * 100 / len(category_beds)) if category_beds else 0,
            "tariff": item["tariff"],
            "wing": item["wing"],
            "floor": item["floor"],
            "types": item["types"],
            "meta": item,
        })
    return {
        "success": True,
        "beds": beds,
        "categories": categories,
        "category_meta": category_meta,
        "wings": ["Not specified"] + sorted({item["wing"] for item in category_meta.values()}),
        "floors": sorted({item["floor"] for item in category_meta.values()}),
        "patients": [],
        "activities": [],
        "warning": warning or "Bed status details are using the available inventory records.",
    }


@dashboard_login_required
def hospital_bed_facilities_api(request):
    user = request.user_obj
    if user.user_type != "hospital":
        return JsonResponse({"success": False, "error": "Unauthorized."}, status=403)
    hospital = HospitalProfile.objects.filter(user=user).first()
    if not hospital:
        return JsonResponse({"success": False, "error": "Hospital profile not found."}, status=404)

    try:
        if request.method == "GET":
            try:
                collection = _bed_facility_collection()
                bed_data = _build_hospital_bed_data(hospital, request, collection)
            except (BedFacilitiesError, PyMongoError) as storage_error:
                logger.warning(
                    "Using SQL bed inventory fallback for hospital %s: %s",
                    hospital.id,
                    storage_error,
                )
                bed_data = _build_hospital_bed_data_without_state(hospital, request)
            if request.GET.get("export") == "csv":
                return _hospital_bed_facilities_csv_response(bed_data["beds"])
            return JsonResponse(bed_data)

        collection = _bed_facility_collection()
        if request.method != "POST":
            return JsonResponse({"success": False, "error": "Method not allowed."}, status=405)
        try:
            data = json.loads(request.body)
        except (json.JSONDecodeError, UnicodeDecodeError):
            return JsonResponse({"success": False, "error": "Invalid JSON request."}, status=400)
        if not isinstance(data, dict):
            return JsonResponse({"success": False, "error": "Invalid request body."}, status=400)
        result = _handle_hospital_bed_action(request, hospital, collection, data)
        action = str(data.get("action") or "").strip().lower()
        if result.get("success"):
            if action in {"assign", "occupy", "allocate", "admit"}:
                create_notification(
                    user,
                    "Admission update",
                    "A patient admission or bed allocation was updated.",
                    "admission",
                    hospital.pk,
                    preference_field="admission_updates",
                )
                create_notification(
                    user,
                    "Bed availability changed",
                    "A bed status changed due to a patient admission.",
                    "bed_availability",
                    hospital.pk,
                    preference_field="bed_availability_alerts",
                )
            elif action in {"release", "unassign", "clean"}:
                create_notification(
                    user,
                    "Bed availability changed",
                    "A bed status changed and may now be available or cleaning.",
                    "bed_availability",
                    hospital.pk,
                    preference_field="bed_availability_alerts",
                )
            elif action == "discharge":
                create_notification(
                    user,
                    "Admission update",
                    "A patient discharge was completed.",
                    "admission",
                    hospital.pk,
                    preference_field="admission_updates",
                )
        return JsonResponse(result)
    except BedFacilitiesError as error:
        return JsonResponse(
            {"success": False, "error": error.message},
            status=error.status,
        )
    except PyMongoError:
        logger.exception("Hospital bed-facility storage failed for hospital %s", hospital.id)
        if request.method == "GET":
            return JsonResponse(_build_hospital_bed_data_without_state(hospital, request))
        return JsonResponse(
            {"success": False, "error": "Bed-facility storage is temporarily unavailable."},
            status=503,
        )


# Hospital Services APIs
@dashboard_login_required
def get_hospital_services(request):
    hospital = request.user_obj.hospital_profile

    from .models import HospitalServiceRateCard, HospitalRoomRateCard

    services = [
        {
            "id": row.id,
            "category_id": row.category_id,
            "category": row.category.name,
            "service_id": row.description_id,
            "service": row.description.description,
            "price": str(row.price),
        }
        for row in HospitalServiceRateCard.objects.filter(
            hospital=hospital,
            is_active=True
        ).select_related("category", "description")
    ]

    rooms = [
        {
            "id": row.id,
            "bed_room_id": row.bed_room_id,
            "room": row.bed_room.name,
            "ac": row.ac,
            "days": row.days,
            "price": str(row.price),
        }
        for row in HospitalRoomRateCard.objects.filter(
            hospital=hospital,
            is_active=True
        ).select_related("bed_room")
    ]

    return JsonResponse({
        "success": True,
        "services": services,
        "rooms": rooms,
    })


# @dashboard_login_required
# @require_POST
# def save_hospital_services(request):
#     try:
#         data = json.loads(request.body)

    # except json.JSONDecodeError:
    #     return JsonResponse(
    #         {"success": False, "error": "Invalid JSON"},
    #         status=400
    #     )
@dashboard_login_required
@require_POST
def save_hospital_services(request):
    try:
        data = json.loads(request.body)
    except json.JSONDecodeError:
        return JsonResponse(
            {"success": False, "error": "Invalid JSON"},
            status=400
        )
    
    hospital = request.user_obj.hospital_profile
    services = data.get("services", [])
    rooms = data.get("rooms", [])
    
    from appointments.models import (
        LabAppointments,
        HospitalCategory,
        HospitalServiceDescription,
        HospitalBedRoom
    )
    from .models import HospitalServiceRateCard, HospitalRoomRateCard
    
    saved_services = []
    saved_rooms = []

    try:
        validated_services = []
        for s in services:
            if not isinstance(s, dict):
                return JsonResponse(
                    {"success": False, "error": "Invalid service item."},
                    status=400,
                )
            raw_price = s.get("price")
            price_str = "" if raw_price is None else str(raw_price).strip()
            if not price_str:
                return JsonResponse(
                    {"success": False, "error": "Service price is required and must be greater than ₹0."},
                    status=400,
                )
            try:
                parsed_price = Decimal(price_str)
            except (InvalidOperation, ValueError):
                return JsonResponse(
                    {"success": False, "error": "Enter a valid numeric service price."},
                    status=400,
                )
            if not parsed_price.is_finite() or parsed_price <= Decimal("0"):
                return JsonResponse(
                    {"success": False, "error": "Service price must be greater than ₹0."},
                    status=400,
                )
            validated_services.append((s, parsed_price))

        # Save services
        for s, parsed_price in validated_services:
            try:
                category = HospitalCategory.objects.get(id=s["category_id"])
                service = HospitalServiceDescription.objects.get(id=s["service_id"])
            except (HospitalCategory.DoesNotExist, HospitalServiceDescription.DoesNotExist):
                continue

            rate_id = s.get("rate_id")

            if rate_id:
                existing = HospitalServiceRateCard.objects.filter(
                    id=rate_id,
                    hospital=hospital,
                ).first()
            else:
                existing = HospitalServiceRateCard.objects.filter(
                    hospital=hospital,
                    category=category,
                    description=service,
                ).first()

            if existing:
                existing.category = category
                existing.description = service
                existing.price = parsed_price
                existing.is_active = True
                existing.save()
                obj = existing
            else:
                obj = HospitalServiceRateCard.objects.create(
                    hospital=hospital,
                    category=category,
                    description=service,
                    price=parsed_price,
                    is_active=True
                )

            saved_services.append({
                "id": obj.id,
                "category": category.name,
                "service": service.description,
                "price": str(obj.price),
            })

        # Save rooms
        for r in rooms:
            try:
                bed_room = HospitalBedRoom.objects.get(id=r["bed_room_id"])
            except HospitalBedRoom.DoesNotExist:
                continue

            rate_id = r.get("rate_id")
            if rate_id:
                existing = HospitalRoomRateCard.objects.filter(
                    id=rate_id,
                    hospital=hospital,
                    is_active=True
                ).first()
            else:
                # Each new room card represents a distinct bed. Reusing a rate
                # card by category would collapse multiple beds into one record.
                existing = None

            requested_bed_no = str(r.get("bed_no") or "").strip()
            bed_no = _next_bed_number(hospital, "", requested_bed_no)
            duplicate_numbers = HospitalRoomRateCard.objects.filter(
                hospital=hospital,
                bed_no=bed_no,
            )
            if existing:
                duplicate_numbers = duplicate_numbers.exclude(id=existing.id)
            if (
                (existing is None or existing.bed_no != bed_no)
                and duplicate_numbers.exists()
            ):
                return JsonResponse(
                    {"success": False, "error": "That bed number is already in use."},
                    status=409,
                )

            if existing:
                existing.bed_room = bed_room
                existing.days = r.get("days") or 1
                existing.ac = r.get("ac", False)
                existing.price = r.get("price") or 0
                if requested_bed_no:
                    existing.bed_no = bed_no
                existing.save()
                obj = existing
            else:
                obj = HospitalRoomRateCard.objects.create(
                    hospital=hospital,
                    bed_room=bed_room,
                    ac=r.get("ac", False),
                    days=r.get("days") or 1,
                    bed_no=bed_no,
                    price=r.get("price") or 0,
                    is_active=True
                )

            saved_rooms.append({
                "id": obj.id,
                "room": bed_room.name,
                "room_number": obj.bed_no,
                "ac": obj.ac,
                "days": obj.days,
                "price": str(obj.price)
            })
    except Exception as e:
        return JsonResponse(
            {"success": False, "error": f"Failed to save hospital services: {e}"},
            status=500
        )

    return JsonResponse({
        "success": True,
        "services": saved_services,
        "rooms": saved_rooms
    })


@dashboard_login_required
def get_hospital_category_services(request):
    category_id = request.GET.get("category_id")
    
    if not category_id:
        return JsonResponse({"error": "Category ID required"}, status=400)
    
    from appointments.models import (
        HospitalCategory,
        HospitalServiceDescription
    )
    
    try:
        category = HospitalCategory.objects.get(id=category_id)
    except HospitalCategory.DoesNotExist:
        return JsonResponse({"error": "Category not found"}, status=404)
    
    services = HospitalServiceDescription.objects.exclude(
        description__iregex=r"^\s*(review now|ui test|review now ui test)\s*$"
    ).values("id", "description")
    
    return JsonResponse({
        "success": True,
        "category": {
            "id": category.id,
            "name": category.name
        },
        "services": list(services)
    })


@dashboard_login_required
@require_POST
def delete_hospital_service(request, rate_id):
    hospital = request.user_obj.hospital_profile
    from .models import HospitalServiceRateCard

    rate_card = get_object_or_404(
        HospitalServiceRateCard,
        id=rate_id,
        hospital=hospital,
    )
    rate_card.delete()
    return JsonResponse({"success": True})


@dashboard_login_required
@require_POST
def change_hospital_service_status(request, rate_id):
    try:
        payload = json.loads(request.body or b"{}")
    except (json.JSONDecodeError, UnicodeDecodeError):
        return JsonResponse({"success": False, "error": "Invalid JSON."}, status=400)

    status = payload.get("status")
    if not isinstance(status, str) or status not in {"active", "inactive"}:
        return JsonResponse({"success": False, "error": "Choose Active or Inactive."}, status=400)

    rate_card = get_object_or_404(
        HospitalServiceRateCard,
        id=rate_id,
        hospital=request.user_obj.hospital_profile,
    )
    rate_card.is_active = status == "active"
    rate_card.save(update_fields=["is_active", "updated_at"])
    return JsonResponse({"success": True, "status": status})


@dashboard_login_required
@require_POST
def delete_hospital_room(request, rate_id):
    hospital = request.user_obj.hospital_profile
    from .models import HospitalRoomRateCard

    rate_card = get_object_or_404(
        HospitalRoomRateCard,
        id=rate_id,
        hospital=hospital,
        is_active=True,
    )
    rate_card.is_active = False
    rate_card.save(update_fields=["is_active", "updated_at"])
    return JsonResponse({"success": True})



def _normalized_lab_rate_label(value):
    value = str(value or "").strip().lower()
    value = value.replace("_", " ").replace("-", " ")
    value = re.sub(r"[^a-z0-9]+", " ", value)
    return " ".join(value.split())


def get_lab_rate_packages(lab):
    return list(
        LabRatePackage.objects.filter(lab=lab)
        .filter(Q(is_active=True) | Q(is_active__isnull=True))
        .select_related("category", "package")
        .only(
            "id",
            "lab_id",
            "category_id",
            "package_id",
            "price",
            "is_active",
            "category__name",
            "package__name",
        )
    )


def resolve_lab_bid_price(lab, appointment, rate_packages=None):
    if rate_packages is None:
        rate_packages = get_lab_rate_packages(lab)

    package_name = (
        appointment.test_package.packages if appointment.test_package else ""
    )
    package_label = _normalized_lab_rate_label(package_name)
    description_label = _normalized_lab_rate_label(
        appointment.test_description.description
        if appointment.test_description else ""
    )
    category_label = _normalized_lab_rate_label(
        appointment.test_type.name if appointment.test_type else ""
    )

    def package_matches(rate):
        rate_label = _normalized_lab_rate_label(
            rate.package.name if rate.package else ""
        )
        return (
            bool(rate_label and package_label and rate_label == package_label)
            or bool(rate_label and description_label and rate_label == description_label)
            or (
                rate_label and package_label
                and (package_label in rate_label or rate_label in package_label)
            )
            or (
                rate_label and description_label
                and (
                    description_label in rate_label
                    or rate_label in description_label
                )
            )
        )

    def category_matches(rate):
        return (
            bool(
                category_label
                and _normalized_lab_rate_label(
                    rate.category.name if rate.category else ""
                ) == category_label
            )
            or (
                appointment.test_type_id is not None
                and rate.category_id == appointment.test_type_id
            )
        )

    def has_valid_price(rate):
        return rate.price is not None and Decimal(rate.price) > 0

    package_rates = [rate for rate in rate_packages if package_matches(rate)]
    if package_rates:
        category_package_rates = [
            rate for rate in package_rates
            if category_matches(rate) and has_valid_price(rate)
        ]
        candidates = category_package_rates or [
            rate for rate in package_rates if has_valid_price(rate)
        ]
    else:
        legacy_id_rates = [
            rate for rate in rate_packages
            if (
                appointment.test_package_id is not None
                and rate.package_id == appointment.test_package_id
                and has_valid_price(rate)
            )
        ]
        category_rates = [
            rate for rate in rate_packages
            if category_matches(rate) and has_valid_price(rate)
        ]
        candidates = legacy_id_rates or category_rates

    valid_rates = [rate for rate in candidates if has_valid_price(rate)]
    if valid_rates:
        return min(valid_rates, key=lambda rate: rate.price).price, "rate_card"

    budget = appointment.budget
    if budget is not None and Decimal(budget).is_finite() and Decimal(budget) > 0:
        return Decimal(budget), "request_budget"
    return None, "unavailable"


def _lab_auto_bid_skip_reason(settings_obj, lab, appointment, amount, source, now):
    preferred_mode = str(appointment.preferred_mode or "").strip().lower()
    if "home" in preferred_mode or "collection" in preferred_mode:
        if not settings_obj.home_collection:
            return "Home collection is disabled in Auto Bid rules."
    elif "visit" in preferred_mode or "lab" in preferred_mode:
        if not settings_obj.lab_visit:
            return "Lab visits are disabled in Auto Bid rules."
    else:
        return "The request does not specify a supported collection mode."

    address = appointment.address
    if (
        lab.latitude is None or lab.longitude is None
        or address is None or address.latitude is None or address.longitude is None
    ):
        return "Location coordinates are missing, so service radius cannot be verified."
    latitude_delta = math.radians(address.latitude - lab.latitude)
    longitude_delta = math.radians(address.longitude - lab.longitude)
    lab_latitude = math.radians(lab.latitude)
    customer_latitude = math.radians(address.latitude)
    haversine = (
        math.sin(latitude_delta / 2) ** 2
        + math.cos(lab_latitude)
        * math.cos(customer_latitude)
        * math.sin(longitude_delta / 2) ** 2
    )
    distance_km = 6371 * 2 * math.asin(min(1, math.sqrt(haversine)))
    if distance_km > settings_obj.service_radius:
        return "The request is outside the configured service radius."

    if amount is None or amount < settings_obj.min_budget or amount > settings_obj.max_budget:
        return "The calculated bid amount is outside the configured budget range."
    if settings_obj.require_full_test_kit and source != "rate_card":
        return "No matching active test package is configured in the lab rate card."

    appointment_time = appointment.preferred_date_time
    if not appointment_time:
        return "The request does not have a preferred appointment time."
    if timezone.is_naive(appointment_time):
        appointment_time = timezone.make_aware(
            appointment_time, timezone.get_current_timezone()
        )
    appointment_time = timezone.localtime(appointment_time)
    now_local = timezone.localtime(now)
    if settings_obj.exclude_expired_tests and appointment_time <= now_local:
        return "The requested appointment time has already passed."
    if appointment_time > now_local + timedelta(hours=settings_obj.test_validity_hours):
        return "The requested appointment is outside the configured test-validity window."

    if settings_obj.business_hours_enabled:
        current_time = now_local.time().replace(second=0, microsecond=0)
        if not settings_obj.business_hours_start <= current_time < settings_obj.business_hours_end:
            return "Auto Bid is outside the configured business hours."
    return None


def process_lab_auto_bid_for_appointment(appointment_id):
    settings_rows = LabAutoBidSettings.objects.filter(is_enabled=True).select_related(
        "lab", "lab__user"
    )
    for settings_row in settings_rows:
        try:
            with transaction.atomic():
                appointment = LabAppointments.objects.select_for_update().select_related(
                    "address", "test_type", "test_description", "test_package"
                ).filter(id=appointment_id, status=AppointmentStatus.PENDING).first()
                if appointment is None:
                    return

                settings_obj = LabAutoBidSettings.objects.select_for_update().filter(
                    pk=settings_row.pk, is_enabled=True
                ).select_related("lab", "lab__user").first()
                if settings_obj is None:
                    continue
                lab = settings_obj.lab
                if LabBidding.objects.filter(
                    appointment=appointment,
                    lab=lab,
                ).exists():
                    continue

                price, pricing_source = resolve_lab_bid_price(lab, appointment)
                now = timezone.now()
                _expire_lab_auto_bids(lab)
                skip_reason = _lab_auto_bid_skip_reason(
                    settings_obj, lab, appointment, price, pricing_source, now
                )
                if not skip_reason:
                    active_bids = LabBidding.objects.filter(
                        lab=lab,
                        is_active=True,
                        bid_status__in=[
                            LabBidStatus.PENDING,
                            LabBidStatus.ACCEPTED,
                        ],
                    )
                    pending_count = active_bids.filter(
                        bid_status=LabBidStatus.PENDING
                    ).count()
                    today_count = LabBidding.objects.filter(
                        lab=lab,
                        is_auto_bid=True,
                        created_at__date=timezone.localdate(now),
                    ).count()
                    exposure = active_bids.aggregate(total=Sum("total_amount"))["total"] or Decimal("0")
                    gst = Decimal("0.00")
                    total = price + gst
                    if pending_count >= settings_obj.max_overlapping_bids:
                        skip_reason = "The maximum number of overlapping bids has been reached."
                    elif today_count >= settings_obj.max_bids_per_day:
                        skip_reason = "The daily Auto Bid limit has been reached."
                    elif exposure + total > settings_obj.max_total_exposure:
                        skip_reason = "The maximum total bid exposure would be exceeded."

                if skip_reason:
                    if settings_obj.notify_auto_bid_paused and any(
                        phrase in skip_reason.lower()
                        for phrase in ("maximum", "daily", "exposure")
                    ):
                        create_notification(
                            lab.user,
                            "Auto Bid paused",
                            skip_reason,
                            "lab_auto_bid_paused",
                            appointment.id,
                            preference_field="offer_notifications",
                        )
                    elif settings_obj.notify_request_skipped:
                        create_notification(
                            lab.user,
                            "Auto Bid request skipped",
                            skip_reason,
                            "lab_auto_bid_skipped",
                            appointment.id,
                            preference_field="offer_notifications",
                        )
                    continue

                preferred_time = appointment.preferred_date_time
                if timezone.is_naive(preferred_time):
                    preferred_time = timezone.make_aware(
                        preferred_time, timezone.get_current_timezone()
                    )
                preferred_time = timezone.localtime(preferred_time)
                delivery_time = (
                    settings_obj.delivery_estimate_minutes
                    if settings_obj.delivery_estimate_enabled else 60
                )
                bid = LabBidding.objects.create(
                    appointment=appointment,
                    lab=lab,
                    bid_amount=price,
                    bid_gst=gst,
                    total_amount=total,
                    delivery_time=delivery_time,
                    appointment_slot=preferred_time.time(),
                    remarks="Auto Bid · {}".format(pricing_source.replace("_", " ")),
                    bid_status=LabBidStatus.PENDING,
                    is_active=True,
                    is_auto_bid=True,
                    expires_at=now + timedelta(minutes=settings_obj.bid_validity_minutes),
                )
                if settings_obj.notify_bid_submitted:
                    create_notification(
                        lab.user,
                        "Auto Bid submitted",
                        "An eligible lab request received an automatic bid.",
                        "lab_auto_bid_submitted",
                        bid.id,
                        preference_field="offer_notifications",
                    )
        except Exception:
            logger.exception(
                "Auto Bid processing failed for lab appointment %s and settings %s",
                appointment_id,
                settings_row.pk,
            )


def _expire_lab_auto_bids(lab):
    LabBidding.objects.filter(
        lab=lab,
        is_auto_bid=True,
        is_active=True,
        bid_status=LabBidStatus.PENDING,
        expires_at__lte=timezone.now(),
    ).update(
        bid_status=LabBidStatus.EXPIRED,
        is_active=False,
        updated_at=timezone.now(),
    )


@dashboard_login_required
def get_lab_new_requests(request):
    lab = getattr(request.user_obj, "lab_profile", None)

    if not lab:
        return JsonResponse({
            "success": False,
            "error": "Lab profile not found."
        }, status=404)

    _expire_lab_auto_bids(lab)

    # Only pending appointments
    appointments = (
        LabAppointments.objects
        .filter(status="Pending")
        .select_related(
            "user",
            "address",
            "address__city",
            "address__state",
            "test_type",
            "test_description",
            "test_package"
        )
        .exclude(
            id__in=LabBidding.objects.filter(
                lab=lab,
                is_active=True,
                bid_status__in=[
                    LabBidStatus.PENDING,
                    LabBidStatus.ACCEPTED,
                ],
            ).values("appointment_id")
        )
        .distinct()
        .order_by("-created_at")
    )

    # Search
    search = request.GET.get("search", "").strip()

    if search:
        search_filter = (
            Q(test_type__name__icontains=search) |
            Q(test_description__description__icontains=search) |
            Q(test_package__packages__icontains=search) |
            Q(address__first_name__icontains=search) |
            Q(address__last_name__icontains=search) |
            Q(address__pincode__icontains=search) |
            Q(address__city__name__icontains=search)
        )

        if search.isdigit():
            search_filter |= Q(id=int(search))

        appointments = appointments.filter(search_filter)

    # Preferred mode filter
    preferred_mode = request.GET.get("preferred_mode", "").strip()

    if preferred_mode:
        appointments = appointments.filter(
            preferred_mode__iexact=preferred_mode
        )

    # Service type filter
    service_type = request.GET.get("service_type", "").strip()

    if service_type:
        appointments = appointments.filter(
            service_type__iexact=service_type
        )

    # Date filters
    date_from = request.GET.get("date_from")
    date_to = request.GET.get("date_to")

    if date_from:
        appointments = appointments.filter(
            created_at__date__gte=date_from
        )

    if date_to:
        appointments = appointments.filter(
            created_at__date__lte=date_to
        )

    # Pagination
    try:
        page = max(int(request.GET.get("page", 1)), 1)
        page_size = min(
            max(int(request.GET.get("page_size", 10)), 1),
            100
        )
    except (ValueError, TypeError):
        return JsonResponse({
            "success": False,
            "error": "Invalid pagination parameters."
        }, status=400)

    total_count = appointments.count()

    start = (page - 1) * page_size
    end = start + page_size

    appointment_list = appointments[start:end]
    rate_packages = get_lab_rate_packages(lab)

    data = []

    for appointment in appointment_list:
        address = appointment.address
        suggested_price, pricing_source = resolve_lab_bid_price(
            lab, appointment, rate_packages
        )

        full_name = " ".join(filter(None, [
            address.first_name if address else "",
            address.last_name if address else ""
        ]))

        data.append({
            "appointment_id": appointment.id,

            "customer": {
                "name": full_name,
                "phone": address.phone_number if address else "",
                "address": address.address if address else "",
                "city": address.city.name if address and address.city else "",
                "state": address.state.name if address and address.state else "",
                "pincode": address.pincode if address else ""
            },

            "test_type": (
                appointment.test_type.name
                if appointment.test_type else ""
            ),

            "test_description": (
                appointment.test_description.description
                if appointment.test_description else ""
            ),

            "test_package": (
                appointment.test_package.packages
                if appointment.test_package else ""
            ),

            "preferred_mode": appointment.preferred_mode or "",
            "service_type": appointment.service_type or "",

            "preferred_date_time": (
                appointment.preferred_date_time.isoformat()
                if appointment.preferred_date_time else None
            ),

            "budget": (
                str(appointment.budget)
                if appointment.budget is not None else None
            ),
            "suggested_bid_amount": (
                str(suggested_price) if suggested_price is not None else None
            ),
            "pricing_source": pricing_source,

            "status": appointment.status,

            "created_at": appointment.created_at.isoformat()
        })

    return JsonResponse({
        "success": True,
        "count": total_count,
        "page": page,
        "page_size": page_size,
        "total_pages": (total_count + page_size - 1) // page_size,
        "data": data
    })





@dashboard_login_required
def submit_lab_bid(request, appointment_id):
    if request.method != "POST":
        return JsonResponse({
            "success": False,
            "error": "Only POST method is allowed."
        }, status=405)

    lab = getattr(request.user_obj, "lab_profile", None)

    if not lab:
        return JsonResponse({
            "success": False,
            "error": "Lab profile not found."
        }, status=404)

    try:
        body = json.loads(request.body)
        if not isinstance(body, dict):
            return JsonResponse({
                "success": False,
                "error": "Provide valid bid details."
            }, status=400)

        appointment = LabAppointments.objects.select_related(
            "test_type", "test_description", "test_package"
        ).get(
            id=appointment_id,
            status="Pending"
        )

        if LabBidding.objects.filter(
            appointment=appointment,
            lab=lab,
            is_active=True,
            bid_status__in=[
                LabBidStatus.PENDING,
                LabBidStatus.ACCEPTED,
            ],
        ).exists():
            return JsonResponse({
                "success": False,
                "error": "You already have an active bid for this request."
            }, status=400)

        bid_amount, pricing_source = resolve_lab_bid_price(lab, appointment)
        if bid_amount is None:
            try:
                bid_amount = Decimal(str(body.get("bid_amount")))
            except (InvalidOperation, TypeError, ValueError):
                bid_amount = None
            pricing_source = "manual"
        bid_gst = Decimal(str(body.get("bid_gst", 0)))
        delivery_time = int(body.get("delivery_time"))
        appointment_slot, slot_error = _parse_lab_bid_appointment_slot(
            body.get("appointment_slot")
        )
        remarks = body.get("remarks", "")

        if slot_error:
            return JsonResponse({
                "success": False,
                "error": slot_error
            }, status=400)

        if (
            bid_amount is None
            or not bid_amount.is_finite()
            or not bid_gst.is_finite()
            or bid_amount <= 0
            or bid_gst < 0
        ):
            return JsonResponse({
                "success": False,
                "error": "Please enter valid bid amount and GST."
            }, status=400)

        if not 1 <= delivery_time <= 10080:
            return JsonResponse({
                "success": False,
                "error": "Result turnaround time must be between 1 minute and 7 days."
            }, status=400)

        if not isinstance(remarks, str) or len(remarks) > 255:
            return JsonResponse({
                "success": False,
                "error": "Bid notes must be 255 characters or fewer."
            }, status=400)

        total_amount = bid_amount + bid_gst

        bid = LabBidding.objects.create(
            appointment=appointment,
            lab=lab,
            bid_amount=bid_amount,
            bid_gst=bid_gst,
            total_amount=total_amount,
            delivery_time=delivery_time,
            appointment_slot=appointment_slot,
            remarks=remarks,
            bid_status="pending"
        )

        return JsonResponse({
            "success": True,
            "message": "Bid submitted successfully.",
            "data": {
                "bid_id": bid.id,
                "appointment_id": appointment.id,
                "bid_amount": str(bid.bid_amount),
                "bid_gst": str(bid.bid_gst),
                "total_amount": str(bid.total_amount),
                "pricing_source": pricing_source,
                "delivery_time": bid.delivery_time,
                "appointment_slot": (
                    bid.appointment_slot.strftime("%H:%M")
                    if bid.appointment_slot else None
                ),
                "remarks": bid.remarks,
                "bid_status": bid.bid_status
            }
        }, status=201)

    except LabAppointments.DoesNotExist:
        return JsonResponse({
            "success": False,
            "error": "Pending appointment not found."
        }, status=404)

    except (ValueError, TypeError, InvalidOperation):
        return JsonResponse({
            "success": False,
            "error": "Please provide valid bid details."
        }, status=400)

    except Exception as e:
        return JsonResponse({
            "success": False,
            "error": str(e)
        }, status=500)


def _parse_lab_bid_appointment_slot(value):
    if value in (None, ""):
        return None, None
    if not isinstance(value, str):
        return None, "Select a valid appointment slot."

    for date_format in ("%H:%M", "%I:%M %p"):
        try:
            return datetime.strptime(value.strip(), date_format).time(), None
        except ValueError:
            continue
    return None, "Select a valid appointment slot."





@dashboard_login_required
def get_lab_my_bids(request):
    lab = getattr(request.user_obj, "lab_profile", None)

    if not lab:
        return JsonResponse({
            "success": False,
            "error": "Lab profile not found."
        }, status=404)

    _expire_lab_auto_bids(lab)

    bids = (
        LabBidding.objects
        .filter(lab=lab, is_active=True)
        .select_related(
            "appointment",
            "appointment__user",
            "appointment__address",
            "appointment__test_type",
            "appointment__test_description",
            "appointment__test_package"
        )
        .order_by("-created_at")
    )

    # Filter by bid status
    status_filter = request.GET.get("status", "").strip().lower()

    if status_filter:
        valid_statuses = [
            "pending", "accepted", "rejected", "expired", "cancelled", "completed"
        ]

        if status_filter not in valid_statuses:
            return JsonResponse({
                "success": False,
                "error": "Invalid bid status."
            }, status=400)

        bids = bids.filter(bid_status=status_filter)

    data = []

    for bid in bids:
        appointment = bid.appointment
        address = appointment.address

        customer_name = " ".join(filter(None, [
            address.first_name if address else "",
            address.last_name if address else ""
        ]))

        data.append({
            "bid_id": bid.id,
            "appointment_id": appointment.id,
            "customer_name": customer_name,
            "test_type": (
                appointment.test_type.name
                if appointment.test_type else ""
            ),
            "test_description": (
                appointment.test_description.description
                if appointment.test_description else ""
            ),
            "test_package": (
                appointment.test_package.packages
                if appointment.test_package else ""
            ),
            "bid_amount": str(bid.bid_amount),
            "bid_gst": str(bid.bid_gst),
            "total_amount": str(bid.total_amount),
            "budget": (
                str(appointment.budget)
                if appointment.budget is not None else None
            ),
            "preferred_mode": appointment.preferred_mode or "",
            "preferred_date_time": (
                appointment.preferred_date_time.isoformat()
                if appointment.preferred_date_time else None
            ),
            "appointment_slot": (
                bid.appointment_slot.strftime("%H:%M")
                if bid.appointment_slot else None
            ),
            "delivery_time": bid.delivery_time,
            "remarks": bid.remarks,
            "bid_status": bid.bid_status,
            "created_at": bid.created_at.isoformat()
        })

    return JsonResponse({
        "success": True,
        "count": len(data),
        "data": data
    })




@dashboard_login_required
def update_lab_bid(request, bid_id):
    if request.method != "PUT":
        return JsonResponse({
            "success": False,
            "error": "Only PUT method is allowed."
        }, status=405)

    lab = getattr(request.user_obj, "lab_profile", None)

    if not lab:
        return JsonResponse({
            "success": False,
            "error": "Lab profile not found."
        }, status=404)

    try:
        body = json.loads(request.body)
        if not isinstance(body, dict):
            return JsonResponse({
                "success": False,
                "error": "Provide valid bid details."
            }, status=400)

        bid = LabBidding.objects.get(
            id=bid_id,
            lab=lab,
            bid_status="pending",
            is_active=True
        )

        if "bid_amount" in body:
            bid.bid_amount = Decimal(str(body["bid_amount"]))

        if "bid_gst" in body:
            bid.bid_gst = Decimal(str(body["bid_gst"]))

        if (
            not bid.bid_amount.is_finite()
            or not bid.bid_gst.is_finite()
            or bid.bid_amount <= 0
            or bid.bid_gst < 0
        ):
            return JsonResponse({
                "success": False,
                "error": "Please enter valid bid amount and GST."
            }, status=400)

        bid.total_amount = bid.bid_amount + bid.bid_gst

        if "delivery_time" in body:
            try:
                delivery_time = int(body["delivery_time"])
            except (TypeError, ValueError):
                return JsonResponse({
                    "success": False,
                    "error": "Enter a valid result turnaround time."
                }, status=400)
            if not 1 <= delivery_time <= 10080:
                return JsonResponse({
                    "success": False,
                    "error": "Result turnaround time must be between 1 minute and 7 days."
                }, status=400)
            bid.delivery_time = delivery_time

        if "appointment_slot" in body:
            appointment_slot, slot_error = _parse_lab_bid_appointment_slot(
                body["appointment_slot"]
            )
            if slot_error:
                return JsonResponse({
                    "success": False,
                    "error": slot_error
                }, status=400)
            bid.appointment_slot = appointment_slot

        if "remarks" in body:
            if not isinstance(body["remarks"], str) or len(body["remarks"]) > 255:
                return JsonResponse({
                    "success": False,
                    "error": "Bid notes must be 255 characters or fewer."
                }, status=400)
            bid.remarks = body["remarks"]

        bid.save()

        return JsonResponse({
            "success": True,
            "message": "Bid updated successfully.",
            "data": {
                "bid_id": bid.id,
                "appointment_id": bid.appointment_id,
                "bid_amount": str(bid.bid_amount),
                "bid_gst": str(bid.bid_gst),
                "total_amount": str(bid.total_amount),
                "delivery_time": bid.delivery_time,
                "appointment_slot": (
                    bid.appointment_slot.strftime("%H:%M")
                    if bid.appointment_slot else None
                ),
                "remarks": bid.remarks,
                "bid_status": bid.bid_status
            }
        })

    except LabBidding.DoesNotExist:
        return JsonResponse({
            "success": False,
            "error": "Pending bid not found."
        }, status=404)

    except (ValueError, TypeError, InvalidOperation):
        return JsonResponse({
            "success": False,
            "error": "Invalid bid details."
        }, status=400)





@dashboard_login_required
def cancel_lab_bid(request, bid_id):
    if request.method != "POST":
        return JsonResponse({
            "success": False,
            "error": "Only POST method is allowed."
        }, status=405)

    lab = getattr(request.user_obj, "lab_profile", None)

    if not lab:
        return JsonResponse({
            "success": False,
            "error": "Lab profile not found."
        }, status=404)

    try:
        bid = LabBidding.objects.get(
            id=bid_id,
            lab=lab,
            bid_status="pending",
            is_active=True
        )

        bid.bid_status = "cancelled"
        bid.save(update_fields=["bid_status", "updated_at"])

        return JsonResponse({
            "success": True,
            "message": "Bid cancelled successfully.",
            "data": {
                "bid_id": bid.id,
                "appointment_id": bid.appointment_id,
                "bid_status": bid.bid_status
            }
        })

    except LabBidding.DoesNotExist:
        return JsonResponse({
            "success": False,
            "error": "Pending bid not found."
        }, status=404)





@dashboard_login_required
def get_lab_bid_details(request, bid_id):
    lab = getattr(request.user_obj, "lab_profile", None)

    if not lab:
        return JsonResponse({
            "success": False,
            "error": "Lab profile not found."
        }, status=404)

    try:
        bid = (
            LabBidding.objects
            .select_related(
                "appointment",
                "appointment__address",
                "appointment__address__city",
                "appointment__address__state",
                "appointment__user",
                "appointment__test_type",
                "appointment__test_description",
                "appointment__test_package"
            )
            .get(
                id=bid_id,
                lab=lab
            )
        )

        appointment = bid.appointment
        address = appointment.address
        user_profile = UserProfile.objects.filter(user=appointment.user).only(
            "age", "gender"
        ).first()

        customer_name = " ".join(filter(None, [
            address.first_name if address else "",
            address.last_name if address else ""
        ]))

        try:
            assignment = appointment.collection_assignment
        except LabCollectionAssignment.DoesNotExist:
            assignment = None

        data = {
            "bid_id": bid.id,
            "appointment_id": appointment.id,

            "customer": {
                "name": customer_name,
                "phone": address.phone_number if address else "",
                "email": appointment.user.email or "",
                "age": user_profile.age if user_profile else None,
                "gender": user_profile.gender if user_profile else "",
                "address": address.address if address else "",
                "city": address.city.name if address and address.city else "",
                "state": address.state.name if address and address.state else "",
                "pincode": address.pincode if address else ""
            },

            "test_details": {
                "test_type": appointment.test_type.name if appointment.test_type else "",
                "test_description": appointment.test_description.description if appointment.test_description else "",
                "test_package": appointment.test_package.packages if appointment.test_package else "",
                "preferred_mode": appointment.preferred_mode or "",
                "service_type": appointment.service_type or "",
                "preferred_date_time": (
                    appointment.preferred_date_time.isoformat()
                    if appointment.preferred_date_time else None
                ),
                "budget": str(appointment.budget) if appointment.budget is not None else None
            },

            "bid_details": {
                "bid_amount": str(bid.bid_amount),
                "bid_gst": str(bid.bid_gst),
                "total_amount": str(bid.total_amount),
                "delivery_time": bid.delivery_time,
                "appointment_slot": (
                    bid.appointment_slot.strftime("%H:%M")
                    if bid.appointment_slot else None
                ),
                "remarks": bid.remarks,
                "bid_status": bid.bid_status
            },
            "assignment": {
                "collector_id": assignment.collector_id,
                "collector_name": assignment.collector.full_name,
                "collection_date": assignment.collection_date.isoformat(),
                "pickup_time": assignment.pickup_time.strftime("%H:%M"),
                "sample_tube": assignment.sample_tube,
                "instructions": assignment.instructions,
            } if assignment else None,

            "created_at": bid.created_at.isoformat(),
            "appointment_created_at": appointment.created_at.isoformat(),
            "accepted_at": bid.updated_at.isoformat(),
            "updated_at": bid.updated_at.isoformat()
        }

        return JsonResponse({
            "success": True,
            "data": data
        })

    except LabBidding.DoesNotExist:
        return JsonResponse({
            "success": False,
            "error": "Bid not found."
        }, status=404)


def _parse_lab_assignment_fields(body):
    if not isinstance(body, dict):
        return None, "Provide valid assignment details."

    try:
        collector_id = int(body.get("collector_id"))
        collection_date = datetime.strptime(
            body.get("collection_date", ""), "%Y-%m-%d"
        ).date()
        pickup_time = datetime.strptime(
            body.get("pickup_time", ""), "%H:%M"
        ).time()
    except (TypeError, ValueError):
        return None, "Select an active collector, collection date, and pickup time."

    now = timezone.localtime()
    if collection_date < now.date() or (
        collection_date == now.date()
        and pickup_time <= now.time().replace(second=0, microsecond=0)
    ):
        return None, "Collection date and time must be in the future."

    sample_tube = body.get("sample_tube", "")
    instructions = body.get("instructions", "")
    if not isinstance(sample_tube, str) or len(sample_tube) > 150:
        return None, "Sample and tube type must be 150 characters or fewer."
    if not isinstance(instructions, str) or len(instructions) > 1000:
        return None, "Instructions must be 1000 characters or fewer."

    return {
        "collector_id": collector_id,
        "collection_date": collection_date,
        "pickup_time": pickup_time,
        "sample_tube": sample_tube.strip(),
        "instructions": instructions.strip(),
    }, None


@dashboard_login_required
def save_lab_collector_assignment(request, bid_id):
    if request.method != "POST":
        return JsonResponse({
            "success": False,
            "error": "Only POST method is allowed."
        }, status=405)

    lab = getattr(request.user_obj, "lab_profile", None)
    if not lab:
        return JsonResponse({
            "success": False,
            "error": "Lab profile not found."
        }, status=404)

    try:
        body = json.loads(request.body)
    except (json.JSONDecodeError, UnicodeDecodeError):
        return JsonResponse({
            "success": False,
            "error": "Provide valid JSON assignment details."
        }, status=400)

    fields, error = _parse_lab_assignment_fields(body)
    if error:
        return JsonResponse({"success": False, "error": error}, status=400)

    try:
        bid = LabBidding.objects.select_related("appointment").get(
            id=bid_id,
            lab=lab,
            bid_status="accepted",
            is_active=True,
        )
    except LabBidding.DoesNotExist:
        return JsonResponse({
            "success": False,
            "error": "Accepted bid not found."
        }, status=404)

    collector = LabTechnician.objects.filter(
        id=fields["collector_id"],
        lab=lab,
        status__iexact="active",
    ).first()
    if not collector:
        return JsonResponse({
            "success": False,
            "error": "Select an active collector from your lab team."
        }, status=400)

    with transaction.atomic():
        assignment, _ = LabCollectionAssignment.objects.update_or_create(
            appointment=bid.appointment,
            defaults={
                "collector": collector,
                "collection_date": fields["collection_date"],
                "pickup_time": fields["pickup_time"],
                "sample_tube": fields["sample_tube"],
                "instructions": fields["instructions"],
                "assigned_by": request.user_obj,
            },
        )

    return JsonResponse({
        "success": True,
        "message": "Collector assignment saved.",
        "data": {
            "collector_id": assignment.collector_id,
            "collector_name": assignment.collector.full_name,
            "collection_date": assignment.collection_date.isoformat(),
            "pickup_time": assignment.pickup_time.strftime("%H:%M"),
            "sample_tube": assignment.sample_tube,
            "instructions": assignment.instructions,
        },
    })





@dashboard_login_required
def get_lab_accepted_orders(request):
    lab = getattr(request.user_obj, "lab_profile", None)

    if not lab:
        return JsonResponse({
            "success": False,
            "error": "Lab profile not found."
        }, status=404)

    accepted_bids = (
        LabBidding.objects
        .filter(
            lab=lab,
            bid_status="accepted",
            is_active=True
        )
        .select_related(
            "appointment",
            "appointment__collection_assignment__collector",
            "appointment__address",
            "appointment__test_type",
            "appointment__test_description",
            "appointment__test_package"
        )
        .order_by("-updated_at")
    )

    data = []

    for bid in accepted_bids:
        appointment = bid.appointment
        address = appointment.address
        try:
            assignment = appointment.collection_assignment
        except LabCollectionAssignment.DoesNotExist:
            assignment = None

        patient_name = " ".join(filter(None, [
            address.first_name if address else "",
            address.last_name if address else ""
        ]))

        data.append({
            "order_id": f"LAB-{appointment.id}",
            "appointment_id": appointment.id,
            "bid_id": bid.id,

            "patient_name": patient_name,

            "test_type": (
                appointment.test_type.name
                if appointment.test_type else ""
            ),

            "test_description": (
                appointment.test_description.description
                if appointment.test_description else ""
            ),

            "test_package": (
                appointment.test_package.packages
                if appointment.test_package else ""
            ),

            "visit_type": appointment.preferred_mode or "",

            "appointment_date": (
                appointment.preferred_date_time.isoformat()
                if appointment.preferred_date_time else None
            ),

            "status": "Accepted",

            "budget": (
                str(appointment.budget)
                if appointment.budget is not None else None
            ),
            "bid_amount": str(bid.bid_amount),
            "total_amount": str(bid.total_amount),
            "appointment_slot": (
                bid.appointment_slot.strftime("%H:%M")
                if bid.appointment_slot else None
            ),
            "assignment": {
                "collector_id": assignment.collector_id,
                "collector_name": assignment.collector.full_name,
                "collection_date": assignment.collection_date.isoformat(),
                "pickup_time": assignment.pickup_time.strftime("%H:%M"),
            } if assignment else None,

            "created_at": bid.created_at.isoformat()
        })

    return JsonResponse({
        "success": True,
        "count": len(data),
        "data": data
    })


@dashboard_login_required
def get_lab_completed_orders(request):
    lab = getattr(request.user_obj, "lab_profile", None)

    if not lab:
        return JsonResponse({
            "success": False,
            "error": "Lab profile not found."
        }, status=404)

    completed_bids = (
        LabBidding.objects
        .filter(
            lab=lab,
            bid_status="completed",
            is_active=True
        )
        .select_related(
            "appointment",
            "appointment__address",
            "appointment__test_type",
            "appointment__test_description",
            "appointment__test_package"
        )
        .order_by("-updated_at")
    )

    data = []

    for bid in completed_bids:
        appointment = bid.appointment
        address = appointment.address

        patient_name = " ".join(filter(None, [
            address.first_name if address else "",
            address.last_name if address else ""
        ]))

        data.append({
            "order_id": f"LAB-{appointment.id}",
            "appointment_id": appointment.id,
            "bid_id": bid.id,
            "patient_name": patient_name,

            "test_type": (
                appointment.test_type.name
                if appointment.test_type else ""
            ),

            "test_description": (
                appointment.test_description.description
                if appointment.test_description else ""
            ),

            "test_package": (
                appointment.test_package.packages
                if appointment.test_package else ""
            ),

            "visit_type": appointment.preferred_mode or "",

            "appointment_date": (
                appointment.preferred_date_time.isoformat()
                if appointment.preferred_date_time else None
            ),

            "bid_amount": str(bid.bid_amount),
            "total_amount": str(bid.total_amount),
            "status": "Completed",
            "completed_at": bid.updated_at.isoformat()
        })

    return JsonResponse({
        "success": True,
        "count": len(data),
        "data": data
    })



_LAB_AUTO_BID_DEFAULTS = {
    "is_enabled": False,
    "home_collection": True,
    "lab_visit": False,
    "service_radius": 10,
    "min_budget": Decimal("500"),
    "max_budget": Decimal("3000"),
    "require_full_test_kit": True,
    "exclude_expired_tests": True,
    "max_overlapping_bids": 5,
    "test_validity_hours": 24,
    "business_hours_enabled": True,
    "business_hours_start": time(9, 0),
    "business_hours_end": time(17, 0),
    "bid_validity_minutes": 30,
    "delivery_estimate_enabled": True,
    "delivery_estimate_minutes": 60,
    "max_bids_per_day": 15,
    "max_total_exposure": Decimal("10000"),
    "notify_bid_submitted": True,
    "notify_bid_accepted": True,
    "notify_request_skipped": True,
    "notify_auto_bid_paused": True,
}

_LAB_AUTO_BID_BOOLEAN_FIELDS = {
    "is_enabled",
    "home_collection",
    "lab_visit",
    "require_full_test_kit",
    "exclude_expired_tests",
    "business_hours_enabled",
    "delivery_estimate_enabled",
    "notify_bid_submitted",
    "notify_bid_accepted",
    "notify_request_skipped",
    "notify_auto_bid_paused",
}

_LAB_AUTO_BID_INTEGER_LIMITS = {
    "service_radius": (10, 25),
    "max_overlapping_bids": (1, 50),
    "bid_validity_minutes": (1, 1440),
    "delivery_estimate_minutes": (1, 10080),
    "max_bids_per_day": (1, 50),
}

_LAB_AUTO_BID_INTEGER_CHOICES = {
    "service_radius": {10, 15, 20, 25},
}


def _parse_lab_auto_bid_settings(data, current=None):
    if not isinstance(data, dict):
        return None, "Auto Bid settings must be a JSON object."
    unknown_fields = set(data) - set(_LAB_AUTO_BID_DEFAULTS)
    if unknown_fields:
        return None, "Auto Bid settings contain an unknown option."

    values = {
        key: getattr(current, key, default)
        for key, default in _LAB_AUTO_BID_DEFAULTS.items()
    }

    for key in _LAB_AUTO_BID_BOOLEAN_FIELDS:
        if key in data:
            if type(data[key]) is not bool:
                return None, "Auto Bid checkbox values must be true or false."
            values[key] = data[key]

    for key, (minimum, maximum) in _LAB_AUTO_BID_INTEGER_LIMITS.items():
        if key in data:
            raw_value = data[key]
            if isinstance(raw_value, bool):
                return None, f"{key.replace('_', ' ').capitalize()} must be a whole number."
            try:
                parsed_value = int(raw_value)
            except (TypeError, ValueError):
                return None, f"{key.replace('_', ' ').capitalize()} must be a whole number."
            if str(parsed_value) != str(raw_value).strip():
                return None, f"{key.replace('_', ' ').capitalize()} must be a whole number."
            if not minimum <= parsed_value <= maximum:
                return None, f"{key.replace('_', ' ').capitalize()} must be between {minimum} and {maximum}."
            if key in _LAB_AUTO_BID_INTEGER_CHOICES and parsed_value not in _LAB_AUTO_BID_INTEGER_CHOICES[key]:
                return None, "Choose a service radius of 10, 15, 20, or 25 km."
            values[key] = parsed_value

    if "test_validity_hours" in data:
        raw_value = data["test_validity_hours"]
        if isinstance(raw_value, bool):
            return None, "Test validity must be 12, 24, 48, or 168 hours."
        try:
            validity_hours = int(raw_value)
        except (TypeError, ValueError):
            return None, "Test validity must be 12, 24, 48, or 168 hours."
        if str(validity_hours) != str(raw_value).strip() or validity_hours not in {12, 24, 48, 168}:
            return None, "Test validity must be 12, 24, 48, or 168 hours."
        values["test_validity_hours"] = validity_hours

    decimal_limits = {
        "min_budget": Decimal("99999999.99"),
        "max_budget": Decimal("99999999.99"),
        "max_total_exposure": Decimal("9999999999.99"),
    }
    for key, maximum in decimal_limits.items():
        if key in data:
            try:
                parsed_value = Decimal(str(data[key]))
            except (InvalidOperation, TypeError, ValueError):
                return None, f"{key.replace('_', ' ').capitalize()} must be a valid amount."
            if not parsed_value.is_finite() or parsed_value < 0 or parsed_value > maximum:
                return None, f"{key.replace('_', ' ').capitalize()} is outside the allowed range."
            values[key] = parsed_value

    for key in ("business_hours_start", "business_hours_end"):
        if key in data:
            raw_value = data[key]
            if isinstance(raw_value, time):
                values[key] = raw_value
                continue
            if not isinstance(raw_value, str):
                return None, "Choose valid business hours."
            parsed_time = None
            for time_format in ("%H:%M", "%I:%M %p"):
                try:
                    parsed_time = datetime.strptime(raw_value.strip(), time_format).time()
                    break
                except ValueError:
                    continue
            if parsed_time is None:
                return None, "Choose valid business hours."
            allowed_times = {
                "business_hours_start": {time(8, 0), time(9, 0), time(10, 0)},
                "business_hours_end": {time(9, 0), time(17, 0), time(18, 0), time(21, 0)},
            }
            if parsed_time not in allowed_times[key]:
                return None, "Choose one of the available business-hour options."
            values[key] = parsed_time

    if values["min_budget"] > values["max_budget"]:
        return None, "Minimum budget cannot exceed maximum budget."
    if values["business_hours_enabled"] and values["business_hours_start"] >= values["business_hours_end"]:
        return None, "Business hours must end after they start."
    if values["is_enabled"] and not (values["home_collection"] or values["lab_visit"]):
        return None, "Enable at least one collection mode before activating Auto Bid."

    return values, None


def _serialize_lab_auto_bid_settings(settings_obj):
    data = {}
    for key in _LAB_AUTO_BID_DEFAULTS:
        value = getattr(settings_obj, key)
        if isinstance(value, Decimal):
            value = str(value)
        elif isinstance(value, time):
            value = value.strftime("%H:%M")
        data[key] = value
    return data


def _lab_auto_bid_execution_status(lab, settings_obj):
    if not settings_obj.is_enabled:
        return "Auto Bid is off. Save settings with the toggle on to bid automatically."
    if lab.latitude is None or lab.longitude is None:
        return "Add your lab's map coordinates; requests are skipped when service radius cannot be verified."
    return "Enabled for new requests that match these rules. Bid prices use the rate card, then the customer budget."


@dashboard_login_required
def get_lab_auto_bid_settings(request):
    if request.method != "GET":
        return JsonResponse({
            "success": False,
            "error": "Only GET method is allowed."
        }, status=405)

    lab = getattr(request.user_obj, "lab_profile", None)
    if not lab:
        return JsonResponse({
            "success": False,
            "error": "Lab profile not found."
        }, status=404)

    settings_obj, _ = LabAutoBidSettings.objects.get_or_create(lab=lab)
    _expire_lab_auto_bids(lab)
    activity = [
        {
            "appointment_id": bid.appointment_id,
            "test": " · ".join(
                item for item in (
                    bid.appointment.test_package.packages
                    if bid.appointment.test_package else "",
                    bid.appointment.test_description.description
                    if bid.appointment.test_description else "",
                    bid.appointment.test_type.name
                    if bid.appointment.test_type else "",
                ) if item
            ) or "Lab test request",
            "total_amount": str(bid.total_amount),
            "status": bid.get_bid_status_display(),
            "created_at": timezone.localtime(bid.created_at).strftime(
                "%d %b %Y, %I:%M %p"
            ),
        }
        for bid in LabBidding.objects.filter(
            lab=lab,
            is_auto_bid=True,
        ).select_related(
            "appointment__test_package",
            "appointment__test_description",
            "appointment__test_type",
        ).order_by("-created_at", "-id")[:10]
    ]
    return JsonResponse({
        "success": True,
        "data": _serialize_lab_auto_bid_settings(settings_obj),
        "activity": activity,
        "execution_status": _lab_auto_bid_execution_status(lab, settings_obj),
    })


@dashboard_login_required
def save_lab_auto_bid_settings(request):
    if request.method != "POST":
        return JsonResponse({
            "success": False,
            "error": "Only POST method is allowed."
        }, status=405)

    try:
        data = json.loads(request.body)
    except (json.JSONDecodeError, UnicodeDecodeError):
        return JsonResponse({
            "success": False,
            "error": "Auto Bid settings must be valid JSON."
        }, status=400)

    lab = getattr(request.user_obj, "lab_profile", None)
    if not lab:
        return JsonResponse({
            "success": False,
            "error": "Lab profile not found."
        }, status=404)

    with transaction.atomic():
        settings_obj, _ = LabAutoBidSettings.objects.select_for_update().get_or_create(lab=lab)
        values, error = _parse_lab_auto_bid_settings(data, settings_obj)
        if error:
            return JsonResponse({
                "success": False,
                "error": error,
            }, status=400)

        for key, value in values.items():
            setattr(settings_obj, key, value)
        settings_obj.save()

    return JsonResponse({
        "success": True,
        "message": "Auto Bid Settings saved successfully.",
        "data": _serialize_lab_auto_bid_settings(settings_obj),
        "execution_status": _lab_auto_bid_execution_status(lab, settings_obj),
    })
@dashboard_login_required
@require_POST
def save_lab_services(request):
    try:
        data = json.loads(request.body or "{}")
    except (json.JSONDecodeError, TypeError):
        return JsonResponse({
            "success": False,
            "message": "Invalid JSON data"
        }, status=400)

    try:
        lab = request.user_obj.lab_profile

        services = data.get("services", [])
        collections = data.get("collections", [])

        saved_services = []
        saved_collections = []

        # =====================================
        # SAVE LAB TESTS
        # =====================================
        for s in services:

            name = str(s.get("name") or "").strip()
            code = str(s.get("code") or "").strip()

            if not name or not code:
                return JsonResponse({
                    "success": False,
                    "message": "Test name and code are required"
                }, status=400)

            # Resolve category using ID or name
            category_value = (
                s.get("category_id") or s.get("category")
            )

            if not category_value:
                return JsonResponse({
                    "success": False,
                    "message": "Please select a test category"
                }, status=400)

            if str(category_value).isdigit():
                category = LabTestCategory.objects.filter(
                    id=int(category_value)
                ).first()
            else:
                category = LabTestCategory.objects.filter(
                    name__iexact=str(category_value).strip()
                ).first()

            if not category:
                return JsonResponse({
                    "success": False,
                    "message": f"Category '{category_value}' not found"
                }, status=400)

            # Package is optional
            package = None
            package_id = s.get("package_id")

            if package_id:
                package = LabTestPackageMaster.objects.filter(
                    id=package_id
                ).first()

                if not package:
                    return JsonResponse({
                        "success": False,
                        "message": "Selected package not found"
                    }, status=400)

            # Prices
            price = Decimal(str(s.get("price") or "0"))

            compare_price = (
                Decimal(str(s["compare_price"]))
                if s.get("compare_price") not in (None, "")
                else None
            )

            home_fee = Decimal(str(s.get("home_fee") or "0"))

            # Create test record
            obj = LabTestDetails.objects.create(
                lab=lab,
                category=category,
                package=package,
                name=name,
                code=code,
                description=s.get("description") or "",
                markers=s.get("markers") or [],
                prep_required=bool(s.get("prep_required", False)),
                price=price,
                compare_price=compare_price,
                lab_visit=bool(s.get("lab_visit", False)),
                home_collection=bool(s.get("home_collection", False)),
                radius=s.get("radius") or "5 km",
                home_fee=home_fee,
                status=s.get("status") or "draft",
                created_at=timezone.now(),
                updated_at=timezone.now()
            )

            saved_services.append({
                "id": obj.id,
                "name": obj.name,
                "code": obj.code,
                "category": category.name,
                "category_id": category.id,
                "price": str(obj.price),
                "status": obj.status
            })

        # =====================================
        # PRESERVE COLLECTION MODE FUNCTIONALITY
        # =====================================
        for c in collections:

            mode = LabModeType.objects.filter(
                id=c.get("mode_id")
            ).first()

            if not mode:
                continue

            region = None

            if c.get("region_id"):
                region = LabRegion.objects.filter(
                    id=c.get("region_id")
                ).first()

            obj, created = LabRateMode.objects.update_or_create(
                lab=lab,
                mode_type=mode,
                region=region,
                defaults={
                    "price": c.get("price") or 0,
                    "is_active": True
                }
            )

            saved_collections.append({
                "mode_name": obj.mode_type.name,
                "region_name": (
                    obj.region.name if obj.region else None
                ),
                "price": str(obj.price)
            })

        return JsonResponse({
            "success": True,
            "message": "Lab services saved successfully",
            "data": saved_services,
            "collection_data": saved_collections
        })

    except (InvalidOperation, ValueError, TypeError) as e:
        return JsonResponse({
            "success": False,
            "message": f"Invalid test details: {str(e)}"
        }, status=400)

    except Exception as e:
        logger.exception("Error saving lab services")

        return JsonResponse({
            "success": False,
            "message": str(e)
        }, status=500)





# @dashboard_login_required
# @require_POST
# def save_lab_services(request):
#     try:
#         data = json.loads(request.body or "{}")
#     except json.JSONDecodeError:
#         return JsonResponse({
#             "success": False,
#             "message": "Invalid JSON data"
#         }, status=400)

#     lab = request.user_obj.lab_profile

#     services = data.get("services", [])
#     collections = data.get("collections", [])

#     saved_services = []
#     saved_collections = []

#     # Save new Lab Tests
#     for s in services:
#         try:
#             category_id = s.get("category_id")
#             if not category_id:
#                 return JsonResponse({
#                     "success": False,
#                     "message": "Please select a test category"
#                 }, status=400)

#             category = LabTestCategory.objects.get(id=category_id)

#             package = None
#             package_id = s.get("package_id")
#             if package_id:
#                 package = LabTestPackageMaster.objects.get(id=package_id)

#             price = Decimal(str(s.get("price") or "0"))
#             compare_price = (
#                 Decimal(str(s["compare_price"]))
#                 if s.get("compare_price") not in (None, "")
#                 else None
#             )
#             home_fee = Decimal(str(s.get("home_fee") or "0"))

#             obj = LabTestDetails.objects.create(
#                 lab=lab,
#                 category=category,
#                 package=package,
#                 name=s.get("name", "").strip(),
#                 code=s.get("code", "").strip(),
#                 description=s.get("description", ""),
#                 markers=s.get("markers", []),
#                 prep_required=bool(s.get("prep_required", False)),
#                 price=price,
#                 compare_price=compare_price,
#                 lab_visit=bool(s.get("lab_visit", False)),
#                 home_collection=bool(s.get("home_collection", False)),
#                 radius=s.get("radius") or "5 km",
#                 home_fee=home_fee,
#                 status=s.get("status") or "draft",
#                 created_at=timezone.now(),
#                 updated_at=timezone.now()
#             )

#             saved_services.append({
#                 "id": obj.id,
#                 "name": obj.name,
#                 "code": obj.code,
#                 "category": category.name,
#                 "price": str(obj.price),
#                 "status": obj.status
#             })

#         except LabTestCategory.DoesNotExist:
#             return JsonResponse({
#                 "success": False,
#                 "message": "Selected category not found"
#             }, status=400)

#         except LabTestPackageMaster.DoesNotExist:
#             return JsonResponse({
#                 "success": False,
#                 "message": "Selected package not found"
#             }, status=400)

#         except (InvalidOperation, ValueError, TypeError):
#             return JsonResponse({
#                 "success": False,
#                 "message": "Invalid price or test details"
#             }, status=400)

#     # Preserve existing collection mode functionality
#     for c in collections:
#         try:
#             mode = LabModeType.objects.get(id=c["mode_id"])
#         except (LabModeType.DoesNotExist, KeyError):
#             continue

#         region = None
#         if c.get("region_id"):
#             region = LabRegion.objects.filter(
#                 id=c["region_id"]
#             ).first()

#         obj, created = LabRateMode.objects.update_or_create(
#             lab=lab,
#             mode_type=mode,
#             region=region,
#             defaults={
#                 "price": c.get("price") or 0,
#                 "is_active": True
#             }
#         )

#         saved_collections.append({
#             "mode_name": obj.mode_type.name,
#             "region_name": obj.region.name if obj.region else None,
#             "price": str(obj.price)
#         })

#     return JsonResponse({
#         "success": True,
#         "message": "Lab services saved successfully",
#         "data": saved_services,
#         "collection_data": saved_collections
#     })



@dashboard_login_required
def download_lab_tests_template(request):
    response = HttpResponse(content_type="text/csv")
    response["Content-Disposition"] = 'attachment; filename="lab_tests_template.csv"'

    writer = csv.writer(response)

    writer.writerow([
        "name",
        "code",
        "category_id",
        "description",
        "markers",
        "prep_required",
        "price",
        "compare_price",
        "lab_visit",
        "home_collection",
        "radius",
        "home_fee",
        "status"
    ])

    writer.writerow([
        "Complete Blood Count",
        "CBC001",
        "1",
        "Blood test description",
        "Hemoglobin|RBC|WBC",
        "true",
        "500",
        "700",
        "true",
        "true",
        "5 km",
        "50",
        "active"
    ])

    return response
