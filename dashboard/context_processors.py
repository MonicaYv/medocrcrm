from .models import SettingMenu
from registration.models import User
from support.models import ChatSupport

def sidebar_menu(request):
    user_type = None
    if not user_type and hasattr(request, "user_obj"):
        user_type = getattr(request.user_obj, "user_type", None)

    context = {}
    if user_type:
        context['sidebar_menu'] = SettingMenu.objects.filter(
            is_active=True,
            user_types__contains=[user_type]
        ).order_by('order')

    user_id = getattr(getattr(request, "user_obj", None), "pk", None)
    if user_id:
        context['unread_message_count'] = (
            ChatSupport.objects
            .filter(user_id=user_id, is_read=False)
            .exclude(sender_type='user')
            .count()
        )

    return context
