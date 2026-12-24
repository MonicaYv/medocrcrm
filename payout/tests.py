from datetime import date, timedelta
from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import Mock, patch

from django.test import RequestFactory, SimpleTestCase
from django.utils import timezone

from appointments.models import HospitalAppointmentStatus
from reports.revenue import (
    hospital_cancelled_revenue_appointments,
    hospital_revenue_appointments,
)

from .views import (
    _doctor_mode_label,
    _doctor_transaction,
    _earnings_range,
    _earnings_range_display,
    _export_sections,
    hospital_earnings_export,
    _safe_spreadsheet_cell,
    _serialize_earning,
    _serialize_payout_method,
    _serialize_doctor_payout_method,
)


class EarningsRangeTests(SimpleTestCase):
    def setUp(self):
        self.factory = RequestFactory()

    def test_last_seven_days_includes_today_and_six_prior_days(self):
        request = self.factory.get("/payout/hospital/earnings-data/", {"range": "7"})

        start, end, label = _earnings_range(request)

        self.assertEqual(end, timezone.localdate())
        self.assertEqual(start, end - timedelta(days=6))
        self.assertEqual(label, "Last 7 days")

    def test_week_preset_matches_reports_last_seven_days(self):
        request = self.factory.get("/payout/hospital/earnings-data/", {"range": "week"})

        start, end, label = _earnings_range(request)

        self.assertEqual(end - start, timedelta(days=6))
        self.assertEqual(label, "Last 7 days")

    def test_default_date_range_is_this_month(self):
        request = self.factory.get("/payout/hospital/earnings-data/")

        start, end, label = _earnings_range(request)

        self.assertEqual(start, end.replace(day=1))
        self.assertEqual(end, timezone.localdate())
        self.assertEqual(label, "This Month")

    def test_week_range_label_uses_reports_date_format(self):
        self.assertEqual(
            _earnings_range_display(date(2026, 12, 3), date(2026, 12, 9), "Last 7 days"),
            "Last 7 days: 3–9 Dec 2026",
        )

    def test_custom_range_sorts_reversed_dates_like_reports(self):
        request = self.factory.get(
            "/payout/hospital/earnings-data/",
            {"from": "2026-09-10", "to": "2026-09-09"},
        )

        start, end, label = _earnings_range(request)

        self.assertEqual(start.isoformat(), "2026-09-09")
        self.assertEqual(end.isoformat(), "2026-09-10")
        self.assertEqual(label, "Custom Range")

    def test_custom_range_requires_both_dates(self):
        request = self.factory.get(
            "/payout/hospital/earnings-data/", {"from": "2026-09-10"}
        )

        with self.assertRaisesMessage(ValueError, "both start and end"):
            _earnings_range(request)


class EarningsExportTests(SimpleTestCase):
    factory = RequestFactory()

    def test_earnings_summary_does_not_invent_payment_or_settlement_values(self):
        data = {
            "transactions": [],
            "stats": {
                "gross": 1250.0,
                "revenueBookingCount": 2,
                "averageRevenuePerBooking": 625.0,
                "completedCount": 1,
                "cancelledRevenue": 100.0,
                "reportedRevenue": 1800.0,
            },
            "categoryRows": [],
            "serviceRows": [],
        }

        sections = _export_sections(data, "earnings", {"total"})

        self.assertEqual(
            sections[0][2],
            [
                ["Completed service earnings", 1250.0],
                ["Average completed earnings per booking", 625.0],
                ["Completed bookings", 1],
                ["Reported revenue (accepted + completed)", 1800.0],
                ["Revenue bookings", 2],
                ["Customer payment status", "Not tracked"],
                ["Net after fees and settlement", "Not tracked"],
            ],
        )

    def test_spreadsheet_cells_neutralize_formula_prefixes(self):
        self.assertEqual(_safe_spreadsheet_cell("=SUM(A1:A2)"), "'=SUM(A1:A2)")
        self.assertEqual(_safe_spreadsheet_cell("General Medicine"), "General Medicine")

    def test_payout_method_response_only_exposes_account_last_four(self):
        method = SimpleNamespace(
            pk=4,
            bank_name="Example Bank",
            account_holder_name="Example Hospital",
            account_last4="4821",
            account_number="12345678904821",
            ifsc_code="EXAM0001234",
            account_type="Savings",
            status="Pending verification",
            is_default=True,
        )

        result = _serialize_payout_method(method)

        self.assertEqual(result["last4"], "4821")
        self.assertNotIn("account_number", result)

    def test_doctor_payout_method_response_only_exposes_account_last_four(self):
        method = SimpleNamespace(
            pk=7,
            bank_name="Example Bank",
            account_holder_name="Example Doctor",
            account_last4="7391",
            ifsc_code="EXAM0001234",
            account_type="Savings",
            status="Pending verification",
            is_default=True,
        )

        result = _serialize_doctor_payout_method(method)

        self.assertEqual(result["last4"], "7391")
        self.assertNotIn("account_number", result)

    def test_doctor_transaction_uses_completed_bid_value_and_patient_profile(self):
        appointment = SimpleNamespace(
            pk=42,
            user_id=9,
            user=SimpleNamespace(
                userprofile=SimpleNamespace(
                    first_name="Jane",
                    last_name="Doe",
                )
            ),
            consultation_type="video_call",
        )
        bid = SimpleNamespace(
            pk=13,
            appointment=appointment,
            total_bid_amount=Decimal("1250.00"),
            bid_status="completed",
            updated_at=timezone.now(),
        )

        result = _doctor_transaction(bid)

        self.assertEqual(result["patient"], "Jane Doe")
        self.assertEqual(result["mode"], "Video Call")
        self.assertEqual(result["gross"], 1250.0)
        self.assertEqual(result["status"], "Completed")
        self.assertIsNone(result["commission"])
        self.assertIsNone(result["net"])

    def test_hospital_earning_payment_amount_controls_cleared_status(self):
        appointment = SimpleNamespace(
            pk=42,
            user_id=9,
            user=SimpleNamespace(
                userprofile=SimpleNamespace(
                    first_name="Jane",
                    last_name="Doe",
                )
            ),
            service_type=SimpleNamespace(name="General Medicine"),
            description=None,
            category=None,
            accepted_total_amount=None,
            accepted_bid=SimpleNamespace(total_bid_amount=Decimal("1250.00")),
            status=HospitalAppointmentStatus.ACCEPTED,
            updated_at=timezone.now(),
        )

        result = _serialize_earning(appointment)

        self.assertEqual(result["amount"], 1250.0)
        self.assertEqual(result["status"], "Cleared")

    def test_hospital_earning_without_payment_is_pending_clearance(self):
        appointment = SimpleNamespace(
            pk=43,
            user_id=10,
            user=SimpleNamespace(
                userprofile=SimpleNamespace(
                    first_name="John",
                    last_name="Doe",
                )
            ),
            service_type=SimpleNamespace(name="General Medicine"),
            description=None,
            category=None,
            accepted_total_amount=None,
            accepted_bid=None,
            status=HospitalAppointmentStatus.COMPLETED,
            updated_at=timezone.now(),
        )

        result = _serialize_earning(appointment)

        self.assertEqual(result["amount"], 0)
        self.assertEqual(result["status"], "Pending clearance")

    def test_doctor_mode_label_normalizes_known_values(self):
        self.assertEqual(_doctor_mode_label("clinic_visit"), "Clinic Visit")
        self.assertEqual(_doctor_mode_label("voice-call"), "Voice Call")

    def test_transaction_exports_generate_each_supported_file_format(self):
        data = {
            "hospitalName": "Example Hospital",
            "range": {"label": "Last 7 Days"},
            "transactions": [
                {
                    "id": "APT-000001",
                    "ts": "2026-09-10T10:00:00",
                    "patient": "Example Patient",
                    "service": "Consultation",
                    "amount": 1250,
                    "status": "Completed",
                    "booking": "BK-HSP-000001",
                }
            ],
        }
        raw_view = hospital_earnings_export.__wrapped__.__wrapped__

        with patch("payout.views._hospital_for_request", return_value=object()):
            with patch(
                "payout.views._earnings_range",
                return_value=(timezone.localdate(), timezone.localdate(), "Last 7 Days"),
            ):
                with patch("payout.views._hospital_earnings_data", return_value=data):
                    for file_format, content_type in (
                        ("csv", "text/csv"),
                        ("xlsx", "application/vnd.openxmlformats-officedocument"),
                        ("pdf", "application/pdf"),
                    ):
                        with self.subTest(file_format=file_format):
                            request = self.factory.get(
                                "/payout/hospital/earnings-export/",
                                {"type": "transactions", "range": "7", "format": file_format},
                            )

                            response = raw_view(request)

                            self.assertEqual(response.status_code, 200)
                            self.assertIn(content_type, response["Content-Type"])
                            self.assertIn("." + file_format, response["Content-Disposition"])
                            self.assertTrue(response.content)


class SharedHospitalRevenueTests(SimpleTestCase):
    def test_revenue_and_cancelled_sets_match_reports_status_rules(self):
        hospital = object()
        revenue_queryset = Mock()
        cancelled_queryset = Mock()

        hospital_revenue_appointments(revenue_queryset, hospital)
        hospital_cancelled_revenue_appointments(cancelled_queryset, hospital)

        revenue_queryset.filter.assert_called_once_with(
            accepted_hospital=hospital,
            status__in=(
                HospitalAppointmentStatus.ACCEPTED,
                HospitalAppointmentStatus.COMPLETED,
            ),
        )
        cancelled_queryset.filter.assert_called_once_with(
            accepted_hospital=hospital,
            status__in=(
                HospitalAppointmentStatus.CANCELLED,
                HospitalAppointmentStatus.NO_SHOW,
            ),
        )
