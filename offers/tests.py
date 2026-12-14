from datetime import date, datetime, time, timezone as datetime_timezone
from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import patch

from django.test import SimpleTestCase, override_settings
from django.utils import timezone

from .views import (
    _autobid_is_enabled,
    _local_datetime,
    _parse_bid_fields,
    _validate_auto_bid_settings,
)


class HospitalOfferValidationTests(SimpleTestCase):
    def test_local_datetime_accepts_naive_and_converts_aware_values(self):
        naive = datetime(2026, 9, 29, 9, 0)
        aware = datetime(2026, 9, 29, 9, 0, tzinfo=datetime_timezone.utc)

        self.assertEqual(_local_datetime(naive), naive)
        self.assertEqual(_local_datetime(aware).hour, 14)
        self.assertEqual(_local_datetime(aware).minute, 30)

    def test_bid_fields_accept_valid_amount_date_and_time(self):
        amount, available_date, available_time, details, error = _parse_bid_fields({
            "bid_amount": "1250.50",
            "available_date": "2026-09-29",
            "available_time": "9:00 AM",
            "department": "Outpatient Block",
            "remarks": "Available for the requested service.",
        })

        self.assertIsNone(error)
        self.assertEqual(amount, Decimal("1250.50"))
        self.assertEqual(available_date, date(2026, 9, 29))
        self.assertEqual(available_time, time(9, 0))
        self.assertEqual(details, ("Outpatient Block", "Available for the requested service."))

    def test_bid_fields_reject_invalid_amount_or_date(self):
        _, _, _, _, amount_error = _parse_bid_fields({"bid_amount": "not-a-number"})
        _, _, _, _, non_finite_error = _parse_bid_fields({"bid_amount": "NaN"})
        _, _, _, _, date_error = _parse_bid_fields({"available_date": "29/09/2026"})

        self.assertEqual(amount_error, "Enter a valid bid amount.")
        self.assertEqual(non_finite_error, "Bid amount must be greater than zero.")
        self.assertEqual(date_error, "Choose a valid available date.")

    def test_auto_bid_settings_validate_limits_and_days(self):
        valid, error = _validate_auto_bid_settings({
            "visitHospital": True,
            "radiusKm": 15,
            "maxDailyBids": 10,
            "availableDays": ["Mon", "Wed", "Fri"],
            "startTime": "09:00 AM",
            "endTime": "09:00 PM",
        })
        invalid, invalid_error = _validate_auto_bid_settings({
            "maxDailyBids": 51,
            "availableDays": ["Funday"],
        })

        self.assertIsNone(error)
        self.assertEqual(valid["maxDailyBids"], 10)
        self.assertIsNone(invalid)
        self.assertEqual(invalid_error, "Maximum auto bids per day must be between 1 and 50.")


class AutoBidExpiryTests(SimpleTestCase):
    def setUp(self):
        self.doctor = SimpleNamespace(id=1)
        self.query = SimpleNamespace(
            order_by=lambda *_args: SimpleNamespace(
                first=lambda: self.subscription
            )
        )

    @override_settings(USE_TZ=True, TIME_ZONE="Asia/Kolkata")
    @patch("offers.views.SellerSubscription.objects.filter")
    @patch("offers.views.timezone.now")
    def test_naive_future_expiry_uses_current_timezone(
        self, now, filter_subscriptions
    ):
        self.subscription = SimpleNamespace(
            autobid_enabled=True,
            expiry_date=datetime(2026, 12, 10, 12, 0),
        )
        filter_subscriptions.return_value = self.query
        now.return_value = timezone.make_aware(datetime(2026, 12, 9, 12, 0))

        self.assertTrue(_autobid_is_enabled(self.doctor))

    @patch("offers.views.SellerSubscription.objects.filter")
    @patch("offers.views.timezone.now")
    def test_none_expiry_date_remains_enabled(
        self, now, filter_subscriptions
    ):
        self.subscription = SimpleNamespace(
            autobid_enabled=True,
            expiry_date=None,
        )
        filter_subscriptions.return_value = self.query

        self.assertTrue(_autobid_is_enabled(self.doctor))
        now.assert_not_called()
