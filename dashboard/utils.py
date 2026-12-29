from django.shortcuts import redirect
from functools import wraps
from django.http import JsonResponse
from django.shortcuts import render
from registration.models import User
from points.models import PointsActionType, PointsHistory, PointsBadge
from .models import SettingMenu
from django.db.models import Sum, Q
from settings.models import UserColorScheme
from hospital_settings.models import HospitalSettings
from django.core.exceptions import PermissionDenied, ValidationError
from django.shortcuts import get_object_or_404
from django.views.decorators.cache import never_cache
from django.shortcuts import redirect
from django.urls import reverse
import datetime
from registration.models import (
    User,
    HospitalProfile,
    PharmacyProfile,
    LabProfile,
    DoctorProfile,
    AdvertiserProfile,
    ClientProfile,
    NGOProfile,
    UserProfile,
)
from django.core.files.storage import default_storage
from django.db.models import Prefetch

POINTS_ACTION_ALIASES = {
    "Donate": ["Donate", "Donation"],
    "Coupon": ["Coupon", "Coupons", "Coupon Created", "Coupon Creation"],
    "Map": ["Map", "Maps"],
    "Orders": ["Orders", "Order"],
    "Post": ["Post", "Posts"],
    "Share": ["Share", "Shares"],
}


def build_points_action_query(action_type):
    names = POINTS_ACTION_ALIASES.get(action_type, [action_type])
    query = Q()
    for name in names:
        query |= Q(action_type__iexact=name)
    return query


def get_points_chart_data(user, chart_action_types):
    today = datetime.date.today()
    last_7_days = [today - datetime.timedelta(days=6 - index) for index in range(7)]
    chart_data = {action_type: [0] * 7 for action_type in chart_action_types}

    for action_type in chart_action_types:
        action_ids = list(
            PointsActionType.objects
            .filter(build_points_action_query(action_type))
            .values_list("id", flat=True)
        )
        if not action_ids:
            continue

        points_by_day = (
            PointsHistory.objects
            .filter(user=user, action_type_id__in=action_ids, timestamp__date__in=last_7_days)
            .values("timestamp__date")
            .annotate(total=Sum("points"))
        )
        totals = {row["timestamp__date"]: row["total"] or 0 for row in points_by_day}

        for day_index, day in enumerate(last_7_days):
            chart_data[action_type][day_index] = totals.get(day, 0)

    return {
        "chart_labels": [day.strftime("%d/%m") for day in last_7_days],
        "chart_data": chart_data,
    }

def dashboard_login_required(view_func):
    @wraps(view_func)
    def _wrapped_view(request, *args, **kwargs):
        user_id = request.session.get('user_id')
        if not user_id:
            return redirect('login')

        request.user_obj = User.objects.filter(id=user_id).first()

        if not request.user_obj:
            request.session.flush()
            return redirect('login')

        # The database is authoritative; older signup flows did not always
        # populate user_type in the session.
        request.session['user_type'] = (request.user_obj.user_type or '').strip().lower()

        return view_func(request, *args, **kwargs)

    return never_cache(_wrapped_view)



def get_existing_login_redirect(request):
    user_id = request.session.get("user_id")
    user_type = request.session.get("user_type")

    if not user_id:
        return None

    user = User.objects.filter(id=user_id, is_active=True).first()

    if not user:
        request.session.flush()
        return None

    # Keep the session's user type consistent with the database
    user_type = (user.user_type or "").strip().lower()

    request.session["user_type"] = user_type

    # Redirect authenticated user to their existing dashboard
    return redirect("dashboard")

def resolve_admin_profile_photo_path(
    user_type,
    profile_photo_path,
    hospital_logo_path=None,
    doctor_photo_path=None,
):
    if user_type == "hospital":
        return hospital_logo_path or profile_photo_path or ""
    if user_type == "doctor":
        return doctor_photo_path or profile_photo_path or ""
    if profile_photo_path:
        return profile_photo_path
    return ""


def ensure_doctor_team_permission_menu(menu_items):
    """Point any stored Doctor Team & Permission menu item to its page."""
    items = list(menu_items)
    target_url = "/team-permission/"
    found = False

    def get_value(item, key, default=None):
        return item.get(key, default) if isinstance(item, dict) else getattr(item, key, default)

    def set_value(item, key, value):
        if isinstance(item, dict):
            item[key] = value
        else:
            setattr(item, key, value)

    for item in items:
        if str(get_value(item, "name", "")).strip().casefold() == "team & permission":
            set_value(item, "url", target_url)
            found = True
        children = get_value(item, "active_children", []) or []
        for child in children:
            if str(get_value(child, "name", "")).strip().casefold() == "team & permission":
                set_value(child, "url", target_url)
                found = True

    if not found:
        items.append({
            "id": "doctor-team-permission",
            "name": "Team & Permission",
            "url": target_url,
            "icon": "groups",
            "active_children": [],
        })
    return items


def ensure_lab_team_permission_menu(menu_items):
    """Add the Lab Team & Permission page to the Lab sidebar."""
    items = list(menu_items)
    target_url = "/team-permission/"
    for item in items:
        name = item.get("name", "") if isinstance(item, dict) else getattr(item, "name", "")
        if str(name).strip().casefold() == "team & permission":
            if isinstance(item, dict):
                item["url"] = target_url
            else:
                item.url = target_url
            return items
    items.append({
        "id": "lab-team-permission",
        "name": "Team & Permission",
        "url": target_url,
        "icon": "groups",
        "active_children": [],
    })
    return items


def ensure_pharmacy_team_permission_menu(menu_items):
    """Add the Pharmacy Team & Permission page to the Pharmacy sidebar."""
    items = list(menu_items)
    target_url = "/team-permission/"
    for item in items:
        name = item.get("name", "") if isinstance(item, dict) else getattr(item, "name", "")
        if str(name).strip().casefold() == "team & permission":
            if isinstance(item, dict):
                item["url"] = target_url
            else:
                item.url = target_url
            return items
    items.append({
        "id": "pharmacy-team-permission",
        "name": "Team & Permission",
        "url": target_url,
        "icon": "groups",
        "active_children": [],
    })
    return items


def get_common_context(request, user, include_points=True):
    user = request.user_obj
    user_type = user.user_type
    children_qs = SettingMenu.objects.filter(
        is_active=True,
        user_types__contains=[user_type],
    ).order_by("order", "id")

    menu_items = list(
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
    if user_type == "doctor":
        menu_items = ensure_doctor_team_permission_menu(menu_items)
    elif user_type == "lab":
        menu_items = ensure_lab_team_permission_menu(menu_items)
    elif user_type == "pharmacy":
        menu_items = ensure_pharmacy_team_permission_menu(menu_items)
    if user_type in {"doctor", "hospital"}:
        shared_tab_urls = {
            "profile": reverse("settings_profile"),
            "document_preference": reverse("settings_document_preference"),
            "notifications": reverse("settings_notifications"),
            "subscription": reverse("settings_subscription"),
            "branches_hours": reverse("settings_branches_hours"),
            "payments_method": reverse("settings_payments_method"),
            "policies": reverse("settings_policies"),
        }
        for item in menu_items:
            for child in getattr(item, "active_children", []) or []:
                tab_key = getattr(child, "tab_key", "")
                if tab_key in shared_tab_urls:
                    child.url = shared_tab_urls[tab_key]
                elif getattr(child, "url", "") == "/settings/notifications/":
                    child.url = shared_tab_urls["notifications"]
    # Badge calculation
    if user_type == "ngo":
        chart_action_types = ["Map", "Referral", "Post"]
        user_profile = NGOProfile.objects.filter(user=user).first()
    elif user_type == "client":
        chart_action_types = ["Map", "Referral", "Subscription", "Donate"]
        user_profile = ClientProfile.objects.filter(user=user).first()
    elif user_type == "advertiser":
        chart_action_types = ["Map", "Referral", "Coupon", "Donate"]
        user_profile = AdvertiserProfile.objects.filter(user=user).first()
    elif user_type == "pharmacy":
        chart_action_types = ["Referral", "Share", "Donate", "Orders"]
        user_profile = PharmacyProfile.objects.filter(user=user).first()
    elif user_type == "lab":
        chart_action_types = ["Referral", "Appointment", "Donate"]
        user_profile = LabProfile.objects.defer("latitude", "longitude").filter(user=user).first()
    elif user_type == "doctor":
        chart_action_types = ["Referral", "Appointment", "Donate"]
        user_profile = DoctorProfile.objects.filter(user=user).first()
    elif user_type == "hospital":
        chart_action_types = ["Referral", "Appointment", "Donate"]
        user_profile = HospitalProfile.objects.filter(user=user).first()
    else:
        chart_action_types = []
        user_profile = None

    if not include_points:
        chart_action_types = []

    if include_points:
        action_ids_by_type = {
            action_type: list(
                PointsActionType.objects
                .filter(build_points_action_query(action_type))
                .values_list("id", flat=True)
            )
            for action_type in chart_action_types
        }
        action_points = {
            action_type: (
                PointsHistory.objects.filter(
                    user_id=user.id,
                    action_type_id__in=action_ids,
                )
                .aggregate(total=Sum("points"))["total"]
                or 0
            ) if action_ids else 0
            for action_type, action_ids in action_ids_by_type.items()
        }
        total_points = sum(action_points.values())
        badge = (
            PointsBadge.objects.filter(min_points__lte=total_points)
            .filter(Q(max_points__gte=total_points) | Q(max_points__isnull=True))
            .order_by("min_points")
            .first()
        )
    else:
        action_points = {}
        total_points = 0
        badge = None

    if user_type == "ngo":
        user_display_name = user_profile.ngo_name if user_profile else "Unknown"
    elif user_type == "doctor":
        user_display_name = (
            (user_profile.full_name or user_profile.clinic_name)
            if user_profile else "Unknown"
        )
    elif user_type == "hospital":
        user_display_name = (user_profile.hospital_name if user_profile else "Unknown")
    elif user_type == "lab":
        user_display_name = (user_profile.lab_name if user_profile else "Unknown")
    elif user_type == "pharmacy":
        user_display_name = (user_profile.company_name if user_profile else "Unknown")
    else:
        user_display_name = (
            user_profile.company_name if user_profile else "Unknown"
        )
    trophy = None
    if user_type == "ngo":
        trophy = "trophy-ngo.svg"
    elif user_type == "client":
        trophy = "trophy-client.svg"
    elif user_type == "advertiser":
        trophy = "trophy-advertiser.svg"
    elif user_type == "pharmacy":
        trophy = "trophy-pharmacy.svg"
    elif user_type == "lab":
        trophy = "trophy-hospital.svg"
    elif user_type == "doctor":
        trophy = "trophy-hospital.svg"
    elif user_type == "hospital":
        trophy = "trophy-hospital.svg"
    tab_class_map = {
    "advertiser": "tab-btn-advertiser",
    "client": "tab-btn-client",
    "pharmacy": "tab-btn-hospital",
    "ngo": "tab-btn-ngo",
    "lab": "tab-btn-hospital",
    "doctor": "tab-btn-hospital",
    "hospital": "tab-btn-hospital",
    }
    logo_map = {
    "ngo": "/static/images/ngo.svg",
    "client": "/static/images/client-company.svg",
    "advertiser": "/static/images/Advertiser.svg",
    "pharmacy": "/static/images/hospital-logo.svg",
    "lab": "/static/images/hospital-logo.svg",
    "doctor": "/static/images/hospital-logo.svg",
    "hospital": "/static/images/hospital-logo.svg",
    }
    active_tab_class_map = {
        "advertiser": "active-tab-advertiser",
        "client": "active-tab-client",
        "pharmacy": "active-tab-hospital",
        "ngo": "active-tab-ngo",
        "lab": "active-tab-hospital",
        "doctor": "active-tab-hospital",
        "hospital": "active-tab-hospital",
    }
    main_tab_class_map = {
        "pharmacy": "main-tab",
        "doctor": "main-tab",
        "lab": "main-tab",
        "hospital": "main-tab",
    }
    active_main_tab_class_map = {
        "pharmacy": "active-tab-main",
        "doctor": "active-tab-main",
        "lab": "active-tab-main",
        "hospital": "active-tab-main",
    }
    profile_photo_path = UserProfile.objects.filter(user=user).values_list(
        "profile_photo_path", flat=True
    ).first()
    hospital_logo_path = None
    doctor_photo_path = None
    if user_type == "hospital" and user_profile:
        hospital_logo_path = user_profile.hospital_logo_path
    elif user_type == "doctor" and user_profile:
        doctor_photo_path = user_profile.profile_photo_path
    profile_photo_path = resolve_admin_profile_photo_path(
        user_type,
        profile_photo_path,
        hospital_logo_path,
        doctor_photo_path,
    )
    app_language = "English"
    seller_tier = None
    if user_type in {"hospital", "doctor"} and user_profile:
        from settings.models import SellerSubscription

        active_seller_sub = (
            SellerSubscription.objects.filter(
                seller_type=user_type,
                seller_profile_id=user_profile.pk,
                is_active=True,
                is_enabled=True,
            )
            .order_by("-created_at")
            .first()
        )
        has_active_seller_sub = bool(
            active_seller_sub
            and active_seller_sub.expiry_date
            and not active_seller_sub.is_expired
        )
        seller_tier = "Premium Seller" if has_active_seller_sub else "Free Seller"

    if user_type == "hospital" and user_profile:
        preferences = HospitalSettings.objects.filter(
            hospital_id=user_profile.pk
        ).values_list("data", flat=True).first()
        if isinstance(preferences, dict):
            app_preferences = preferences.get("app_pref", {})
            if isinstance(app_preferences, dict):
                saved_language = app_preferences.get("pref_lang")
                if saved_language in {"English", "Hindi (हिन्दी)", "Marathi (मराठी)", "Gujarati (ગુજરાતી)"}:
                    app_language = saved_language
    context = {
        "user_profile": user,
        "sidebar_menu": menu_items,
        "app_language": app_language,
        "seller_tier": seller_tier,
        "badge": badge,
        "user": user,
        "user_display_name": user_display_name,
        "total_points": total_points,
        "action_points": action_points,
        "chart_action_types": chart_action_types,
        "trophy": trophy,
        "all_badges": PointsBadge.objects.all() if include_points else [],
        "logo": logo_map.get(user_type),
        "admin_profile_photo_url": (
            reverse("doctor_settings_document", kwargs={"path": str(profile_photo_path).replace("\\", "/").lstrip("/")})
            if (user_type == "doctor" and doctor_photo_path and profile_photo_path == doctor_photo_path)
            else (default_storage.url(profile_photo_path) if profile_photo_path else None)
        ),
    }
    if include_points:
        context.update(get_points_chart_data(user, chart_action_types))
    context["tab_class"] = tab_class_map.get(user_type)
    context["active_tab_class"] = active_tab_class_map.get(user_type)
    context["main_tab_class"] = main_tab_class_map.get(user_type)
    context["active_main_tab_class"] = active_main_tab_class_map.get(user_type)
    context.update(get_theme_colors(user_type))
    return context

def get_theme_colors(user_type: str) -> dict:
    try:
        color_scheme_obj = UserColorScheme.objects.get(user_type=user_type, is_active=True)
        return color_scheme_obj.color_data

    except Exception as e:   
        return e
    


def check_seller_verified(user_id: int, user_type: str):
    """
    Validates if seller profile exists and is verified.
    Raises PermissionDenied or ValidationError if invalid.
    Returns True if seller is verified.
    """

    user = get_object_or_404(User, id=user_id)

    profile_model_map = {
        "hospital": HospitalProfile,
        "pharmacy": PharmacyProfile,
        "lab": LabProfile,
        "doctor": DoctorProfile,
    }

    if user_type not in profile_model_map:
        raise ValidationError("Invalid seller type")

    ProfileModel = profile_model_map[user_type]

    try:
        profile = ProfileModel.objects.get(user_id=user_id)
    except ProfileModel.DoesNotExist:
        raise PermissionDenied(
            "Please complete your profile and submit it for verification before performing this action."
        )

    if not profile.is_verified:
        raise PermissionDenied(
            "Seller profile is not verified yet. Please wait for admin approval."
        )

    return True

def seller_verified_required(view_func):
    @wraps(view_func)
    def _wrapped_view(request, *args, **kwargs):
        user = request.user_obj
        
        # Skip verification for non-seller types (ngo, advertiser, client)
        unverified_allowed = ["ngo", "advertiser", "client"]
        if user.user_type not in unverified_allowed:
            try:
                check_seller_verified(user.id, user.user_type)
            except (PermissionDenied, ValidationError) as e:
                # For AJAX views return JSON instead of redirect
                if request.headers.get("x-requested-with") == "XMLHttpRequest":
                    return JsonResponse({"success": False, "error": str(e)}, status=403)

                # Normal page request → show message or redirect
                return render(request, "errors/not-verified.html", {"message": str(e)})

        return view_func(request, *args, **kwargs)

    return _wrapped_view
