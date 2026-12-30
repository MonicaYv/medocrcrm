from dashboard.models import Notification
import hashlib


def stable_notification_reference_id(*parts):
    value = "|".join("" if part is None else str(part) for part in parts)
    digest = hashlib.sha256(value.encode("utf-8")).digest()
    return int.from_bytes(digest[:4], "big") % 2147483647


def create_notification(
    user,
    title,
    message,
    reference_type=None,
    reference_id=None,
    preference_field=None,
):
    if not user or not getattr(user, "inapp_notifications", True):
        return None
    if preference_field and not getattr(user, preference_field, True):
        return None
    if preference_field and getattr(user, "user_type", None) == "hospital":
        try:
            from registration.models import HospitalProfile
            from hospital_settings.models import HospitalSettings

            hospital = HospitalProfile.objects.filter(user=user).only("id").first()
            if hospital:
                record = HospitalSettings.objects.filter(
                    hospital_id=hospital.pk
                ).only("data").first()
                stored = record.data if record and isinstance(record.data, dict) else {}
                category = stored.get("notifications", {})
                if isinstance(category, dict) and preference_field in category:
                    if category[preference_field] is False:
                        return None
        except Exception:
            pass
    if preference_field and getattr(user, "user_type", None) == "doctor":
        try:
            from django.conf import settings
            from registration.models import DoctorProfile

            doctor = DoctorProfile.objects.filter(user=user).only("id").first()
            if doctor:
                doc = settings.MONGO_DB["doctor_profile_settings"].find_one({"doctor_id": int(doctor.pk)}) or {}
                category = doc.get("notifications", {})
                if isinstance(category, dict) and preference_field in category:
                    if category[preference_field] is False:
                        return None
        except Exception:
            pass
    if preference_field and getattr(user, "user_type", None) == "lab":
        try:
            from django.conf import settings
            from registration.models import LabProfile

            lab = LabProfile.objects.defer("latitude", "longitude").filter(user=user).only("id").first()
            if lab:
                doc = settings.MONGO_DB["lab_profile_settings"].find_one({"lab_id": int(lab.pk)}) or {}
                category = doc.get("notifications", {})
                if isinstance(category, dict) and preference_field in category:
                    if category[preference_field] is False:
                        return None
        except Exception:
            pass
    if getattr(user, "user_type", None) in {"doctor", "hospital", "lab"} and getattr(user, "quite_mode", False):
        start_t = getattr(user, "quite_mode_start_time", None)
        end_t = getattr(user, "quite_mode_end_time", None)
        if (not start_t or not end_t) and getattr(user, "user_type", None) == "lab":
            try:
                from django.conf import settings
                from django.utils.dateparse import parse_time
                from registration.models import LabProfile

                lab = LabProfile.objects.defer("latitude", "longitude").filter(user=user).only("id").first()
                if lab:
                    doc = settings.MONGO_DB["lab_profile_settings"].find_one({"lab_id": int(lab.pk)}) or {}
                    notif = doc.get("notifications", {}) if isinstance(doc, dict) else {}
                    if isinstance(notif, dict):
                        start_t = start_t or parse_time(str(notif.get("quiet_start") or ""))
                        end_t = end_t or parse_time(str(notif.get("quiet_end") or ""))
            except Exception:
                pass
        if (not start_t or not end_t) and getattr(user, "user_type", None) == "hospital":
            try:
                from django.utils.dateparse import parse_time
                from registration.models import HospitalProfile
                from hospital_settings.models import HospitalSettings

                hospital = HospitalProfile.objects.filter(user=user).only("id").first()
                if hospital:
                    record = HospitalSettings.objects.filter(hospital_id=hospital.pk).only("data").first()
                    notif = (record.data or {}).get("notifications", {}) if record and isinstance(record.data, dict) else {}
                    if isinstance(notif, dict):
                        start_t = start_t or parse_time(str(notif.get("quiet_start") or ""))
                        end_t = end_t or parse_time(str(notif.get("quiet_end") or ""))
            except Exception:
                pass
        if start_t and end_t:
            from django.utils import timezone

            now_t = timezone.localtime().time().replace(second=0, microsecond=0)
            if start_t < end_t:
                if start_t <= now_t < end_t:
                    return None
            elif start_t > end_t:
                if now_t >= start_t or now_t < end_t:
                    return None
            else:
                if now_t == start_t:
                    return None
    if not getattr(user, "is_active", True):
        return None

    if reference_type and reference_id:
        if reference_type == "document":
            return Notification.objects.create(
                user=user,
                title=title,
                message=message,
                reference_type=reference_type,
                reference_id=reference_id,
                is_read=False,
                is_active=True,
            )
        if Notification.objects.filter(
            user=user,
            title=title,
            reference_type=reference_type,
            reference_id=reference_id,
        ).exists():
            return None

    return Notification.objects.create(
        user=user,
        title=title,
        message=message,
        reference_type=reference_type,
        reference_id=reference_id,
    )
