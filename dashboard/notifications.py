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
