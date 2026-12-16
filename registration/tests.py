from types import SimpleNamespace
from unittest.mock import Mock, patch

from django.test import TestCase

from registration.views import get_login_redirect, identify_duplicate_kyc_field


class DuplicateKycFieldIdentificationTests(TestCase):
    def test_email_duplicate_message(self):
        field, message = identify_duplicate_kyc_field(
            'duplicate key value violates unique constraint "registration_user_email_key"'
        )

        self.assertEqual(field, "email")
        self.assertEqual(message, "Email already exists.")

    def test_phone_duplicate_message(self):
        field, message = identify_duplicate_kyc_field(
            'Key (phone_number)=(9999999999) already exists.'
        )

        self.assertEqual(field, "phone_number")
        self.assertEqual(message, "Phone number already exists.")

    def test_registration_number_duplicate_message(self):
        field, message = identify_duplicate_kyc_field(
            'duplicate key value violates unique constraint "registration_hospitalprofile_registration_no_key"'
        )

        self.assertEqual(field, "registration_number")
        self.assertEqual(message, "Registration number already exists.")

    def test_generic_duplicate_without_known_field(self):
        self.assertIsNone(
            identify_duplicate_kyc_field(
                'duplicate key value violates unique constraint "registration_unknown_field_key"'
            )
        )


class DoctorLoginRedirectTests(TestCase):
    @patch("registration.views.check_doctor_kyc")
    def test_completed_doctor_profile_skips_kyc_and_marks_user_complete(self, check_kyc):
        user = SimpleNamespace(
            id=1,
            user_type="doctor",
            kyc_completed=False,
            save=Mock(),
        )
        check_kyc.return_value = {
            "kyc_required": False,
            "redirect": "/dashboard/",
        }

        redirect_url = get_login_redirect(user)

        self.assertEqual(redirect_url, "/dashboard/")
        self.assertTrue(user.kyc_completed)
        check_kyc.assert_called_once_with(user.id)
        user.save.assert_called_once_with(update_fields=["kyc_completed"])

    @patch("registration.views.check_doctor_kyc")
    def test_incomplete_doctor_profile_still_requires_kyc(self, check_kyc):
        user = SimpleNamespace(
            id=1,
            user_type="doctor",
            kyc_completed=True,
        )
        check_kyc.return_value = {
            "kyc_required": True,
            "redirect": "/doctor-kyc/",
        }

        redirect_url = get_login_redirect(user)

        self.assertEqual(redirect_url, "/doctor-kyc/")
        check_kyc.assert_called_once_with(user.id)


class LabAndPharmacyLoginRedirectTests(TestCase):
    @patch("registration.views.check_lab_kyc")
    def test_completed_lab_profile_skips_kyc_and_marks_user_complete(self, check_kyc):
        user = SimpleNamespace(
            id=1,
            user_type="lab",
            kyc_completed=False,
            save=Mock(),
        )
        check_kyc.return_value = {
            "kyc_required": False,
            "redirect": "/dashboard/",
        }

        redirect_url = get_login_redirect(user)

        self.assertEqual(redirect_url, "/dashboard/")
        self.assertTrue(user.kyc_completed)
        check_kyc.assert_called_once_with(user.id)
        user.save.assert_called_once_with(update_fields=["kyc_completed"])

    @patch("registration.views.check_lab_kyc")
    def test_incomplete_lab_profile_still_requires_kyc(self, check_kyc):
        user = SimpleNamespace(
            id=2,
            user_type="lab",
            kyc_completed=True,
        )
        check_kyc.return_value = {
            "kyc_required": True,
            "redirect": "/lab-kyc/",
        }

        redirect_url = get_login_redirect(user)

        self.assertEqual(redirect_url, "/lab-kyc/")
        check_kyc.assert_called_once_with(user.id)

    @patch("registration.views.check_pharmacy_kyc")
    def test_completed_pharmacy_profile_skips_kyc_and_marks_user_complete(self, check_kyc):
        user = SimpleNamespace(
            id=2,
            user_type="pharmacy",
            kyc_completed=False,
            save=Mock(),
        )
        check_kyc.return_value = {
            "kyc_required": False,
            "redirect": "/dashboard/",
        }

        redirect_url = get_login_redirect(user)

        self.assertEqual(redirect_url, "/dashboard/")
        self.assertTrue(user.kyc_completed)
        check_kyc.assert_called_once_with(user.id)
        user.save.assert_called_once_with(update_fields=["kyc_completed"])

    @patch("registration.views.check_pharmacy_kyc")
    def test_incomplete_pharmacy_profile_redirects_to_pharmacy_kyc(self, check_kyc):
        user = SimpleNamespace(
            id=3,
            user_type="pharmacy",
            kyc_completed=True,
        )
        check_kyc.return_value = {
            "kyc_required": True,
            "redirect": "/pharmacy-kyc/",
        }

        redirect_url = get_login_redirect(user)

        self.assertEqual(redirect_url, "/pharmacy-kyc/")
        check_kyc.assert_called_once_with(user.id)
