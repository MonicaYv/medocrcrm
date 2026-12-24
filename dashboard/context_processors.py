from django.db.models import Prefetch

from .models import SettingMenu
from .utils import ensure_doctor_team_permission_menu
from support.models import ChatSupport


def sidebar_menu(request):
    user_obj = getattr(request, "user_obj", None)
    user_type = getattr(user_obj, "user_type", None)
    user_id = getattr(user_obj, "pk", None)

    context = {}
    if user_type:
        children_qs = SettingMenu.objects.filter(
            is_active=True,
            user_types__contains=[user_type],
        ).order_by("order", "id")

        menu_items = (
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
        context["sidebar_menu"] = (
            ensure_doctor_team_permission_menu(menu_items)
            if user_type == "doctor" else menu_items
        )

    if user_id:
        context["unread_message_count"] = (
            ChatSupport.objects.filter(user_id=user_id, is_read=False)
            .exclude(sender_type="user")
            .count()
        )

    return context
