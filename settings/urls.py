from django.urls import path, re_path
from . import views

urlpatterns = [
    ## settings
    path('', views.settings_page, name='settings_page'),
    path('profile/', views.hospital_settings_section, {'section_key': 'profile'}, name='hospital_settings_profile'),
    path('document-preference/', views.hospital_settings_section, {'section_key': 'document_preference'}, name='hospital_settings_document_preference'),
    path('notification-settings/', views.hospital_settings_section, {'section_key': 'notifications'}, name='hospital_settings_notifications'),
    path('subscription/', views.hospital_settings_section, {'section_key': 'subscription'}, name='hospital_settings_subscription'),
    path('branches-hours/', views.hospital_settings_section, {'section_key': 'branches_hours'}, name='hospital_settings_branches_hours'),
    path('payments-method/', views.hospital_settings_section, {'section_key': 'payments_method'}, name='hospital_settings_payments_method'),
    path('policies/', views.hospital_settings_section, {'section_key': 'policies'}, name='hospital_settings_policies'),
    path('update-ngo-profile/', views.update_ngo_profile, name='update_ngo_profile'),
    path('update-advertiser-profile/', views.update_advertiser_profile, name='update_advertiser_profile'),
    path('update_client-profile/', views.update_client_profile, name='update_client_profile'),
    path('update-pharmacy-profile/', views.update_pharmacy_profile, name='update_pharmacy_profile'),
    path('update-lab-profile', views.update_lab_profile, name='update_lab_profile'),
    path('update-doctor-profile', views.update_doctor_profile, name='update_doctor_profile'),
    path('update-hospital-profile', views.update_hospital_profile, name='update_hospital_profile'),
    path('api/hospital-settings/', views.hospital_settings_api, name='hospital_settings_api'),
    path('api/hospital-settings/upload/', views.hospital_settings_upload_api, name='hospital_settings_upload_api'),
    path('api/hospital-settings/document/<path:path>', views.hospital_settings_document, name='hospital_settings_document'),
    path('update-notification-field/', views.update_notification_field, name='update_notification_field'),
    path('update-document/', views.update_user_document, name='update_document'),
    path('clear-search-history/', views.clear_search_history, name='clear_search_history'),
    path('clear-saved-data/', views.clear_saved_data, name='clear_saved_data'),
    path('delete-account/', views.delete_account, name='delete_account'),
    path('change-password/', views.change_password, name='change_password'),
    # path('get_user_theme_api/', views.get_user_theme_api, name='get_user_theme_api'),
    # path('account-details/', views.get_account_details, name='account-details'),
    path("subscription/status/", views.seller_subscription_status, name="seller-subscription-status"),
    path("subscription/history/", views.seller_subscription_history, name="seller-subscription-history"),
    path("subscription/invoice/<int:sub_id>/", views.seller_subscription_invoice, name="seller-subscription-invoice"),
    path("subscription/cancel/", views.cancel_subscription, name="seller-subscription-cancel"),
    path("subscription/subscribe/",views.subscribe_subscription,name="seller-subscription-subscribe"),
    path('terms-conditions/',views.terms_conditions,name="terms-conditions"),
    path('privacy-policy/',views.privacy_policy,name="privacy-policy"),
    path('disclaimer/',views.disclaimer,name="disclaimer"),
    path("send-change-password-otp/", views.send_change_password_otp, name="send_change_password_otp"),
    path(
       "send-phone-otp/",
        views.send_phone_otp,
       
        name="send_phone_otp"
    ),
    path(
        "verify-phone-otp/",
        views.verify_phone_otp,
        name="verify_phone_otp"
    ),
    path("api/cities/", views.get_cities_by_state, name="get_cities_by_state"),
    path("api/location/countries/", views.get_location_countries, name="get_location_countries"),
    path("api/location/states/", views.get_location_states, name="get_location_states"),
    path("api/location/cities/", views.get_location_cities, name="get_location_cities"),
    re_path(r"^doc-preview/(?P<path>.+)$", views.serve_document, name="serve_document"),
]