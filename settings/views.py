import os

import re

import json
import hashlib
import logging

import uuid

import traceback

import requests

from decimal import Decimal

from django.contrib.auth.decorators import login_required
from django.contrib.sessions.models import Session

from django.views.decorators.csrf import csrf_protect



from django.core.cache import cache

from django.core.files.storage import default_storage

from django.utils import timezone
from django.utils.dateparse import parse_datetime, parse_time

from asgiref.sync import async_to_sync

from registration.models import State, City, LabTiming

from registration.models import State, City

from registration.views import verify_otp_token, async_send_otp_email, validate_and_save_file

from django.utils import timezone

from datetime import timedelta

from django.conf import settings

from django.http import HttpResponse, JsonResponse

from django.shortcuts import render, redirect, get_object_or_404

from django.core.exceptions import ValidationError

from django.core.validators import validate_email

from django.db import IntegrityError, transaction

from django.views.decorators.http import (

    require_http_methods,

    require_POST,

    require_GET,

)

from django.views.decorators.clickjacking import xframe_options_sameorigin

from django.http import FileResponse, Http404

import mimetypes

from django.contrib.auth.hashers import make_password, check_password

from dashboard.utils import (
    dashboard_login_required,
    get_common_context,
)

logger = logging.getLogger(__name__)

from settings.models import SellerSubscription
from hospital_settings.models import HospitalSettings

from appointments.models import WalletTransaction
from dashboard.notifications import create_notification, stable_notification_reference_id
from dashboard.models import Notification

from registration.models import (

    User,

    NGOProfile,

    UserProfile,

    AdvertiserProfile,

    ClientProfile,

    PharmacyProfile,

    ContactPerson,

    LabProfile,

    DoctorProfile,

    HospitalProfile,

    DoctorEducation,

    DoctorSpeciality,

    DoctorExperience,

    PharmacyServices,

    PharmacyType,

    PharmacyTiming,

    LabService,

    LabFacility,

    LabTiming,

    AdServiceReq,

    AdvertiserType,

    ClientType,

    ClientService,

    NGOService,

)

from registration.views import (

    validate_and_save_file,

)

from support.models import (

    IssueType,

    IssueOption,

)

from maps.models import SearchHistory, SavedLocation

from coupon.models import Coupon, CountryOption

from donate.models import Donation

from ngopost.models import NGOPost

from services.models import DoctorServiceRate, ServiceDescription


def handle_pharmacy_profile(user):

    profile = PharmacyProfile.objects.filter(user=user).first()

    all_types = PharmacyType.objects.filter(is_active=True)

    all_services = PharmacyServices.objects.filter(is_active=True)

    all_workingdays = PharmacyTiming.objects.filter(is_active=True)



    # A pharmacy user can reach Settings before a profile has been completed.

    # Keep the page available in that state instead of dereferencing a missing

    # profile and returning a server error.

    if not profile:

        data = {

            'company_name': '',

            'pharmacy_types': PharmacyType.objects.none(),

            'all_types': all_types,

            'services_offered': PharmacyServices.objects.none(),

            'all_services': all_services,

            'all_workingdays': all_workingdays,

            'website_url': '',

            'country': '',

            'working_days': None,

            'address': '',

            'city': '',

            'state': '',

            'pincode': '',

            'referral_code': '',

            'incorporation_number': '',

            'incorporation_doc_path': '',

            'incorporation_doc_filename': '',

            'gst_number': '',

            'gst_doc_path': '',

            'gst_doc_filename': '',

            'medical_license_number': '',

            'medical_license_doc_path': '',

            'medical_license_doc_filename': '',

            'pan_number': '',

            'pan_doc_path': '',

            'pan_doc_filename': '',

            'storefront_image_path': '',

            'storefront_image_filename': '',

            'tan_number': '',

            'tan_doc_path': '',

            'tan_doc_filename': '',

        }

        data.update(handle_contact_person(user.user_type, user))

        return data



    def resolve_pharmacy_doc(raw_path, default_subdir):

        if not raw_path:

            return "", ""

        clean = str(raw_path).replace("\\", "/").strip()

        while "//" in clean:

            clean = clean.replace("//", "/")

        media_root_clean = str(settings.MEDIA_ROOT).replace("\\", "/").rstrip("/")

        while "//" in media_root_clean:

            media_root_clean = media_root_clean.replace("//", "/")

        if clean.startswith(media_root_clean):

            clean = clean[len(media_root_clean):].lstrip("/")



        for prefix in ["/document/", "document/", "/media/", "media/"]:

            if clean.startswith(prefix):

                clean = clean[len(prefix):].lstrip("/")

                break



        if "pharmacy_docs/" in clean:

            idx = clean.rfind("pharmacy_docs/")

            clean = clean[idx:]



        filename = clean.split("/")[-1]



        # Handle storefront / photo alias

        if default_subdir == 'store_front':

            if clean.startswith("photo/"):

                clean = f"store_front/{clean[len('photo/'):].lstrip('/')}"

            elif clean.startswith("pharmacy_docs/photo/"):

                clean = f"pharmacy_docs/store_front/{clean[len('pharmacy_docs/photo/'):].lstrip('/')}"



        if "/" not in clean:

            clean = f"pharmacy_docs/{default_subdir}/{clean}"

        elif clean.startswith(f"{default_subdir}/"):

            clean = f"pharmacy_docs/{clean}"



        # Disk verification and fallback to ensure the path actually points to an existing file

        full_candidate = os.path.join(settings.MEDIA_ROOT, clean.replace("/", os.sep))

        if not os.path.isfile(full_candidate):

            preferred = os.path.join(settings.MEDIA_ROOT, "pharmacy_docs", default_subdir, filename)

            if os.path.isfile(preferred):

                clean = f"pharmacy_docs/{default_subdir}/{filename}"

            else:

                for root, dirs, files in os.walk(settings.MEDIA_ROOT):

                    for f in files:

                        if f.lower() == filename.lower():

                            rel = os.path.relpath(os.path.join(root, f), settings.MEDIA_ROOT).replace("\\", "/")

                            clean = rel

                            filename = f

                            break

                    if os.path.isfile(os.path.join(settings.MEDIA_ROOT, clean.replace("/", os.sep))):

                        break



        return clean, filename

    incorp_path, incorp_filename = resolve_pharmacy_doc(profile.incorporation_doc_path, 'incorporation')

    gst_path, gst_filename = resolve_pharmacy_doc(profile.gst_doc_path, 'gst')

    med_path, med_filename = resolve_pharmacy_doc(profile.medical_license_doc_path, 'medical_license')

    pan_path, pan_filename = resolve_pharmacy_doc(profile.pan_doc_path, 'pan')

    storefront_path, storefront_filename = resolve_pharmacy_doc(profile.storefront_image_path, 'store_front')

    tan_path, tan_filename = resolve_pharmacy_doc(profile.tan_doc_path, 'tan')



    data = {

        'company_name': profile.company_name,

        'pharmacy_types': profile.pharmacy_types.all(),

        'all_types': all_types,

        'services_offered': profile.services.all(),

        'all_services': all_services,

        'all_workingdays': all_workingdays,

        'website_url': profile.website,

        'country': 'India' if str(profile.country) == '1' else (str(profile.country) if profile.country else 'NA'),

        'working_days': profile.pharmacy_timing,

        'address': profile.address,

        # 'city': profile.city,

        # 'state': profile.state,

        'city': get_related_location_name(profile, 'city'),

        'state': get_related_location_name(profile, 'state'),

        'pincode': profile.pincode,

        'referral_code': profile.referral_code or '',

        # PharmacyProfile stores this value as pharmacy_registration_number;

        # the settings template continues to use the shared context key.

        'incorporation_number': profile.pharmacy_registration_number,

        'incorporation_doc_path': incorp_path,

        'incorporation_doc_filename': incorp_filename,

        'gst_number': profile.gst_number,

        'gst_doc_path': gst_path,

        'gst_doc_filename': gst_filename,

        'medical_license_number': profile.medical_license_number,

        'medical_license_doc_path': med_path,

        'medical_license_doc_filename': med_filename,

        'pan_number': profile.pan_number,

        'pan_doc_path': pan_path,

        'pan_doc_filename': pan_filename,

        'storefront_image_path': storefront_path,

        'storefront_image_filename': storefront_filename,

        'tan_number': profile.tan_number if profile.tan_number else "",

        'tan_doc_path': tan_path,

        'tan_doc_filename': tan_filename,

    }

    data.update(handle_contact_person(user.user_type, user))

    return data



def get_lab_sorted_country_codes():

    codes = load_country_codes()

    def sort_key(item):

        dial = str(item.get('dial_code', '')).replace('+', '').strip()

        digits = ''.join([c for c in dial if c.isdigit()])

        num = int(digits) if digits else 999999

        return (num, str(item.get('name', '')))

    return sorted(codes, key=sort_key)



def handle_lab_profile(user):

    # Older deployments may not yet have the optional coordinate columns.
    # They are not needed by the settings form, so keep them out of this query.
    profile = LabProfile.objects.defer("latitude", "longitude").filter(user=user).first()

    all_timings = LabTiming.objects.filter(is_active=True)

    all_services = LabService.objects.filter(is_active=True)

    all_facilities = LabFacility.objects.filter(is_active=True)



    normalized_country_code = normalize_dial_code(user.phone_country_code) if user.phone_country_code else '+91'

    data = {

        'country_code': normalized_country_code,

        'lab_country_codes': get_lab_sorted_country_codes(),

        'lab_name' : profile.lab_name if profile else '',

        'owner_name': profile.owner_name if profile else '',

        'full_name': (
            (profile.lab_name if profile and profile.lab_name else '')
            or (profile.owner_name if profile and profile.owner_name else '')
            or user.email
            or ''
        ),

        'contact_number': (profile.contact_number if profile else '') or user.phone_number or '',

        'alt_contact_number': profile.alt_contact_number,

        'lab_registration_number': profile.lab_registration_number,

        'address': profile.address,

        # 'city': profile.city,

        # 'state': profile.state,

        # 'lab_timing': profile.lab_timing,

        'lab_timing': profile.lab_timing,

        'city': get_related_location_name(profile, 'city'),

        'state': get_related_location_name(profile, 'state'),

        'country': 'India' if str(profile.country) == '1' else (str(profile.country) if profile.country else 'NA'),

        'pincode': profile.pincode,

        'all_timings': all_timings,

        # 'lab_timing': profile.lab_timing,

        'services_selected': profile.services.all(),

        'all_services': all_services,

        'facilities_selected': profile.facilities.all(),

        'all_facilities': all_facilities,

        'lab_certificate_path': profile.lab_certificate_path or '',

        'lab_certificate_filename': (

            os.path.basename(str(profile.lab_certificate_path).replace("\\", "/"))

            if profile.lab_certificate_path else ""

        ),

        'identity_proof_aadhar_number': profile.identity_proof_aadhar_number,

        'identity_proof_aadhar_path': profile.identity_proof_aadhar_path or '',

        'identity_proof_aadhar_filename': (

            os.path.basename(str(profile.identity_proof_aadhar_path).replace("\\", "/"))

            if profile.identity_proof_aadhar_path else ""

        ),

        'identity_proof_pan_number': profile.identity_proof_pan_number,

        'identity_proof_pan_path': profile.identity_proof_pan_path or '',

        'identity_proof_pan_filename': (

            os.path.basename(str(profile.identity_proof_pan_path).replace("\\", "/"))

            if profile.identity_proof_pan_path else ""

        ),

        'gov_license_number': profile.gov_license_number,

        'gov_license_path': profile.gov_license_path or '',

        'gov_license_filename': (

            os.path.basename(str(profile.gov_license_path).replace("\\", "/"))

            if profile.gov_license_path else ""

        ),

        'lab_photo_path': profile.lab_photo_path or '',

        'lab_photo_filename': (

            os.path.basename(str(profile.lab_photo_path).replace("\\", "/"))

            if profile.lab_photo_path else ""

        ),

        'is_verified': profile.is_verified,

        'verification_status': profile.verification_status,

        'rejection_reason': profile.rejection_reason,

        'verified_at': profile.verified_at,

        'referral_code': profile.referral_code or '',

    }

    return data



def hospital_verification_status_display(profile):
    """Show submitted hospital KYC as under review while retaining its review state."""
    status = str(profile.verification_status or "pending").strip().lower()
    if profile.is_verified or status == "approved":
        return "Verified"
    if status == "rejected":
        return "Rejected"

    required_fields = (
        profile.hospital_name,
        profile.registration_no,
        profile.registration_certificate_path,
        profile.aadhar_card_no,
        profile.aadhar_doc_path,
        profile.pan_card_no,
        profile.pan_doc_path,
        profile.hospital_logo_path,
        profile.hospital_photo_path,
    )
    contact_submitted = ContactPerson.objects.filter(
        profile_id=profile.user_id,
        profile_type="hospital",
    ).exists()
    return "Under Review" if all(required_fields) and contact_submitted else "Pending"


def handle_hospital_profile(user):

    profile = HospitalProfile.objects.filter(user=user).first()
    if not profile:
        return {
            "registration_certificate_path": "",
            "aadhar_doc_path": "",
            "pan_doc_path": "",
            "hospital_photo_path": "",
            "hospital_name": "",
            "owner_name": "",
            "contact_no": "",
            "contact_number": user.phone_number or "",
            "alternate_contact_no": "",
            "alt_contact_number": "",
            "address": "",
            "country": "India",
            "city": "",
            "state": "",
            "pincode": "",
            "hospital_timing": None,
            "home_visit": False,
            "registration_no": "",
            "aadhar_card_no": "",
            "pan_card_no": "",
            "hospital_logo_path": "",
            "phone_for_otp": "",
            "is_verified": False,
            "verification_status": "pending",
            "verification_status_display": "Pending",
            "rejection_reason": "",
            "verified_at": None,
            "referral_code": "",
            "country_options": CountryOption.objects.filter(is_active=True).order_by("name").values("id", "name"),
            "state_options": [],
            "city_options": [],
        }

    data = {

        'registration_certificate_path': profile.registration_certificate_path if profile.registration_certificate_path else "",



        'aadhar_doc_path': profile.aadhar_doc_path if profile.aadhar_doc_path else "",



        'pan_doc_path': profile.pan_doc_path if profile.pan_doc_path else "",



        'hospital_photo_path': profile.hospital_photo_path if profile.hospital_photo_path else "",

        'hospital_name' : profile.hospital_name,

        'owner_name': profile.owner_name,

        'contact_no': profile.contact_no,

        'contact_number': profile.contact_no,

        'alternate_contact_no': profile.alternate_contact_no,

        'alt_contact_number': profile.alternate_contact_no,

        'address': profile.address,

        # 'country': profile.country,

        # 'city': profile.city,

        # 'state': profile.state,

        # 'pincode': profile.pincode,

        # 'hospital_timing': profile.hospital_timing,

        'country': 'India' if str(profile.country) == '1' else (str(profile.country) if profile.country else 'NA'),

        'city': get_related_location_name(profile, 'city'),

        'state': get_related_location_name(profile, 'state'),

        'pincode': profile.pincode or "",

        'country_options': CountryOption.objects.filter(is_active=True).order_by("name").values("id", "name"),

        'state_options': State.objects.filter(is_active=True).order_by("name").values("id", "name"),

        'city_options': (
            City.objects.filter(state=profile.state, is_active=True).order_by("name").values("id", "name")
            if profile.state_id else []
        ),

        'hospital_timing': profile.hospital_timing,

        'home_visit': profile.home_visit,

        'registration_no': profile.registration_no,

        # 'registration_certificate_path': os.path.basename(profile.registration_certificate_path) if profile.registration_certificate_path else "",

       'registration_certificate_path': profile.registration_certificate_path if profile.registration_certificate_path else "",

        'aadhar_card_no': profile.aadhar_card_no,

        # 'aadhar_doc_path': os.path.basename(profile.aadhar_doc_path) if profile.aadhar_doc_path else "",

        'aadhar_doc_path': profile.aadhar_doc_path if profile.aadhar_doc_path else "",

        'pan_card_no': profile.pan_card_no,

        # 'pan_doc_path': os.path.basename(profile.pan_doc_path) if profile.pan_doc_path else "",

        'pan_doc_path': profile.pan_doc_path if profile.pan_doc_path else "",

        # 'hospital_logo_path': os.path.basename(profile.hospital_logo_path) if profile.hospital_logo_path else "",

        'hospital_logo_path': profile.hospital_logo_path if profile.hospital_logo_path else "",

        # 'hospital_photo_path': os.path.basename(profile.hospital_photo_path) if profile.hospital_photo_path else "",

        'hospital_photo_path': profile.hospital_photo_path if profile.hospital_photo_path else "",

        'phone_for_otp': profile.phone_for_otp,

        'is_verified': profile.is_verified,

        'verification_status': profile.verification_status,

        'verification_status_display': hospital_verification_status_display(profile),

        'rejection_reason': profile.rejection_reason,

        'verified_at': profile.verified_at,

        'referral_code': profile.referral_code or '',

    }

    return data



def handle_doctor_profile(user):

    profile = DoctorProfile.objects.filter(user=user).first()

    all_speciality = DoctorSpeciality.objects.filter(is_active=True)

    all_education = DoctorEducation.objects.filter(is_active=True)

    all_experience = DoctorExperience.objects.filter(is_active=True)

    all_services = ServiceDescription.objects.select_related("category").order_by("name")

    all_facilities = LabFacility.objects.filter(is_active=True)



    # The Documents tab renders the stored file name, the virus-scan result and

    # the review status for each document. `validate_and_save_file` stores the

    # path as "<user_type>_docs/<subdir>/<file name>", so the display name is the

    # last segment while the viewer needs the full relative path.

    def doc_name(path):

        if not path:

            return ""

        return str(path).replace("\\", "/").split("/")[-1]



    # `validate_and_save_file` refreshes user.updated_on every upload, so it is

    # the closest available "last edited" timestamp for the documents list.

    last_edited = (

        user.updated_at.strftime("%d %b %Y, %I:%M %p")

        if user.updated_at else "Not yet uploaded"

    )



    def document_last_edited(path):

        if not path:

            return "Not uploaded"

        try:

            modified_at = default_storage.get_modified_time(path)

            if timezone.is_naive(modified_at):

                modified_at = timezone.make_aware(modified_at)

            return timezone.localtime(modified_at).strftime("%d %b %Y, %I:%M %p")

        except (OSError, NotImplementedError, ValueError):

            return last_edited



    # A doctor can reach Settings before the KYC profile has been created.

    # Keep the page available in that state (like the pharmacy handler) instead

    # of dereferencing a missing profile and returning a server error.

    if not profile:

        return {

            'full_name': '', 'gender': '', 'age': None, 'specialty': None,

            'all_speciality': all_speciality,

            'education': None, 'all_education': all_education,

            'experience': None, 'all_experience': all_experience,

            'services_selected': ServiceDescription.objects.none(),

            'all_services': all_services,

            'facilities_selected': LabFacility.objects.none(),

            'all_facilities': all_facilities,

            'profile_photo_path': '',

            'clinic_name': '', 'owner_name': '', 'contact_number': '',

            'alt_contact_number': '', 'address': '', 'city': '', 'state': '',

            'pincode': '', 'country': '',

            'clinic_timing_from': '', 'clinic_timing_to': '',

            'home_visit_available': False, 'registration_number': '',

            'registration_certificate_path': '',

            'registration_certificate_filename': '',

            'registration_certificate_virus_scanned': False,

            'registration_certificate_last_edited': 'Not uploaded',

            'aadhar_number': '', 'aadhar_doc_path': '',

            'aadhar_doc_filename': '', 'aadhar_doc_virus_scanned': False,

            'aadhar_doc_last_edited': 'Not uploaded',

            'pan_number': '', 'pan_doc_path': '',

            'pan_doc_filename': '', 'pan_doc_virus_scanned': False,

            'pan_doc_last_edited': 'Not uploaded',

            'clinic_logo_path': '', 'clinic_logo_filename': '',

            'clinic_logo_virus_scanned': False,

            'clinic_photo_path': '', 'clinic_photo_filename': '',

            'clinic_photo_virus_scanned': False,

            'clinic_photo_last_edited': 'Not uploaded',

            'doc_status': 'Pending', 'doc_status_is_approved': False,

            'doc_last_edited': last_edited,

            'is_verified': False, 'verification_status': 'pending',

            'rejection_reason': None, 'verified_at': None,

            'referral_code': '',

        }



    # A rejected document keeps the reviewer's reason, so show it instead of a

    # generic label. `verification_status` is one of pending/approved/rejected.

    status_label = (profile.verification_status or "pending").strip().lower()

    if status_label == "approved":

        doc_status = "Approved"

    elif status_label == "rejected":

        doc_status = profile.rejection_reason or "Rejected"

    else:

        doc_status = "Pending"



    data = {

        'full_name': profile.full_name,

        'gender': profile.gender,

        'age': profile.age,

        'specialty': profile.specialty,

        'all_speciality': all_speciality,

        'education': profile.education,

        'all_education': all_education,

        'experience': profile.experience,

        'all_experience': all_experience,

        'services_selected': ServiceDescription.objects.filter(

            id__in=DoctorServiceRate.objects.filter(

                doctor=profile

            ).values_list("service_id", flat=True)

        ),

        'all_services': all_services,

        'facilities_selected': LabFacility.objects.none(),

        'all_facilities': all_facilities,

        'profile_photo_path': profile.profile_photo_path,

        'clinic_name': profile.clinic_name,

        'owner_name': profile.owner_name,

        'contact_number': profile.contact_number,

        'alt_contact_number': profile.alt_contact_number,

        'address': profile.full_address,

        # 'city': profile.city,

        # 'state': profile.state,

        'city': get_related_location_name(profile, 'city'),

        'state': get_related_location_name(profile, 'state'),

        'pincode': profile.pincode,

        # Older records stored "1" for India, so show the country name like the

        # other profile handlers do. The edit form prefills this value so saving

        # no longer wipes the stored country.

        'country': 'India' if str(profile.country) == '1' else (str(profile.country) if profile.country else ''),

        'clinic_timing_from': profile.clinic_timing_from,

        'clinic_timing_to': profile.clinic_timing_to,

        'home_visit_available': profile.home_visit_available,

        'registration_number': profile.registration_number,

        'registration_certificate_path': profile.registration_certificate_path or "",

        'registration_certificate_filename': doc_name(profile.registration_certificate_path),

        'registration_certificate_virus_scanned': profile.registration_certificate_virus_scanned,

        'registration_certificate_last_edited': document_last_edited(profile.registration_certificate_path),

        'aadhar_number': profile.aadhar_number,

        'aadhar_doc_path': profile.aadhar_doc_path or "",

        'aadhar_doc_filename': doc_name(profile.aadhar_doc_path),

        'aadhar_doc_virus_scanned': profile.aadhar_doc_virus_scanned,

        'aadhar_doc_last_edited': document_last_edited(profile.aadhar_doc_path),

        'pan_number': profile.pan_number,

        'pan_doc_path': profile.pan_doc_path or "",

        'pan_doc_filename': doc_name(profile.pan_doc_path),

        'pan_doc_virus_scanned': profile.pan_doc_virus_scanned,

        'pan_doc_last_edited': document_last_edited(profile.pan_doc_path),

        'clinic_logo_path': profile.clinic_logo_path or "",

        'clinic_logo_filename': doc_name(profile.clinic_logo_path),

        'clinic_logo_virus_scanned': profile.clinic_logo_virus_scanned,

        'clinic_photo_path': profile.clinic_photo_path or "",

        'clinic_photo_filename': doc_name(profile.clinic_photo_path),

        'clinic_photo_virus_scanned': profile.clinic_photo_virus_scanned,

        'clinic_photo_last_edited': document_last_edited(profile.clinic_photo_path),

        'doc_status': doc_status,

        'doc_status_is_approved': status_label == "approved",

        'doc_status_is_rejected': status_label == "rejected",

        'doc_last_edited': last_edited,

        'is_verified': profile.is_verified,

        'verification_status': profile.verification_status,

        'rejection_reason': profile.rejection_reason,

        'verified_at': profile.verified_at,

        'referral_code': profile.referral_code or '',

    }

    return data

SETTINGS_SECTIONS_BY_ROLE = {
    "lab": {
        "sections": {
            "profile": "settings/lab/profile.html",
            "document_preference": "settings/lab/document_preference.html",
            "notifications": "settings/lab/notification_settings.html",
            "subscription": "settings/lab/subscription.html",
            "branches_hours": "settings/lab/branches_hours.html",
            "payments_method": "settings/lab/payments_method.html",
            "policies": "settings/lab/policies.html",
        },
        "handler": handle_lab_profile,
        "tab_context_key": "lab_settings_tab",
    },
    "hospital": {
        "sections": {
            "profile": "settings/hospital/profile.html",
            "document_preference": "settings/hospital/document_preference.html",
            "notifications": "settings/hospital/notification_settings.html",
            "subscription": "settings/hospital/subscription.html",
            "branches_hours": "settings/hospital/branches_hours.html",
            "payments_method": "settings/hospital/payments_method.html",
            "policies": "settings/hospital/policies.html",
        },
        "handler": handle_hospital_profile,
        "tab_context_key": "hospital_settings_tab",
    },
    "doctor": {
        "sections": {
            "profile": "settings/doctor/profile.html",
            "document_preference": "settings/doctor/document_preference.html",
            "notifications": "settings/doctor/notification_settings.html",
            "subscription": "settings/doctor/subscription.html",
            "branches_hours": "settings/doctor/branches_hours.html",
            "payments_method": "settings/doctor/payments_method.html",
            "policies": "settings/doctor/policies.html",
        },
        "handler": handle_doctor_profile,
        "tab_context_key": "doctor_settings_tab",
    },
}
## Settings

def load_country_codes():

    json_path = os.path.join(settings.BASE_DIR, 'static', 'data', 'countryCodes.json')

    with open(json_path, 'r', encoding='utf-8') as f:

        return json.load(f)



def normalize_dial_code(value):

    """Return a dial code (e.g. "+91") for the posted country phone code.



    `countryCodes.js` fills the selects with the ISO country code ("IN") while

    the templates render the dial code ("+91") when JS is unavailable, so both

    shapes can reach the server. Storing the ISO code as `phone_country_code`

    corrupted the profile, so map it back to the dial code before saving.

    """

    if not value:

        return value

    value = str(value).strip()

    if value.startswith("+"):

        return value

    for country in load_country_codes():

        if str(country.get("code", "")).upper() == value.upper():

            return country.get("dial_code") or value

    return value





def validate_email_phone(post_data, errors):

    email = post_data.get("email", "").strip()

    if not email:

        errors["email"] = "Email is required."

    else:

        try:

            validate_email(email)

        except ValidationError:

            errors["email"] = "Enter a valid email address."



    phone_number = post_data.get("phone", "").strip()

    if not re.match(r"^\d{10}$", phone_number):
        errors["phone"] = "Enter a valid 10-digit Indian mobile number."


def validate_settings_location(post_data, errors):
    pincode = (post_data.get("pincode") or "").strip()
    if pincode and not re.fullmatch(r"\d{6}", pincode):
        errors["pincode"] = "Enter a valid 6-digit PIN code."

    country = (post_data.get("country") or "").strip()
    state = (post_data.get("state") or "").strip()
    city = (post_data.get("city") or "").strip()
    if country and not country.replace(".", "").replace("-", "").replace(" ", "").replace("&", "").replace("'", "").isalnum():
        errors["country"] = "Enter a valid country."
    if state and not re.fullmatch(r"[A-Za-z][A-Za-z0-9 .&'’-]*", state):
        errors["state"] = "Enter a valid state."
    if city and not re.fullmatch(r"[A-Za-z][A-Za-z0-9 .&'’-]*", city):
        errors["city"] = "Enter a valid city."



@require_http_methods(["GET", "HEAD"])

def serve_document(request, path):

    """

    Serve uploaded media files (MEDIA_ROOT / path) with correct headers:

    - X-Frame-Options: SAMEORIGIN so iframe previews work on the same origin

    - Cache-Control: no-store, no-cache, must-revalidate so browsers do not cache stale headers

    - Correct Content-Type derived from file extension

    - Fallback search by filename across MEDIA_ROOT subfolders

    """

    from urllib.parse import unquote

    unquoted = unquote(path)

    clean_path = str(unquoted).replace("\\", "/").strip().lstrip("/")

    while "//" in clean_path:

        clean_path = clean_path.replace("//", "/")



    if "pharmacy_docs/" in clean_path:

        idx = clean_path.rfind("pharmacy_docs/")

        clean_path = clean_path[idx:]



    safe_path = os.path.normpath(clean_path.replace("/", os.sep))

    full_path = os.path.join(settings.MEDIA_ROOT, safe_path)



    # If full_path does not exist on disk, search anywhere in MEDIA_ROOT for the file by filename

    if not os.path.isfile(full_path):

        target_name = os.path.basename(clean_path).lower()

        found_path = None

        for root, dirs, files in os.walk(settings.MEDIA_ROOT):

            for f in files:

                if f.lower() == target_name:

                    found_path = os.path.join(root, f)

                    break

            if found_path:

                break

        if found_path and os.path.isfile(found_path):

            full_path = found_path



    if not os.path.isfile(full_path):

        response = HttpResponse(

            '<!DOCTYPE html><html><body style="font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:80vh;margin:0;color:#6b7280;text-align:center;">'

            '<div><p style="font-size:16px;font-weight:600;margin-bottom:8px;">Document file not found on server</p>'

            '<p style="font-size:13px;margin:0;">The file has not been uploaded yet or was moved.</p></div>'

            '</body></html>',

            content_type="text/html",

            status=404

        )

        response["X-Frame-Options"] = "SAMEORIGIN"

        return response



    ext = os.path.splitext(full_path)[1].lower()

    custom_types = {

        '.png': 'image/png',

        '.jpg': 'image/jpeg',

        '.jpeg': 'image/jpeg',

        '.webp': 'image/webp',

        '.gif': 'image/gif',

        '.svg': 'image/svg+xml',

        '.bmp': 'image/bmp',

        '.pdf': 'application/pdf',

    }

    content_type = custom_types.get(ext)

    if not content_type:

        content_type, _ = mimetypes.guess_type(full_path)

    content_type = content_type or "application/octet-stream"



    if request.method == "HEAD":

        response = HttpResponse(content_type=content_type)

        response["Content-Length"] = str(os.path.getsize(full_path))

    else:

        response = FileResponse(open(full_path, "rb"), content_type=content_type)



    response["X-Frame-Options"] = "SAMEORIGIN"

    response["Cache-Control"] = "no-store, no-cache, must-revalidate"

    response["Content-Disposition"] = f'inline; filename="{os.path.basename(full_path)}"'

    return response





@dashboard_login_required
def settings_page(request):
    user = request.user_obj
    user_type = user.user_type
    if user_type in SETTINGS_SECTIONS_BY_ROLE:
        return redirect("settings_profile")
    context = get_common_context(request, user)
    context.update(get_base_context(user))
    context["admin_profile_photo_path"] = UserProfile.objects.filter(
        user=user
    ).values_list("profile_photo_path", flat=True).first() or ""
    context["active_main_tab"] = request.GET.get("tab", "settings")
    issue_types = IssueType.objects.filter(
        user_types__contains=[user_type]
    )
    issue_options = IssueOption.objects.filter(issue_type__in=issue_types)
    if user_type != "pharmacy":
        issue_options = issue_options.filter(user_types__contains=[user_type])
    issue_options = issue_options.select_related("issue_type")

    context.update({
        "issue_types": issue_types,
        "issue_options": issue_options,
    })

    user_type_handlers = {
        'ngo': handle_ngo_profile,
        'client': handle_client_profile,
        'advertiser': handle_advertiser_profile,
        'pharmacy': handle_pharmacy_profile,
        'lab': handle_lab_profile,
        'hospital': handle_hospital_profile,
        'doctor': handle_doctor_profile,
    }

    handler_func = user_type_handlers.get(user.user_type)
    if handler_func:
        context.update(handler_func(user))
    context['country_codes'] = load_country_codes()
    # The Subscription tab settles the plan fee from the Advance (prepaid

    # wallet), so render the live balance server-side. The status API refreshes

    # it afterwards, but this avoids flashing a stale/hardcoded value.

    context.update({
        "advance_balance": get_advance_balance(user),
        "subscription_price": SUBSCRIPTION_PRICE,
        "subscription_gst": SUBSCRIPTION_GST,
        "subscription_total": SUBSCRIPTION_TOTAL,
        "subscription_validity_days": SUBSCRIPTION_VALIDITY_DAYS,
    })

    template_map = {
        "pharmacy": "settings/pharmacy_seller_settings.html",
        "lab": "settings/lab_seller_settings.html",
        "hospital": "settings/seller_settings.html",
        "doctor": "settings/doctor_settings.html",
    }

    template_name = template_map.get(
        user.user_type,
        "settings/settings_page.html"
    )
    return render(request, template_name, context)

@dashboard_login_required
def settings_section(request, section_key="profile"):
    """Render a settings section template based on user_type."""
    user = request.user_obj
    role_config = SETTINGS_SECTIONS_BY_ROLE.get(user.user_type)
    if not role_config:
        return redirect("settings_page")

    template_name = role_config["sections"].get(section_key)
    if not template_name:
        raise Http404("Settings section not found.")

    context = get_common_context(request, user)
    context.update(get_base_context(user))
    context.update(role_config["handler"](user))
    context["sidebar_active"] = "settings"
    context[role_config["tab_context_key"]] = section_key

    if section_key == "subscription" and user.user_type in {"hospital", "doctor", "lab"}:
        context.update({
            "subscription_price": SUBSCRIPTION_PRICE,
            "subscription_gst": SUBSCRIPTION_GST,
            "subscription_total": SUBSCRIPTION_TOTAL,
            "subscription_validity_days": SUBSCRIPTION_VALIDITY_DAYS,
            "advance_balance": get_advance_balance(user),
        })

    return render(request, template_name, context)


def _session_device_label(user_agent):
    user_agent = str(user_agent or "")
    lower_agent = user_agent.lower()
    if not user_agent:
        return "Device details unavailable"

    if "edg/" in lower_agent:
        browser = "Edge"
    elif "opr/" in lower_agent or "opera" in lower_agent:
        browser = "Opera"
    elif "firefox/" in lower_agent:
        browser = "Firefox"
    elif "chrome/" in lower_agent:
        browser = "Chrome"
    elif "safari/" in lower_agent:
        browser = "Safari"
    else:
        browser = "Browser"

    if "android" in lower_agent:
        platform = "Android"
    elif "iphone" in lower_agent or "ipad" in lower_agent:
        platform = "iOS"
    elif "windows" in lower_agent:
        platform = "Windows"
    elif "mac os" in lower_agent or "macintosh" in lower_agent:
        platform = "macOS"
    elif "linux" in lower_agent:
        platform = "Linux"
    else:
        platform = "Device"

    return f"{browser} on {platform}"


def _active_session_id(session_key):
    return hashlib.sha256(session_key.encode("utf-8")).hexdigest()


@dashboard_login_required
@require_GET
def active_sessions_api(request):
    user = request.user_obj
    if user.user_type not in {"doctor", "hospital"}:
        return JsonResponse({"error": "Doctor or hospital account required."}, status=403)

    now = timezone.now()
    active_sessions = []
    for session in Session.objects.filter(expire_date__gt=now).iterator():
        session_data = session.get_decoded()
        if str(session_data.get("user_id")) != str(user.pk):
            continue

        last_active = "Not recorded"
        last_active_value = session_data.get(
            "_active_session_last_active",
            session_data.get("_doctor_session_last_active"),
        )
        if isinstance(last_active_value, str):
            last_active_date = parse_datetime(last_active_value)
            if last_active_date:
                last_active = timezone.localtime(last_active_date).strftime(
                    "%d %b %Y, %I:%M %p"
                )

        active_sessions.append({
            "id": _active_session_id(session.session_key),
            "device": _session_device_label(
                session_data.get(
                    "_active_session_user_agent",
                    session_data.get("_doctor_session_user_agent"),
                )
            ),
            "last_active": last_active,
            "is_current": session.session_key == request.session.session_key,
        })

    active_sessions.sort(
        key=lambda item: (not item["is_current"], item["last_active"]),
    )
    response = JsonResponse({"sessions": active_sessions})
    response["Cache-Control"] = "no-store"
    return response


@dashboard_login_required
@require_POST
def revoke_active_session_api(request):
    user = request.user_obj
    if user.user_type not in {"doctor", "hospital"}:
        return JsonResponse({"error": "Doctor or hospital account required."}, status=403)

    try:
        payload = json.loads(request.body or "{}")
    except (TypeError, ValueError, json.JSONDecodeError):
        return JsonResponse({"error": "Invalid session request."}, status=400)
    if not isinstance(payload, dict):
        return JsonResponse({"error": "Invalid session request."}, status=400)

    session_id = payload.get("session_id")
    if not isinstance(session_id, str) or not re.fullmatch(r"[a-f0-9]{64}", session_id):
        return JsonResponse({"error": "Select a valid session."}, status=400)

    now = timezone.now()
    for session in Session.objects.filter(expire_date__gt=now).iterator():
        session_data = session.get_decoded()
        if str(session_data.get("user_id")) != str(user.pk):
            continue
        if _active_session_id(session.session_key) != session_id:
            continue
        if session.session_key == request.session.session_key:
            return JsonResponse({
                "error": "You cannot revoke the current session here."
            }, status=400)
        session.delete()
        response = JsonResponse({"success": True})
        response["Cache-Control"] = "no-store"
        return response

    return JsonResponse({"error": "Session not found or already expired."}, status=404)


@dashboard_login_required
def hospital_team_permission(request):
    """Render the Team & Permission page for supported workspace owners."""
    user = request.user_obj
    if user.user_type == "doctor":
        context = get_common_context(request, user)
        context.update(get_base_context(user))
        context["sidebar_active"] = "team & permission"
        context["doctor_team_name"] = context.get("user_display_name") or context.get("email") or "Doctor account"
        context["doctor_team_email"] = user.email or "Not provided"
        context["doctor_team_page"] = True
        return render(request, "settings/doctor/team_permission.html", context)
    if user.user_type == "lab":
        context = get_common_context(request, user)
        context.update(get_base_context(user))
        context["sidebar_active"] = "team & permission"
        lab_profile = LabProfile.objects.filter(user=user).only("owner_name", "lab_name").first()
        context["lab_team_name"] = (
            (lab_profile.owner_name if lab_profile else "")
            or (lab_profile.lab_name if lab_profile else "")
            or context.get("user_display_name")
            or "Lab account"
        )
        context["lab_team_email"] = user.email or "Not provided"
        context["lab_team_page"] = True
        return render(request, "settings/lab/team_permission.html", context)
    if user.user_type == "pharmacy":
        context = get_common_context(request, user)
        context.update(get_base_context(user))
        context["sidebar_active"] = "team & permission"
        context["pharmacy_team_name"] = context.get("user_display_name") or context.get("email") or "Pharmacy account"
        context["pharmacy_team_email"] = user.email or "Not provided"
        context["pharmacy_team_page"] = True
        return render(request, "settings/pharmacy/team_permission.html", context)
    if user.user_type != "hospital":
        return redirect("settings_page")

    context = get_common_context(request, user)
    context.update(get_base_context(user))
    # context.update(handle_hospital_profile(user))
    # context["sidebar_active"] = "team_permission"
    context.update(handle_hospital_profile(user))

   
    context["hospital_team_email"] = user.email or "Not provided"

    context["sidebar_active"] = "team_permission"
    return render(request, "settings/hospital/team_permission.html", context)


@dashboard_login_required
def doctor_team_permission(request):
    """Render the Doctor Team & Permission page for the signed-in account."""
    user = request.user_obj
    if user.user_type != "doctor":
        return redirect("settings_page")

    context = get_common_context(request, user)
    context.update(get_base_context(user))
    context["sidebar_active"] = "team & permission"
    context["doctor_team_name"] = context.get("user_display_name") or context.get("email") or "Doctor account"
    context["doctor_team_email"] = user.email or "Not provided"
    context["doctor_team_page"] = True
    return render(request, "settings/doctor/team_permission.html", context)


def get_base_context(user):



    context = {

        

        'email': user.email,

        'country_code': user.phone_country_code,

        'phone_no': user.phone_number,

        'user_type': user.user_type,

        'created_at': user.created_at,

        'updated_at': (

            timezone.localtime(user.updated_at).strftime("%b. %d, %Y, %I:%M %p")

            if user.updated_at else ""

        ),

        'inapp_notifications': user.inapp_notifications,

        'email_notifications': user.email_notifications,

        'push_notifications': user.push_notifications,

        'regulatory_alerts': user.regulatory_alerts,

        'promotions_and_offers': user.promotions_and_offers,

        'payment_notifications': user.payment_notifications,

        'location_notification': user.location_notification,

        'quite_mode': user.quite_mode,

        'quite_mode_start_time': user.quite_mode_start_time,

        'quite_mode_end_time': user.quite_mode_end_time,

        

        

    }

    return context





from html.parser import HTMLParser


class _PolicySectionParser(HTMLParser):
    """Extract ordered clause headings, paragraphs, and list items from policy templates."""

    def __init__(self):
        super().__init__()
        self.sections = []
        self._current = None
        self._tag = None
        self._buf = []

    def handle_starttag(self, tag, attrs):
        if tag in ("h2", "p", "li"):
            self._tag = tag
            self._buf = []

    def handle_endtag(self, tag):
        if tag == self._tag:
            text = " ".join("".join(self._buf).split())
            if text:
                if tag == "h2":
                    self._current = {"title": text, "blocks": []}
                    self.sections.append(self._current)
                elif self._current is not None and tag in ("p", "li"):
                    self._current["blocks"].append({"type": tag, "text": text})
            self._tag = None
            self._buf = []

    def handle_data(self, data):
        if self._tag:
            self._buf.append(data)


HOSPITAL_POLICIES_CONFIG = (
    {
        "key": "terms",
        "title": "Terms of Usage",
        "template": "settings/templates/settings/partials/terms-conditions.html",
        "version": "1.0",
        "last_updated": "23 Dec 2026",
    },
    {
        "key": "privacy",
        "title": "Privacy Policy",
        "template": "settings/templates/settings/partials/privacy-policy.html",
        "version": "1.0",
        "last_updated": "23 Dec 2026",
    },
    {
        "key": "disclaimer",
        "title": "Disclaimer",
        "template": "settings/templates/settings/partials/disclaimer.html",
        "version": "1.0",
        "last_updated": "23 Dec 2026",
    },
)


def _load_policy_sections(template_rel_path):
    full_path = os.path.join(settings.BASE_DIR, template_rel_path.replace("/", os.sep))
    try:
        with open(full_path, "r", encoding="utf-8") as fh:
            raw_html = fh.read()
    except OSError:
        return []
    parser = _PolicySectionParser()
    parser.feed(raw_html)
    parser.close()
    return parser.sections


DOCTOR_POLICIES_SEED = (
    {
        "key": "terms",
        "title": "Terms of Usage",
        "version": "2.4",
        "last_updated": "15 Mar 2024",
        "badge": "Accepted",
        "sections": [
            {
                "title": "1. Acceptance of Terms",
                "text": "By maintaining an active Doctor Seller account on MedOCR, you agree to comply with these Terms of Usage, applicable medical council guidelines, and platform consultation standards.",
            },
            {
                "title": "2. Medical Credentials & Clinic Accuracy",
                "text": "Practitioners must keep their medical registration number, degree certificates, practice hours, and consultation fees accurate and current. Expired credentials may pause appointment bookings until renewed.",
            },
            {
                "title": "3. Appointments & Clinical Consultations",
                "text": "Confirmed appointments and accepted bids must be honored within the scheduled slot. Digital prescriptions and clinical notes should be issued promptly and signed only by the consulting physician.",
            },
            {
                "title": "4. Consultation Fees & Settlements",
                "text": "Published consultation fees and accepted bid amounts are binding once booked by a patient. Earnings are settled to your verified bank account on the scheduled cycle, net of applicable platform fees and taxes.",
            },
        ],
    },
    {
        "key": "privacy",
        "title": "Privacy Policy",
        "version": "3.1",
        "last_updated": "01 Feb 2024",
        "badge": "Protected",
        "sections": [
            {
                "title": "1. Information We Collect",
                "text": "We collect practitioner registration details, clinic addresses, bank settlement records, and team role assignments required to operate your doctor portal and verify medical eligibility.",
            },
            {
                "title": "2. Patient & Consultation Confidentiality",
                "text": "Patient demographics, medical histories, and prescriptions are encrypted in transit and at rest. Doctor sellers may access patient records strictly for clinical care and never for secondary marketing.",
            },
            {
                "title": "3. Data Retention & Access Controls",
                "text": "Clinical records and consultation audit logs are retained in accordance with national healthcare data standards. You can manage clinic staff permissions and active sessions directly from Settings. Settings workspace.",
            },
            {
                "title": "4. Your Privacy Rights & Contact",
                "text": "Practitioners may request data exports, profile corrections, or account closure at any time, subject to statutory medical record retention laws. Contact our data protection team via Supports for inquiries.",
            },
        ],
    },
    {
        "key": "disclaimer",
        "title": "Disclaimer",
        "version": "1.8",
        "last_updated": "10 Jan 2024",
        "badge": "Notice",
        "sections": [
            {
                "title": "1. Independent Clinical Judgment",
                "text": "MedOCR acts solely as a technology marketplace connecting patients with licensed physicians. All diagnoses, prescriptions, and treatment decisions remain the sole clinical responsibility of the consulting doctor.",
            },
            {
                "title": "2. Platform Availability & Estimates",
                "text": "While we strive for uninterrupted availability, scheduled maintenance or network disruptions may temporarily affect appointment alerts or prescription uploads. Patient lead and bid forecasts are not guaranteed.",
            },
            {
                "title": "3. Regulatory & Telemedicine Compliance",
                "text": "Doctor sellers are independently responsible for maintaining valid medical council registration, clinic establishment licenses, and compliance with regional telemedicine practice guidelines.",
            },
            {
                "title": "4. Limitation of Liability",
                "text": "MedOCR is not liable for indirect or consequential damages arising from third-party payment delays, connectivity interruptions, or clinical disputes between patients and partner practitioners.",
            },
        ],
    },
)


def _get_doctor_policies_payload():
    policies = {}
    col = settings.MONGO_DB["doctor_policies"]
    for seed in DOCTOR_POLICIES_SEED:
        key = seed["key"]
        doc = None
        try:
            doc = col.find_one({"role": "doctor", "key": key})
            if not doc:
                col.update_one(
                    {"role": "doctor", "key": key},
                    {"$setOnInsert": {"role": "doctor", **seed}},
                    upsert=True,
                )
                doc = col.find_one({"role": "doctor", "key": key})
        except Exception:
            doc = None
        src = doc if isinstance(doc, dict) else seed
        policies[key] = {
            "key": key,
            "title": str(src.get("title") or seed["title"]),
            "version": str(src.get("version") or seed["version"]),
            "last_updated": str(src.get("last_updated") or seed["last_updated"]),
            "badge": str(src.get("badge") or seed["badge"]),
            "sections": src.get("sections") if isinstance(src.get("sections"), list) else seed["sections"],
        }
    return policies


def _get_lab_policies_payload():
    """Return Lab policies sourced from the shared MedOCR legal templates (and optional MongoDB overrides)."""
    policies = {}
    col = settings.MONGO_DB["lab_policies"]
    for cfg in HOSPITAL_POLICIES_CONFIG:
        key = cfg["key"]
        raw_sections = _load_policy_sections(cfg["template"])
        template_sections = [
            {
                "title": str(sec.get("title") or ""),
                "text": "\n".join(
                    str(b.get("text") or "").strip()
                    for b in (sec.get("blocks") or [])
                    if isinstance(b, dict) and str(b.get("text") or "").strip()
                ),
            }
            for sec in raw_sections
        ]
        doc = None
        try:
            doc = col.find_one({"role": "lab", "key": key})
        except Exception:
            doc = None
        src = doc if isinstance(doc, dict) else {}
        policies[key] = {
            "key": key,
            "title": str(src.get("title") or cfg["title"]),
            "version": str(src.get("version") or cfg["version"]),
            "last_updated": str(src.get("last_updated") or cfg["last_updated"]),
            "badge": str(src.get("badge") or ""),
            "sections": src.get("sections") if isinstance(src.get("sections"), list) else template_sections,
        }
    return policies


def _get_hospital_policies_payload(hospital, stored):
    acceptances = stored.get("policy_acceptances", {})
    if not isinstance(acceptances, dict):
        acceptances = {}
    policies = {}
    for cfg in HOSPITAL_POLICIES_CONFIG:
        key = cfg["key"]
        current_version = cfg["version"]
        policy_record = acceptances.get(key, {})
        if not isinstance(policy_record, dict):
            policy_record = {}
        history = policy_record.get("history", [])
        if not isinstance(history, list):
            history = []
        hospital_history = [
            item for item in history
            if isinstance(item, dict) and int(item.get("hospital_id") or hospital.pk) == hospital.pk
        ]
        matched = next(
            (item for item in reversed(hospital_history) if str(item.get("version") or "") == current_version),
            None,
        )
        policies[key] = {
            "key": key,
            "title": cfg["title"],
            "version": current_version,
            "last_updated": cfg["last_updated"],
            "sections": _load_policy_sections(cfg["template"]),
            "accepted": bool(matched),
            "accepted_version": matched.get("version") if matched else None,
            "accepted_at": matched.get("accepted_at") if matched else None,
            "history": hospital_history,
        }
    return policies


def _get_lab_policies_payload():
    """Return Lab policies sourced from the shared MedOCR legal templates (and optional MongoDB overrides)."""
    policies = {}
    col = settings.MONGO_DB["lab_policies"]
    for cfg in HOSPITAL_POLICIES_CONFIG:
        key = cfg["key"]
        raw_sections = _load_policy_sections(cfg["template"])
        template_sections = [
            {
                "title": str(sec.get("title") or ""),
                "text": "\n".join(
                    str(b.get("text") or "").strip()
                    for b in (sec.get("blocks") or [])
                    if isinstance(b, dict) and str(b.get("text") or "").strip()
                ),
            }
            for sec in raw_sections
        ]
        doc = None
        try:
            doc = col.find_one({"role": "lab", "key": key})
        except Exception:
            doc = None
        src = doc if isinstance(doc, dict) else {}
        policies[key] = {
            "key": key,
            "title": str(src.get("title") or cfg["title"]),
            "version": str(src.get("version") or cfg["version"]),
            "last_updated": str(src.get("last_updated") or cfg["last_updated"]),
            "badge": str(src.get("badge") or ""),
            "sections": src.get("sections") if isinstance(src.get("sections"), list) else template_sections,
        }
    return policies


DOCTOR_DOCUMENT_FIELD_MAP = {
    "hospital_license": ("registration_certificate_path", "registration_certificate_virus_scanned", "registration", "registration_number", "Medical License Document"),
    "admin_identity": ("aadhar_doc_path", "aadhar_doc_virus_scanned", "aadhar", "aadhar_number", "Identity Proof"),
    "pan_document": ("pan_doc_path", "pan_doc_virus_scanned", "pan", "pan_number", "PAN Document"),
    "hospital_image": ("clinic_photo_path", "clinic_photo_virus_scanned", "clinic_photo", None, "Clinic Image"),
    "gst_document": (None, None, "gst", None, "GST Document"),
}


def _safe_delete_doctor_media_file(rel_path):
    clean = str(rel_path or "").replace("\\", "/").lstrip("/")
    if not clean or not clean.startswith("doctor_docs/"):
        return
    media_root = os.path.abspath(settings.MEDIA_ROOT)
    full_path = os.path.abspath(os.path.join(media_root, clean.replace("/", os.sep)))
    try:
        if os.path.commonpath([media_root, full_path]) == media_root and os.path.isfile(full_path):
            os.remove(full_path)
    except Exception:
        pass


def _validate_doctor_upload_content(upload, ext, allowed_mimes):
    mime = str(getattr(upload, "content_type", "") or "").lower().split(";")[0].strip()
    if mime and mime not in allowed_mimes and mime != "application/octet-stream":
        return "Invalid file MIME type."
    try:
        pos = upload.tell()
    except Exception:
        pos = 0
    try:
        header = upload.read(16)
    finally:
        try:
            upload.seek(pos)
        except Exception:
            pass
    if ext == ".pdf":
        if not header.startswith(b"%PDF-"):
            return "File content is not a valid PDF."
    elif ext == ".png":
        if not header.startswith(b"\x89PNG\r\n\x1a\n"):
            return "File content is not a valid PNG image."
    elif ext in {".jpg", ".jpeg"}:
        if not header.startswith(b"\xff\xd8\xff"):
            return "File content is not a valid JPG image."
    return ""


def _get_doctor_extra_profile(doctor_id):
    if not doctor_id:
        return {}
    try:
        doc = settings.MONGO_DB["doctor_profile_settings"].find_one({"doctor_id": int(doctor_id)}) or {}
        return {
            "dob": str(doc.get("dob") or ""),
            "year_established": str(doc.get("year_established") or ""),
            "website": str(doc.get("website") or ""),
            "business_registration_ref": str(doc.get("business_registration_ref") or ""),
            "specialization": str(doc.get("specialization") or ""),
            "short_bio": str(doc.get("short_bio") or ""),
            "address_area": str(doc.get("address_area") or ""),
            "latitude": doc.get("latitude") if doc.get("latitude") not in (None, "") else "",
            "longitude": doc.get("longitude") if doc.get("longitude") not in (None, "") else "",
            "gst_number": str(doc.get("gst_number") or ""),
            "documents": doc.get("documents") if isinstance(doc.get("documents"), dict) else {},
            "notifications": doc.get("notifications") if isinstance(doc.get("notifications"), dict) else {},
            "practice_locations": doc.get("practice_locations") if isinstance(doc.get("practice_locations"), list) else [],
        }
    except Exception:
        return {}


def _save_doctor_extra_profile(doctor_id, payload):
    if not doctor_id:
        return
    try:
        settings.MONGO_DB["doctor_profile_settings"].update_one(
            {"doctor_id": int(doctor_id)},
            {"$set": {
                "doctor_id": int(doctor_id),
                "dob": payload.get("dob", ""),
                "year_established": payload.get("year_established", ""),
                "website": payload.get("website", ""),
                "business_registration_ref": payload.get("business_registration_ref", ""),
                "updated_at": timezone.now().isoformat(),
            }},
            upsert=True,
        )
    except Exception:
        pass


def _build_doctor_documents_payload(doctor, extra_doc=None):
    extra = extra_doc if isinstance(extra_doc, dict) else _get_doctor_extra_profile(doctor.pk)
    docs_meta = extra.get("documents") if isinstance(extra.get("documents"), dict) else {}
    rejection_reason = str(doctor.rejection_reason or "").strip()
    is_rejected_profile = (str(doctor.verification_status or "").strip().lower() == "rejected" and bool(rejection_reason))
    result = {
        "rejection_reason": rejection_reason,
        "verification_status": doctor.verification_status or "pending",
    }
    for key, (path_field, scanned_field, _subdir, num_field, _label) in DOCTOR_DOCUMENT_FIELD_MAP.items():
        meta = docs_meta.get(key) if isinstance(docs_meta.get(key), dict) else {}
        if path_field:
            path_val = str(getattr(doctor, path_field, "") or "").strip()
            virus_scanned = bool(getattr(doctor, scanned_field, False))
        else:
            path_val = str(meta.get("path") or "").strip()
            virus_scanned = bool(meta.get("virus_scanned", bool(path_val)))
        number_val = str(getattr(doctor, num_field, "") or "").strip() if num_field else str(meta.get("number") or extra.get("gst_number") or "").strip()
        filename_val = str(meta.get("filename") or (os.path.basename(path_val) if path_val else "")).strip()
        status_val = str(meta.get("status") or "").strip()
        if not status_val:
            if not path_val:
                status_val = "missing"
            elif is_rejected_profile:
                status_val = "rejected"
            else:
                status_val = "uploaded"
        result[key] = {
            "path": path_val,
            "filename": filename_val,
            "number": number_val,
            "status": status_val,
            "virus_scanned": virus_scanned,
        }
    return result


def _validate_hhmm(value, default="09:00"):
    s = str(value or default).strip()
    m = re.fullmatch(r"(\d{2}):(\d{2})", s)
    if not m:
        return None
    hh, mm = int(m.group(1)), int(m.group(2))
    if not (0 <= hh <= 23 and 0 <= mm <= 59):
        return None
    return f"{hh:02d}:{mm:02d}"


def _normalize_doctor_practice_locations(raw_locations, require_pin=True):
    if not isinstance(raw_locations, list):
        return None, "Practice locations must be a list."

    normalized = []
    for idx, item in enumerate(raw_locations):
        if not isinstance(item, dict):
            return None, "Each practice location must be an object."
        name = str(item.get("name") or "").strip()[:160]
        address = str(item.get("address") or "").strip()[:300]
        pin = str(item.get("pin") or "").strip()
        full_address = str(item.get("fullAddress") or "").strip()[:500]
        if not name or not address:
            return None, "Location name and address are required."
        if require_pin:
            if not re.fullmatch(r"\d{6}", pin):
                return None, "Please enter a valid 6-digit PIN code."
        elif pin and not re.fullmatch(r"\d{6}", pin):
            return None, "Please enter a valid 6-digit PIN code."

        raw_hours = item.get("hours") if isinstance(item.get("hours"), dict) else {}
        wd_open = bool(raw_hours.get("wdOpen", True))
        sun_open = bool(raw_hours.get("sunOpen", False))
        wd_s1_from = _validate_hhmm(raw_hours.get("wdSlot1From"), "09:00")
        wd_s1_to = _validate_hhmm(raw_hours.get("wdSlot1To"), "13:00")
        wd_s2_from = _validate_hhmm(raw_hours.get("wdSlot2From"), "16:00")
        wd_s2_to = _validate_hhmm(raw_hours.get("wdSlot2To"), "20:00")
        sun_from = _validate_hhmm(raw_hours.get("sunFrom"), "09:00")
        sun_to = _validate_hhmm(raw_hours.get("sunTo"), "13:00")

        if None in (wd_s1_from, wd_s1_to, wd_s2_from, wd_s2_to, sun_from, sun_to):
            return None, "Operating hours must be in HH:MM format."
        if wd_open and (wd_s1_from >= wd_s1_to or wd_s2_from >= wd_s2_to):
            return None, "Weekday start time must be before end time."
        if sun_open and sun_from >= sun_to:
            return None, "Sunday start time must be before end time."

        loc_id = str(item.get("id") or "").strip()[:64] or f"loc-{idx + 1}"
        normalized.append({
            "id": loc_id,
            "name": name,
            "address": address,
            "pin": pin,
            "fullAddress": full_address,
            "badge": "Primary" if idx == 0 else "Secondary",
            "hours": {
                "wdOpen": wd_open,
                "wdSlot1From": wd_s1_from,
                "wdSlot1To": wd_s1_to,
                "wdSlot2From": wd_s2_from,
                "wdSlot2To": wd_s2_to,
                "sunOpen": sun_open,
                "sunFrom": sun_from,
                "sunTo": sun_to,
            },
        })
    return normalized, None


def _build_doctor_practice_locations_payload(extra_doc=None):
    extra = extra_doc if isinstance(extra_doc, dict) else {}
    raw = extra.get("practice_locations")
    if not isinstance(raw, list):
        return []
    normalized, err = _normalize_doctor_practice_locations(raw, require_pin=False)
    return normalized if not err and normalized is not None else []


def _build_lab_practice_locations_payload(lab, extra_doc=None):
    """Return Lab practice locations, seeding the registered LabProfile address as Primary when empty."""
    locations = _build_doctor_practice_locations_payload(extra_doc)
    if locations or not lab:
        return locations

    name = str(lab.lab_name or lab.owner_name or "Primary Lab Location").strip()[:160]
    raw_addr = str(lab.address or "").strip()
    city_name = str(lab.city.name).strip() if getattr(lab, "city", None) and getattr(lab.city, "name", None) else ""
    state_name = str(lab.state.name).strip() if getattr(lab, "state", None) and getattr(lab.state, "name", None) else ""

    addr_parts = []
    for part in (raw_addr, city_name, state_name):
        if part and part.casefold() not in ", ".join(addr_parts).casefold():
            addr_parts.append(part)
    address = (", ".join(addr_parts) or "Address not specified")[:300]

    raw_pin = re.sub(r"\D", "", str(lab.pincode or ""))
    pin = raw_pin if len(raw_pin) == 6 else ""

    default_loc = {
        "id": "loc-registered-1",
        "name": name,
        "address": address,
        "pin": pin,
        "fullAddress": address[:500],
        "badge": "Primary",
        "hours": {
            "wdOpen": True,
            "wdSlot1From": "09:00",
            "wdSlot1To": "13:00",
            "wdSlot2From": "16:00",
            "wdSlot2To": "20:00",
            "sunOpen": False,
            "sunFrom": "09:00",
            "sunTo": "13:00",
        },
    }
    try:
        settings.MONGO_DB["lab_profile_settings"].update_one(
            {"lab_id": int(lab.pk)},
            {"$set": {"lab_id": int(lab.pk), "practice_locations": [default_loc]}},
            upsert=True,
        )
    except Exception:
        pass
    return [default_loc]


def _build_doctor_notifications_payload(user, extra_doc=None):
    extra = extra_doc if isinstance(extra_doc, dict) else {}
    notif_meta = extra.get("notifications") if isinstance(extra.get("notifications"), dict) else {}
    start_t = getattr(user, "quite_mode_start_time", None)
    end_t = getattr(user, "quite_mode_end_time", None)
    return {
        "inapp_notifications": bool(getattr(user, "inapp_notifications", True)),
        "booking_updates": bool(notif_meta.get("booking_updates", True)),
        "admission_updates": bool(notif_meta.get("admission_updates", True)),
        "bed_availability_alerts": bool(notif_meta.get("bed_availability_alerts", True)),
        "offer_notifications": bool(notif_meta.get("offer_notifications", True)),
        "document_notifications": bool(notif_meta.get("document_notifications", True)),
        "payment_notifications": bool(notif_meta["payment_notifications"]) if "payment_notifications" in notif_meta else bool(getattr(user, "payment_notifications", True)),
        "promotions_and_offers": bool(notif_meta["promotions_and_offers"]) if "promotions_and_offers" in notif_meta else bool(getattr(user, "promotions_and_offers", True)),
        "quite_mode": bool(getattr(user, "quite_mode", False)),
        "quiet_start": start_t.strftime("%H:%M") if start_t else str(notif_meta.get("quiet_start") or "22:00"),
        "quiet_end": end_t.strftime("%H:%M") if end_t else str(notif_meta.get("quiet_end") or "08:00"),
    }


def _build_doctor_profile_payload(user, doctor, extra_doc=None):
    extra = extra_doc if isinstance(extra_doc, dict) else _get_doctor_extra_profile(doctor.pk)
    country_val = str(doctor.country or "").strip()
    if country_val == "1" or not country_val:
        country_val = "India"
    phone_val = doctor.contact_number or user.phone_number or ""
    if phone_val and user.phone_country_code and not str(phone_val).startswith("+"):
        display_phone = f"{user.phone_country_code} {phone_val}"
    else:
        display_phone = phone_val
    doctor_services = []
    try:
        from services.models import DoctorServiceRate

        seen_services = set()
        for svc_name in (
            DoctorServiceRate.objects.filter(doctor=doctor)
            .select_related("service")
            .values_list("service__name", flat=True)
        ):
            clean_svc = str(svc_name or "").strip()
            if clean_svc and clean_svc not in seen_services:
                seen_services.add(clean_svc)
                doctor_services.append(clean_svc)
    except Exception:
        doctor_services = []

    practice_locations = _build_doctor_practice_locations_payload(extra)
    primary_loc = next(
        (
            loc for loc in practice_locations
            if isinstance(loc, dict) and str(loc.get("badge") or "").strip().casefold() == "primary"
        ),
        None,
    )
    primary_hours_text = ""
    if primary_loc:
        hrs = primary_loc.get("hours") if isinstance(primary_loc.get("hours"), dict) else {}
        if hrs.get("wdOpen", True):
            wd_txt = f"Mon-Sat {hrs.get('wdSlot1From', '09:00')}-{hrs.get('wdSlot1To', '13:00')} | {hrs.get('wdSlot2From', '16:00')}-{hrs.get('wdSlot2To', '20:00')}"
        else:
            wd_txt = "Mon-Sat Closed"
        sun_txt = f"Sun {hrs.get('sunFrom', '09:00')}-{hrs.get('sunTo', '13:00')}" if hrs.get("sunOpen") else "Sun Closed"
        loc_name = str(primary_loc.get("name") or "").strip()
        primary_hours_text = f"{loc_name}: {wd_txt}, {sun_txt}" if loc_name else f"{wd_txt}, {sun_txt}"

    return {
        "full_name": doctor.full_name or "",
        "clinic_name": doctor.clinic_name or doctor.full_name or "",
        "qualification": doctor.other_education or (doctor.education.name if doctor.education else ""),
        "gender": doctor.gender or "",
        "date_of_birth": extra.get("dob", ""),
        "registration_number": doctor.registration_number or "",
        "year_est": extra.get("year_established", ""),
        "doctor_phone": display_phone,
        "doctor_email": user.email or "",
        "hospital_website": extra.get("website", ""),
        "bussiness_registration_number": extra.get("business_registration_ref", ""),
        "address_area": extra.get("address_area") or doctor.full_address or "",
        "address_city": doctor.city.name if doctor.city else "",
        "address_state": doctor.state.name if doctor.state else "",
        "address_pin": doctor.pincode or "",
        "address_country": country_val,
        "latitude": extra.get("latitude", ""),
        "longitude": extra.get("longitude", ""),
        "is_verified": bool(doctor.is_verified),
        "verification_status": doctor.verification_status or "pending",
        "hospital_public_name": doctor.full_name or doctor.clinic_name or "",
        "hospital_logo_path": doctor.profile_photo_path or "",
        "specialization": extra.get("specialization") or (doctor.specialty.name if doctor.specialty else ""),
        "hospital_service_tags": doctor_services,
        "hospital_hours": primary_hours_text,
        "hospital_description": extra.get("short_bio", ""),
        "hospital_short_desc": extra.get("short_bio", ""),
        "owner_name": doctor.owner_name or doctor.full_name or "",
    }


@dashboard_login_required
@require_http_methods(["GET", "POST"])
def doctor_settings_api(request):
    user = request.user_obj
    if getattr(user, "user_type", "") != "doctor":
        return JsonResponse({"success": False, "message": "Doctor access is required."}, status=403)

    doctor = DoctorProfile.objects.filter(user=user).select_related("state", "city", "education", "specialty").first()
    if not doctor:
        return JsonResponse({"success": False, "message": "Doctor profile not found."}, status=404)

    if request.method == "GET":
        extra_doc = _get_doctor_extra_profile(doctor.pk)
        return JsonResponse({
            "success": True,
            "profile": _build_doctor_profile_payload(user, doctor, extra_doc),
            "documents": _build_doctor_documents_payload(doctor, extra_doc),
            "notifications": _build_doctor_notifications_payload(user, extra_doc),
            "practice_locations": _build_doctor_practice_locations_payload(extra_doc),
            "policies": _get_doctor_policies_payload(),
        })

    try:
        payload = json.loads(request.body)
    except (json.JSONDecodeError, UnicodeDecodeError):
        return JsonResponse({"success": False, "message": "Invalid JSON."}, status=400)

    if isinstance(payload, dict) and payload.get("action") == "remove_logo":
        old_logo = doctor.profile_photo_path
        doctor.profile_photo_path = ""
        doctor.profile_photo_virus_scanned = False
        doctor.save(update_fields=["profile_photo_path", "profile_photo_virus_scanned"])
        if old_logo:
            _safe_delete_doctor_media_file(old_logo)
        return JsonResponse({
            "success": True,
            "message": "Doctor profile photo removed.",
            "profile": _build_doctor_profile_payload(user, doctor),
        })

    if isinstance(payload, dict) and payload.get("action") == "delete_document":
        doc_type = str(payload.get("doc_type") or "").strip()
        if doc_type not in DOCTOR_DOCUMENT_FIELD_MAP:
            return JsonResponse({"success": False, "message": "Unsupported doctor document."}, status=400)
        path_field, scanned_field, _subdir, _num_field, _label = DOCTOR_DOCUMENT_FIELD_MAP[doc_type]
        existing_extra = _get_doctor_extra_profile(doctor.pk)
        docs_meta = dict(existing_extra.get("documents") or {})
        meta_entry = docs_meta.get(doc_type) if isinstance(docs_meta.get(doc_type), dict) else {}
        old_path = str(getattr(doctor, path_field, "") or "").strip() if path_field else str(meta_entry.get("path") or "").strip()

        with transaction.atomic():
            if path_field:
                setattr(doctor, path_field, "")
                setattr(doctor, scanned_field, False)
                doctor.save(update_fields=[path_field, scanned_field])
            if doc_type in docs_meta:
                entry_copy = dict(docs_meta[doc_type]) if isinstance(docs_meta[doc_type], dict) else {}
                entry_copy["path"] = ""
                entry_copy["filename"] = ""
                entry_copy["status"] = "missing"
                entry_copy["virus_scanned"] = False
                docs_meta[doc_type] = entry_copy
            settings.MONGO_DB["doctor_profile_settings"].update_one(
                {"doctor_id": int(doctor.pk)},
                {"$set": {"doctor_id": int(doctor.pk), "documents": docs_meta, "updated_at": timezone.now().isoformat()}},
                upsert=True,
            )
        if old_path:
            _safe_delete_doctor_media_file(old_path)
        updated_extra = _get_doctor_extra_profile(doctor.pk)
        return JsonResponse({
            "success": True,
            "message": "Document removed successfully.",
            "documents": _build_doctor_documents_payload(doctor, updated_extra),
        })

    if isinstance(payload, dict) and payload.get("section") == "notifications":
        incoming = payload.get("data")
        if not isinstance(incoming, dict):
            return JsonResponse({"success": False, "message": "Invalid notification settings payload."}, status=400)
        from datetime import time as dt_time

        def parse_hhmm(val):
            s = str(val or "").strip()
            m = re.fullmatch(r"(\d{2}):(\d{2})", s)
            if not m:
                return None
            hh, mm = int(m.group(1)), int(m.group(2))
            if not (0 <= hh <= 23 and 0 <= mm <= 59):
                return None
            return dt_time(hh, mm)

        existing_extra = _get_lab_extra_profile(lab.pk)
        notif_meta = dict(existing_extra.get("notifications") or {})
        user_update_fields = []

        bool_user_fields = {
            "inapp_notifications": "inapp_notifications",
            "payment_notifications": "payment_notifications",
            "promotions_and_offers": "promotions_and_offers",
            "quite_mode": "quite_mode",
        }
        bool_meta_keys = [
            "inapp_notifications",
            "booking_updates",
            "admission_updates",
            "bed_availability_alerts",
            "offer_notifications",
            "document_notifications",
            "payment_notifications",
            "promotions_and_offers",
            "quite_mode",
        ]
        for key in bool_meta_keys:
            if key in incoming:
                if not isinstance(incoming[key], bool):
                    return JsonResponse({"success": False, "message": f"{key} must be a boolean."}, status=400)
                notif_meta[key] = incoming[key]
                if key in bool_user_fields:
                    setattr(user, bool_user_fields[key], incoming[key])
                    user_update_fields.append(bool_user_fields[key])

        if "quiet_start" in incoming:
            parsed_start = parse_hhmm(incoming["quiet_start"])
            if parsed_start is None:
                return JsonResponse({"success": False, "message": "Quiet start time must be in HH:MM format."}, status=400)
            user.quite_mode_start_time = parsed_start
            user_update_fields.append("quite_mode_start_time")
            notif_meta["quiet_start"] = parsed_start.strftime("%H:%M")

        if "quiet_end" in incoming:
            parsed_end = parse_hhmm(incoming["quiet_end"])
            if parsed_end is None:
                return JsonResponse({"success": False, "message": "Quiet end time must be in HH:MM format."}, status=400)
            user.quite_mode_end_time = parsed_end
            user_update_fields.append("quite_mode_end_time")
            notif_meta["quiet_end"] = parsed_end.strftime("%H:%M")

        with transaction.atomic():
            if user_update_fields:
                user.save(update_fields=list(dict.fromkeys(user_update_fields)))
            settings.MONGO_DB["lab_profile_settings"].update_one(
                {"lab_id": int(lab.pk)},
                {"$set": {"lab_id": int(lab.pk), "notifications": notif_meta, "updated_at": timezone.now().isoformat()}},
                upsert=True,
            )
        updated_extra = _get_lab_extra_profile(lab.pk)
        return JsonResponse({
            "success": True,
            "message": "Notification preferences saved successfully!",
            "notifications": _build_doctor_notifications_payload(user, updated_extra),
        })

    if isinstance(payload, dict) and payload.get("section") == "documents":
        existing_extra = _get_doctor_extra_profile(doctor.pk)
        docs_meta = dict(existing_extra.get("documents") or {})
        incoming_docs = payload.get("data") if isinstance(payload.get("data"), dict) else {}
        for key, item in incoming_docs.items():
            if key in DOCTOR_DOCUMENT_FIELD_MAP and isinstance(item, dict):
                prev = dict(docs_meta.get(key) or {}) if isinstance(docs_meta.get(key), dict) else {}
                if "number" in item:
                    prev["number"] = str(item.get("number") or "").strip()[:100]
                docs_meta[key] = prev
        settings.MONGO_DB["doctor_profile_settings"].update_one(
            {"doctor_id": int(doctor.pk)},
            {"$set": {"doctor_id": int(doctor.pk), "documents": docs_meta, "updated_at": timezone.now().isoformat()}},
            upsert=True,
        )
        updated_extra = _get_doctor_extra_profile(doctor.pk)
        return JsonResponse({
            "success": True,
            "message": "Changes saved successfully!",
            "documents": _build_doctor_documents_payload(doctor, updated_extra),
        })

    if isinstance(payload, dict) and payload.get("section") == "notifications":
        incoming = payload.get("data")
        if not isinstance(incoming, dict):
            return JsonResponse({"success": False, "message": "Invalid notification settings payload."}, status=400)
        from datetime import time as dt_time

        def parse_hhmm(val):
            s = str(val or "").strip()
            m = re.fullmatch(r"(\d{2}):(\d{2})", s)
            if not m:
                return None
            hh, mm = int(m.group(1)), int(m.group(2))
            if not (0 <= hh <= 23 and 0 <= mm <= 59):
                return None
            return dt_time(hh, mm)

        existing_extra = _get_doctor_extra_profile(doctor.pk)
        notif_meta = dict(existing_extra.get("notifications") or {})
        user_update_fields = []

        bool_user_fields = {
            "inapp_notifications": "inapp_notifications",
            "payment_notifications": "payment_notifications",
            "promotions_and_offers": "promotions_and_offers",
            "quite_mode": "quite_mode",
        }
        bool_meta_keys = [
            "inapp_notifications",
            "booking_updates",
            "admission_updates",
            "bed_availability_alerts",
            "offer_notifications",
            "document_notifications",
            "payment_notifications",
            "promotions_and_offers",
            "quite_mode",
        ]
        for key in bool_meta_keys:
            if key in incoming:
                if not isinstance(incoming[key], bool):
                    return JsonResponse({"success": False, "message": f"{key} must be a boolean."}, status=400)
                notif_meta[key] = incoming[key]
                if key in bool_user_fields:
                    setattr(user, bool_user_fields[key], incoming[key])
                    user_update_fields.append(bool_user_fields[key])

        if "quiet_start" in incoming:
            parsed_start = parse_hhmm(incoming["quiet_start"])
            if parsed_start is None:
                return JsonResponse({"success": False, "message": "Quiet start time must be in HH:MM format."}, status=400)
            user.quite_mode_start_time = parsed_start
            user_update_fields.append("quite_mode_start_time")
            notif_meta["quiet_start"] = parsed_start.strftime("%H:%M")

        if "quiet_end" in incoming:
            parsed_end = parse_hhmm(incoming["quiet_end"])
            if parsed_end is None:
                return JsonResponse({"success": False, "message": "Quiet end time must be in HH:MM format."}, status=400)
            user.quite_mode_end_time = parsed_end
            user_update_fields.append("quite_mode_end_time")
            notif_meta["quiet_end"] = parsed_end.strftime("%H:%M")

        with transaction.atomic():
            if user_update_fields:
                user.save(update_fields=list(dict.fromkeys(user_update_fields)))
            settings.MONGO_DB["doctor_profile_settings"].update_one(
                {"doctor_id": int(doctor.pk)},
                {"$set": {"doctor_id": int(doctor.pk), "notifications": notif_meta, "updated_at": timezone.now().isoformat()}},
                upsert=True,
            )
        updated_extra = _get_doctor_extra_profile(doctor.pk)
        return JsonResponse({
            "success": True,
            "message": "Notification preferences saved successfully!",
            "notifications": _build_doctor_notifications_payload(user, updated_extra),
        })

    if isinstance(payload, dict) and payload.get("section") == "practice_locations":
        incoming = payload.get("data")
        if isinstance(incoming, dict):
            incoming = incoming.get("locations")
        normalized_locations, loc_err = _normalize_doctor_practice_locations(incoming)
        if loc_err:
            return JsonResponse({"success": False, "message": loc_err}, status=400)
        settings.MONGO_DB["doctor_profile_settings"].update_one(
            {"doctor_id": int(doctor.pk)},
            {"$set": {"doctor_id": int(doctor.pk), "practice_locations": normalized_locations, "updated_at": timezone.now().isoformat()}},
            upsert=True,
        )
        return JsonResponse({
            "success": True,
            "message": "Practice locations saved successfully!",
            "practice_locations": normalized_locations,
        })

    if not isinstance(payload, dict) or payload.get("section") != "profile" or not isinstance(payload.get("data"), dict):
        return JsonResponse({"success": False, "message": "Invalid doctor profile payload."}, status=400)

    value = payload["data"]
    full_name = str(value.get("full_name") or "").strip() if "full_name" in value else (doctor.full_name or "")
    qualification = str(value.get("qualification") or "").strip() if "qualification" in value else (doctor.other_education or (doctor.education.name if doctor.education else ""))
    gender = str(value.get("gender") or "").strip() if "gender" in value else (doctor.gender or "")
    dob = str(value.get("date_of_birth") or "").strip()
    reg_number = str(value.get("registration_number") or "").strip() if "registration_number" in value else (doctor.registration_number or "")
    year_est = str(value.get("year_est") or "").strip()
    raw_phone = str(value.get("doctor_phone") or "").strip()
    email = str(value.get("doctor_email") or "").strip() if "doctor_email" in value else (user.email or "")
    website = str(value.get("hospital_website") or "").strip()
    business_ref = str(value.get("bussiness_registration_number") or "").strip()
    specialization = str(value.get("specialization") or "").strip()
    if "hospital_description" in value:
        short_bio = str(value.get("hospital_description") or "").strip()
    elif "hospital_short_desc" in value:
        short_bio = str(value.get("hospital_short_desc") or "").strip()
    else:
        short_bio = ""
    clinic_name = str(value.get("clinic_name") or "").strip() if "clinic_name" in value else (doctor.clinic_name or full_name)
    address_area = str(value.get("address_area") or "").strip()
    address_pin = str(value.get("address_pin") or "").strip()
    address_country = str(value.get("address_country") or "").strip()
    city_name = str(value.get("address_city") or "").strip()
    state_name = str(value.get("address_state") or "").strip()

    if not full_name:
        return JsonResponse({"success": False, "message": "Full name is required."}, status=400)
    if len(full_name) > 255:
        return JsonResponse({"success": False, "message": "Full name is too long."}, status=400)
    if not qualification:
        return JsonResponse({"success": False, "message": "Qualification is required."}, status=400)
    if not reg_number:
        return JsonResponse({"success": False, "message": "Registration number is required."}, status=400)
    if len(specialization) > 255:
        return JsonResponse({"success": False, "message": "Specialization is too long."}, status=400)
    if len(short_bio) > 300:
        return JsonResponse({"success": False, "message": "Short bio must be 300 characters or fewer."}, status=400)
    if gender and gender not in {"Male", "Female", "Other"}:
        return JsonResponse({"success": False, "message": "Gender must be Male, Female, or Other."}, status=400)
    if dob:
        if not re.fullmatch(r"\d{2}/\d{2}/\d{4}", dob):
            return JsonResponse({"success": False, "message": "Date of birth must be in DD/MM/YYYY format."}, status=400)
        try:
            from datetime import datetime
            datetime.strptime(dob, "%d/%m/%Y")
        except ValueError:
            return JsonResponse({"success": False, "message": "Enter a valid date of birth."}, status=400)
    if year_est:
        current_year = timezone.localdate().year
        if not re.fullmatch(r"\d{4}", year_est) or not (1900 <= int(year_est) <= current_year):
            return JsonResponse({"success": False, "message": f"Year established must be between 1900 and {current_year}."}, status=400)

    if not email:
        return JsonResponse({"success": False, "message": "Email address is required."}, status=400)
    try:
        validate_email(email)
    except ValidationError:
        return JsonResponse({"success": False, "message": "Enter a valid email address."}, status=400)
    if User.objects.filter(email__iexact=email).exclude(pk=user.pk).exists():
        return JsonResponse({"success": False, "message": "This email address is already registered to another account."}, status=400)

    phone_digits = re.sub(r"\D", "", raw_phone)
    if "doctor_phone" in value:
        if len(phone_digits) < 10 or len(phone_digits) > 15:
            return JsonResponse({"success": False, "message": "Enter a valid public phone number (10 to 15 digits)."}, status=400)
        local_phone = phone_digits[-10:]
        if User.objects.filter(phone_number=local_phone).exclude(pk=user.pk).exists():
            return JsonResponse({"success": False, "message": "This phone number is already registered to another account."}, status=400)
    else:
        local_phone = user.phone_number

    if website and not re.match(r"^https?://", website, re.IGNORECASE):
        return JsonResponse({"success": False, "message": "Website must start with http:// or https://."}, status=400)
    if address_pin and not re.fullmatch(r"\d{6}", address_pin):
        return JsonResponse({"success": False, "message": "Enter a valid 6-digit PIN code."}, status=400)

    raw_lat = value.get("latitude", value.get("profile_latitude"))
    raw_lng = value.get("longitude", value.get("profile_longitude"))
    has_coords = ("latitude" in value or "profile_latitude" in value or "longitude" in value or "profile_longitude" in value)
    parsed_lat = None
    parsed_lng = None
    if has_coords:
        if (raw_lat not in (None, "")) or (raw_lng not in (None, "")):
            try:
                parsed_lat = float(raw_lat)
                parsed_lng = float(raw_lng)
                if not (-90 <= parsed_lat <= 90 and -180 <= parsed_lng <= 180):
                    raise ValueError("out of range")
            except (TypeError, ValueError):
                return JsonResponse({"success": False, "message": "Enter valid GPS latitude and longitude."}, status=400)

    state = State.objects.filter(name__iexact=state_name).first() if state_name else None
    if state_name and not state:
        return JsonResponse({"success": False, "message": "Choose a valid state."}, status=400)
    target_state = state or doctor.state
    city = City.objects.filter(name__iexact=city_name, state=target_state).first() if city_name and target_state else None
    if city_name and not city:
        return JsonResponse({"success": False, "message": "Choose a valid city and state."}, status=400)

    existing_extra = _get_doctor_extra_profile(doctor.pk)
    try:
        with transaction.atomic():
            user.email = email
            if "doctor_phone" in value and local_phone:
                user.phone_number = local_phone
                cc_match = re.match(r"^(\+\d{1,4})", raw_phone)
                if cc_match:
                    user.phone_country_code = normalize_dial_code(cc_match.group(1))
            user.save()

            doctor.full_name = full_name
            if clinic_name:
                doctor.clinic_name = clinic_name
            doctor.other_education = qualification
            if gender:
                doctor.gender = gender
            doctor.registration_number = reg_number
            if "specialization" in value and specialization:
                matched_spec = DoctorSpeciality.objects.filter(name__iexact=specialization).first()
                if matched_spec:
                    doctor.specialty = matched_spec
            if "doctor_phone" in value and local_phone:
                doctor.contact_number = local_phone
            if "address_area" in value:
                doctor.full_address = address_area
            if "address_pin" in value:
                doctor.pincode = address_pin
            if address_country:
                doctor.country = address_country
            if state:
                doctor.state = state
            if city:
                doctor.city = city
            doctor.save()
    except Exception as exc:
        return JsonResponse({"success": False, "message": str(exc)}, status=400)

    extra_payload = {
        "dob": dob if "date_of_birth" in value else existing_extra.get("dob", ""),
        "year_established": year_est if "year_est" in value else existing_extra.get("year_established", ""),
        "website": website if "hospital_website" in value else existing_extra.get("website", ""),
        "business_registration_ref": business_ref if "bussiness_registration_number" in value else existing_extra.get("business_registration_ref", ""),
        "specialization": specialization if "specialization" in value else existing_extra.get("specialization", (doctor.specialty.name if doctor.specialty else "")),
        "short_bio": short_bio if ("hospital_description" in value or "hospital_short_desc" in value) else existing_extra.get("short_bio", ""),
        "address_area": address_area if "address_area" in value else existing_extra.get("address_area", ""),
        "latitude": (round(parsed_lat, 6) if parsed_lat is not None else "") if has_coords else existing_extra.get("latitude", ""),
        "longitude": (round(parsed_lng, 6) if parsed_lng is not None else "") if has_coords else existing_extra.get("longitude", ""),
    }
    try:
        settings.MONGO_DB["doctor_profile_settings"].update_one(
            {"doctor_id": int(doctor.pk)},
            {"$set": {"doctor_id": int(doctor.pk), **extra_payload, "updated_at": timezone.now().isoformat()}},
            upsert=True,
        )
    except Exception:
        pass

    return JsonResponse({
        "success": True,
        "message": "Doctor profile saved.",
        "profile": _build_doctor_profile_payload(user, doctor, extra_payload),
    })


@dashboard_login_required
@require_POST
def doctor_settings_upload_api(request):
    user = request.user_obj
    if getattr(user, "user_type", "") != "doctor":
        return JsonResponse({"success": False, "message": "Doctor access is required."}, status=403)

    doctor = DoctorProfile.objects.filter(user=user).select_related("state", "city", "education", "specialty").first()
    if not doctor:
        return JsonResponse({"success": False, "message": "Doctor profile not found."}, status=404)

    upload = request.FILES.get("file")
    if not upload:
        return JsonResponse({"success": False, "message": "Choose a file to upload."}, status=400)

    upload_type = str(request.POST.get("upload_type") or "").strip()
    doc_type = str(request.POST.get("doc_type") or "").strip()
    ext = os.path.splitext(getattr(upload, "name", "") or "")[1].lower()

    if upload_type == "doctor_document":
        if doc_type not in DOCTOR_DOCUMENT_FIELD_MAP:
            return JsonResponse({"success": False, "message": "Unsupported doctor document."}, status=400)
        if ext not in {".pdf", ".jpg", ".jpeg", ".png"}:
            return JsonResponse({"success": False, "message": "Only PDF, JPG, JPEG, and PNG files are allowed."}, status=400)
        if getattr(upload, "size", 0) > 1 * 1024 * 1024:
            return JsonResponse({"success": False, "message": "Maximum file size is 1MB."}, status=400)
        content_err = _validate_doctor_upload_content(
            upload, ext, {"application/pdf", "image/jpeg", "image/jpg", "image/png"}
        )
        if content_err:
            return JsonResponse({"success": False, "message": content_err}, status=400)

        path_field, scanned_field, subdir_prefix, _num_field, label = DOCTOR_DOCUMENT_FIELD_MAP[doc_type]
        file_path, error = validate_and_save_file(
            upload,
            f"{subdir_prefix}/{doctor.pk}",
            label,
            user_type="doctor",
            user=user,
        )
        if error:
            return JsonResponse({"success": False, "message": error}, status=400)

        clean_path = str(file_path).replace("\\", "/").strip()
        existing_extra = _get_doctor_extra_profile(doctor.pk)
        docs_meta = dict(existing_extra.get("documents") or {})
        prev_entry = docs_meta.get(doc_type) if isinstance(docs_meta.get(doc_type), dict) else {}
        old_path = str(getattr(doctor, path_field, "") or "").strip() if path_field else str(prev_entry.get("path") or "").strip()

        doc_entry = {
            "path": clean_path,
            "filename": os.path.basename(getattr(upload, "name", "") or clean_path),
            "status": "uploaded",
            "virus_scanned": True,
            "number": prev_entry.get("number", ""),
        }
        try:
            with transaction.atomic():
                if path_field:
                    setattr(doctor, path_field, clean_path)
                    setattr(doctor, scanned_field, True)
                    doctor.save(update_fields=[path_field, scanned_field])
                docs_meta[doc_type] = doc_entry
                settings.MONGO_DB["doctor_profile_settings"].update_one(
                    {"doctor_id": int(doctor.pk)},
                    {"$set": {"doctor_id": int(doctor.pk), "documents": docs_meta, "updated_at": timezone.now().isoformat()}},
                    upsert=True,
                )
        except Exception as exc:
            _safe_delete_doctor_media_file(clean_path)
            return JsonResponse({"success": False, "message": str(exc)}, status=500)

        if old_path and old_path != clean_path:
            _safe_delete_doctor_media_file(old_path)

        updated_extra = _get_doctor_extra_profile(doctor.pk)
        docs_payload = _build_doctor_documents_payload(doctor, updated_extra)
        return JsonResponse({
            "success": True,
            "message": f"{label} uploaded.",
            "path": clean_path,
            "document": docs_payload[doc_type],
            "documents": docs_payload,
        })

    if ext not in {".png", ".jpg", ".jpeg"}:
        return JsonResponse({"success": False, "message": "Only PNG and JPG images are allowed."}, status=400)
    if getattr(upload, "size", 0) > 2 * 1024 * 1024:
        return JsonResponse({"success": False, "message": "Profile photo must be 2 MB or smaller."}, status=400)
    content_err = _validate_doctor_upload_content(upload, ext, {"image/jpeg", "image/jpg", "image/png"})
    if content_err:
        return JsonResponse({"success": False, "message": content_err}, status=400)

    file_path, error = validate_and_save_file(
        upload,
        f"profile_photo/{doctor.pk}",
        "Doctor profile photo",
        user_type="doctor",
        user=user,
    )
    if error:
        return JsonResponse({"success": False, "message": error}, status=400)

    clean_path = str(file_path).replace("\\", "/").strip()
    old_logo = str(doctor.profile_photo_path or "").strip()
    doctor.profile_photo_path = clean_path
    doctor.profile_photo_virus_scanned = True
    doctor.save(update_fields=["profile_photo_path", "profile_photo_virus_scanned"])
    if old_logo and old_logo != clean_path:
        _safe_delete_doctor_media_file(old_logo)

    return JsonResponse({
        "success": True,
        "message": "Doctor profile photo uploaded.",
        "path": clean_path,
        "profile": _build_doctor_profile_payload(user, doctor),
    })


@dashboard_login_required
@require_GET
@xframe_options_sameorigin
def doctor_settings_document(request, path):
    import urllib.parse

    user = request.user_obj
    if getattr(user, "user_type", "") != "doctor":
        raise Http404

    doctor = DoctorProfile.objects.filter(user=user).first()
    if not doctor:
        raise Http404

    def normalize_rel_path(val):
        raw = urllib.parse.unquote(str(val or "")).replace("\\", "/").lstrip("/")
        if not raw:
            return ""
        return os.path.normpath(raw).replace("\\", "/")

    requested_path = normalize_rel_path(path)
    owned_paths = [
        normalize_rel_path(p)
        for p in [
            doctor.profile_photo_path,
            doctor.registration_certificate_path,
            doctor.aadhar_doc_path,
            doctor.pan_doc_path,
            doctor.clinic_photo_path,
        ]
        if p
    ]
    extra = _get_doctor_extra_profile(doctor.pk)
    docs_meta = extra.get("documents") if isinstance(extra.get("documents"), dict) else {}
    for entry in docs_meta.values():
        if isinstance(entry, dict) and entry.get("path"):
            owned_paths.append(normalize_rel_path(entry["path"]))

    if not requested_path or requested_path not in owned_paths:
        raise Http404

    media_root = os.path.abspath(settings.MEDIA_ROOT)
    full_path = os.path.abspath(os.path.join(media_root, requested_path.replace("/", os.sep)))
    try:
        if os.path.commonpath([media_root, full_path]) != media_root:
            raise Http404
    except ValueError:
        raise Http404

    if not os.path.isfile(full_path):
        raise Http404

    content_type = mimetypes.guess_type(full_path)[0] or "application/octet-stream"
    disposition = "attachment" if str(request.GET.get("download") or "").strip() in {"1", "true", "yes"} else "inline"
    response = FileResponse(open(full_path, "rb"), content_type=content_type)
    response["Content-Disposition"] = f'{disposition}; filename="{os.path.basename(full_path)}"'
    return response


def _get_lab_extra_profile(lab_id):
    if not lab_id:
        return {}
    try:
        doc = settings.MONGO_DB["lab_profile_settings"].find_one({"lab_id": int(lab_id)}) or {}
        return {
            "dob": str(doc.get("dob") or ""),
            "year_established": str(doc.get("year_established") or ""),
            "website": str(doc.get("website") or ""),
            "business_registration_ref": str(doc.get("business_registration_ref") or ""),
            "legal_name": str(doc.get("legal_name") or ""),
            "seller_category": str(doc.get("seller_category") or ""),
            "specialization": str(doc.get("specialization") or ""),
            "short_bio": str(doc.get("short_bio") or ""),
            "address_line1": str(doc.get("address_line1") or ""),
            "address_line2": str(doc.get("address_line2") or ""),
            "address_area": str(doc.get("address_area") or ""),
            "latitude": doc.get("latitude") if doc.get("latitude") not in (None, "") else "",
            "longitude": doc.get("longitude") if doc.get("longitude") not in (None, "") else "",
            "gst_number": str(doc.get("gst_number") or ""),
            "documents": doc.get("documents") if isinstance(doc.get("documents"), dict) else {},
            "notifications": doc.get("notifications") if isinstance(doc.get("notifications"), dict) else {},
            "practice_locations": doc.get("practice_locations") if isinstance(doc.get("practice_locations"), list) else [],
        }
    except Exception:
        return {}


LAB_DOCUMENT_FIELD_MAP = {
    "hospital_license": ("lab_certificate_path", "lab_certificate_virus_scanned", "certificate", "lab_certificate_number", "Lab License Document"),
    "admin_identity": ("identity_proof_aadhar_path", "identity_proof_aadhar_virus_scanned", "aadhar", "identity_proof_aadhar_number", "Admin Identity Proof"),
    "gov_license": ("gov_license_path", "gov_license_virus_scanned", "license", "gov_license_number", "Government License Document"),
    "pan_document": ("identity_proof_pan_path", "identity_proof_pan_virus_scanned", "pan", "identity_proof_pan_number", "PAN Document"),
    "gst_document": (None, None, "gst", None, "GST Document"),
    "hospital_image": ("lab_photo_path", "lab_photo_virus_scanned", "lab_image", None, "Lab Image"),
}


def _safe_delete_lab_media_file(rel_path):
    clean = str(rel_path or "").replace("\\", "/").lstrip("/")
    if not clean or not clean.startswith("lab_docs/"):
        return
    media_root = os.path.abspath(settings.MEDIA_ROOT)
    full_path = os.path.abspath(os.path.join(media_root, clean.replace("/", os.sep)))
    try:
        if os.path.commonpath([media_root, full_path]) == media_root and os.path.isfile(full_path):
            os.remove(full_path)
    except Exception:
        pass


def _build_lab_documents_payload(lab, extra_doc=None):
    extra = extra_doc if isinstance(extra_doc, dict) else _get_lab_extra_profile(lab.pk)
    docs_meta = extra.get("documents") if isinstance(extra.get("documents"), dict) else {}
    rejection_reason = str(lab.rejection_reason or "").strip()
    is_rejected_profile = (str(lab.verification_status or "").strip().lower() == "rejected" and bool(rejection_reason))
    result = {
        "rejection_reason": rejection_reason,
        "verification_status": lab.verification_status or "pending",
    }
    for key, (path_field, scanned_field, _subdir, num_field, _label) in LAB_DOCUMENT_FIELD_MAP.items():
        meta = docs_meta.get(key) if isinstance(docs_meta.get(key), dict) else {}
        meta_path = str(meta.get("path") or "").strip()
        if path_field:
            path_val = str(getattr(lab, path_field, "") or "").strip()
            virus_scanned = bool(getattr(lab, scanned_field, False))
            if not path_val and meta_path:
                path_val = meta_path
                virus_scanned = bool(meta.get("virus_scanned", True))
            elif meta_path and path_val and path_val != meta_path:
                abs_model_path = os.path.join(settings.MEDIA_ROOT, path_val.replace("/", os.sep).lstrip("\\/"))
                abs_meta_path = os.path.join(settings.MEDIA_ROOT, meta_path.replace("/", os.sep).lstrip("\\/"))
                if not os.path.isfile(abs_model_path) and os.path.isfile(abs_meta_path):
                    path_val = meta_path
                    virus_scanned = bool(meta.get("virus_scanned", virus_scanned))
        else:
            path_val = meta_path
            virus_scanned = bool(meta.get("virus_scanned", bool(path_val)))
        number_val = str(getattr(lab, num_field, "") or meta.get("number") or "").strip() if num_field else str(meta.get("number") or extra.get("gst_number") or "").strip()
        filename_val = str(meta.get("filename") or (os.path.basename(path_val) if path_val else "")).strip()
        status_val = str(meta.get("status") or "").strip()
        if not status_val:
            if not path_val:
                status_val = "missing"
            elif is_rejected_profile:
                status_val = "rejected"
            else:
                status_val = "uploaded"
        result[key] = {
            "path": path_val,
            "filename": filename_val,
            "number": number_val,
            "status": status_val,
            "virus_scanned": virus_scanned,
        }
    return result


def _build_lab_profile_payload(user, lab, extra_doc=None):
    extra = extra_doc if isinstance(extra_doc, dict) else _get_lab_extra_profile(lab.pk)
    country_val = str(lab.country or "").strip()
    if country_val == "1" or not country_val or country_val == "NA":
        country_val = "India"
    phone_val = lab.contact_number or user.phone_number or ""
    if phone_val and user.phone_country_code and not str(phone_val).startswith("+"):
        display_phone = f"{user.phone_country_code} {phone_val}"
    else:
        display_phone = phone_val
    lab_services = []
    seen_services = set()
    try:
        for name in lab.services.values_list("name", flat=True):
            clean = str(name or "").strip()
            if clean and clean.casefold() not in seen_services:
                seen_services.add(clean.casefold())
                lab_services.append(clean)
    except Exception:
        pass
    try:
        from services.models import LabTestDetails
        for name in LabTestDetails.objects.filter(lab=lab, status="active").values_list("name", flat=True):
            clean = str(name or "").strip()
            if clean and clean.casefold() not in seen_services:
                seen_services.add(clean.casefold())
                lab_services.append(clean)
    except Exception:
        pass
    collection_methods = []
    try:
        from services.models import LabTestDetails
        tests_qs = LabTestDetails.objects.filter(lab=lab, status="active")
        if not tests_qs.exists():
            tests_qs = LabTestDetails.objects.filter(lab=lab)
        if tests_qs.filter(lab_visit=True).exists():
            collection_methods.append("Lab Visit")
        if tests_qs.filter(home_collection=True).exists():
            collection_methods.append("Home Collection")
    except Exception:
        collection_methods = []

    is_profile_verified = bool(
        lab.is_verified or str(lab.verification_status or "").strip().lower() == "verified"
    )
    verified_items = []
    if is_profile_verified:
        if lab.lab_registration_number or extra.get("business_registration_ref"):
            verified_items.append("Business Registration")
        if lab.lab_certificate_path or lab.gov_license_path:
            verified_items.append("Laboratory Registration")
        if not verified_items:
            verified_items.append("Business Registration")
    lab_hours = ""
    try:
        if lab.lab_timing:
            lab_hours = str(getattr(lab.lab_timing, "timing", "") or getattr(lab.lab_timing, "name", "") or "").strip()
    except Exception:
        lab_hours = ""
    return {
        "full_name": lab.lab_name or lab.owner_name or "",
        "business_name": lab.lab_name or "",
        "clinic_name": lab.lab_name or "",
        "legal_name": extra.get("legal_name") or lab.owner_name or "",
        "seller_category": extra.get("seller_category") or extra.get("specialization") or "",
        "qualification": extra.get("seller_category") or extra.get("specialization") or "",
        "gender": "",
        "date_of_birth": extra.get("dob", ""),
        "registration_number": lab.lab_registration_number or "",
        "year_est": extra.get("year_established", ""),
        "doctor_phone": display_phone,
        "doctor_email": user.email or "",
        "business_email": user.email or "",
        "hospital_website": extra.get("website", ""),
        "bussiness_registration_number": extra.get("business_registration_ref", ""),
        "address_line1": extra.get("address_line1", ""),
        "address_line2": extra.get("address_line2", ""),
        "address_area": extra.get("address_area") or lab.address or "",
        "address_city": lab.city.name if lab.city else "",
        "address_state": lab.state.name if lab.state else "",
        "address_pin": lab.pincode or "",
        "address_country": country_val,
        "latitude": extra.get("latitude", ""),
        "longitude": extra.get("longitude", ""),
        "is_verified": bool(lab.is_verified),
        "verification_status": lab.verification_status or "pending",
        "hospital_public_name": lab.lab_name or "",
        "hospital_logo_path": lab.lab_photo_path or "",
        "specialization": extra.get("seller_category") or extra.get("specialization") or "",
        "hospital_service_tags": lab_services,
        "collection_methods": collection_methods,
        "verified_items": verified_items,
        "hospital_hours": lab_hours,
        "lab_description": extra.get("short_bio", ""),
        "hospital_description": extra.get("short_bio", ""),
        "hospital_short_desc": extra.get("short_bio", ""),
        "owner_name": lab.owner_name or lab.lab_name or "",
    }


@dashboard_login_required
@require_http_methods(["GET", "POST"])
def lab_settings_api(request):
    user = request.user_obj
    if getattr(user, "user_type", "") != "lab":
        return JsonResponse({"success": False, "message": "Lab access is required."}, status=403)

    lab = LabProfile.objects.defer("latitude", "longitude").filter(user=user).select_related("state", "city").first()
    if not lab:
        return JsonResponse({"success": False, "message": "Lab profile not found."}, status=404)

    if request.method == "GET":
        extra_doc = _get_lab_extra_profile(lab.pk)
        return JsonResponse({
            "success": True,
            "profile": _build_lab_profile_payload(user, lab, extra_doc),
            "practice_locations": _build_lab_practice_locations_payload(lab, extra_doc),
            "documents": _build_lab_documents_payload(lab, extra_doc),
            "notifications": _build_doctor_notifications_payload(user, extra_doc),
            "policies": _get_lab_policies_payload(),
        })

    try:
        payload = json.loads(request.body)
    except (json.JSONDecodeError, UnicodeDecodeError):
        return JsonResponse({"success": False, "message": "Invalid JSON."}, status=400)

    if isinstance(payload, dict) and payload.get("action") == "remove_logo":
        old_logo = lab.lab_photo_path
        lab.lab_photo_path = ""
        lab.save(update_fields=["lab_photo_path"])
        if old_logo:
            _safe_delete_doctor_media_file(old_logo)
        return JsonResponse({
            "success": True,
            "message": "Lab photo removed.",
            "profile": _build_lab_profile_payload(user, lab),
        })

    if isinstance(payload, dict) and payload.get("action") == "delete_document":
        doc_type = str(payload.get("doc_type") or "").strip()
        if doc_type not in LAB_DOCUMENT_FIELD_MAP:
            return JsonResponse({"success": False, "message": "Unsupported lab document."}, status=400)
        path_field, scanned_field, _subdir, _num_field, _label = LAB_DOCUMENT_FIELD_MAP[doc_type]
        existing_extra = _get_lab_extra_profile(lab.pk)
        docs_meta = dict(existing_extra.get("documents") or {})
        meta_entry = docs_meta.get(doc_type) if isinstance(docs_meta.get(doc_type), dict) else {}
        old_path = str(getattr(lab, path_field, "") or "").strip() if path_field else str(meta_entry.get("path") or "").strip()

        with transaction.atomic():
            if path_field:
                setattr(lab, path_field, "")
                setattr(lab, scanned_field, False)
                lab.save(update_fields=[path_field, scanned_field])
            if doc_type in docs_meta:
                entry_copy = dict(docs_meta[doc_type]) if isinstance(docs_meta[doc_type], dict) else {}
                entry_copy["path"] = ""
                entry_copy["filename"] = ""
                entry_copy["status"] = "missing"
                entry_copy["virus_scanned"] = False
                settings.MONGO_DB["lab_profile_settings"].update_one(
                    {"lab_id": int(lab.pk)},
                    {"$set": {"lab_id": int(lab.pk), f"documents.{doc_type}": entry_copy, "updated_at": timezone.now().isoformat()}},
                    upsert=True,
                )
        if old_path:
            _safe_delete_lab_media_file(old_path)
        updated_extra = _get_lab_extra_profile(lab.pk)
        return JsonResponse({
            "success": True,
            "message": "Document removed successfully.",
            "documents": _build_lab_documents_payload(lab, updated_extra),
        })

    if isinstance(payload, dict) and payload.get("section") == "notifications":
        incoming = payload.get("data")
        if not isinstance(incoming, dict):
            return JsonResponse({"success": False, "message": "Invalid notification settings payload."}, status=400)
        from datetime import time as dt_time

        def parse_hhmm(val):
            s = str(val or "").strip()
            m = re.fullmatch(r"(\d{2}):(\d{2})", s)
            if not m:
                return None
            hh, mm = int(m.group(1)), int(m.group(2))
            if not (0 <= hh <= 23 and 0 <= mm <= 59):
                return None
            return dt_time(hh, mm)

        existing_extra = _get_lab_extra_profile(lab.pk)
        notif_meta = dict(existing_extra.get("notifications") or {})
        user_update_fields = []

        bool_user_fields = {
            "inapp_notifications": "inapp_notifications",
            "payment_notifications": "payment_notifications",
            "promotions_and_offers": "promotions_and_offers",
            "quite_mode": "quite_mode",
        }
        bool_meta_keys = [
            "inapp_notifications",
            "booking_updates",
            "admission_updates",
            "bed_availability_alerts",
            "offer_notifications",
            "document_notifications",
            "payment_notifications",
            "promotions_and_offers",
            "quite_mode",
        ]
        for key in bool_meta_keys:
            if key in incoming:
                if not isinstance(incoming[key], bool):
                    return JsonResponse({"success": False, "message": f"{key} must be a boolean."}, status=400)
                notif_meta[key] = incoming[key]
                if key in bool_user_fields:
                    setattr(user, bool_user_fields[key], incoming[key])
                    user_update_fields.append(bool_user_fields[key])

        if "quiet_start" in incoming:
            parsed_start = parse_hhmm(incoming["quiet_start"])
            if parsed_start is None:
                return JsonResponse({"success": False, "message": "Quiet start time must be in HH:MM format."}, status=400)
            user.quite_mode_start_time = parsed_start
            user_update_fields.append("quite_mode_start_time")
            notif_meta["quiet_start"] = parsed_start.strftime("%H:%M")

        if "quiet_end" in incoming:
            parsed_end = parse_hhmm(incoming["quiet_end"])
            if parsed_end is None:
                return JsonResponse({"success": False, "message": "Quiet end time must be in HH:MM format."}, status=400)
            user.quite_mode_end_time = parsed_end
            user_update_fields.append("quite_mode_end_time")
            notif_meta["quiet_end"] = parsed_end.strftime("%H:%M")

        with transaction.atomic():
            if user_update_fields:
                user.save(update_fields=list(dict.fromkeys(user_update_fields)))
            settings.MONGO_DB["lab_profile_settings"].update_one(
                {"lab_id": int(lab.pk)},
                {"$set": {"lab_id": int(lab.pk), "notifications": notif_meta, "updated_at": timezone.now().isoformat()}},
                upsert=True,
            )
        updated_extra = _get_lab_extra_profile(lab.pk)
        return JsonResponse({
            "success": True,
            "message": "Notification preferences saved successfully!",
            "notifications": _build_doctor_notifications_payload(user, updated_extra),
        })

    if isinstance(payload, dict) and payload.get("section") == "documents":
        existing_extra = _get_lab_extra_profile(lab.pk)
        docs_meta = dict(existing_extra.get("documents") or {})
        incoming_docs = payload.get("data") if isinstance(payload.get("data"), dict) else {}
        set_updates = {"lab_id": int(lab.pk), "updated_at": timezone.now().isoformat()}
        for key, item in incoming_docs.items():
            if key in LAB_DOCUMENT_FIELD_MAP and isinstance(item, dict):
                prev = dict(docs_meta.get(key) or {}) if isinstance(docs_meta.get(key), dict) else {}
                if "number" in item:
                    prev["number"] = str(item.get("number") or "").strip()[:100]
                set_updates[f"documents.{key}"] = prev
        settings.MONGO_DB["lab_profile_settings"].update_one(
            {"lab_id": int(lab.pk)},
            {"$set": set_updates},
            upsert=True,
        )
        updated_extra = _get_lab_extra_profile(lab.pk)
        return JsonResponse({
            "success": True,
            "message": "Changes saved successfully!",
            "documents": _build_lab_documents_payload(lab, updated_extra),
        })

    if isinstance(payload, dict) and payload.get("action") == "save_location":
        raw_lat = payload.get("latitude")
        raw_lng = payload.get("longitude")
        try:
            lat_val = round(float(raw_lat), 6)
            lng_val = round(float(raw_lng), 6)
        except (TypeError, ValueError):
            return JsonResponse({"success": False, "message": "Select valid latitude and longitude coordinates."}, status=400)
        if not (-90.0 <= lat_val <= 90.0 and -180.0 <= lng_val <= 180.0):
            return JsonResponse({"success": False, "message": "Coordinates are out of valid range."}, status=400)
        settings.MONGO_DB["lab_profile_settings"].update_one(
            {"lab_id": int(lab.pk)},
            {"$set": {"lab_id": int(lab.pk), "latitude": lat_val, "longitude": lng_val, "updated_at": timezone.now().isoformat()}},
            upsert=True,
        )
        return JsonResponse({
            "success": True,
            "message": "Location coordinates saved.",
            "profile": _build_lab_profile_payload(user, lab),
        })

    if isinstance(payload, dict) and payload.get("section") == "practice_locations":
        incoming = payload.get("data")
        normalized_locations, loc_err = _normalize_doctor_practice_locations(incoming)
        if loc_err:
            return JsonResponse({"success": False, "message": loc_err}, status=400)
        settings.MONGO_DB["lab_profile_settings"].update_one(
            {"lab_id": int(lab.pk)},
            {"$set": {"lab_id": int(lab.pk), "practice_locations": normalized_locations, "updated_at": timezone.now().isoformat()}},
            upsert=True,
        )
        return JsonResponse({
            "success": True,
            "message": "Lab locations saved.",
            "practice_locations": normalized_locations,
        })

    if not isinstance(payload, dict) or payload.get("section") != "profile" or not isinstance(payload.get("data"), dict):
        return JsonResponse({"success": False, "message": "Invalid lab profile payload."}, status=400)

    value = payload["data"]
    if any(k in value for k in ("business_name", "full_name", "clinic_name")):
        full_name = str(value.get("business_name") or value.get("full_name") or value.get("clinic_name") or "").strip()
    else:
        full_name = lab.lab_name or ""
    if not full_name:
        return JsonResponse({"success": False, "message": "Lab name is required."}, status=400)
    if len(full_name) > 255:
        return JsonResponse({"success": False, "message": "Lab name is too long."}, status=400)

    if "business_email" in value or "doctor_email" in value:
        email = str(value.get("business_email") if "business_email" in value else value.get("doctor_email") or "").strip()
    else:
        email = user.email or ""
    if email:
        try:
            validate_email(email)
        except ValidationError:
            return JsonResponse({"success": False, "message": "Enter a valid email address."}, status=400)
        if User.objects.filter(email__iexact=email).exclude(pk=user.pk).exists():
            return JsonResponse({"success": False, "message": "Email address is already in use."}, status=400)

    raw_phone = str(value.get("doctor_phone") or "").strip() if "doctor_phone" in value else (lab.contact_number or user.phone_number or "")
    if raw_phone and not re.fullmatch(r"\+?[0-9][0-9\s-]{8,14}", raw_phone):
        return JsonResponse({"success": False, "message": "Enter a valid phone number."}, status=400)
    phone_digits = re.sub(r"\D", "", raw_phone)
    local_phone = phone_digits[-10:] if len(phone_digits) >= 10 else phone_digits

    pin = str(value.get("address_pin") or "").strip() if "address_pin" in value else (lab.pincode or "")
    if pin and not re.fullmatch(r"\d{6}", pin):
        return JsonResponse({"success": False, "message": "Enter a valid 6-digit PIN code."}, status=400)

    city_name = str(value.get("address_city") or "").strip()
    state_name = str(value.get("address_state") or "").strip()
    state = State.objects.filter(name__iexact=state_name).first() if state_name else None
    if state_name and not state:
        return JsonResponse({"success": False, "message": "Choose a valid state."}, status=400)
    target_state = state or lab.state
    city = City.objects.filter(name__iexact=city_name, state=target_state).first() if city_name and target_state else None
    if city_name and not city:
        return JsonResponse({"success": False, "message": "Choose a valid city and state."}, status=400)

    existing_extra = _get_lab_extra_profile(lab.pk)
    address_line1 = str(value.get("address_line1") or "").strip()[:255] if "address_line1" in value else existing_extra.get("address_line1", "")
    address_line2 = str(value.get("address_line2") or "").strip()[:255] if "address_line2" in value else existing_extra.get("address_line2", "")
    address_area = str(value.get("address_area") or "").strip() if "address_area" in value else (existing_extra.get("address_area") or lab.address or "")
    country_val = str(value.get("address_country") or "").strip() if "address_country" in value else (lab.country or "India")
    reg_no = str(value.get("registration_number") or "").strip() if "registration_number" in value else (lab.lab_registration_number or "")
    short_bio_val = (
        str(value.get("lab_description") if "lab_description" in value else (value.get("hospital_description") or value.get("hospital_short_desc") or "")).strip()[:300]
        if any(k in value for k in ("lab_description", "hospital_description", "hospital_short_desc"))
        else existing_extra.get("short_bio", "")
    )
    legal_name_val = str(value.get("legal_name") or "").strip()[:255] if "legal_name" in value else existing_extra.get("legal_name", "")
    seller_category_val = str(value.get("seller_category") or "").strip()[:160] if "seller_category" in value else existing_extra.get("seller_category", "")

    with transaction.atomic():
        if ("business_email" in value or "doctor_email" in value) and email and email != user.email:
            user.email = email
            user.save(update_fields=["email"])
        lab.lab_name = full_name
        if "owner_name" in value:
            lab.owner_name = str(value.get("owner_name") or "").strip()[:255]
        if local_phone:
            lab.contact_number = local_phone
        if "registration_number" in value:
            lab.lab_registration_number = reg_no
        if "address_area" in value:
            lab.address = address_area
        if "address_pin" in value:
            lab.pincode = pin
        if "address_country" in value and country_val:
            lab.country = country_val
        if state:
            lab.state = state
        if city:
            lab.city = city
        elif state and not city_name:
            lab.city = None
        lab.save()

    extra_payload = {
        "dob": str(value.get("date_of_birth") or "").strip()[:30] if "date_of_birth" in value else existing_extra.get("dob", ""),
        "year_established": str(value.get("year_est") or "").strip()[:10] if "year_est" in value else existing_extra.get("year_established", ""),
        "website": str(value.get("hospital_website") or "").strip()[:255] if "hospital_website" in value else existing_extra.get("website", ""),
        "business_registration_ref": str(value.get("bussiness_registration_number") or "").strip()[:120] if "bussiness_registration_number" in value else existing_extra.get("business_registration_ref", ""),
        "legal_name": legal_name_val,
        "seller_category": seller_category_val,
        "specialization": seller_category_val or (str(value.get("specialization") or "").strip()[:160] if "specialization" in value else existing_extra.get("specialization", "")),
        "short_bio": short_bio_val,
        "address_line1": address_line1,
        "address_line2": address_line2,
        "address_area": address_area,
        "latitude": value.get("latitude", existing_extra.get("latitude", "")),
        "longitude": value.get("longitude", existing_extra.get("longitude", "")),
    }
    try:
        settings.MONGO_DB["lab_profile_settings"].update_one(
            {"lab_id": int(lab.pk)},
            {"$set": {"lab_id": int(lab.pk), **extra_payload, "updated_at": timezone.now().isoformat()}},
            upsert=True,
        )
    except Exception:
        pass

    return JsonResponse({
        "success": True,
        "message": "Lab profile saved.",
        "profile": _build_lab_profile_payload(user, lab, extra_payload),
    })


@dashboard_login_required
@require_POST
def lab_settings_upload_api(request):
    user = request.user_obj
    if getattr(user, "user_type", "") != "lab":
        return JsonResponse({"success": False, "message": "Lab access is required."}, status=403)

    lab = LabProfile.objects.defer("latitude", "longitude").filter(user=user).select_related("state", "city").first()
    if not lab:
        return JsonResponse({"success": False, "message": "Lab profile not found."}, status=404)

    upload = request.FILES.get("file")
    if not upload:
        return JsonResponse({"success": False, "message": "Choose a file to upload."}, status=400)

    upload_type = str(request.POST.get("upload_type") or "").strip()
    doc_type = str(request.POST.get("doc_type") or "").strip()
    ext = os.path.splitext(getattr(upload, "name", "") or "")[1].lower()

    if upload_type in {"lab_document", "doctor_document"}:
        if doc_type not in LAB_DOCUMENT_FIELD_MAP:
            return JsonResponse({"success": False, "message": "Unsupported lab document."}, status=400)
        if ext not in {".pdf", ".jpg", ".jpeg", ".png"}:
            return JsonResponse({"success": False, "message": "Only PDF, JPG, JPEG, and PNG files are allowed."}, status=400)
        if getattr(upload, "size", 0) > 1 * 1024 * 1024:
            return JsonResponse({"success": False, "message": "Maximum file size is 1MB."}, status=400)
        content_err = _validate_doctor_upload_content(
            upload, ext, {"application/pdf", "image/jpeg", "image/jpg", "image/png"}
        )
        if content_err:
            return JsonResponse({"success": False, "message": content_err}, status=400)

        path_field, scanned_field, subdir_prefix, _num_field, label = LAB_DOCUMENT_FIELD_MAP[doc_type]
        file_path, error = validate_and_save_file(
            upload,
            f"{subdir_prefix}/{lab.pk}",
            label,
            user_type="lab",
            user=user,
        )
        if error:
            return JsonResponse({"success": False, "message": error}, status=400)

        clean_path = str(file_path).replace("\\", "/").strip()
        existing_extra = _get_lab_extra_profile(lab.pk)
        docs_meta = dict(existing_extra.get("documents") or {})
        prev_entry = docs_meta.get(doc_type) if isinstance(docs_meta.get(doc_type), dict) else {}
        old_path = str(getattr(lab, path_field, "") or "").strip() if path_field else str(prev_entry.get("path") or "").strip()

        doc_entry = {
            "path": clean_path,
            "filename": os.path.basename(getattr(upload, "name", "") or clean_path),
            "status": "uploaded",
            "virus_scanned": True,
            "number": prev_entry.get("number", ""),
        }
        try:
            with transaction.atomic():
                if path_field:
                    setattr(lab, path_field, clean_path)
                    setattr(lab, scanned_field, True)
                    lab.save(update_fields=[path_field, scanned_field])
                settings.MONGO_DB["lab_profile_settings"].update_one(
                    {"lab_id": int(lab.pk)},
                    {"$set": {"lab_id": int(lab.pk), f"documents.{doc_type}": doc_entry, "updated_at": timezone.now().isoformat()}},
                    upsert=True,
                )
        except Exception as exc:
            _safe_delete_lab_media_file(clean_path)
            return JsonResponse({"success": False, "message": str(exc)}, status=500)

        if old_path and old_path != clean_path:
            _safe_delete_lab_media_file(old_path)

        updated_extra = _get_lab_extra_profile(lab.pk)
        docs_payload = _build_lab_documents_payload(lab, updated_extra)
        return JsonResponse({
            "success": True,
            "message": f"{label} uploaded.",
            "path": clean_path,
            "document": docs_payload[doc_type],
            "documents": docs_payload,
        })

    if ext not in {".png", ".jpg", ".jpeg"}:
        return JsonResponse({"success": False, "message": "Only PNG and JPG images are allowed."}, status=400)
    if getattr(upload, "size", 0) > 2 * 1024 * 1024:
        return JsonResponse({"success": False, "message": "Profile photo must be 2 MB or smaller."}, status=400)

    file_path, error = validate_and_save_file(
        upload,
        f"lab_photo/{lab.pk}",
        "Lab Photo",
        user_type="lab",
        user=user,
    )
    if error:
        return JsonResponse({"success": False, "message": error}, status=400)

    clean_path = str(file_path).replace("\\", "/").strip()
    old_logo = lab.lab_photo_path
    lab.lab_photo_path = clean_path
    lab.save(update_fields=["lab_photo_path"])
    if old_logo and old_logo != clean_path:
        _safe_delete_doctor_media_file(old_logo)

    return JsonResponse({
        "success": True,
        "message": "Lab photo uploaded.",
        "path": clean_path,
        "profile": _build_lab_profile_payload(user, lab),
    })


@dashboard_login_required
@require_GET
@xframe_options_sameorigin
def lab_settings_document(request, path):
    import urllib.parse

    user = request.user_obj
    if getattr(user, "user_type", "") != "lab":
        raise Http404

    lab = LabProfile.objects.defer("latitude", "longitude").filter(user=user).first()
    if not lab:
        raise Http404

    def normalize_rel_path(val):
        raw = urllib.parse.unquote(str(val or "")).replace("\\", "/").lstrip("/")
        if not raw:
            return ""
        return os.path.normpath(raw).replace("\\", "/")

    requested_path = normalize_rel_path(path)
    owned_paths = [
        normalize_rel_path(p)
        for p in [
            lab.lab_photo_path,
            lab.lab_certificate_path,
            lab.identity_proof_aadhar_path,
            lab.identity_proof_pan_path,
            lab.gov_license_path,
        ]
        if p
    ]
    extra = _get_lab_extra_profile(lab.pk)
    docs_meta = extra.get("documents") if isinstance(extra.get("documents"), dict) else {}
    for entry in docs_meta.values():
        if isinstance(entry, dict) and entry.get("path"):
            owned_paths.append(normalize_rel_path(entry["path"]))

    if not requested_path or requested_path not in owned_paths:
        raise Http404

    media_root = os.path.abspath(settings.MEDIA_ROOT)
    full_path = os.path.abspath(os.path.join(media_root, requested_path.replace("/", os.sep)))
    try:
        if os.path.commonpath([media_root, full_path]) != media_root:
            raise Http404
    except ValueError:
        raise Http404

    if not os.path.isfile(full_path):
        raise Http404

    content_type = mimetypes.guess_type(full_path)[0] or "application/octet-stream"
    disposition = "attachment" if str(request.GET.get("download") or "").strip() in {"1", "true", "yes"} else "inline"
    response = FileResponse(open(full_path, "rb"), content_type=content_type)
    response["Content-Disposition"] = f'{disposition}; filename="{os.path.basename(full_path)}"'
    return response


@dashboard_login_required
@require_http_methods(["GET", "POST"])
def hospital_settings_api(request):
    user = request.user_obj
    if user.user_type in {"doctor", "lab", "pharmacy"}:
        # Reserve separate key ranges so non-hospital team settings do not
        # overlap HospitalProfile records or each other.
        owner_offset = {
            "doctor": 1_000_000_000_000,
            "lab": 2_000_000_000_000,
            "pharmacy": 3_000_000_000_000,
        }[user.user_type]
        owner_settings_key = owner_offset + user.pk
        owner_role = {
            "doctor": "Doctor Owner",
            "lab": "Lab Owner",
            "pharmacy": "Pharmacy Owner",
        }[user.user_type]
        owner_label = {
            "doctor": "Doctor account",
            "lab": "Lab account",
            "pharmacy": "Pharmacy account",
        }[user.user_type]
        record = HospitalSettings.objects.filter(hospital_id=owner_settings_key).first()
        stored = record.data if record and isinstance(record.data, dict) else {}
        owner_profile = UserProfile.objects.filter(user=user).first()
        owner_name = " ".join(filter(None, [
            getattr(owner_profile, "first_name", ""),
            getattr(owner_profile, "last_name", ""),
        ])) or user.email or owner_label
        owner_member = {
            "id": "owner",
            "name": owner_name,
            "email": user.email or "",
            "role": owner_role,
            "branch": "All locations",
            "status": "Active",
            "lastActive": "Owner",
            "owner": True,
        }
        if request.method == "GET":
            payload = dict(stored)
            team = payload.get("team") if isinstance(payload.get("team"), list) else [owner_member]
            roles = payload.get("roles") if isinstance(payload.get("roles"), list) else [dict(owner_member)]
            if not any(isinstance(member, dict) and member.get("owner") is True for member in team):
                team.insert(0, owner_member)
            if not any(isinstance(member, dict) and member.get("owner") is True for member in roles):
                roles.insert(0, dict(owner_member))
            payload.update({"team": team, "roles": roles})
            return JsonResponse({"success": True, "settings": payload})

        try:
            payload = json.loads(request.body or "{}")
        except (TypeError, ValueError):
            return JsonResponse({"success": False, "message": "Invalid JSON."}, status=400)
        section = payload.get("section")
        value = payload.get("data")
        if section in {"team", "roles"}:
            if not isinstance(value, list) or len(value) > 200:
                return JsonResponse({"success": False, "message": "Invalid team data."}, status=400)
            if not any(isinstance(member, dict) and member.get("owner") is True for member in value):
                return JsonResponse({"success": False, "message": "The workspace owner must remain in the team."}, status=400)
        elif section == "role_permissions":
            if not isinstance(value, dict):
                return JsonResponse({"success": False, "message": "Invalid permissions."}, status=400)
        else:
            return JsonResponse({"success": False, "message": "Unknown team settings section."}, status=400)
        stored[section] = value
        HospitalSettings.objects.update_or_create(
            hospital_id=owner_settings_key,
            defaults={"data": stored},
        )
        return JsonResponse({"success": True, "message": "Team settings saved."})

    if user.user_type != "hospital":
        return JsonResponse({"success": False, "message": "Hospital access is required."}, status=403)

    if request.method == "GET":
        hospital = HospitalProfile.objects.filter(user=user).select_related(
            "state", "city", "hospital_timing", "hospital_type", "hospital_service",
        ).first()
    else:
        hospital = HospitalProfile.objects.filter(user=user).first()
    if not hospital:
        return JsonResponse({"success": False, "message": "Hospital profile not found."}, status=404)

    record = HospitalSettings.objects.filter(hospital_id=hospital.pk).first()
    stored = record.data if record and isinstance(record.data, dict) else {}

    if request.method == "GET":
        settings_payload = dict(stored)

        # Add real last login time for team members
        team_members = settings_payload.get("team", [])

        # Get personal admin email from KYC ContactPerson
        contact_person = ContactPerson.objects.filter(
           profile=user,
           profile_type="hospital"
        ).first()

        admin_personal_email = (
           contact_person.email.strip()
           if contact_person and contact_person.email
           else user.email or ""
        )

        for member in team_members:
            if not isinstance(member, dict):
                continue

            member_email = str(member.get("email") or "").strip()

            if member_email:
                linked_user = User.objects.filter(
                    email__iexact=member_email
                ).only("last_login").first()

                member["lastActiveAt"] = (
                   linked_user.last_login.isoformat()
                   if linked_user and linked_user.last_login
                   else None
                )
        settings_payload.setdefault("branches", [])
        settings_payload.setdefault("team", [{
            "id": "owner",
            "name": hospital.owner_name or user.email or "Hospital owner",
            "email": user.email or "",
            "role": "Hospital Admin",
            "branch": "All branches",
            "status": "Active",
            "lastActive": "Owner",
            "owner": True,
        }])
        settings_payload.setdefault("roles", [{
            "name": "Hospital Admin",
            "branch": "All branches",
            "member": hospital.owner_name or user.email or "Hospital owner",
            "email": user.email or "",
            "status": "Active",
            "lastActive": "Owner",
            "owner": True,
        }])
        # Update owner email with KYC personal email
        for member in settings_payload.get("team", []):
          if isinstance(member, dict) and member.get("owner") is True:
            member["email"] = admin_personal_email

        for member in settings_payload.get("roles", []):
            if isinstance(member, dict) and member.get("owner") is True:
               member["email"] = admin_personal_email
        # Add real last login time for role members
        role_members = settings_payload.get("roles", [])

        for member in role_members:
            if not isinstance(member, dict):
                continue

            member_email = str(member.get("email") or "").strip()

            if member_email:
                linked_user = User.objects.filter(
                    email__iexact=member_email
                ).only("last_login").first()

                member["lastActiveAt"] = (
                    linked_user.last_login.isoformat()
                    if linked_user and linked_user.last_login
                    else None
                )
        profile_data = stored.get("profile", {})
        profile_data = profile_data if isinstance(profile_data, dict) else {}
        documents = stored.get("documents", {})
        documents = documents if isinstance(documents, dict) else {}
        def document_payload(path_value, stored_doc=None, virus_scanned=False, number=""):
            normalized_path = str(path_value or "").replace("\\", "/").lstrip("/")
            full_path = os.path.abspath(os.path.join(settings.MEDIA_ROOT, normalized_path.replace("/", os.sep)))
            exists = bool(normalized_path) and os.path.isfile(full_path)
            meta = stored_doc if isinstance(stored_doc, dict) else {}
            if not exists and meta.get("path"):
                alt_path = str(meta.get("path") or "").replace("\\", "/").lstrip("/")
                alt_full = os.path.abspath(os.path.join(settings.MEDIA_ROOT, alt_path.replace("/", os.sep)))
                if alt_path and os.path.isfile(alt_full):
                    normalized_path = alt_path
                    exists = True
            filename = meta.get("filename") or (os.path.basename(normalized_path) if exists else "")
            status_val = meta.get("status") or ("uploaded" if exists else "missing")
            return {
                "path": normalized_path if exists else "",
                "filename": filename if exists else "",
                "status": status_val if exists else "missing",
                "virus_scanned": bool(virus_scanned or meta.get("virus_scanned")) if exists else False,
                "number": str(number or meta.get("number") or ""),
            }
        documents = {
            **documents,
            "hospital_license": document_payload(
                hospital.registration_certificate_path,
                documents.get("hospital_license"),
                hospital.registration_doc_virus_scanned,
                hospital.registration_no,
            ),
            "admin_identity": document_payload(
                hospital.aadhar_doc_path,
                documents.get("admin_identity"),
                hospital.aadhar_doc_virus_scanned,
                hospital.aadhar_card_no,
            ),
            "gst_document": document_payload(
                (documents.get("gst_document") or {}).get("path", ""),
                documents.get("gst_document"),
            ),
            "pan_document": document_payload(
                hospital.pan_doc_path,
                documents.get("pan_document") or documents.get("hospital_pan"),
                hospital.pan_doc_virus_scanned,
                hospital.pan_card_no,
            ),
            "hospital_pan": document_payload(
                hospital.pan_doc_path,
                documents.get("hospital_pan"),
                hospital.pan_doc_virus_scanned,
                hospital.pan_card_no,
            ),
            "hospital_image": document_payload(
                hospital.hospital_photo_path,
                documents.get("hospital_image"),
                hospital.hospital_photo_virus_scanned,
            ),
        }
        timing = hospital.hospital_timing
        hospital_hours = ""
        if timing and timing.open_time and timing.close_time:
            hospital_hours = (
                f"{timing.days}: {timing.open_time.strftime('%I:%M %p')} - "
                f"{timing.close_time.strftime('%I:%M %p')}"
            )
        from services.models import HospitalServiceRateCard

        hospital_service_tags = []
        configured_services = HospitalServiceRateCard.objects.filter(
            hospital=hospital,
            is_active=True,
        ).exclude(
            category__name__isnull=True,
        ).exclude(
            category__name="",
        ).order_by(
            "category__name",
        ).values_list(
            "category__name",
            flat=True,
        ).distinct()
        for service_name in (
            hospital.hospital_type.name if hospital.hospital_type else "",
            hospital.hospital_service.name if hospital.hospital_service else "",
            *configured_services,
        ):
            service_name = str(service_name or "").strip()
            if service_name and service_name not in hospital_service_tags:
                hospital_service_tags.append(service_name)
        hospital_country = str(hospital.country or "").strip()
        if hospital_country.isdigit():
            country_record = CountryOption.objects.filter(
                id=int(hospital_country),
                is_active=True,
            ).only("name").first()
            hospital_country = country_record.name if country_record else "India"
        elif not hospital_country or hospital_country.upper() == "NA":
            hospital_country = "India"
        stored_notifications = stored.get("notifications", {})
        stored_notifications = stored_notifications if isinstance(stored_notifications, dict) else {}
        return JsonResponse({
            "success": True,
            "settings": settings_payload,
            "profile": {
                **profile_data,
                "hospital_public_name": hospital.hospital_name or "",
                "hospital_display_name": hospital.hospital_name or "",
                "hospital_email": profile_data.get("hospital_email", user.email or ""),
                "hospital_phone": hospital.contact_no or user.phone_number or "",
                "legal_business_name": profile_data.get("legal_business_name", ""),
                "hospital_website": hospital.website_url or "",
                "address_line1": profile_data.get("address_line1", hospital.address or ""),
                "address_line2": profile_data.get("address_line2", ""),
                "address_area": profile_data.get("address_area", ""),
                "address_city": hospital.city.name if hospital.city else "",
                "address_state": hospital.state.name if hospital.state else "",
                "address_pin": hospital.pincode or "",
                "address_country": hospital_country,
                "owner_name": hospital.owner_name or "",
                "hospital_description": profile_data.get("hospital_description", ""),
                "hospital_short_desc": profile_data.get("hospital_short_desc", ""),
                "hospital_year": profile_data.get("hospital_year", ""),
                "is_verified": hospital.is_verified,
                "verification_status": hospital.verification_status,
                "verification_status_display": hospital_verification_status_display(hospital),
                "hospital_logo_path": str(hospital.hospital_logo_path or "").replace("\\", "/").lstrip("/"),
                "hospital_service": hospital.hospital_service.name if hospital.hospital_service else "",
                "hospital_service_tags": hospital_service_tags,
                "hospital_hours": hospital_hours,
            },
            "notifications": {
                **stored_notifications,
                "inapp_notifications": user.inapp_notifications,
                "email_notifications": user.email_notifications,
                "push_notifications": user.push_notifications,
                "payment_notifications": user.payment_notifications,
                "promotions_and_offers": user.promotions_and_offers,
                "quite_mode": user.quite_mode,
                "quiet_start": user.quite_mode_start_time.strftime("%H:%M") if user.quite_mode_start_time else "",
                "quiet_end": user.quite_mode_end_time.strftime("%H:%M") if user.quite_mode_end_time else "",
            },
            "documents": documents,
            "document_preferences": stored.get("document_preferences", {}) if isinstance(stored.get("document_preferences"), dict) else {},
            "policies": _get_hospital_policies_payload(hospital, stored),
        })

    try:
        payload = json.loads(request.body)
    except json.JSONDecodeError:
        return JsonResponse({"success": False, "message": "Invalid JSON."}, status=400)

    if not isinstance(payload, dict):
        return JsonResponse({"success": False, "message": "Expected a JSON object."}, status=400)

    section = payload.get("section")
    value = payload.get("data")
    if payload.get("action") == "remove_logo":
        return JsonResponse(
            {"success": False, "message": "Hospital logo is required and cannot be removed."},
            status=400,
        )
    if not isinstance(section, str):
        return JsonResponse({"success": False, "message": "Unknown Settings section."}, status=400)

    if section == "accept_policy":
        if not isinstance(value, dict):
            return JsonResponse({"success": False, "message": "Invalid policy acceptance payload."}, status=400)
        policy_type = str(value.get("policy_type") or "").strip().lower()
        requested_version = str(value.get("version") or "").strip()
        policy_cfg = next((cfg for cfg in HOSPITAL_POLICIES_CONFIG if cfg["key"] == policy_type), None)
        if not policy_cfg:
            return JsonResponse({"success": False, "message": "Invalid policy type."}, status=400)
        current_version = policy_cfg["version"]
        if requested_version != current_version:
            return JsonResponse(
                {"success": False, "message": "Policy version is outdated. Please refresh and review the latest version."},
                status=400,
            )
        with transaction.atomic():
            record, _ = HospitalSettings.objects.select_for_update().get_or_create(hospital_id=hospital.pk)
            current_stored = record.data if isinstance(record.data, dict) else {}
            acceptances = current_stored.get("policy_acceptances")
            if not isinstance(acceptances, dict):
                acceptances = {}
            policy_entry = acceptances.get(policy_type)
            if not isinstance(policy_entry, dict):
                policy_entry = {}
            history = policy_entry.get("history")
            if not isinstance(history, list):
                history = []
            already_accepted = any(
                isinstance(item, dict)
                and int(item.get("hospital_id") or hospital.pk) == hospital.pk
                and str(item.get("version") or "") == current_version
                for item in history
            )
            if already_accepted:
                return JsonResponse(
                    {"success": False, "message": "This policy version has already been accepted."},
                    status=409,
                )
            acceptance_entry = {
                "hospital_id": hospital.pk,
                "policy_type": policy_type,
                "version": current_version,
                "accepted_at": timezone.now().isoformat(),
                "accepted_by_user_id": user.pk,
            }
            history.append(acceptance_entry)
            acceptances[policy_type] = {
                "current_version": current_version,
                "accepted_at": acceptance_entry["accepted_at"],
                "history": history,
            }
            current_stored["policy_acceptances"] = acceptances
            record.data = current_stored
            record.save(update_fields=["data", "updated_at"])
        return JsonResponse({
            "success": True,
            "message": f"{policy_cfg['title']} (v{current_version}) accepted.",
            "policies": _get_hospital_policies_payload(hospital, current_stored),
        })

    list_sections = {"branches", "team", "roles"}
    dict_sections = {
        "profile", "profile_hours", "booking", "admission", "notifications",
        "documents", "document_preferences", "security", "app_pref", "role_permissions",
    }

    if section in list_sections:
        if not isinstance(value, list) or len(value) > 200:
            return JsonResponse({"success": False, "message": "Invalid list data."}, status=400)
        if section == "branches":
            deduped = []
            seen_ids = {}
            for item in value:
                item_id = item.get("id") if isinstance(item, dict) else None
                if item_id and item_id in seen_ids:
                    deduped[seen_ids[item_id]] = item
                else:
                    if item_id:
                        seen_ids[item_id] = len(deduped)
                    deduped.append(item)
            value = deduped
        if section == "team" and not any(
            isinstance(member, dict) and member.get("owner") is True
            for member in value
        ):
            return JsonResponse({"success": False, "message": "The hospital owner must remain in the team."}, status=400)
    elif section in dict_sections:
        if not isinstance(value, dict):
            return JsonResponse({"success": False, "message": "Invalid section data."}, status=400)
    else:
        return JsonResponse({"success": False, "message": "Unknown Settings section."}, status=400)

    encoded = json.dumps(value, ensure_ascii=False)
    if len(encoded) > 256_000:
        return JsonResponse({"success": False, "message": "Settings data is too large."}, status=400)

    if section == "profile":
        profile_fields = {
            "hospital_public_name": "hospital_name",
            "hospital_display_name": "hospital_name",
            "hospital_phone": "contact_no",
            "owner_name": "owner_name",
            "hospital_website": "website_url",
            "address_pin": "pincode",
            "address_country": "country",
        }
        name = str(value.get("hospital_display_name") or value.get("hospital_public_name") or "").strip()
        if not name:
            return JsonResponse({"success": False, "message": "Hospital name is required."}, status=400)
        if len(name) > 255:
            return JsonResponse({"success": False, "message": "Hospital name is too long."}, status=400)
        email = str(value.get("hospital_email", "")).strip()
        if email:
            try:
                validate_email(email)
            except ValidationError:
                return JsonResponse({"success": False, "message": "Enter a valid hospital email address."}, status=400)
        phone = str(value.get("hospital_phone", "")).strip()
        if phone and not re.fullmatch(r"\+?[0-9][0-9\s-]{8,14}", phone):
            return JsonResponse({"success": False, "message": "Enter a valid hospital phone number."}, status=400)
        pin = str(value.get("address_pin", "")).strip()
        if pin and not re.fullmatch(r"\d{6}", pin):
            return JsonResponse({"success": False, "message": "Enter a valid 6-digit PIN code."}, status=400)
        for key in ("hospital_email", "legal_business_name", "hospital_description", "hospital_short_desc"):
            if len(str(value.get(key, ""))) > 500:
                return JsonResponse({"success": False, "message": "A profile field is too long."}, status=400)
        for key, limit in (("hospital_phone", 20), ("hospital_website", 255), ("owner_name", 255),
                           ("address_pin", 20), ("address_country", 128)):
            if len(str(value.get(key, ""))) > limit:
                return JsonResponse({"success": False, "message": "A profile field is too long."}, status=400)
        for coord_key, min_v, max_v, label in (("latitude", -90.0, 90.0, "latitude"), ("longitude", -180.0, 180.0, "longitude")):
            raw_coord = value.get(coord_key)
            if raw_coord not in (None, ""):
                try:
                    coord_val = float(raw_coord)
                except (TypeError, ValueError):
                    return JsonResponse({"success": False, "message": f"Invalid {label} coordinate."}, status=400)
                if not (min_v <= coord_val <= max_v):
                    return JsonResponse({"success": False, "message": f"Invalid {label} coordinate."}, status=400)
                value[coord_key] = round(coord_val, 6)
            elif coord_key in value:
                value[coord_key] = ""

        city_name = str(value.get("address_city", "")).strip()
        state_name = str(value.get("address_state", "")).strip()
        state = State.objects.filter(name__iexact=state_name).first() if state_name else None
        if state_name and not state:
            return JsonResponse({"success": False, "message": "Choose a valid state."}, status=400)
        target_state = state or hospital.state
        city = City.objects.filter(name__iexact=city_name, state=target_state).first() if city_name and target_state else None
        if city_name and not city:
            return JsonResponse({"success": False, "message": "Choose a valid city and state."}, status=400)

        for key, model_field in profile_fields.items():
            if key in value:
                setattr(hospital, model_field, str(value[key]).strip())
        hospital.hospital_name = name
        hospital.address = ", ".join(
            part for part in (
                str(value.get("address_line1", "")).strip(),
                str(value.get("address_line2", "")).strip(),
                str(value.get("address_area", "")).strip(),
            ) if part
        )
        if state:
            hospital.state = state
        if city:
            hospital.city = city
        elif state and not city_name:
            hospital.city = None
        with transaction.atomic():
            hospital.save()
            stored["profile"] = value
            record, _ = HospitalSettings.objects.get_or_create(hospital_id=hospital.pk)
            record.data = stored
            record.save(update_fields=["data", "updated_at"])
        return JsonResponse({"success": True, "message": "Hospital profile saved."})

    notification_update_fields = []
    if section == "notifications":
        bool_fields = {
            "inapp_notifications", "email_notifications", "push_notifications",
            "quite_mode", "booking_updates", "admission_updates",
            "bed_availability_alerts", "offer_notifications",
            "document_notifications", "payment_notifications", "promotions_and_offers",
        }
        if any(key in value and not isinstance(value[key], bool) for key in bool_fields):
            return JsonResponse({"success": False, "message": "Notification switches must be true or false."}, status=400)
        start = value.get("quiet_start", user.quite_mode_start_time)
        end = value.get("quiet_end", user.quite_mode_end_time)
        start_time = parse_time(start) if isinstance(start, str) else start
        end_time = parse_time(end) if isinstance(end, str) else end
        if (start and not start_time) or (end and not end_time):
            return JsonResponse({"success": False, "message": "Enter valid quiet-hour times."}, status=400)
        if value.get("quite_mode", user.quite_mode) and start_time and end_time and start_time == end_time:
            return JsonResponse({"success": False, "message": "Quiet hours cannot start and end at the same time."}, status=400)
        for field in (
            "inapp_notifications", "email_notifications", "push_notifications",
            "payment_notifications", "promotions_and_offers", "quite_mode",
        ):
            if field in value:
                setattr(user, field, value[field])
        user.quite_mode_start_time = start_time
        user.quite_mode_end_time = end_time
        notification_update_fields = [
            "inapp_notifications", "email_notifications", "push_notifications",
            "payment_notifications", "promotions_and_offers", "quite_mode",
            "quite_mode_start_time", "quite_mode_end_time",
        ]

    if section == "documents" and stored.get("documents") == value:
        return JsonResponse({"success": True, "message": "Settings saved.", "documents": value})
    if section == "document_preferences" and stored.get("document_preferences") == value:
        return JsonResponse({"success": True, "message": "Settings saved.", "document_preferences": value})

    previous_documents = stored.get("documents", {}) if section == "documents" and isinstance(stored.get("documents"), dict) else {}
    stored[section] = value
    with transaction.atomic():
        if notification_update_fields:
            user.save(update_fields=notification_update_fields)
        record, _ = HospitalSettings.objects.get_or_create(hospital_id=hospital.pk)
        record.data = stored
        record.save(update_fields=["data", "updated_at"])
    if section == "documents":
        for doc_key, doc_val in value.items():
            if not isinstance(doc_val, dict):
                continue
            new_status = str(doc_val.get("status") or "").strip().lower()
            prev_val = previous_documents.get(doc_key) if isinstance(previous_documents.get(doc_key), dict) else {}
            old_status = str(prev_val.get("status") or "").strip().lower()
            if new_status != old_status and new_status in {"verified", "approved", "rejected"}:
                doc_label = doc_key.replace("_", " ").title()
                doc_ref = stable_notification_reference_id("hospital", doc_key, hospital.pk, new_status, timezone.now().isoformat())
                create_notification(
                    user,
                    f"Document {new_status}: {doc_label}",
                    f"{doc_label} status is now {new_status}.",
                    "document",
                    doc_ref,
                    preference_field="document_notifications",
                )
    resp_payload = {"success": True, "message": "Settings saved."}
    if section == "documents":
        resp_payload["documents"] = value
    elif section == "document_preferences":
        resp_payload["document_preferences"] = value
    elif section == "notifications":
        resp_payload["notifications"] = {
            **value,
            "inapp_notifications": user.inapp_notifications,
            "email_notifications": user.email_notifications,
            "push_notifications": user.push_notifications,
            "payment_notifications": user.payment_notifications,
            "promotions_and_offers": user.promotions_and_offers,
            "quite_mode": user.quite_mode,
            "quiet_start": user.quite_mode_start_time.strftime("%H:%M") if user.quite_mode_start_time else "",
            "quiet_end": user.quite_mode_end_time.strftime("%H:%M") if user.quite_mode_end_time else "",
        }
    return JsonResponse(resp_payload)


@dashboard_login_required
@require_POST
def hospital_settings_upload_api(request):
    user = request.user_obj
    if user.user_type != "hospital":
        return JsonResponse({"success": False, "message": "Hospital access is required."}, status=403)

    hospital = HospitalProfile.objects.filter(user=user).first()
    if not hospital:
        return JsonResponse({"success": False, "message": "Hospital profile not found."}, status=404)
    upload = request.FILES.get("file")
    upload_type = request.POST.get("upload_type")
    if not upload:
        return JsonResponse({"success": False, "message": "Choose a file to upload."}, status=400)

    hospital_document_fields = {
        "hospital_logo": ("hospital_logo_path", "hospital_logo_virus_scanned", "hospital_logo"),
        "hospital_license": ("registration_certificate_path", "registration_doc_virus_scanned", "registration"),
        "admin_identity": ("aadhar_doc_path", "aadhar_doc_virus_scanned", "aadhar"),
        "hospital_pan": ("pan_doc_path", "pan_doc_virus_scanned", "pan"),
        "pan_document": ("pan_doc_path", "pan_doc_virus_scanned", "pan"),
        "hospital_image": ("hospital_photo_path", "hospital_photo_virus_scanned", "hospital_image"),
    }
    doc_type = request.POST.get("doc_type")
    if upload_type == "hospital_document":
        if doc_type == "hospital_logo":
            logo_ext = os.path.splitext(getattr(upload, "name", "") or "")[1].lower()
            if logo_ext not in {".png", ".jpg", ".jpeg"}:
                return JsonResponse({"success": False, "message": "Only PNG and JPG images are allowed."}, status=400)
            if getattr(upload, "size", 0) > 2 * 1024 * 1024:
                return JsonResponse({"success": False, "message": "Logo must be 2 MB or smaller."}, status=400)
        if doc_type == "gst_document":
            subdir = "gst"
        elif doc_type in hospital_document_fields:
            subdir = hospital_document_fields[doc_type][2]
        else:
            return JsonResponse({"success": False, "message": "Unsupported hospital document."}, status=400)
    elif upload_type == "branch_logo":
        subdir = "hospital_branch_logo"
    elif upload_type == "branch_document":
        subdir = "hospital_branch_documents"
    else:
        return JsonResponse({"success": False, "message": "Unsupported upload type."}, status=400)

    record = None
    stored = {}
    branch = None
    doc_key = request.POST.get("doc_key")
    is_draft_branch_doc = False
    if upload_type.startswith("branch_"):
        if upload_type == "branch_document" and doc_key not in {
            "br_business_reg", "br_hospital_reg", "br_medical_cert",
        }:
            return JsonResponse({"success": False, "message": "Unsupported branch document."}, status=400)
        record = HospitalSettings.objects.filter(hospital_id=hospital.pk).first()
        stored = record.data if record and isinstance(record.data, dict) else {}
        branches = stored.get("branches", [])
        branch_id = str(request.POST.get("branch_id") or "").strip()
        if upload_type == "branch_document" and branch_id in {"", "draft"}:
            is_draft_branch_doc = True
        else:
            branch = next(
                (item for item in branches if isinstance(item, dict) and str(item.get("id")) == branch_id),
                None,
            )
            if not branch:
                return JsonResponse({"success": False, "message": "Branch not found."}, status=404)

    file_path, error = validate_and_save_file(
        upload,
        subdir,
        "Hospital branch file",
        user_type="hospital",
        user=user,
    )
    if error:
        return JsonResponse({"success": False, "message": error}, status=400)

    clean_path = str(file_path).replace("\\", "/").strip()
    if upload_type == "hospital_document":
        with transaction.atomic():
            if doc_type != "gst_document":
                field, scanned_field, _subdir = hospital_document_fields[doc_type]
                setattr(hospital, field, clean_path)
                setattr(hospital, scanned_field, True)
                hospital.save(update_fields=[field, scanned_field])
            record, _ = HospitalSettings.objects.select_for_update().get_or_create(hospital_id=hospital.pk)
            rec_data = record.data if isinstance(record.data, dict) else {}
            docs_meta = rec_data.get("documents", {})
            if not isinstance(docs_meta, dict):
                docs_meta = {}
            doc_entry = {
                "path": clean_path,
                "filename": os.path.basename(getattr(upload, "name", "") or clean_path),
                "status": "uploaded",
                "virus_scanned": True,
            }
            docs_meta[doc_type] = doc_entry
            rec_data["documents"] = docs_meta
            record.data = rec_data
            record.save(update_fields=["data", "updated_at"])
        document_labels = {
            "hospital_logo": "Hospital Logo",
            "hospital_license": "Hospital Registration License",
            "hospital_pan": "Hospital PAN Document",
            "hospital_image": "Hospital Photo",
        }
        document_label = document_labels.get(doc_type, doc_type.replace("_", " ").title())
        document_reference = stable_notification_reference_id(
            "hospital",
            doc_type,
            hospital.pk,
            clean_path,
            timezone.now().isoformat(),
        )
        create_notification(
            user,
            f"Document updated: {document_label}",
            f"{document_label} was uploaded successfully.",
            "document",
            document_reference,
            preference_field="document_notifications",
        )
        resp_body = {"success": True, "message": "Hospital document uploaded.", "path": clean_path, "document": doc_entry}
        if doc_type == "hospital_logo":
            resp_body["hospital_logo_path"] = clean_path
        return JsonResponse(resp_body)

    if upload_type == "branch_logo":
        branch["logo"] = clean_path
        doc_entry = None
    else:
        doc_entry = {
            "path": clean_path,
            "filename": os.path.basename(getattr(upload, "name", "") or clean_path),
            "date": timezone.localdate().strftime("%d %b %Y"),
            "status": "uploaded",
        }
        if is_draft_branch_doc:
            return JsonResponse({
                "success": True,
                "message": "Document uploaded successfully.",
                "path": clean_path,
                "document": doc_entry,
            })
        branch.setdefault("docs", {})[doc_key] = doc_entry
    record, _ = HospitalSettings.objects.get_or_create(hospital_id=hospital.pk)
    record.data = stored
    record.save(update_fields=["data", "updated_at"])
    resp = {
        "success": True,
        "message": "Document uploaded successfully." if upload_type == "branch_document" else "File uploaded and saved.",
        "path": clean_path,
    }
    if doc_entry is not None:
        resp["document"] = doc_entry
    return JsonResponse(resp)


from django.views.decorators.clickjacking import xframe_options_sameorigin


@dashboard_login_required
@require_GET
@xframe_options_sameorigin
def hospital_settings_document(request, path):
    import urllib.parse

    user = request.user_obj
    if user.user_type != "hospital":
        raise Http404

    hospital = HospitalProfile.objects.filter(user=user).first()
    if not hospital:
        raise Http404

    def normalize_rel_path(val):
        raw = urllib.parse.unquote(str(val or "")).replace("\\", "/").lstrip("/")
        if not raw:
            return ""
        return os.path.normpath(raw).replace("\\", "/")

    requested_path = normalize_rel_path(path)
    owned_paths = [
        hospital.hospital_logo_path,
        hospital.registration_certificate_path,
        hospital.aadhar_doc_path,
        hospital.pan_doc_path,
        hospital.hospital_photo_path,
    ]
    owned_paths = [
        normalize_rel_path(owned_path)
        for owned_path in owned_paths
        if owned_path
    ]
    record = HospitalSettings.objects.filter(hospital_id=hospital.pk).first()
    stored = record.data if record and isinstance(record.data, dict) else {}
    stored_docs = stored.get("documents")
    if isinstance(stored_docs, dict):
        for document in stored_docs.values():
            if isinstance(document, dict) and document.get("path"):
                owned_paths.append(normalize_rel_path(document["path"]))
    for branch in stored.get("branches", []):
        if not isinstance(branch, dict):
            continue
        if branch.get("logo"):
            owned_paths.append(normalize_rel_path(branch["logo"]))
        documents = branch.get("docs")
        if isinstance(documents, dict):
            for document in documents.values():
                if isinstance(document, dict):
                    if document.get("path"):
                        owned_paths.append(normalize_rel_path(document["path"]))
    if not requested_path or requested_path not in owned_paths:
        raise Http404

    media_root = os.path.abspath(settings.MEDIA_ROOT)
    full_path = os.path.abspath(os.path.join(media_root, requested_path.replace("/", os.sep)))
    try:
        if os.path.commonpath([media_root, full_path]) != media_root:
            raise Http404
    except ValueError:
        raise Http404
    if not os.path.isfile(full_path):
        raise Http404

    if full_path.lower().endswith(".pdf"):
        content_type = "application/pdf"
    else:
        content_type = mimetypes.guess_type(full_path)[0] or "application/octet-stream"
    response = FileResponse(open(full_path, "rb"), content_type=content_type)
    response["Content-Disposition"] = f'inline; filename="{os.path.basename(full_path)}"'
    response["Cache-Control"] = "no-store, no-cache, must-revalidate"
    response["X-Content-Type-Options"] = "nosniff"
    return response


def get_related_location_name(profile, field_name):

    """Return a location name without failing on a stale foreign-key value."""

    try:

        location = getattr(profile, field_name)

    except (City.DoesNotExist, State.DoesNotExist):

        return ""



    return location.name if location else ""



def handle_contact_person(profile_type, profile):

    contact = ContactPerson.objects.filter(profile_type=profile_type, profile=profile).first()

    return {

        'contact_name': contact.name if contact else '',

        'contact_phone_country_code': contact.phone_country_code if contact else '',

        'contact_phone_number': contact.phone_number if contact else '',

        'contact_role': contact.role if contact else ''

    }



def handle_advertiser_profile(user):

    profile = AdvertiserProfile.objects.filter(user=user).first()

    all_types = AdvertiserType.objects.filter(is_active=True)

    all_services = AdServiceReq.objects.filter(is_active=True)

    data = {

        'company_name': profile.company_name,

        'advertiser_type': profile.advertiser_type,

        'all_types': all_types,

        'services_interested': profile.ad_services_required,

        'all_services': all_services,

        'website_url': profile.website_url,

        'address': profile.address,

        'city': get_related_location_name(profile, 'city'),

        'state': get_related_location_name(profile, 'state'),

        'country': 'India' if str(profile.country) == '1' else (str(profile.country) if profile.country else 'NA'),

        'pincode': profile.pincode,

        'brand_description': profile.brand_description,

        'brand_image_path': os.path.basename(profile.brand_image_path),

        'referral_code': profile.referral_code,

        'incorporation_number': profile.incorporation_number,

        'incorporation_doc_path': os.path.basename(profile.incorporation_doc_path),

        'gst_number': profile.gst_number,

        'gst_doc_path': os.path.basename(profile.gst_doc_path),

        'pan_number': profile.pan_number,

        'pan_doc_path': os.path.basename(profile.pan_doc_path),

        'tan_number': profile.tan_number,

        'tan_doc_path': os.path.basename(profile.tan_doc_path),

    }

    data.update(handle_contact_person(user.user_type, user))

    return data



def handle_client_profile(user):

    profile = ClientProfile.objects.filter(user=user).first()

    all_types = ClientType.objects.filter(is_active=True)

    all_services = ClientService.objects.filter(is_active=True)



    data = {

        'company_name': profile.company_name,

        'company_type': profile.company_type,

        'all_types': all_types,

        'services_interested': profile.services_interested,

        'all_services': all_services,

        'website_url': profile.website_url,

        'address': profile.address,

        'city': get_related_location_name(profile, 'city'),

        'state': get_related_location_name(profile, 'state'),

        'country': 'India' if str(profile.country) == '1' else (str(profile.country) if profile.country else 'NA'),

        'country_options': load_country_codes(),

        'pincode': profile.pincode,

        'referral_code': profile.referral_code,

        'incorporation_number': profile.incorporation_number,

        'incorporation_doc_path': os.path.basename(profile.incorporation_doc_path),

        'gst_number': profile.gst_number,

        'gst_doc_path': os.path.basename(profile.gst_doc_path),

        'pan_number': profile.pan_number,

        'pan_doc_path': os.path.basename(profile.pan_doc_path),

        'tan_number': profile.tan_number,

        'tan_doc_path': os.path.basename(profile.tan_doc_path),

    }

    data.update(handle_contact_person(user.user_type, user))

    return data



def handle_ngo_profile(user):

    profile = NGOProfile.objects.filter(user=user).first()

    all_services = NGOService.objects.filter(is_active=True)

    data = {

        'ngo_name': profile.ngo_name,

        'ngo_services': profile.ngo_services,

        'all_services': all_services,

        'website_url': profile.website_url,

        'address': profile.address,

        'city': get_related_location_name(profile, 'city'),

        'state': get_related_location_name(profile, 'state'),

        'country': 'India' if str(profile.country) == '1' else (str(profile.country) if profile.country else 'NA'),

        'pincode': profile.pincode,

        'ngo_registration_number': profile.ngo_registration_number,

        'ngo_registration_doc_path': os.path.basename(profile.ngo_registration_doc_path),

        'pan_number': profile.pan_number,

        'pan_doc_path': os.path.basename(profile.pan_doc_path),

        'gst_number': profile.gst_number,

        'gst_doc_path': os.path.basename(profile.gst_doc_path),

        'tan_number': profile.tan_number,

        'tan_doc_path': os.path.basename(profile.tan_doc_path),

        'section8_number': profile.section8_number,

        'section8_doc_path': os.path.basename(profile.section8_doc_path),

        'doc_12a_number': profile.doc_12a_number,

        'doc_12a_path': os.path.basename(profile.doc_12a_path),

        'brand_description': profile.brand_description,

        'brand_image_path': os.path.basename(profile.brand_image_path),

        'referral_code': profile.referral_code,

    }

    data.update(handle_contact_person(user.user_type, user))

    return data



def logout_view(request):

    request.session.flush()  # clears all session data

    return redirect('/login/')



@require_POST

@dashboard_login_required

def update_notification_field(request):

    user = request.user_obj

    try:

        data = json.loads(request.body)

    except Exception:

        return JsonResponse({"status": "error", "message": "Invalid JSON."}, status=400)



    field = data.get("field")

    value = data.get("value")



    def normalize_time(t):

        if not t:

            return None

        if hasattr(t, "strftime"):

            return t.strftime("%H:%M")

        t_str = str(t).strip()

        parts = t_str.split(":")

        if len(parts) >= 2:

            try:

                return f"{int(parts[0]):02d}:{int(parts[1]):02d}"

            except ValueError:

                return t_str[:5]

        return t_str[:5]



    # Validate Quiet Hours: Start Time and End Time must not be identical when Quiet Mode is enabled.

    is_quiet_mode = value if field == "quite_mode" else data.get("quite_mode", user.quite_mode)

    proposed_start = value if field == "quite_mode_start_time" else data.get("quite_mode_start_time", user.quite_mode_start_time)

    proposed_end = value if field == "quite_mode_end_time" else data.get("quite_mode_end_time", user.quite_mode_end_time)



    if bool(is_quiet_mode) and proposed_start and proposed_end:

        norm_start = normalize_time(proposed_start)

        norm_end = normalize_time(proposed_end)

        if norm_start and norm_end and norm_start == norm_end:

            return JsonResponse({

                "status": "error",

                "message": "Start Time and End Time cannot be the same."

            }, status=400)



    if field in ["inapp_notifications", "email_notifications", "push_notifications", "regulatory_alerts", "promotions_and_offers", "quite_mode", "payment_notifications", "location_notification"]:

        setattr(user, field, value)

    elif field in ["quite_mode_start_time", "quite_mode_end_time"]:

        setattr(user, field, value if value else None)

    user.save()

    return JsonResponse({"status": "success"})



# @dashboard_login_required

# @require_POST

# def update_user_document(request):

#     user = request.user_obj

#     user_type = user.user_type

#     doc_type = request.POST.get('doc_type')

#     file = request.FILES.get('document')



#     print(file)



#     if not doc_type or not file:

#         return JsonResponse({'success': False, 'error': 'Missing document or type.'}, status=400)



#     subdir_map = {

#         'hospital_license': 'registration',

#         'admin_identity_proof': 'aadhar',      

#         'pan_doc': 'pan',

#         'hospital_image': 'hospital_image',

#         'ngo_registration_doc': 'registration',

#         'lab_certificate': 'lab_certificate',

#         'identity_proof_aadhar': 'aadhar',

#         'identity_proof_pan': 'pan',

#         'gov_license': 'gov_license',

#         'lab_photo': 'lab_photo',

#         'incorporation_doc': 'incorporation',

#         'gst_doc': 'gst',

#         'pan_doc': 'pan',

#         'tan_doc': 'tan',

#         'section8_doc': 'section8',

#         'doc_12a': 'doc_12a',

#         'brand_image': 'brand_image',

#         'medical_license_doc': 'medical_license',

#         'storefront_image': 'store_front',

#         'clinic_registration': 'registration',

#         'aadhar_doc': 'aadhar',

#         'doctor_pan': 'pan',

#         'clinic_logo': 'clinic_logo',

#         'clinic_photo': 'clinic_photo',

#     }

        

#     upload_subdir = subdir_map.get(doc_type)

#     if not upload_subdir:

#         return JsonResponse({'success': False, 'error': 'Invalid document type.'}, status=400)



#     file_path, error = validate_and_save_file(file, upload_subdir, doc_type.replace('_', ' ').title(), user_type=user_type)

#     if error:

#         return JsonResponse({'success': False, 'error': error}, status=400)



#     # profile_model = {

#     #     'ngo': NGOProfile,

#     #     'advertiser': AdvertiserProfile,

#     #     'client': ClientProfile,

#     #     'pharmacy': PharmacyProfile,

#     # }.get(user_type)

    



#     profile_model = {

#         'ngo': NGOProfile,

#         'advertiser': AdvertiserProfile,

#         'client': ClientProfile,

#         'pharmacy': PharmacyProfile,

#         'lab': LabProfile,

#         'hospital': HospitalProfile,

#         'doctor': DoctorProfile,

#     }.get(user_type)

#     if not profile_model:

#         return JsonResponse({'success': False, 'error': 'Invalid user type for document upload.'}, status=400)



#     profile = profile_model.objects.filter(user=user).first()

#     print("PROFILE =", profile)

#     print("DOC TYPE =", doc_type)

#     print("FILE =", file)

#     if not profile:

#         return JsonResponse({'success': False, 'error': 'Profile not found.'}, status=404)



#     doc_field_map = {

#         'hospital_license': ('registration_certificate_path', 'registration_certificate_virus_scanned'),

#         'admin_identity_proof': ('aadhar_doc_path', 'aadhar_doc_virus_scanned'),

#         'hospital_pan': ('pan_doc_path', 'pan_doc_virus_scanned'),

#         'hospital_image': ('hospital_photo_path', 'hospital_photo_virus_scanned'),

#         'ngo_registration_doc': ('ngo_registration_doc_path', 'ngo_registration_doc_virus_scanned'),

#         'lab_certificate': ('lab_certificate_path', 'lab_certificate_virus_scanned'),

#         'identity_proof_aadhar': ('identity_proof_aadhar_path', 'identity_proof_aadhar_virus_scanned'),

#         'identity_proof_pan': ('identity_proof_pan_path', 'identity_proof_pan_virus_scanned'),

#         'gov_license': ('gov_license_path', 'gov_license_virus_scanned'),

#         'lab_photo': ('lab_photo_path', 'lab_photo_virus_scanned'),

#         'incorporation_doc': ('incorporation_doc_path', 'incorporation_doc_virus_scanned'),

#         'gst_doc': ('gst_doc_path', 'gst_doc_virus_scanned'),

#         'pan_doc': ('pan_doc_path', 'pan_doc_virus_scanned'),

#         'tan_doc': ('tan_doc_path', 'tan_doc_virus_scanned'),

#         'section8_doc': ('section8_doc_path', 'section8_doc_virus_scanned'),

#         'doc_12a': ('doc_12a_path', 'doc_12a_virus_scanned'),

#         'brand_image': ('brand_image_path', 'brand_image_virus_scanned'),

#         'medical_license_doc': ('medical_license_doc_path', 'medical_license_doc_virus_scanned'),

#         'storefront_image': ('storefront_image_path', 'storefront_image_virus_scanned'),

#         'clinic_registration': ('registration_certificate_path', 'registration_certificate_virus_scanned'),

#         'aadhar_doc': ('aadhar_doc_path', 'aadhar_doc_virus_scanned'),

#         'doctor_pan': ('pan_doc_path', 'pan_doc_virus_scanned'),

#         'clinic_logo': ('clinic_logo_path', 'clinic_logo_virus_scanned'),

#         'clinic_photo': ('clinic_photo_path', 'clinic_photo_virus_scanned'),

#     }



#     doc_fields = doc_field_map.get(doc_type)

#     if not doc_fields:

#         return JsonResponse({'success': False, 'error': 'Unknown document type.'}, status=400)



#     setattr(profile, doc_fields[0], file_path)

#     print("SETTING:", doc_fields[0], "=", file_path)

#     setattr(profile, doc_fields[1], True)

#     print("FILE PATH =", file_path)

#     print("DOC FIELD =", doc_fields[0])

#     profile.save()



#     return JsonResponse({'success': True, 'message': 'Document updated successfully.'})



def _extract_number_from_ocr(ocr_result, field_name):

    """Return a confidently recognizable ID number from OCR response data."""

    text_values = []



    def collect(value, key=""):

        if isinstance(value, dict):

            for child_key, child_value in value.items():

                collect(child_value, str(child_key).lower())

        elif isinstance(value, (list, tuple)):

            for child in value:

                collect(child, key)

        elif isinstance(value, str):

            text_values.append(value)



    collect(ocr_result)

    full_text = "\n".join(text_values).upper()

    normalized_field = field_name.lower()



    patterns = []

    if "pan" in normalized_field:

        patterns = [r"\b[A-Z]{5}\d{4}[A-Z]\b"]

    elif "gst" in normalized_field:

        patterns = [r"\b\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]\b"]

    elif "tan" in normalized_field:

        patterns = [r"\b[A-Z]{4}\d{5}[A-Z]\b"]

    elif "aadhar" in normalized_field or "aadhaar" in normalized_field:

        patterns = [r"\b\d{4}[ -]?\d{4}[ -]?\d{4}\b"]



    for pattern in patterns:

        match = re.search(pattern, full_text)

        if match:

            return re.sub(r"[ -]", "", match.group(0))



    # Registration and license IDs vary by issuing authority. Only accept a

    # value found next to an explicit identifying label in the OCR text.

    label = r"(?:REGISTRATION|LICENSE|LICENCE|CERTIFICATE)"

    match = re.search(

        rf"{label}(?:\s+(?:NO|NUMBER|#))?\s*[:#-]?\s*([A-Z0-9][A-Z0-9/-]{{3,29}})",

        full_text,

    )

    return match.group(1).strip("/-") if match else ""





def _read_document_number_with_ocr(file_path, model_field):

    """Ask the configured OCR service to read a newly uploaded document."""

    ocr_url = os.getenv("OCR_SERVICE_URL")

    if not ocr_url:

        return ""

    try:

        with default_storage.open(file_path, "rb") as document:

            response = requests.post(

                ocr_url,

                files={"file": (os.path.basename(file_path), document)},

                timeout=25,

            )

        response.raise_for_status()

        return _extract_number_from_ocr(response.json(), model_field)

    except (OSError, requests.RequestException, ValueError, TypeError):

        # Document upload should still succeed if OCR is temporarily unavailable.

        traceback.print_exc()

        return ""





@dashboard_login_required

@require_POST

def update_user_document(request):

    user = request.user_obj

    user_type = user.user_type

    doc_type = request.POST.get('doc_type')

    

    # Check for a generic 'document' key first; fall back to the dynamic doc_type name 

    file = request.FILES.get('document') or request.FILES.get(doc_type)



    # ==================== DEBUGGING BLOCK 1 ====================

    print("\n--- [DEBUG TAN START] ---")

    print(f"USER TYPE: {user_type}")

    print(f"INCOMING DOC TYPE: '{doc_type}'")

    print(f"FILES IN REQUEST: {list(request.FILES.keys())}")

    print(f"POST FIELDS IN REQUEST: {list(request.POST.keys())}")

    print(f"RESOLVED FILE OBJECT: {file}")

    # ===========================================================



    if not doc_type or not file:

        print("[DEBUG ERROR] Short-circuited: Missing doc_type or file object!")

        print("--- [DEBUG TAN END] ---\n")

        return JsonResponse({'success': False, 'error': 'Missing document or type.'}, status=400)



    subdir_map = {
        'hospital_license': 'registration',

        'admin_identity_proof': 'aadhar',      

        'pan_doc': 'pan',

        'hospital_pan': 'pan',

        'hospital_image': 'hospital_image',

        'ngo_registration_doc': 'registration',

        'lab_certificate': 'lab_certificate',

        'identity_proof_aadhar': 'aadhar',

        'identity_proof_pan': 'pan',

        'gov_license': 'gov_license',

        'lab_photo': 'lab_photo',

        'incorporation_doc': 'incorporation',

        'gst_doc': 'gst',

        'tan_doc': 'tan',

        'section8_doc': 'section8',

        'doc_12a': 'doc_12a',

        'brand_image': 'brand_image',

        'medical_license_doc': 'medical_license',

        'storefront_image': 'store_front',

        'clinic_registration': 'registration',

        'aadhar_doc': 'aadhar',

        'doctor_pan': 'pan',

        'clinic_logo': 'clinic_logo',

        'clinic_photo': 'clinic_photo',

    }

        

    upload_subdir = subdir_map.get(doc_type)

    print(f"MAPPED SUBDIRECTORY: '{upload_subdir}'")

    

    if not upload_subdir:

        print(f"[DEBUG ERROR] Short-circuited: '{doc_type}' not found in subdir_map!")

        print("--- [DEBUG TAN END] ---\n")

        return JsonResponse({'success': False, 'error': 'Invalid document type.'}, status=400)



    file_path, error = validate_and_save_file(file, upload_subdir, doc_type.replace('_', ' ').title(), user_type=user_type,user=user)

    print(f"VALIDATE & SAVE RESULT - Path: '{file_path}', Error: '{error}'")

    

    if error:

        print("--- [DEBUG TAN END] ---\n")

        return JsonResponse({'success': False, 'error': error}, status=400)



    profile_model = {

        'ngo': NGOProfile,

        'advertiser': AdvertiserProfile,

        'client': ClientProfile,

        'pharmacy': PharmacyProfile,

        'lab': LabProfile,

        'hospital': HospitalProfile,

        'doctor': DoctorProfile,

    }.get(user_type)

    

    if not profile_model:

        print(f"[DEBUG ERROR] Short-circuited: No profile model mapped for user type '{user_type}'")

        print("--- [DEBUG TAN END] ---\n")

        return JsonResponse({'success': False, 'error': 'Invalid user type for document upload.'}, status=400)



    profile = profile_model.objects.filter(user=user).first()

    print(f"TARGET PROFILE OBJECT FOUND: {profile}")

    

    if not profile:

        print("--- [DEBUG TAN END] ---\n")

        return JsonResponse({'success': False, 'error': 'Profile not found.'}, status=404)



    doc_field_map = {
        'hospital_license': ('registration_certificate_path', 'registration_certificate_virus_scanned'),

        'admin_identity_proof': ('aadhar_doc_path', 'aadhar_doc_virus_scanned'),

        'hospital_pan': ('pan_doc_path', 'pan_doc_virus_scanned'),

        'hospital_image': ('hospital_photo_path', 'hospital_photo_virus_scanned'),

        'ngo_registration_doc': ('ngo_registration_doc_path', 'ngo_registration_doc_virus_scanned'),

        'lab_certificate': ('lab_certificate_path', 'lab_certificate_virus_scanned'),

        'identity_proof_aadhar': ('identity_proof_aadhar_path', 'identity_proof_aadhar_virus_scanned'),

        'identity_proof_pan': ('identity_proof_pan_path', 'identity_proof_pan_virus_scanned'),

        'gov_license': ('gov_license_path', 'gov_license_virus_scanned'),

        'lab_photo': ('lab_photo_path', 'lab_photo_virus_scanned'),

        'incorporation_doc': ('incorporation_doc_path', 'incorporation_doc_virus_scanned'),

        'gst_doc': ('gst_doc_path', 'gst_doc_virus_scanned'),

        'pan_doc': ('pan_doc_path', 'pan_doc_virus_scanned'),

        'tan_doc': ('tan_doc_path', 'tan_doc_virus_scanned'),

        'section8_doc': ('section8_doc_path', 'section8_doc_virus_scanned'),

        'doc_12a': ('doc_12a_path', 'doc_12a_virus_scanned'),

        'brand_image': ('brand_image_path', 'brand_image_virus_scanned'),

        'medical_license_doc': ('medical_license_doc_path', 'medical_license_doc_virus_scanned'),

        'storefront_image': ('storefront_image_path', 'storefront_image_virus_scanned'),

        'clinic_registration': ('registration_certificate_path', 'registration_certificate_virus_scanned'),

        'aadhar_doc': ('aadhar_doc_path', 'aadhar_doc_virus_scanned'),

        'doctor_pan': ('pan_doc_path', 'pan_doc_virus_scanned'),

        'clinic_logo': ('clinic_logo_path', 'clinic_logo_virus_scanned'),

        'clinic_photo': ('clinic_photo_path', 'clinic_photo_virus_scanned'),

    }



    doc_fields = doc_field_map.get(doc_type)

    print(f"MAPPED MODEL FIELDS TO SAVE: {doc_fields}")

    

    if not doc_fields:

        print(f"[DEBUG ERROR] Short-circuited: '{doc_type}' not found in doc_field_map!")

        print("--- [DEBUG TAN END] ---\n")

        return JsonResponse({'success': False, 'error': 'Unknown document type.'}, status=400)



    # Set paths dynamically and update verification flag fields

    saved_doc_path = str(file_path).replace("\\", "/").strip()

    while "//" in saved_doc_path:

        saved_doc_path = saved_doc_path.replace("//", "/")

    setattr(profile, doc_fields[0], saved_doc_path)

    setattr(profile, doc_fields[1], True)



    number_field = DOC_NUMBER_FIELD_MAP.get(user_type, {}).get(doc_type)

    extracted_number = (

        _read_document_number_with_ocr(file_path, number_field)

        if number_field else ""

    )

    if extracted_number:

        max_length = profile_model._meta.get_field(number_field).max_length

        if not max_length or len(extracted_number) <= max_length:

            setattr(profile, number_field, extracted_number)



    if user_type == "doctor":

        profile.verification_status = "pending"

        profile.is_verified = False

        profile.verified_at = None

        profile.rejection_reason = None

    

    # Extra check before saving to confirm fields were changed in memory

    print(f"CONFIRMING PROPERTY ATTR VALUE SET ON INSTANCE: '{getattr(profile, doc_fields[0])}'")

    

    profile.save()
    if user_type in {"hospital", "lab", "doctor", "pharmacy"}:
        document_label = doc_type.replace('_', ' ').title()
        document_reference = stable_notification_reference_id(
            user_type,
            doc_type,
            profile.pk,
            timezone.now().isoformat(),
        )
        create_notification(
            user,
            f"Document updated: {document_label}",
            f"{document_label} was uploaded successfully.",
            "document",
            document_reference,
            preference_field="document_notifications",
        )

    print("[DEBUG SUCCESS] profile.save() executed smoothly without an exception crash.")

    print("--- [DEBUG TAN END] ---\n")



    return JsonResponse({

        'success': True,

        'message': 'Document updated successfully.',

        'number': extracted_number,

    })





## Update document number (Settings -> Documents tab)

# Whitelisted doc_type -> model field mapping per user type so only known

# document number fields can be written from the settings page.

DOC_NUMBER_FIELD_MAP = {

    'ngo': {

        'ngo_registration_doc': 'ngo_registration_number',

        'pan_doc': 'pan_number',

        'gst_doc': 'gst_number',

        'tan_doc': 'tan_number',

        'section8_doc': 'section8_number',

        'doc_12a': 'doc_12a_number',

    },

    'advertiser': {

        'incorporation_doc': 'incorporation_number',

        'gst_doc': 'gst_number',

        'pan_doc': 'pan_number',

        'tan_doc': 'tan_number',

    },

    'client': {

        'incorporation_doc': 'incorporation_number',

        'gst_doc': 'gst_number',

        'pan_doc': 'pan_number',

        'tan_doc': 'tan_number',

    },

    'pharmacy': {

        'incorporation_doc': 'pharmacy_registration_number',

        'gst_doc': 'gst_number',

        'medical_license_doc': 'medical_license_number',

        'pan_doc': 'pan_number',

        'tan_doc': 'tan_number',

    },

    'lab': {

        'lab_certificate': 'lab_registration_number',

        'identity_proof_aadhar': 'identity_proof_aadhar_number',

        'identity_proof_pan': 'identity_proof_pan_number',

        'gov_license': 'gov_license_number',

    },

    'hospital': {

        'hospital_license': 'registration_no',

        'admin_identity_proof': 'aadhar_card_no',

        'hospital_pan': 'pan_card_no',

    },

    'doctor': {

        'clinic_registration': 'registration_number',

        'aadhar_doc': 'aadhar_number',

        'doctor_pan': 'pan_number',

    },

}





@require_POST

@dashboard_login_required

def update_ngo_profile(request):

    data = request.POST

    errors={}

    user = request.user_obj

    

    validate_email_phone(data, errors)

    

    ngo_services = request.POST.get("ngo_services")

    if not ngo_services:

        errors["services"] = "Select at least one NGO service."

        

    # Validate address fields

    for field in ["ngo_name","address", "city", "state", "pincode", "country", "contact_name", "contact_phone_number"]:

        if not data.get(field):

            errors[field] = f"{field.replace('_', ' ').capitalize()} is required."

    

    if errors:

        return JsonResponse({

            "success": False,

            "message": next(iter(errors.values()))

        }, status=400)

        

    with transaction.atomic():

    # Update User model

        user.email = request.POST.get('email')

        user.phone_country_code = request.POST.get('countryCodes')

        user.phone_number = request.POST.get('phone')

        user.save()



    # Update NGOProfile

        ngo_profile = NGOProfile.objects.filter(user=user).first()

        if ngo_profile:

            for field in ["ngo_name", "website_url", "address", "city", "state", "country", "pincode", "referral_code"]:

                setattr(ngo_profile, field, data.get(field))

            ngo_profile.ngo_services = NGOService.objects.get(name=data.get("ngo_services"))

            ngo_profile.save()

        contact_person = ContactPerson.objects.filter(profile_type='ngo', profile=user).first()



        if contact_person:

            contact_person.name = request.POST.get('contact_name')

            contact_person.phone_country_code = request.POST.get('contact_countryCodes')

            contact_person.phone_number = request.POST.get('contact_phone_number')

            contact_person.role = request.POST.get('contact_role')

            contact_person.save()



    return JsonResponse({"success": True, "message": "NGO profile updated successfully."})

    

@require_POST

@dashboard_login_required

def update_advertiser_profile(request):

    post_data = request.POST

    errors = {}

    user = request.user_obj  

    

    validate_email_phone(post_data, errors)
    validate_settings_location(post_data, errors)

    

    required_fields = ["company_name", "phone","address", "city", "state", "country", "pincode", "contact_name", "contact_phone_number", "contact_role"]

    for field in required_fields:

        if not post_data.get(field):

            errors[field] = f"{field.replace('_', ' ').capitalize()} is required."



    if errors:

        return JsonResponse({

            "success": False,

            "message": next(iter(errors.values()))

        }, status=400)



    try:

        with transaction.atomic():

            # --- Update User ---

            # user.email = post_data.get('email')

            user.phone_country_code = post_data.get("countryCodes")

            user.phone_number = post_data.get("phone")

            user.save()



            # --- Update AdvertiserProfile ---

            advertiser_profile = get_object_or_404(AdvertiserProfile, user=user)

            advertiser_profile.company_name = post_data.get("company_name")

            advertiser_profile.advertiser_type = AdvertiserType.objects.get(name=post_data.get("advertiser_type"))

            advertiser_profile.ad_services_required = AdServiceReq.objects.get(name=post_data.get("company_services") )

            advertiser_profile.website_url = post_data.get("website_url")

            advertiser_profile.address = post_data.get("address")

            advertiser_profile.city = post_data.get("city")

            advertiser_profile.state = post_data.get("state")

            advertiser_profile.country = post_data.get("country")

            advertiser_profile.pincode = post_data.get("pincode")

            advertiser_profile.save()



            # --- Update or Create ContactPerson ---

            contact_name = post_data.get("contact_name")

            contact_phone = post_data.get("contact_phone_number")

            if contact_name or contact_phone:

                contact, _ = ContactPerson.objects.get_or_create(

                    profile_type="advertiser",

                    profile=user

                )

                contact.name = contact_name

                contact.role = post_data.get("contact_role")

                contact.phone_country_code = post_data.get("contact_countryCodes")

                contact.phone_number = contact_phone

                contact.save()



        return JsonResponse({'success': True, 'message': 'Advertiser profile updated successfully'})

    

    except Exception as e:

        return JsonResponse({"success": False, "message": str(e)}, status=500)



@require_POST

@dashboard_login_required

def update_client_profile(request):

    post_data = request.POST

    errors = {}

    user = request.user_obj

    validate_email_phone(post_data, errors)
    validate_settings_location(post_data, errors)



    # Required fields

    required_fields = ["company_name", "company_type", "address", "city", "state", "pincode", "country"]

    for field in required_fields:

        if not post_data.get(field):

            errors[field] = f"{field.replace('_', ' ').capitalize()} is required."



    if errors:

        return JsonResponse({

            "success": False,

            "message": next(iter(errors.values()))

        }, status=400)

    try:

        with transaction.atomic():

            # Update User model

            user.email = post_data.get('email')

            user.phone_country_code = post_data.get('countryCodes', "+91")

            user.phone_number = post_data.get('phone')

            user.save()

            

            # --- Update ClientProfile ---

            profile = get_object_or_404(ClientProfile, user=user)

            profile.company_name = post_data.get("company_name")

            profile.company_type = ClientType.objects.get(name=post_data.get("company_type"))

            profile.website_url = post_data.get("website_url")

            profile.address = post_data.get("address")

            profile.city = post_data.get("city")

            profile.state = post_data.get("state")

            profile.pincode = post_data.get("pincode")

            profile.country = post_data.get("country")

            profile.services_interested = ClientService.objects.get(name=post_data.get("company_services")) 

            profile.phone = post_data.get("phone")

            profile.phone_country_code = post_data.get("countryCodes")

            profile.save()

            

            contact_name = post_data.get("contact_name")

            contact_phone = post_data.get("contact_phone_number")

            if contact_name or contact_phone:

                contact, _ = ContactPerson.objects.get_or_create(

                    profile_type="advertiser",

                    profile=user

                )

                contact.name = contact_name

                contact.role = post_data.get("contact_role")

                contact.phone_country_code = post_data.get("contact_countryCodes")

                contact.phone_number = contact_phone

                contact.save()



        return JsonResponse({'success': True, 'message': 'Client profile updated successfully.'})

    except Exception as e:

        import traceback

        print(traceback)

        return JsonResponse({'success': False, 'message': f'Error updating profile: {str(e)}'})



@require_POST

@dashboard_login_required

def update_pharmacy_profile(request):

    post_data = request.POST

    errors = {}

    user = request.user_obj  



    # Require OTP verification for the submitted pharmacy phone number.

    submitted_phone = "".join(

        filter(str.isdigit, post_data.get("phone", "").strip())

    )

    submitted_country_code = normalize_dial_code(post_data.get("countryCodes", "").strip())



    expected_verification = f"{submitted_country_code}|{submitted_phone}"

    verified_phone = request.session.get("verified_pharmacy_phone")

    print("SAVE expected verification:", repr(expected_verification))

    print(

        "SAVE verified session phone:",

        repr(request.session.get("verified_pharmacy_phone"))

    )



    if verified_phone != expected_verification:

        return JsonResponse({

            "success": False,

            "message": "Please verify your phone number with OTP before saving."

        }, status=400)



    validate_email_phone(post_data, errors)
    validate_settings_location(post_data, errors)

    # required_fields = ["company_name", "city", "state", "pincode"]

    required_fields = ["company_name", "pincode"]

    for field in required_fields:

        if not post_data.get(field):

            errors[field] = f"{field.replace('_', ' ').capitalize()} is required."



    if errors:

        return JsonResponse({

            "success": False,

            "message": next(iter(errors.values()))

        }, status=400)



    try:

        with transaction.atomic():

            # --- Update User ---

            user.email = post_data.get('email')

            user.phone_country_code = submitted_country_code

            user.phone_number = post_data.get("phone")

            user.save()



            # --- Update Pharmacy Profile ---

            pharmacy_profile = get_object_or_404(PharmacyProfile, user=user)

            pharmacy_profile.company_name = post_data.get("company_name")

            pharmacy_profile.website = post_data.get("website_url")

            pharmacy_profile.address = post_data.get("address")

            

            # -------- STATE --------

            state_raw = post_data.get("state", "").strip()

            # Remove extra spaces and normalize

            state_name = ' '.join(state_raw.split())

            

            state_obj = None

            if state_name:

                # Try exact match first (case-insensitive)

                state_obj = State.objects.filter(

                   name__iexact=state_name

                ).first()

                

                # If not found, try partial match

                if not state_obj:

                    state_obj = State.objects.filter(

                       name__icontains=state_name

                    ).first()

                

                if state_obj:

                    pharmacy_profile.state = state_obj

                    print(f"State found: '{state_obj.name}' for input: '{state_raw}'")

                else:

                    print(f"State NOT found for: '{state_name}' (raw: '{state_raw}')")



            # -------- CITY --------

            city_name = post_data.get("city", "").split(",")[0].strip()



            if city_name and state_obj:

                # Try to find existing city (case-insensitive)

                city = City.objects.filter(

                    name__iexact=city_name,

                    state=state_obj

                ).first()

                

                # If city doesn't exist, create it

                if not city:

                    city = City.objects.create(

                        name=city_name.title(),  # Title case for consistency

                        state=state_obj

                    )

                    print(f"Created new city: {city_name} in {state_obj.name}")

                

                pharmacy_profile.city = city



            # ---------- Update Working Hours ----------

            timing_id = post_data.get("working_days") or post_data.get("pharmacy_timing")



            if timing_id:

                pharmacy_profile.pharmacy_timing_id = int(timing_id)



            pharmacy_profile.owner_name = post_data.get("owner_name", "")

            pharmacy_profile.country = post_data.get("country", "")

            pharmacy_profile.pincode = post_data.get("pincode")

            

            print("POST =", post_data.dict())

            print("State POST =", post_data.get("state"))

            print("City POST =", post_data.get("city"))

            print("Country POST =", post_data.get("country"))

            print("Working =", post_data.get("working_days"))



            print("Before save")

            print("pharmacy_profile.state =", pharmacy_profile.state)

            print("pharmacy_profile.city =", pharmacy_profile.city)

            print("pharmacy_profile.country =", pharmacy_profile.country)

            print("pharmacy_profile.pincode =", pharmacy_profile.pincode)



            pharmacy_profile.save()



            pharmacy_profile.referral_code = post_data.get("referral_code", "")



            pharmacy_type_name = post_data.get("pharmacy_type", "").strip()



            if pharmacy_type_name:

                type_obj = PharmacyType.objects.filter(name__iexact=pharmacy_type_name).first()



            if type_obj:

                pharmacy_profile.pharmacy_types.set([type_obj])



            service_name = post_data.get("services_offered", "").strip()



            if service_name:

                service_obj = PharmacyServices.objects.filter(name__iexact=service_name).first()



            if service_obj:

                pharmacy_profile.services.set([service_obj])



            pharmacy_profile.save()



        # --- Update or Create ContactPerson ---

        contact_name = post_data.get("contact_name")

        contact_phone = post_data.get("contact_phone_number")

        if contact_name or contact_phone:

            contact, _ = ContactPerson.objects.get_or_create(

                profile_type="pharmacy",

                profile=user

            )

            contact.name = contact_name

            contact.role = post_data.get("contact_role")

            contact.phone_country_code = post_data.get("contact_countryCodes")

            contact.phone_number = contact_phone

            contact.save()



        return JsonResponse({'success': True, 'message': 'Pharmacy profile updated successfully'})

    

    # except Exception as e:

    #     return JsonResponse({"success": False, "message": str(e)}, status=500)

    except Exception as e:

        traceback.print_exc()

        print("PHARMACY SAVE ERROR:", e)



        return JsonResponse({

            "success": False,

            "message": str(e)

        }, status=500)



@require_POST

@dashboard_login_required

def update_lab_profile(request):

    post_data = request.POST

    errors = {}

    user = request.user_obj  

    

    validate_email_phone(post_data, errors)
    validate_settings_location(post_data, errors)

    raw_code = post_data.get('phone_country_code') or post_data.get('countryCodes')

    normalized_code = normalize_dial_code(raw_code)

    phone_val = post_data.get('phone') or post_data.get('contact_number')

    if normalized_code and normalized_code != '+91' and phone_val:

        clean_phone = ''.join(c for c in phone_val if c.isdigit())

        if 7 <= len(clean_phone) <= 15:

            errors.pop('phone', None)

    required_fields = ["lab_name", "city", "state", "pincode"]

    for field in required_fields:

        if not post_data.get(field):

            errors[field] = f"{field.replace('_', ' ').capitalize()} is required."



    # Require OTP verification for Lab profile save

    pending_lab_phone = request.session.get("pending_lab_phone") or request.session.get("pending_phone")

    pending_lab_otp = request.session.get("pending_lab_otp") or request.session.get("pending_phone_otp") or TEST_OTP

    phone_digits = "".join(filter(str.isdigit, phone_val or ""))

    pending_digits = "".join(filter(str.isdigit, pending_lab_phone.split("|")[-1])) if pending_lab_phone else ""



    if not pending_lab_phone:

        errors["otp1"] = "Please request an OTP before saving profile changes."

    elif phone_digits != pending_digits:

        errors["otp1"] = "Phone number has changed. Please request a new OTP."

    else:

        otp1 = (post_data.get("otp1") or post_data.get("otp") or "").strip()

        if not otp1:

            errors["otp1"] = "Please enter the OTP before saving."

        elif otp1 != pending_lab_otp and otp1 != TEST_OTP:

            errors["otp1"] = "Invalid OTP. Please enter the correct OTP."



    if errors:

        return JsonResponse({

            "success": False,

            "message": next(iter(errors.values()))

        }, status=400)

    

    try:

    

        with transaction.atomic():



             user.email = post_data.get('email')

             if normalized_code:

                 user.phone_country_code = normalized_code

             if phone_val:

                 user.phone_number = phone_val

             user.save()



             lab_profile = get_object_or_404(LabProfile, user=user)



             # Update fields

             lab_profile.lab_name = post_data.get("lab_name")

             lab_profile.owner_name = post_data.get("owner_name")



             if phone_val:

                 lab_profile.contact_number = phone_val

             else:

                 lab_profile.contact_number = post_data.get("phone")



             lab_profile.lab_registration_number = post_data.get("lab_registration_number")



             lab_profile.address = post_data.get("address")

             lab_profile.country = post_data.get("country")



             lab_profile.pincode = post_data.get("pincode")

            # ---------------- STATE ----------------



             state_name = post_data.get("state", "").strip()



             state = State.objects.filter(

                name__iexact=state_name

            ).first()



             if state:

                lab_profile.state = state





            # ---------------- CITY ----------------



             city_name = post_data.get("city", "").split(",")[0].strip()



             city = City.objects.filter(

                name__iexact=city_name,

                state=state

            ).first()



             if city:

              lab_profile.city = city





            # ---------------- WORKING HOURS ----------------



             timing_id = post_data.get("lab_timing_id")



             if timing_id:

                lab_profile.lab_timing_id = int(timing_id)



    # DO NOT TOUCH city/state for now

    # because they are ForeignKeys

             print("State =", lab_profile.state)

             print("City =", lab_profile.city)

             print("Timing =", lab_profile.lab_timing)



             lab_profile.save()

             request.session.pop("pending_lab_phone", None)

             request.session.pop("pending_lab_otp", None)

             request.session.modified = True

     

             return JsonResponse({

                 'success': True,

                 'message': 'Lab profile updated successfully'

              })

    except Exception as e:

        import traceback

        print(traceback.format_exc())



        return JsonResponse({

            "success": False,

            "message": str(e)

        }, status=500)



    

    

    #         return JsonResponse({'success': True, 'message': 'Lab profile updated successfully'})



    # except Exception as e:

    #     return JsonResponse({"success": False, "message": str(e)}, status=500)



# @require_POST

# @dashboard_login_required

# def update_hospital_profile(request):



#     if request.method == "POST":



#         print(request.POST)



#         post_data = request.POST

#         errors = {}



#         user = request.user_obj



#         validate_email_phone(post_data, errors)



#         required_fields = ["hospital_name", "city", "state", "pincode"]



#         for field in required_fields:

#             if not post_data.get(field):

#                 errors[field] = f"{field.replace('_', ' ').capitalize()} is required."



#         if errors:

#             return JsonResponse({

#                 "success": False,

#                 "message": next(iter(errors.values()))

#             }, status=400)



#         try:



#             with transaction.atomic():



#                 user.email = post_data.get('email')

#                 # user.phone_country_code = post_data.get("countryCodes")

#                 # user.phone_number = post_data.get("contact_number")

#                 user.phone_country_code = post_data.get("phone_country_code")

#                 user.phone_number = post_data.get("phone")

#                 user.save()



#                 hospital_profile = get_object_or_404(

#                     HospitalProfile,

#                     user=user

#                 )



#                 hospital_profile.hospital_name = post_data.get("hospital_name")

#                 hospital_profile.address = post_data.get("address")

#                 # hospital_profile.city = post_data.get("city")

#                 # hospital_profile.state = post_data.get("state")

#                 # hospital_profile.city_name = post_data.get("city")

#                 # hospital_profile.state_id = None

#                 hospital_profile.owner_name = post_data.get("owner_name")

#                 user.phone_country_code = post_data.get("phone_country_code")

#                 user.phone_number = post_data.get("phone")

#                 # hospital_profile.country = post_data.get("country")

#                 # hospital_profile.pincode = post_data.get("pincode")

#                 hospital_profile.owner_name = post_data.get("owner_name")



#                 state_name = post_data.get("state", "").strip()

#                 # city_name = post_data.get("city", "").strip()

#                 city_name = post_data.get("city", "").split(",")[0].strip()



#                 state = State.objects.filter(

#                    name__iexact=state_name

#                 ).first()



#                 if state:

#                     hospital_profile.state = state



#                     city = City.objects.filter(

#                         name__iexact=city_name,

#                         state=state

#                     ).first()



#                     if city:

#                         hospital_profile.city = city



#                 hospital_profile.country = post_data.get("country")

#                 hospital_profile.pincode = post_data.get("pincode")



#                 hospital_profile.save()



#                 print("DATA SAVED SUCCESSFULLY")



#                 return JsonResponse({

#                     "success": True,

#                     "message": "Hospital profile updated successfully"

#                 })



#         except Exception as e:



#             print("SAVE ERROR:", e)



#             return JsonResponse({

#                 "success": False,

#                 "message": str(e)

#             }, status=500)



@require_POST

@dashboard_login_required

def update_hospital_profile(request):



    post_data = request.POST

    errors = {}



    user = request.user_obj



    # Existing email and phone validation

    validate_email_phone(post_data, errors)
    validate_settings_location(post_data, errors)



    # Required fields validation

    required_fields = [

        "hospital_name",

        "address",

        "city",

        "state",

        "country",

        "pincode",

        "owner_name",

    ]



    for field in required_fields:

        value = (post_data.get(field) or "").strip()



        if not value:

            errors[field] = (

                f"{field.replace('_', ' ').capitalize()} is required."

            )



    # Existing OTP logic: do not save if OTP is missing or invalid

    otp1 = (post_data.get("otp1") or "").strip()



    if not otp1:

        errors["otp1"] = "OTP is required."

    elif otp1 != "123456":

        errors["otp1"] = "Not verified."



    # Stop before any database changes if validation fails

    if errors:

        return JsonResponse({

            "success": False,

            "message": next(iter(errors.values())),

            "errors": errors,

        }, status=400)



    try:

        with transaction.atomic():



            hospital_profile = get_object_or_404(

                HospitalProfile,

                user=user

            )



            # Update user details

            user.email = post_data.get("email")

            user.phone_country_code = normalize_dial_code(

                post_data.get("phone_country_code")

            )

            user.phone_number = post_data.get("phone", "").strip()



            # Update hospital details

            hospital_profile.hospital_name = post_data.get(

                "hospital_name"

            )

            hospital_profile.address = post_data.get("address")

            hospital_profile.owner_name = post_data.get("owner_name")

            hospital_profile.contact_no = user.phone_number

            hospital_profile.alternate_contact_no = (

                post_data.get("alt_contact_number") or ""

            ).strip() or None

            hospital_profile.country = post_data.get("country")

            hospital_profile.pincode = post_data.get("pincode")



            # Update state and city

            state_name = (post_data.get("state") or "").strip()

            city_name = (

                (post_data.get("city") or "")

                .split(",")[0]

                .strip()

            )



            state = State.objects.filter(

                name__iexact=state_name

            ).first()



            if state:

                hospital_profile.state = state



                city = City.objects.filter(

                    name__iexact=city_name,

                    state=state

                ).first()



                if city:

                    hospital_profile.city = city



            # Save only after validation succeeds

            user.save()

            hospital_profile.save()



            print("DATA SAVED SUCCESSFULLY")



            return JsonResponse({

                "success": True,

                "message": "Hospital profile updated successfully"

            })



    except IntegrityError:

        return JsonResponse({

            "success": False,

            "message": "This phone number or email is already in use.",

        }, status=400)

    except Exception as e:

        print("SAVE ERROR:", e)



        return JsonResponse({

            "success": False,

            "message": "Unable to update hospital profile."

        }, status=500)



# def update_hospital_profile(request):

#     if request.method == "POST":

#         print(request.POST)

#     post_data = request.POST

#     errors = {}

#     user = request.user_obj  

#     validate_email_phone(post_data, errors)

#     required_fields = ["hospital_name", "city", "state", "pincode"]

#     for field in required_fields:

#         if not post_data.get(field):

#             errors[field] = f"{field.replace('_', ' ').capitalize()} is required."



#     if errors:

#         return JsonResponse({"success": False, "errors": errors}, status=400)

    

#     try:

#         with transaction.atomic():

#             user.email = post_data.get('email')

#             user.phone_country_code = post_data.get("countryCodes")

#             user.phone_number = post_data.get("contact_number")

#             user.save()

            

#             hospital_profile = get_object_or_404(HospitalProfile, user=user)

#             hospital_profile.hospital_name = post_data.get("hospital_name")

#             hospital_profile.address = post_data.get("address")

#             hospital_profile.city = post_data.get("city")

#             hospital_profile.state = post_data.get("state")

#             hospital_profile.country = post_data.get("country")

#             hospital_profile.pincode = post_data.get("pincode")

#             try:

#                hospital.save()

#                print("DATA SAVED SUCCESSFULLY")



#                return JsonResponse({

#                "status": "success"

#             })



#             except Exception as e:

#                 print("SAVE ERROR:", e)



#                 return JsonResponse({

#                 "status": "error",

#                 "message": str(e)

#             })

#             # hospital_profile.save()

        

            

    #         return JsonResponse({'success': True, 'message': 'Hospital profile updated successfully'})



    # except Exception as e:

    #     return JsonResponse({"success": False, "message": str(e)}, status=500)





@require_POST

@dashboard_login_required

def update_doctor_profile(request):



    post_data = request.POST

    errors = {}

    user = request.user_obj

    if getattr(user, "user_type", "") != "doctor":

        return JsonResponse({"success": False, "message": "Doctor access is required."}, status=403)



    validate_email_phone(post_data, errors)
    validate_settings_location(post_data, errors)



    full_name = (post_data.get("full_name") or "").strip()
    clinic_name = (post_data.get("clinic_name") or full_name).strip()
    qualification = (post_data.get("qualification") or "").strip()
    gender = (post_data.get("gender") or "").strip()
    reg_number = (post_data.get("registration_number") or "").strip()
    dob = (post_data.get("dob") or "").strip()
    year_est = (post_data.get("year_established") or "").strip()
    website = (post_data.get("website") or "").strip()
    business_ref = (post_data.get("business_registration_ref") or "").strip()

    if not full_name and "full_name" in post_data:
        errors["full_name"] = "Full name is required."
    if not clinic_name:
        errors["clinic_name"] = "Clinic or doctor name is required."
    if "qualification" in post_data and not qualification:
        errors["qualification"] = "Qualification is required."
    if "registration_number" in post_data and not reg_number:
        errors["registration_number"] = "Registration number is required."
    if gender and gender not in {"Male", "Female", "Other"}:
        errors["gender"] = "Choose a valid gender."
    if dob:
        if not re.fullmatch(r"\d{2}/\d{2}/\d{4}", dob):
            errors["dob"] = "Enter date of birth in DD/MM/YYYY format."
        else:
            try:
                from datetime import datetime
                datetime.strptime(dob, "%d/%m/%Y")
            except ValueError:
                errors["dob"] = "Enter a valid date of birth."
    if year_est:
        current_year = timezone.localdate().year
        if not re.fullmatch(r"\d{4}", year_est) or not (1900 <= int(year_est) <= current_year):
            errors["year_established"] = f"Enter a valid year between 1900 and {current_year}."
    if website and not re.match(r"^https?://", website, re.IGNORECASE):
        errors["website"] = "Enter a valid website URL starting with http:// or https://."

    for field in ["city", "state", "pincode"]:

        if not post_data.get(field):

            errors[field] = f"{field.replace('_', ' ').capitalize()} is required."
        # Require OTP verification before saving Doctor profile
    phone_digits = "".join(
        filter(str.isdigit, post_data.get("phone", ""))
    )
    country_code = normalize_dial_code(
        post_data.get("countryCodes")
    )
    # submitted_phone = f"{country_code}|{phone_digits}"

    # verified_phone = request.session.get("verified_pharmacy_phone")

    # if not verified_phone:
    #     errors["otp1"] = "Please verify your phone number with OTP before saving."

    # elif verified_phone != submitted_phone:
    #     errors["otp1"] = "Phone number changed. Please verify OTP again."



    if errors:

        # The edit form posts through fetch() and shows `message` in the error

        # toast, so return a readable sentence next to the per-field errors

        # (previously the toast displayed a raw JSON blob of `errors`).

        return JsonResponse({

            "success": False,

            "message": next(iter(errors.values()))

        }, status=400)



    try:



        with transaction.atomic():



            # USER UPDATE

            user.email = post_data.get('email')

            user.phone_country_code = normalize_dial_code(post_data.get("countryCodes"))

            user.phone_number = post_data.get("phone")

            user.save()



            # DOCTOR PROFILE

            doctor_profile = get_object_or_404(

                DoctorProfile,

                user=user

            )



            if full_name:

                doctor_profile.full_name = full_name

            if gender:

                doctor_profile.gender = gender

            if "qualification" in post_data:

                doctor_profile.other_education = qualification

            doctor_profile.clinic_name = clinic_name



            if "registration_number" in post_data:

                doctor_profile.registration_number = reg_number



            if "address" in post_data:

                doctor_profile.full_address = post_data.get("address")

            # ---------------- STATE ----------------



            state_name = post_data.get("state", "").strip()



            state = State.objects.filter(

                name__iexact=state_name

            ).first()



            if state:

               doctor_profile.state = state





            # ---------------- CITY ----------------



            city_name = post_data.get("city", "").split(",")[0].strip()



            if state:

                city = City.objects.filter(

                  name__iexact=city_name,

                  state=state

                ).first()



                if city:

                  doctor_profile.city = city



            # doctor_profile.city = post_data.get("city")



            # doctor_profile.state = post_data.get("state")



            # The account details screen shows the profile contact numbers, so

            # persist them here as well (only `user.phone_number` was saved

            # before, which left the displayed numbers unchanged after saving).

            doctor_profile.contact_number = post_data.get("phone")



            if "alt_contact_number" in post_data:

                doctor_profile.alt_contact_number = post_data.get("alt_contact_number")



            # Only overwrite the country when the form actually submits one.

            # The input used to render empty, and saving wiped the stored value.

            country = (post_data.get("country") or "").strip()



            if country:

                doctor_profile.country = country



            doctor_profile.pincode = post_data.get("pincode")



            if "owner_name" in post_data:

                doctor_profile.owner_name = post_data.get("owner_name")



            doctor_profile.save()

            existing_extra = _get_doctor_extra_profile(doctor_profile.pk)
            _save_doctor_extra_profile(doctor_profile.pk, {
                "dob": dob if "dob" in post_data else existing_extra.get("dob", ""),
                "year_established": year_est if "year_established" in post_data else existing_extra.get("year_established", ""),
                "website": website if "website" in post_data else existing_extra.get("website", ""),
                "business_registration_ref": business_ref if "business_registration_ref" in post_data else existing_extra.get("business_registration_ref", ""),
            })



            return JsonResponse({

                "success": True,

                "message": "Doctor profile updated successfully"

            })



    except Exception as e:



        import traceback



        print(traceback.format_exc())



        print("DOCTOR SAVE ERROR:", str(e))



        return JsonResponse({

            "success": False,

            "message": str(e)

        }, status=500)

# def update_doctor_profile(request):

#     post_data = request.POST

#     errors = {}

#     user = request.user_obj



#     validate_email_phone(post_data, errors)



#     required_fields = ["clinic_name", "city", "state", "pincode"]



#     for field in required_fields:

#         if not post_data.get(field):

#             errors[field] = f"{field.replace('_', ' ').capitalize()} is required."



#     if errors:

#         return JsonResponse({"success": False, "errors": errors}, status=400)



#     try:

#         with transaction.atomic():



#             user.email = post_data.get('email')

#             user.phone_country_code = post_data.get("countryCodes")

#             user.phone_number = post_data.get("phone")

#             user.save()



#             doctor_profile = get_object_or_404(DoctorProfile, user=user)

            



            # doctor_profile.clinic_name = post_data.get("clinic_name")

            # doctor_profile.registration_number = post_data.get("registration_number")



        #    doctor_profile.full_address = post_data.get("address")

        #    doctor_profile.city = post_data.get("city")

        #    doctor_profile.state = post_data.get("state")

        #    doctor_profile.pincode = post_data.get("pincode")

        

# def update_doctor_profile(request):

#     post_data = request.POST

#     errors = {}

#     user = request.user_obj  

#     validate_email_phone(post_data, errors)

#     required_fields = ["clinic_name", "city", "state", "pincode"]

#     for field in required_fields:

#         if not post_data.get(field):

#             errors[field] = f"{field.replace('_', ' ').capitalize()} is required."



#     if errors:

#         return JsonResponse({"success": False, "errors": errors}, status=400)

#     try:

#     with transaction.atomic():



#         user.email = post_data.get('email')

#         user.phone_country_code = post_data.get("countryCodes")

#         user.phone_number = post_data.get("phone")

#         user.save()



#         doctor_profile = get_object_or_404(DoctorProfile, user=user)



#         doctor_profile.clinic_name = post_data.get("clinic_name")

#         doctor_profile.registration_number = post_data.get("registration_number")



#         doctor_profile.address = post_data.get("address")



#         doctor_profile.city = post_data.get("city")

#         doctor_profile.state = post_data.get("state")

#         doctor_profile.pincode = post_data.get("pincode")



#         doctor_profile.owner_name = post_data.get("owner_name")



#         doctor_profile.contact_number = post_data.get("phone")

#         doctor_profile.alt_contact_number = post_data.get("alt_contact_number")



#         doctor_profile.save()



#         return JsonResponse({

#             'success': True,

#             'message': 'Doctor profile updated successfully'

#         })

  

    # try:

    #     with transaction.atomic():

    #         user.email = post_data.get('email')

    #         user.phone_country_code = post_data.get("countryCodes")

    #         user.save()

            

    #         # doctor_profile = get_object_or_404(DoctorProfile, user=user)

    #         # doctor_profile.save()

    #         doctor_profile = get_object_or_404(DoctorProfile, user=user)

    #         doctor_profile.clinic_name = post_data.get("clinic_name")

    #         doctor_profile.registration_number = post_data.get("registration_number")

    #         # doctor_profile.full_address = post_data.get("address")

    #         doctor_profile.address = post_data.get("address")

    #         doctor_profile.city = post_data.get("city")

    #         doctor_profile.state = post_data.get("state")

    #         doctor_profile.pincode = post_data.get("pincode")

    #         doctor_profile.owner_name = post_data.get("owner_name")

    #         doctor_profile.contact_number = post_data.get("phone")

    #         doctor_profile.alt_contact_number = post_data.get("alt_contact_number")



    #         doctor_profile.save()

            

    #         return JsonResponse({'success': True, 'message': 'Doctor profile updated successfully'})



    # except Exception as e:

    #     return JsonResponse({"success": False, "message": str(e)}, status=500)

# 

@require_POST

@dashboard_login_required

def delete_account(request):

    user = request.user_obj

    data = json.loads(request.body)

    reason = data.get("reason", "No reason provided")



    # Soft delete: deactivate user

    user.is_active = False

    user.save(update_fields=["is_active"])

    # user.delete()

    request.session.flush()



    return JsonResponse({'status': 'account deleted'})



@require_POST

@dashboard_login_required

def clear_search_history(request):

    user = request.user_obj

    SearchHistory.objects.filter(user=user).delete()

    return JsonResponse({'status': 'search history cleared'})



@require_POST

@dashboard_login_required

def clear_saved_data(request):

    user = request.user_obj

    SavedLocation.objects.filter(user=user).delete()



    if user.user_type == 'advertiser':

        Coupon.objects.filter(user=user, saved=True).update(saved=False)

        Donation.objects.filter(user=user, saved=True).update(saved=False)



    elif user.user_type == 'ngo':

        NGOPost.objects.filter(user=user, saved=True).update(saved=False)



    elif user.user_type == "pharmacy":

        Donation.objects.filter(user=user, saved=True).update(saved=False)



    return JsonResponse({'status': 'saved data cleared'})



@dashboard_login_required

@require_POST

def send_change_password_otp(request):

    user = request.user_obj

    if not user.email:
        return JsonResponse({
            "success": False,
            "message": "No email address is associated with this account."
        }, status=400)

    try:
        token_data = async_to_sync(async_send_otp_email)(user)
    except (OSError, ValueError):
        logger.exception("Could not send password-change OTP email")
        return JsonResponse({
            "success": False,
            "message": "Unable to send OTP email. Please try again later."
        }, status=502)



    if not token_data.get("success"):

        return JsonResponse({

            "success": False,

            "message": token_data.get("message", "Failed to send OTP.")

        }, status=502)



    secret = token_data["otp_token"]



    cache.set(

        f"otp:{secret}",

        {

            "email": user.email,

            "secret": secret,

            "created_at": timezone.now().isoformat(),

        },

        timeout=600,

    )



    return JsonResponse({

        "success": True,

        "token": secret,

        "message": "OTP sent successfully."

    })



@dashboard_login_required

@require_POST

def change_password(request):

    try:

        user = request.user_obj

        current_password = request.POST.get('current_password')

        new_password = request.POST.get('new_password')

        confirm_password = request.POST.get('confirm_password')

        otp = request.POST.get("otp")

        token = request.POST.get("token")

        otp_result = verify_otp_token(user.email, otp, token)

        

        if not otp_result["success"]: return JsonResponse({

            "success": False,

            "message": otp_result["message"]

        })

        errors={}

        error=''

        if not current_password or len(current_password) <= 8:

            errors["new_password"] = "Password is required (min 8 chars)."

            error = "Password is required (min 8 chars)."

        if not check_password(current_password, user.password):

            errors["current_password"] = "Current password is incorrect."

            error = "Current password is incorrect."

        elif new_password != confirm_password:

            errors["confirm_password"] = "Passwords do not match."

            error = "Passwords do not match."

            

        if errors:

            return JsonResponse({

                "success": False,

                "message": next(iter(errors.values()))

            }, status=400)

        

        user.password = make_password(new_password)

        user.save()

        return JsonResponse({'success': True, 'message': 'Password changed successfully', "errors" : ''})

    except Exception as e:

        return JsonResponse({'success': False, 'errors': f'Error updating password: {str(e)}', "message" : ''})



def get_seller_profile_id(user):

    profile_map = {

        "pharmacy": PharmacyProfile,

        "lab": LabProfile,

        "hospital": HospitalProfile,

        "doctor": DoctorProfile,

    }

    model = profile_map.get(user.user_type)

    if not model:

        return None



    profile = model.objects.filter(user=user).only("id").first()

    return profile.id if profile else None





# Subscription pricing (kept in sync with the Payment Details popup in

# settings/templates/subscription/subscription.html)

SUBSCRIPTION_PRICE = Decimal("999.00")

SUBSCRIPTION_GST = Decimal("180.00")

SUBSCRIPTION_TOTAL = SUBSCRIPTION_PRICE + SUBSCRIPTION_GST

SUBSCRIPTION_VALIDITY_DAYS = 30





def get_advance_balance(user):

    """Current Advance (prepaid wallet) balance for a user.



    The wallet keeps a running ``current_balance`` on every transaction, so the

    balance is the latest row's value. Mirrors the logic used by the Advance

    screens in dashboard/views.py.

    """

    last_txn = (

        WalletTransaction.objects

        .filter(user=user)

        .order_by("-created_at", "-pk")

        .first()

    )

    return last_txn.current_balance if last_txn else Decimal("0.00")





@dashboard_login_required

def seller_subscription_status(request):

    """

    Returns current subscription status for logged-in seller

    """

    user = request.user_obj  # assuming custom auth



    seller_type = user.user_type           # pharmacy / lab / hospital / doctor

    seller_profile_id = get_seller_profile_id(user)  # adapt this to your project



    sub = SellerSubscription.objects.filter(

        seller_type=seller_type,

        seller_profile_id=seller_profile_id,

        is_active=True,

        is_enabled=True

    ).first()



    # The subscription is paid out of the Advance (prepaid wallet), so the

    # section has to show the live balance alongside the plan state.

    advance_balance = get_advance_balance(user)



    if not sub:

        return JsonResponse({

            "has_subscription": False,

            "plan": "Free",

            "price": float(SUBSCRIPTION_PRICE),

            "gst": float(SUBSCRIPTION_GST),

            "total": float(SUBSCRIPTION_TOTAL),

            "validity_days": SUBSCRIPTION_VALIDITY_DAYS,

            "advance_balance": float(advance_balance),

        })



    days_left = None

    if sub.expiry_date:

        days_left = (sub.expiry_date.date() - timezone.now().date()).days


    is_expired = not sub.expiry_date or sub.is_expired

    validity_days = SUBSCRIPTION_VALIDITY_DAYS
    if sub.expiry_date and sub.created_at:
        validity_days = max(1, (sub.expiry_date.date() - sub.created_at.date()).days)

    return JsonResponse({

        "has_subscription": True,

        "plan": sub.plan_name,

        "price": float(sub.price),

        "gst": float(SUBSCRIPTION_GST),

        "expiry_date": sub.expiry_date.strftime("%d/%m/%Y") if sub.expiry_date else None,

        "days_left": days_left,

        "is_expired": is_expired,

        "total": float(SUBSCRIPTION_TOTAL),

        "validity_days": validity_days,

        "advance_balance": float(advance_balance),

    })



@require_POST

@dashboard_login_required

def subscribe_subscription(request):

    user = request.user_obj



    seller_profile_id = get_seller_profile_id(user)

    if not seller_profile_id:

        return JsonResponse({"success": False, "message": "Seller profile not found"}, status=400)



    # The plan fee is settled from the Advance (prepaid wallet). Reject when the

    # balance can't cover it instead of granting a subscription for free, and

    # write the debit so the Advance balance actually updates.

    with transaction.atomic():

        existing_active_sub = (
            SellerSubscription.objects
            .select_for_update()
            .filter(
                seller_type=user.user_type,
                seller_profile_id=seller_profile_id,
                is_active=True,
                is_enabled=True,
            )
            .order_by("-created_at")
            .first()
        )
        if existing_active_sub and existing_active_sub.expiry_date and not existing_active_sub.is_expired:
            return JsonResponse({
                "success": False,
                "already_subscribed": True,
                "message": "An active Premium subscription already exists.",
            }, status=400)

        last_txn = (

            WalletTransaction.objects

            .select_for_update()

            .filter(user=user)

            .order_by("-created_at", "-pk")

            .first()

        )

        current_balance = last_txn.current_balance if last_txn else Decimal("0.00")



        if current_balance < SUBSCRIPTION_TOTAL:

            return JsonResponse({

                "success": False,

                "insufficient": True,

                "required": float(SUBSCRIPTION_TOTAL),

                "advance_balance": float(current_balance),

                "message": "Insufficient advance balance",

            }, status=400)



        new_balance = current_balance - SUBSCRIPTION_TOTAL
        doctor_points_earned = (
            round(SUBSCRIPTION_PRICE * Decimal("0.0028"), 2)
            if user.user_type in {"doctor", "hospital", "lab"}
            else Decimal("0.00")
        )
        WalletTransaction.objects.create(

            user=user,

            order_id=f"SUB-{uuid.uuid4().hex[:12].upper()}",

            tranx_id=str(uuid.uuid4()),

            amount=SUBSCRIPTION_TOTAL,

            transaction_type="DEBIT",

            points_earned=doctor_points_earned,

            current_balance=new_balance,

            created_at=timezone.now(),

        )



        # deactivate old

        SellerSubscription.objects.filter(

            seller_type=user.user_type,

            seller_profile_id=seller_profile_id,

            is_active=True

        ).update(is_active=False)



        # create new subscription

        SellerSubscription.objects.create(

            seller_type=user.user_type,

            seller_profile_id=seller_profile_id,

            plan_name="Premium",

            price=SUBSCRIPTION_PRICE,

            is_active=True,

            is_enabled=True,

            expiry_date=timezone.now() + timedelta(days=SUBSCRIPTION_VALIDITY_DAYS),

        )



    return JsonResponse({

        "success": True,

        "charged": float(SUBSCRIPTION_TOTAL),

        "advance_balance": float(new_balance),

        "points_earned": float(doctor_points_earned) if user.user_type in {"doctor", "hospital", "lab"} else 0,

    })



@dashboard_login_required

@require_POST

def cancel_subscription(request):

    user = request.user_obj



    SellerSubscription.objects.filter(

        seller_type=user.user_type,

        seller_profile_id=get_seller_profile_id(user),

        is_active=True

    ).update(is_active=False)



    return JsonResponse({"success": True})


def _ensure_aware(dt):
    if dt is not None and timezone.is_naive(dt):
        return timezone.make_aware(dt, timezone.get_current_timezone())
    return dt


def _match_seller_subscription_transactions(user, subs):
    txns = list(
        WalletTransaction.objects.filter(
            user=user,
            order_id__startswith="SUB-",
        ).order_by("-created_at", "-pk")
    )
    used_txn_ids = set()
    matched = {}
    for sub in subs:
        sub_created = _ensure_aware(sub.created_at)
        best_txn = None
        best_diff = None
        for txn in txns:
            if txn.pk in used_txn_ids:
                continue
            diff = (sub_created - _ensure_aware(txn.created_at)).total_seconds()
            if -10 <= diff <= 120:
                if best_diff is None or abs(diff) < best_diff:
                    best_diff = abs(diff)
                    best_txn = txn
        if best_txn is not None:
            used_txn_ids.add(best_txn.pk)
        matched[sub.pk] = best_txn
    return matched


@dashboard_login_required
def seller_subscription_history(request):
    user = request.user_obj
    seller_type = getattr(user, "user_type", None)
    seller_profile_id = get_seller_profile_id(user)
    if not seller_profile_id:
        return JsonResponse({"success": True, "history": []})

    subs = list(
        SellerSubscription.objects.filter(
            seller_type=seller_type,
            seller_profile_id=seller_profile_id,
            is_enabled=True,
        ).order_by("-created_at", "-pk")
    )
    matched_txns = _match_seller_subscription_transactions(user, subs)

    seller_code = getattr(user, "referral_code", None) or "HEALTH2025"
    now = timezone.now()
    history = []
    for sub in subs:
        txn = matched_txns.get(sub.pk)
        txn_type = str(getattr(txn, "transaction_type", "") or "").strip().upper() if txn else ""
        if txn and txn_type in {"FAILED", "PENDING", "CANCELLED"}:
            continue

        has_paid_txn = bool(txn and txn_type in {"DEBIT", "PAID", "SUCCESS"})
        purchase_id = txn.order_id if (txn and txn.order_id) else f"SUB-{sub.pk}"
        paid_amount = txn.amount if has_paid_txn else sub.price
        created_local = timezone.localtime(_ensure_aware(sub.created_at))
        expiry_aware = _ensure_aware(sub.expiry_date)
        expiry_local = timezone.localtime(expiry_aware) if expiry_aware else None

        if expiry_local:
            days = max(1, (expiry_local.date() - created_local.date()).days)
            validity = f"{days} Days"
        else:
            validity = f"{SUBSCRIPTION_VALIDITY_DAYS} Days"

        if sub.is_active and expiry_aware and expiry_aware >= now:
            status_label = "Active"
        elif expiry_aware and expiry_aware < now:
            status_label = "Expired"
        else:
            status_label = "Cancelled"

        plan_label = sub.plan_name if "plan" in str(sub.plan_name).lower() else f"{sub.plan_name} Plan"
        history.append({
            "id": sub.pk,
            "purchase_id": purchase_id,
            "txn_id": txn.tranx_id if txn else "",
            "plan_name": plan_label,
            "amount": f"₹{paid_amount:,.2f}".rstrip("0").rstrip(".") if paid_amount is not None else "₹0",
            "amount_value": float(paid_amount or 0),
            "validity": validity,
            "start_date": created_local.strftime("%d/%m/%Y"),
            "end_date": expiry_local.strftime("%d/%m/%Y") if expiry_local else "",
            "iso_date": created_local.strftime("%Y-%m-%d"),
            "payment_date": created_local.strftime("%d/%m/%Y, %H:%M"),
            "status": status_label,
            "payment_status": "Paid" if has_paid_txn else "Recorded",
            "billing_cycle": "Monthly (Prepaid Wallet)",
            "auto_bid": "Enabled" if sub.autobid_enabled else "Disabled",
            "seller_code": seller_code,
            "has_invoice": has_paid_txn,
            "invoice_url": f"/settings/subscription/invoice/{sub.pk}/" if has_paid_txn else None,
        })

    return JsonResponse({"success": True, "history": history})


@dashboard_login_required
def seller_subscription_invoice(request, sub_id):
    user = request.user_obj
    seller_profile_id = get_seller_profile_id(user)
    if not seller_profile_id:
        return JsonResponse({"success": False, "message": "Seller profile not found."}, status=404)

    sub = SellerSubscription.objects.filter(
        pk=sub_id,
        seller_type=user.user_type,
        seller_profile_id=seller_profile_id,
        is_enabled=True,
    ).first()
    if not sub:
        return JsonResponse({"success": False, "message": "Subscription record not found."}, status=404)

    all_subs = list(
        SellerSubscription.objects.filter(
            seller_type=user.user_type,
            seller_profile_id=seller_profile_id,
            is_enabled=True,
        ).order_by("-created_at", "-pk")
    )
    txn = _match_seller_subscription_transactions(user, all_subs).get(sub.pk)
    txn_type = str(getattr(txn, "transaction_type", "") or "").strip().upper() if txn else ""
    if not txn or txn_type not in {"DEBIT", "PAID", "SUCCESS"}:
        return JsonResponse({"success": False, "message": "Invoice is not available for this subscription."}, status=404)

    created_local = timezone.localtime(_ensure_aware(sub.created_at))
    expiry_aware = _ensure_aware(sub.expiry_date)
    expiry_local = timezone.localtime(expiry_aware) if expiry_aware else None
    if user.user_type == "hospital":
        hospital = HospitalProfile.objects.filter(pk=seller_profile_id).only("hospital_name", "address").first()
        buyer_name = (hospital.hospital_name if hospital and hospital.hospital_name else None) or getattr(user, "email", "") or "MedOCR Seller"
        buyer_gst = getattr(hospital, "gst_number", None) or getattr(hospital, "gst_no", None) or "N/A"
        buyer_addr = (hospital.address if hospital and hospital.address else None) or "N/A"
    elif user.user_type == "lab":
        lab = LabProfile.objects.defer("latitude", "longitude").filter(pk=seller_profile_id).only("lab_name", "owner_name", "address").first()
        lab_extra = {}
        try:
            lab_extra = settings.MONGO_DB["lab_profile_settings"].find_one({"lab_id": int(seller_profile_id)}) or {}
        except Exception:
            lab_extra = {}
        lab_docs = lab_extra.get("documents") if isinstance(lab_extra.get("documents"), dict) else {}
        lab_gst_doc = lab_docs.get("gst_document") if isinstance(lab_docs.get("gst_document"), dict) else {}
        buyer_name = (
            (lab.lab_name if lab and lab.lab_name else None)
            or str(lab_extra.get("legal_name") or "").strip()
            or (lab.owner_name if lab and lab.owner_name else None)
            or getattr(user, "email", "")
            or "MedOCR Seller"
        )
        buyer_gst = (
            str(lab_extra.get("gst_number") or lab_gst_doc.get("number") or "").strip()
            or "N/A"
        )
        mongo_addr = ", ".join(
            p for p in [
                str(lab_extra.get("address_line1") or "").strip(),
                str(lab_extra.get("address_line2") or "").strip(),
                str(lab_extra.get("address_area") or "").strip(),
            ] if p
        )
        buyer_addr = (lab.address if lab and lab.address else None) or mongo_addr or "N/A"
    else:
        buyer_name = getattr(user, "email", "") or "MedOCR Seller"
        buyer_gst = "N/A"
        buyer_addr = "N/A"
    invoice_no = f"INV/{txn.order_id}"
    base_price = sub.price or Decimal("0.00")
    total_paid = txn.amount or base_price
    gst_amount = max(Decimal("0.00"), total_paid - base_price)

    if request.GET.get("format") == "json":
        return JsonResponse({
            "success": True,
            "invoice_no": invoice_no,
            "purchase_id": txn.order_id,
            "txn_id": txn.tranx_id,
            "plan_name": sub.plan_name,
            "base_price": str(base_price),
            "gst_amount": str(gst_amount),
            "total_paid": str(total_paid),
            "purchase_date": created_local.strftime("%d %b %Y, %I:%M %p"),
            "valid_until": expiry_local.strftime("%d %b %Y") if expiry_local else "-",
            "buyer_name": buyer_name,
        })

    if request.GET.get("download") == "1":
        import io
        from django.utils.html import escape
        from reportlab.lib import colors
        from reportlab.lib.enums import TA_LEFT, TA_RIGHT
        from reportlab.lib.pagesizes import A4
        from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
        from reportlab.lib.units import mm
        from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

        safe_id = re.sub(r"[^A-Za-z0-9_-]", "", str(txn.order_id or sub.pk))
        buffer = io.BytesIO()
        document = SimpleDocTemplate(
            buffer,
            pagesize=A4,
            rightMargin=16 * mm,
            leftMargin=16 * mm,
            topMargin=16 * mm,
            bottomMargin=16 * mm,
        )
        styles = getSampleStyleSheet()
        title_style = ParagraphStyle(
            "SubInvoiceTitle",
            parent=styles["Title"],
            fontName="Helvetica-Bold",
            fontSize=18,
            leading=22,
            textColor=colors.HexColor("#0058bd"),
            alignment=TA_LEFT,
            spaceAfter=4,
        )
        meta_style = ParagraphStyle(
            "SubInvoiceMeta",
            parent=styles["Normal"],
            fontName="Helvetica",
            fontSize=9.5,
            leading=13,
            textColor=colors.HexColor("#475569"),
            alignment=TA_LEFT,
        )
        cell_style = ParagraphStyle(
            "SubInvoiceCell",
            parent=styles["BodyText"],
            fontName="Helvetica",
            fontSize=10,
            leading=13,
            alignment=TA_LEFT,
        )
        amount_style = ParagraphStyle(
            "SubInvoiceAmount",
            parent=cell_style,
            alignment=TA_RIGHT,
        )
        bold_style = ParagraphStyle(
            "SubInvoiceBold",
            parent=cell_style,
            fontName="Helvetica-Bold",
        )
        bold_amount_style = ParagraphStyle(
            "SubInvoiceBoldAmount",
            parent=amount_style,
            fontName="Helvetica-Bold",
        )

        validity_text = (
            f"{created_local.strftime('%d %b %Y')} - "
            f"{expiry_local.strftime('%d %b %Y') if expiry_local else '-'}"
        )
        table_data = [
            [
                Paragraph("<b>Description</b>", cell_style),
                Paragraph("<b>Validity</b>", cell_style),
                Paragraph("<b>Amount</b>", amount_style),
            ],
            [
                Paragraph(escape(f"{sub.plan_name} Subscription"), cell_style),
                Paragraph(escape(validity_text), cell_style),
                Paragraph(f"Rs. {base_price:.2f}", amount_style),
            ],
            [
                Paragraph("GST", cell_style),
                Paragraph("", cell_style),
                Paragraph(f"Rs. {gst_amount:.2f}", amount_style),
            ],
            [
                Paragraph("Total Paid (Prepaid Wallet)", bold_style),
                Paragraph("", cell_style),
                Paragraph(f"Rs. {total_paid:.2f}", bold_amount_style),
            ],
        ]
        table = Table(table_data, colWidths=[78 * mm, 62 * mm, 38 * mm], hAlign="LEFT")
        table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#f8fafc")),
                    ("BACKGROUND", (0, -1), (-1, -1), colors.HexColor("#f1f5f9")),
                    ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
                    ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                    ("LEFTPADDING", (0, 0), (-1, -1), 8),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 8),
                    ("TOPPADDING", (0, 0), (-1, -1), 7),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
                ]
            )
        )
        story = [
            Paragraph("MedOCR Subscription Invoice", title_style),
            Paragraph(
                f"Invoice No: {escape(invoice_no)} &bull; Purchase ID: {escape(txn.order_id or '')}",
                meta_style,
            ),
            Paragraph(
                f"Transaction ID: {escape(txn.tranx_id)} &bull; Date: {escape(created_local.strftime('%d %b %Y, %I:%M %p'))}",
                meta_style,
            ),
            Spacer(1, 6 * mm),
            Paragraph(f"<b>Billed To:</b> {escape(buyer_name)}", cell_style),
            Paragraph(
                f"GSTIN: {escape(buyer_gst)} &bull; Address: {escape(buyer_addr)}",
                meta_style,
            ),
            Spacer(1, 6 * mm),
            table,
        ]
        document.build(story)

        resp = HttpResponse(buffer.getvalue(), content_type="application/pdf")
        resp["Content-Disposition"] = f'attachment; filename="Invoice-{safe_id}.pdf"'
        resp["Cache-Control"] = "no-store"
        return resp

    from django.utils.html import escape
    html = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>{escape(invoice_no)} - Subscription Invoice</title>
<style>
  body {{ font-family: Arial, sans-serif; color: #0f172a; margin: 32px; }}
  .box {{ max-width: 720px; margin: 0 auto; border: 1px solid #cbd5e1; border-radius: 12px; padding: 28px; }}
  h1 {{ margin: 0 0 4px; font-size: 22px; color: #0058bd; }}
  .muted {{ color: #64748b; font-size: 13px; }}
  table {{ width: 100%; border-collapse: collapse; margin-top: 20px; }}
  th, td {{ border: 1px solid #e2e8f0; padding: 10px 12px; text-align: left; font-size: 14px; }}
  th {{ background: #f8fafc; }}
  .total {{ font-weight: bold; font-size: 16px; }}
</style>
</head>
<body>
  <div class="box">
    <h1>MedOCR Subscription Invoice</h1>
    <p class="muted">Invoice No: {escape(invoice_no)} &bull; Purchase ID: {escape(txn.order_id or '')}</p>
    <p class="muted">Transaction ID: {escape(txn.tranx_id)} &bull; Date: {escape(created_local.strftime('%d %b %Y, %I:%M %p'))}</p>
    <hr style="border:0;border-top:1px solid #e2e8f0;margin:16px 0;" />
    <p><strong>Billed To:</strong> {escape(buyer_name)}<br/>
    <span class="muted">GSTIN: {escape(buyer_gst)} &bull; Address: {escape(buyer_addr)}</span></p>
    <table>
      <thead><tr><th>Description</th><th>Validity</th><th>Amount</th></tr></thead>
      <tbody>
        <tr><td>{escape(sub.plan_name)} Subscription</td><td>{escape(created_local.strftime('%d %b %Y'))} – {escape(expiry_local.strftime('%d %b %Y') if expiry_local else '-')}</td><td>&#8377;{base_price:.2f}</td></tr>
        <tr><td colspan="2">GST</td><td>&#8377;{gst_amount:.2f}</td></tr>
        <tr class="total"><td colspan="2">Total Paid (Prepaid Wallet)</td><td>&#8377;{total_paid:.2f}</td></tr>
      </tbody>
    </table>
  </div>
</body>
</html>"""
    return HttpResponse(html, content_type="text/html; charset=utf-8")



@dashboard_login_required

def terms_conditions(request):

    user = request.user_obj

    user_type = user.user_type

    context = get_common_context(request, user)

    context.update(get_base_context(user))

    context["active_main_tab"] = request.GET.get("tab", "settings")

    return render(request, 'settings/partials/terms-conditions.html',context)



@dashboard_login_required

def privacy_policy(request):

    user = request.user_obj

    user_type = user.user_type

    context = get_common_context(request, user)

    context.update(get_base_context(user))

    context["active_main_tab"] = request.GET.get("tab", "settings")

    return render(request, 'settings/partials/privacy-policy.html',context)



@dashboard_login_required

def disclaimer(request):

    user = request.user_obj

    user_type = user.user_type

    context = get_common_context(request, user)

    context.update(get_base_context(user))

    context["active_main_tab"] = request.GET.get("tab", "settings")

    return render(request, 'settings/partials/disclaimer.html',context)



@require_POST

@dashboard_login_required

def get_cities_by_state(request):

    """API endpoint to fetch cities for a given state"""

    try:

        data = json.loads(request.body)

        state_name = data.get('state', '').strip()

        

        if not state_name:

            return JsonResponse({'cities': []})

        

        # Get state object

        state = State.objects.filter(name__iexact=state_name).first()

        

        if not state:

            return JsonResponse({'cities': []})

        

        # Fetch cities for this state

        cities = City.objects.filter(state=state).order_by('name').values_list('name', flat=True)

        

        return JsonResponse({'cities': list(cities)})

        

    except Exception as e:

        print("Error fetching cities:", e)

        return JsonResponse({'cities': []}, status=500)


@dashboard_login_required
@require_GET
def get_location_countries(request):
    countries = CountryOption.objects.filter(is_active=True).order_by("name").values("id", "name")
    return JsonResponse({"countries": list(countries)})


@dashboard_login_required
@require_GET
def get_location_states(request):
    country_id = request.GET.get("country_id")
    states = State.objects.filter(is_active=True)
    if country_id:
        states = states.filter(country_id=country_id)
    states = states.order_by("name").values("id", "name")
    return JsonResponse({"states": list(states)})


@dashboard_login_required
@require_GET
def get_location_cities(request):
    state_id = request.GET.get("state_id")
    cities = City.objects.filter(is_active=True)
    if state_id:
        cities = cities.filter(state_id=state_id)
    cities = cities.order_by("name").values("id", "name")
    return JsonResponse({"cities": list(cities)})



TEST_OTP = "123456"





@csrf_protect

@require_POST

def send_phone_otp(request):

    try:

        data = json.loads(request.body)



        phone = str(data.get("phone", "")).strip()

        country_code = normalize_dial_code(str(data.get("country_code", "")).strip())

        purpose = "contact" if data.get("purpose") == "contact" else "phone"



        if not phone:

            return JsonResponse({

                "success": False,

                "message": "Phone number is required."

            }, status=400)



        digits = "".join(filter(str.isdigit, phone))



        if len(digits) < 10 or len(digits) > 15:

            return JsonResponse({

                "success": False,

                "message": "Please enter a valid phone number."

            }, status=400)



        # Store pending OTP in session for verification

        print(f"Phone: {country_code}{digits}")

        print(f"Test OTP: {TEST_OTP}")

        if purpose == "contact":

            request.session["pending_pharmacy_contact_phone"] = f"{country_code}|{digits}"

        else:

            request.session["pending_pharmacy_phone"] = f"{country_code}|{digits}"
            request.session.pop("verified_pharmacy_phone", None)

        request.session["pending_lab_phone"] = f"{country_code}|{digits}"

        request.session["pending_phone"] = f"{country_code}|{digits}"

        request.session["pending_lab_otp"] = TEST_OTP

        request.session["pending_phone_otp"] = TEST_OTP

        request.session.modified = True

        return JsonResponse({

            "success": True,

            "message": "A verification OTP has been sent to your registered mobile number."

        })



    except (json.JSONDecodeError, TypeError, ValueError):

        return JsonResponse({

            "success": False,

            "message": "Invalid request data."

        }, status=400)



@csrf_protect

@require_POST

@dashboard_login_required

def verify_phone_otp(request):

    try:

        data = json.loads(request.body)



        entered_otp = str(data.get("otp", "")).strip()

        purpose = "contact" if data.get("purpose") == "contact" else "phone"

        phone = "".join(filter(str.isdigit, str(data.get("phone", "")).strip()))

        country_code = normalize_dial_code(str(data.get("country_code", "")).strip())



        submitted_phone = f"{country_code}|{phone}"

        pending_key = "pending_pharmacy_contact_phone" if purpose == "contact" else "pending_pharmacy_phone"

        pending_phone = request.session.get(pending_key)

        print("OTP submitted phone:", repr(submitted_phone))

        print("Pending session phone:", repr(pending_phone))



        if pending_phone != submitted_phone:

            return JsonResponse({

                "success": False,

                "message": "Please request OTP for this phone number first."

            }, status=400)



        if entered_otp != TEST_OTP:

            return JsonResponse({

                "success": False,

                "message": "Invalid OTP."

            }, status=400)



        if purpose == "contact":

            request.session["verified_pharmacy_contact_phone"] = submitted_phone

        else:

            request.session["verified_pharmacy_phone"] = submitted_phone

        request.session.pop(pending_key, None)

        request.session.modified = True



        print(

            "VERIFIED PHONE SAVED:",

            repr(request.session.get("verified_pharmacy_phone"))

        )



        return JsonResponse({

            "success": True,

            "message": "OTP verified successfully."

        })

    except (json.JSONDecodeError, TypeError, ValueError):

        return JsonResponse({

            "success": False,

            "message": "Invalid request data."

        }, status=400)
