import json
import datetime
from django.shortcuts import render
from dashboard.utils import dashboard_login_required, get_common_context, build_points_action_query
from .models import PointsHistory, PointsActionType, PointsBadge
from coupon.models import Coupon, CouponClaimed
from django.http import JsonResponse
from django.template.loader import render_to_string
from django.utils.dateparse import parse_date
from django.utils import timezone
from django.views.decorators.http import require_POST, require_GET
from django.db.models import Sum, Q, F, Count
from django.core.paginator import Paginator
from django.db import transaction
from orders.models import UserPurchase
from django.core.files.storage import default_storage


def _points_dashboard_context(request, user):
    context = get_common_context(request, user)
    badges = list(context.get("all_badges", []))
    current_points = context.get("total_points", 0)
    context["next_badge"] = next(
        (badge for badge in badges if badge.min_points > current_points), None
    )
    context["points_to_next_badge"] = (
        max(0, context["next_badge"].min_points - current_points)
        if context["next_badge"] else 0
    )
    context["current_badge"] = context.get("badge")
    return context


@dashboard_login_required
def points_dashboard(request):
    user = request.user_obj
    context = _points_dashboard_context(request, user)
    if user.user_type == "doctor":
        context["sidebar_active"] = "points"
        return render(request, "doctor_rewards.html", context)
    return render(request, "rewards.html", context)


@dashboard_login_required
def hospital_rewards(request):
    """Render the dedicated Hospital Rewards page."""
    user = request.user_obj
    if user.user_type == "doctor":
        context = _points_dashboard_context(request, user)
        context["sidebar_active"] = "rewards"
        return render(request, "doctor_rewards.html", context)
    context = get_common_context(request, user)
    context["sidebar_active"] = "rewards"
    available_coupons = list(
        Coupon.objects.select_related("category", "brand_name")
        .filter(validity__gte=timezone.localdate())
        .order_by("-created_at")[:12]
    )

    def reward_item(coupon):
        return {
            "id": coupon.id,
            "title": coupon.title,
            "description": coupon.description,
            "category": coupon.category.name if coupon.category else "",
            "brand": coupon.brand_name.name if coupon.brand_name else "",
            "code": coupon.code,
            "copy_count": coupon.copy_count,
        }

    context["new_coupons"] = [reward_item(coupon) for coupon in available_coupons[:9]]
    context["popular_coupons"] = [
        reward_item(coupon)
        for coupon in sorted(available_coupons, key=lambda item: (-item.redeemed_count, -item.copy_count))[:6]
    ]
    return render(request, "rewards.html", context)


@require_POST
@dashboard_login_required
def record_coupon_copy(request):
    try:
        payload = json.loads(request.body or "{}")
        coupon_id = payload.get("coupon_id")
        if not coupon_id:
            return JsonResponse({"error": "Coupon ID is required."}, status=400)

        with transaction.atomic():
            coupon = Coupon.objects.select_for_update().filter(
                pk=coupon_id,
                validity__gte=timezone.localdate(),
            ).first()
            if coupon is None:
                return JsonResponse({"error": "This coupon is unavailable or expired."}, status=404)
            coupon.copy_count = F("copy_count") + 1
            coupon.save(update_fields=["copy_count"])
            coupon.refresh_from_db(fields=["copy_count"])

        return JsonResponse({"coupon_id": coupon.id, "copy_count": coupon.copy_count})
    except (TypeError, ValueError, json.JSONDecodeError):
        return JsonResponse({"error": "Invalid coupon copy request."}, status=400)

@dashboard_login_required
def get_coupon_data(request, is_popular=False):
    user = request.user_obj
    try:
        query = request.GET.get('search', '').strip().lower()
        date_range = request.GET.get('daterange', '').strip().lower()
        start_date_str = request.GET.get('start_date', '').strip()
        end_date_str = request.GET.get('end_date', '').strip()
        page = int(request.GET.get('page', 1))
        limit = int(request.GET.get('limit', 4))  # default 4 per page

        now = timezone.now()
        coupons = Coupon.objects.select_related('category', 'brand_name').filter(
            validity__gte=timezone.localdate()
        )

        if query:
            coupons = coupons.filter(
                Q(title__icontains=query) |
                Q(code__icontains=query) |
                Q(category__name__icontains=query) |
                Q(brand_name__name__icontains=query)
            )

        if date_range == "1 week":
            coupons = coupons.filter(created_at__gte=now - datetime.timedelta(weeks=1))
        elif date_range == "1 month":
            coupons = coupons.filter(created_at__gte=now - datetime.timedelta(days=30))
        elif date_range == "1 year":
            coupons = coupons.filter(created_at__gte=now - datetime.timedelta(days=365))
        elif start_date_str or end_date_str:
            start_date = parse_date(start_date_str)
            end_date = parse_date(end_date_str)
            if not start_date or not end_date or end_date < start_date:
                return JsonResponse({"html": "", "error": "Invalid date format."})
            coupons = coupons.filter(created_at__date__range=(start_date, end_date))

        if is_popular:
            coupons = coupons.order_by('-redeemed_count')
        else:
            coupons = coupons.order_by('-created_at')

        paginator = Paginator(coupons, limit)
        page_obj = paginator.get_page(page)

        claimed_ids = set()
        if user:
            claimed_ids = set(
                CouponClaimed.objects.filter(user=user, coupon__in=page_obj).values_list('coupon_id', flat=True)
            )

        data_list = []
        coupons_to_update = []
        # redemption_counts = {
        #     row["coupon_code"]: row["count"]
        #     for row in UserPurchase.objects.filter(
        #         coupon_code__in=[coupon.code for coupon in page_obj]
        #     )
        #     .values("coupon_code")
        #     .annotate(count=Count("id"))
        # }
        redemption_counts = {
            row["coupon_code"]: row["count"]
            for row in UserPurchase.objects.filter(
               coupon_code__in=[coupon.code for coupon in page_obj],
               payment_status__iexact="success"
            )
            .values("coupon_code")
            .annotate(count=Count("id"))
        }
        for c in page_obj:
            redeemed = redemption_counts.get(c.code, 0)
            if c.redeemed_count != redeemed:
                c.redeemed_count = redeemed
                coupons_to_update.append(c)

            max_redemptions = c.max_redemptions or 100
            percent_used = min(100, int((redeemed / max_redemptions) * 100)) if max_redemptions else 0

            item = {
                "title": c.title[:20] if is_popular else c.title,
                "id": c.id,
                "description": c.description[:120] if is_popular else c.description,
                "category": c.category.name if c.category else "",
                "brand_name": c.brand_name.name if c.brand_name else "",
                "code": c.code,
                "redeemed_count": redeemed,
                "max_redemptions": max_redemptions,
                "percent_used": percent_used,
                "is_claimed": c.id in claimed_ids,
                "is_exhausted": redeemed >= max_redemptions,
                "image_url": (
                    default_storage.url(c.image)
                    if c.image and default_storage.exists(c.image) else ""
                ),
            }
            data_list.append(item)

        if coupons_to_update:
            Coupon.objects.bulk_update(coupons_to_update, ['redeemed_count'])

        context = {"coupons" if is_popular else "products": data_list}
        context.update(get_common_context(request, user))
        html = render_to_string(
            "partials/coupon_card_layout.html" if is_popular else "partials/coupon_cards.html",
            context
        )

        return JsonResponse({
            "html": html,
            "pagination": {
                "page": page_obj.number,
                "num_pages": paginator.num_pages
            }
        })

    except Exception as e:
        return JsonResponse({"html": "", "error": str(e)})

@require_GET
def get_coupon_cards(request):
    return get_coupon_data(request, is_popular=False)

@require_GET
def get_popular_coupon_cards(request):
    return get_coupon_data(request, is_popular=True)


@dashboard_login_required
@require_GET
def get_points_chart_data(request):
    user = request.user_obj
    date_filter = request.GET.get("date_filter", "last_week")
    today = timezone.localdate()
    start_date = parse_date(request.GET.get("start_date", ""))
    end_date = parse_date(request.GET.get("end_date", ""))

    if date_filter == "custom":
        if not start_date or not end_date or end_date < start_date:
            return JsonResponse({"error": "Select a valid date range."}, status=400)
    else:
        days = {"last_week": 7, "last_month": 30, "last_year": 365}.get(date_filter)
        if not days:
            return JsonResponse({"error": "Invalid date filter."}, status=400)
        start_date, end_date = today - datetime.timedelta(days=days - 1), today

    if (end_date - start_date).days > 3650:
        return JsonResponse({"error": "Date range is too large."}, status=400)

    dates = [start_date + datetime.timedelta(days=i) for i in range((end_date - start_date).days + 1)]
    chart_types = get_common_context(request, user).get("chart_action_types", [])
    chart_data = {name: [0] * len(dates) for name in chart_types}
    for name in chart_types:
        action_ids = PointsActionType.objects.filter(build_points_action_query(name)).values_list("id", flat=True)
        rows = (PointsHistory.objects.filter(user=user, action_type_id__in=action_ids,
                    timestamp__date__range=(start_date, end_date))
                .values("timestamp__date").annotate(total=Sum("points")))
        totals = {row["timestamp__date"]: row["total"] or 0 for row in rows}
        chart_data[name] = [totals.get(day, 0) for day in dates]

    return JsonResponse({"labels": [day.strftime("%d/%m") for day in dates], "chart_data": chart_data})

@require_GET
def points_history_view(request):
    context = filter_points(request)
    return render(request, 'partials/points_table.html', context)

@require_GET
def ajax_filtered_points(request):
    context = filter_points(request)
    return render(request, 'partials/points_table.html', context)

@dashboard_login_required
def filter_points(request):
    user = request.user_obj
    today = timezone.now().date()

    search_query = request.GET.get('search', '').strip().lower()
    date_filter = request.GET.get('date_filter', '')
    start_date = request.GET.get('start_date')
    end_date = request.GET.get('end_date')
    page = request.GET.get('page', 1)
    # Base queryset
    history_queryset = PointsHistory.objects.filter(user=user).select_related('action_type')

    # Apply date filtering
    if date_filter == 'last_week':
        last_week = today - datetime.timedelta(days=7)
        history_queryset = history_queryset.filter(timestamp__date__gte=last_week)
    elif date_filter == 'last_month':
        last_month = today - datetime.timedelta(days=30)
        history_queryset = history_queryset.filter(timestamp__date__gte=last_month)
    elif date_filter == 'last_year':
        last_year = today - datetime.timedelta(days=365)
        history_queryset = history_queryset.filter(timestamp__date__gte=last_year)
    elif date_filter == 'custom' and start_date and end_date:
        try:
            start_dt = datetime.datetime.strptime(start_date, '%Y-%m-%d').date()
            end_dt = datetime.datetime.strptime(end_date, '%Y-%m-%d').date()
            history_queryset = history_queryset.filter(timestamp__date__range=(start_dt, end_dt))
        except ValueError:
            pass  # invalid date inputs are ignored

    # Search filtering
    if search_query:
        history_queryset = history_queryset.filter(
            Q(action_type__action_type__icontains=search_query)
        )

    history_queryset = history_queryset.order_by('-timestamp')

    # Pagination
    paginator = Paginator(history_queryset, 5)  # 10 items per page
    page_obj = paginator.get_page(page)

    history_data = [
        {
            'timestamp': h.timestamp.strftime('%d/%m/%y, %H:%M'),
            'action_type': h.action_type.action_type.title(),
            'points': h.points,
        }
        for h in page_obj
    ]

    return {
        'data': history_data,
        'page_obj': page_obj,
        **get_common_context(request, user)
    }

@require_POST
@dashboard_login_required
def claim_coupon(request):
    try:
        data = json.loads(request.body)
        coupon_id = data.get('coupon_id')
        user = getattr(request, 'user_obj', None)

        if not user:
            return JsonResponse({'status': 'unauthorized', 'message': 'Please log in to claim coupons.'}, status=401)

        if not coupon_id:
            return JsonResponse({'status': 'error', 'message': 'Coupon ID is required.'}, status=400)

        with transaction.atomic():
            # Lock the coupon row to prevent concurrent race conditions
            coupon = Coupon.objects.select_for_update().filter(id=coupon_id).first()
            if not coupon:
                return JsonResponse(
                    {'status': 'coupon_not_found', 'message': 'Coupon not found.'},
                    status=404,
                )
            if coupon.validity < timezone.localdate():
                return JsonResponse(
                    {'status': 'expired', 'message': 'This coupon has expired.'},
                    status=410,
                )
            # current_redeemed = UserPurchase.objects.filter(
            #     coupon_code=coupon.code
            # ).count()
            current_redeemed = UserPurchase.objects.filter(
                coupon_code=coupon.code,
                payment_status__iexact="success"
            ).count()
            # Prevent duplicate claim by the same user
            if CouponClaimed.objects.filter(user=user, coupon=coupon).exists():
                max_redemptions = coupon.max_redemptions or 100
                percent_used = min(100, int((current_redeemed / max_redemptions) * 100)) if max_redemptions else 0

                return JsonResponse({
                    'status': 'already_claimed',
                    'message': 'You have already claimed this coupon.',
                    'coupon_id': coupon.id,
                    'code': coupon.code,
                    'redeemed_count': current_redeemed,
                    'max_redemptions': max_redemptions,
                    'percent_used': percent_used,
                })

            # Check if coupon has reached maximum redemptions
            max_redemptions = coupon.max_redemptions or 100

            if current_redeemed >= max_redemptions:
                return JsonResponse({
                    'status': 'limit_reached',
                    'message': 'Coupon redemption limit reached.',
                    'coupon_id': coupon.id,
                    'code': coupon.code,
                    'redeemed_count': current_redeemed,
                    'max_redemptions': max_redemptions,
                    'percent_used': 100,
                })

            # Create claim record
            CouponClaimed.objects.create(
                user=user,
                coupon=coupon,
                expiry_date=coupon.validity
            )

            percent_used = min(100, int((current_redeemed / max_redemptions) * 100)) if max_redemptions else 0

            return JsonResponse({
                'status': 'success',
                'message': 'Coupon claimed successfully!',
                'coupon_id': coupon.id,
                'code': coupon.code,
                'redeemed_count': current_redeemed,
                'max_redemptions': max_redemptions,
                'percent_used': percent_used,
            })

    except Coupon.DoesNotExist:
        return JsonResponse({'status': 'coupon_not_found', 'message': 'Coupon not found.'}, status=404)
    except Exception as e:
        return JsonResponse({'status': 'error', 'message': str(e)}, status=400)

@dashboard_login_required
def get_claimed_coupons(request):
    try:
        user = request.user_obj
        search = request.GET.get('search', '').strip()
        start_date = request.GET.get('start_date')
        end_date = request.GET.get('end_date')
        date_range = request.GET.get('date_range', '').lower()
        page = request.GET.get('page', 1)

        claimed_qs = CouponClaimed.objects.filter(user=user).select_related(
            'coupon__category', 'coupon__brand_name'
        )

        # Search
        if search:
            claimed_qs = claimed_qs.filter(
                Q(coupon__title__icontains=search) |
                Q(coupon__code__icontains=search) |
                Q(coupon__category__name__icontains=search) |
                Q(coupon__brand_name__name__icontains=search)
            )

        # Normalize date_range
        if date_range:
            date_range = date_range.strip().lower()
            today = timezone.now().date()

            if date_range == "1 week":
                claimed_qs = claimed_qs.filter(date_claimed__date__gte=today - datetime.timedelta(weeks=1))
            elif date_range == "1 month":
                claimed_qs = claimed_qs.filter(date_claimed__date__gte=today - datetime.timedelta(days=30))
            elif date_range == "1 year":
                claimed_qs = claimed_qs.filter(date_claimed__date__gte=today - datetime.timedelta(days=365))


        # Start Date Filter
        if start_date:
            try:
                start = parse_date(start_date)
                if start:
                    claimed_qs = claimed_qs.filter(date_claimed__date__gte=start)
            except Exception as e: 
                return JsonResponse({"error": f"Error occurred - Invalid start date: {str(e)}"}, status=500)

        # End Date Filter
        if end_date:
            try:
                end = parse_date(end_date)
                if end:
                    claimed_qs = claimed_qs.filter(date_claimed__date__lte=end)
            except Exception as e:
                return JsonResponse({"error": f"Error occurred - Invalid end date: {str(e)}"}, status=500)

        paginator = Paginator(claimed_qs.order_by('-date_claimed'), 5)
        try:
            page_obj = paginator.get_page(page)
        except Exception:
            page_obj = paginator.page(1)

        html = render_to_string("partials/coupon_claimed_table.html", {
            "claimed_coupons": page_obj
        })

        pagination_html = render_to_string("partials/coupon_claimed_pagination.html", {
            "page_obj": page_obj,
            **get_common_context(request, user)
        })

        return JsonResponse({"html": html, "pagination": pagination_html})
    
    except Exception as e:
        return JsonResponse({"error": f"Error occurred: {str(e)}"}, status=500)
