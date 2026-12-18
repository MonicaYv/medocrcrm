from datetime import date
from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import Mock, patch

from django.test import RequestFactory, SimpleTestCase, TestCase, override_settings
from django.template.loader import render_to_string

from registration.models import User
from dashboard.models import Notification
from dashboard.notifications import create_notification

from .utils import POINTS_ACTION_ALIASES
from .views import (
    build_image_media_url,
    build_media_url,
    format_hospital_visit_mode,
    get_wallet_balance,
    get_dashboard_appointment_date_range,
    parse_pharmacy_overview_range,
)


@override_settings(MEDIA_URL="/document/")
class BuildMediaUrlTests(SimpleTestCase):
    def test_builds_document_url_for_stored_coupon_image_path(self):
        url = build_media_url("advertiser_docs/coupon_images/coupon.jpg")

        self.assertEqual(url, "/document/advertiser_docs/coupon_images/coupon.jpg")

    def test_strips_existing_media_prefix(self):
        url = build_media_url("document/advertiser_docs/coupon_images/coupon.jpg")

        self.assertEqual(url, "/document/advertiser_docs/coupon_images/coupon.jpg")

    def test_leaves_absolute_urls_unchanged(self):
        self.assertEqual(build_media_url("/document/coupon.jpg"), "/document/coupon.jpg")
        self.assertEqual(build_media_url("https://example.com/coupon.jpg"), "https://example.com/coupon.jpg")

    def test_build_image_media_url_normalizes_windows_paths(self):
        self.assertEqual(
            build_image_media_url(r"hospital_docs\hospital_photo\hospital.jpg"),
            "/document/hospital_docs/hospital_photo/hospital.jpg",
        )

    def test_build_image_media_url_rejects_non_image_files(self):
        self.assertEqual(
            build_image_media_url("hospital_docs/hospital_photo/license.pdf"),
            "",
        )


class PointsChartDataTests(SimpleTestCase):
    def test_coupon_aliases_include_plural_action_name(self):
        self.assertIn("Coupons", POINTS_ACTION_ALIASES["Coupon"])


class WalletBalanceTests(SimpleTestCase):
    @patch("dashboard.views.WalletTransaction.objects.filter")
    def test_reads_latest_database_balance_with_primary_key_tiebreaker(self, filter_transactions):
        queryset = Mock()
        queryset.order_by.return_value.first.return_value = SimpleNamespace(
            current_balance=Decimal("125.50")
        )
        filter_transactions.return_value = queryset
        user = SimpleNamespace(id=1)

        self.assertEqual(get_wallet_balance(user), Decimal("125.50"))
        filter_transactions.assert_called_once_with(user=user)
        queryset.order_by.assert_called_once_with("-created_at", "-pk")

    @patch("dashboard.views.WalletTransaction.objects.filter")
    def test_returns_zero_when_user_has_no_wallet_transactions(self, filter_transactions):
        queryset = Mock()
        queryset.order_by.return_value.first.return_value = None
        filter_transactions.return_value = queryset

        self.assertEqual(get_wallet_balance(SimpleNamespace(id=1)), Decimal("0.00"))


class WalletHeaderTests(SimpleTestCase):
    @override_settings(
        STATICFILES_STORAGE="django.contrib.staticfiles.storage.StaticFilesStorage"
    )
    def test_wallet_icon_links_to_advance_page(self):
        rendered = render_to_string(
            "dashboard/header.html",
            {
                "border": "blue",
                "text": "blue",
                "user": SimpleNamespace(user_type="doctor"),
            },
        )

        self.assertIn('href="/dashboard/advance/" class="relative"', rendered)


class HospitalVisitModeTests(SimpleTestCase):
    def test_formats_known_visit_mode_values(self):
        self.assertEqual(format_hospital_visit_mode("home-service"), "Home Visit")
        self.assertEqual(format_hospital_visit_mode("hospital_visit"), "Hospital Visit")

    def test_handles_missing_visit_mode(self):
        self.assertEqual(format_hospital_visit_mode(None), "Not specified")


class SellerNotificationIsolationTests(TestCase):
    def test_each_seller_type_creates_only_for_its_user(self):
        lab_user = User.objects.create(
            email="lab-notification@example.com",
            phone_number="9000000001",
            user_type="lab",
        )
        doctor_user = User.objects.create(
            email="doctor-notification@example.com",
            phone_number="9000000002",
            user_type="doctor",
        )
        pharmacy_user = User.objects.create(
            email="pharmacy-notification@example.com",
            phone_number="9000000003",
            user_type="pharmacy",
        )

        create_notification(lab_user, "Lab bid", "Lab bid notification", "lab_bid", 101)
        create_notification(doctor_user, "Doctor bid", "Doctor bid notification", "doctor_bid", 102)
        create_notification(pharmacy_user, "Pharmacy bid", "Pharmacy bid notification", "pharmacy_bid", 103)

        self.assertEqual(
            Notification.objects.filter(user=lab_user).count(),
            1,
        )
        self.assertEqual(
            Notification.objects.filter(user=doctor_user).count(),
            1,
        )
        self.assertEqual(
            Notification.objects.filter(user=pharmacy_user).count(),
            1,
        )

    def test_document_reupload_creates_new_notification(self):
        user = User.objects.create(
            email="document-notification@example.com",
            phone_number="9000000004",
            user_type="hospital",
        )
        first = create_notification(
            user,
            "Document updated",
            "Document uploaded",
            "document",
            501,
        )
        second = create_notification(
            user,
            "Document updated",
            "Document uploaded",
            "document",
            502,
        )

        self.assertIsNotNone(first)
        self.assertIsNotNone(second)
        self.assertEqual(
            Notification.objects.filter(user=user, reference_type="document").count(),
            2,
        )


class DashboardAppointmentDateRangeTests(SimpleTestCase):
    def setUp(self):
        self.factory = RequestFactory()
        self.today = date(2026, 10, 16)

    def test_week_filter_returns_last_seven_days(self):
        request = self.factory.get("/", {"date_filter": "week"})

        self.assertEqual(
            get_dashboard_appointment_date_range(request, self.today),
            ("week", date(2026, 10, 10), self.today),
        )

    def test_month_filter_starts_on_the_first_day_of_this_month(self):
        request = self.factory.get("/", {"date_filter": "month"})

        self.assertEqual(
            get_dashboard_appointment_date_range(request, self.today),
            ("month", date(2026, 10, 1), self.today),
        )

    def test_custom_filter_sorts_reversed_dates(self):
        request = self.factory.get(
            "/",
            {
                "date_filter": "custom",
                "start_date": "2026-10-15",
                "end_date": "2026-10-12",
            },
        )

        self.assertEqual(
            get_dashboard_appointment_date_range(request, self.today),
            ("custom", date(2026, 10, 12), date(2026, 10, 15)),
        )

    def test_invalid_custom_dates_fall_back_to_today(self):
        request = self.factory.get(
            "/",
            {"date_filter": "custom", "start_date": "invalid"},
        )

        self.assertEqual(
            get_dashboard_appointment_date_range(request, self.today),
            ("today", self.today, self.today),
        )


class PharmacyOverviewDateRangeTests(SimpleTestCase):
    def setUp(self):
        self.today = date(2026, 10, 21)

    def test_week_filter_includes_today_and_previous_six_days(self):
        self.assertEqual(
            parse_pharmacy_overview_range("week", "", "", self.today),
            (date(2026, 10, 15), self.today),
        )

    def test_month_filter_includes_today_and_previous_twenty_nine_days(self):
        self.assertEqual(
            parse_pharmacy_overview_range("month", "", "", self.today),
            (date(2026, 9, 22), self.today),
        )

    def test_custom_filter_sorts_reversed_dates(self):
        self.assertEqual(
            parse_pharmacy_overview_range(
                "custom", "2026-10-20", "2026-10-12", self.today
            ),
            (date(2026, 10, 12), date(2026, 10, 20)),
        )

    def test_custom_filter_requires_both_valid_dates(self):
        with self.assertRaises(ValueError):
            parse_pharmacy_overview_range(
                "custom", "2026-10-12", "", self.today
            )
