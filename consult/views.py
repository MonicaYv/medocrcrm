from django.shortcuts import render
from dashboard.utils import dashboard_login_required, get_common_context, get_theme_colors

# Create your views here.
@dashboard_login_required
def consult_view(request):
    user = request.user_obj
    context = get_common_context(request, user)
    context["theme_colors"] = get_theme_colors(user.user_type)
    return render(request, 'consult.html', context)
