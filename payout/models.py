from django.db import models


class HospitalPayoutMethod(models.Model):
    class AccountType(models.TextChoices):
        SAVINGS = "Savings", "Savings"
        CURRENT = "Current", "Current"
        NRI = "NRI", "NRI"

    hospital_id = models.PositiveBigIntegerField(db_index=True)
    bank_name = models.CharField(max_length=120)
    account_holder_name = models.CharField(max_length=180)
    account_last4 = models.CharField(max_length=4)
    ifsc_code = models.CharField(max_length=11)
    account_type = models.CharField(max_length=10, choices=AccountType.choices)
    status = models.CharField(max_length=24, default="Pending verification")
    is_default = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "hospital_payout_methods"
        ordering = ["-is_default", "created_at"]

    def __str__(self):
        return f"{self.bank_name} ending {self.account_last4}"




class LabPayoutMethod(models.Model):
    class AccountType(models.TextChoices):
        SAVINGS = "Savings", "Savings"
        CURRENT = "Current", "Current"
        NRI = "NRI", "NRI"

    lab_id = models.PositiveBigIntegerField(db_index=True)

    bank_name = models.CharField(max_length=120)
    account_holder_name = models.CharField(max_length=180)
    account_last4 = models.CharField(max_length=4)
    ifsc_code = models.CharField(max_length=11)

    account_type = models.CharField(
        max_length=10,
        choices=AccountType.choices
    )

    status = models.CharField(
        max_length=24,
        default="Pending verification"
    )

    is_default = models.BooleanField(default=False)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "lab_payout_methods"
        ordering = ["-is_default", "created_at"]

    def __str__(self):
        return f"{self.bank_name} ending {self.account_last4}"





# class LabPayoutMethod(models.Model):

#     class AccountType(models.TextChoices):
#         SAVINGS = "Savings", "Savings"
#         CURRENT = "Current", "Current"
#         NRI = "NRI", "NRI"

#     id = models.BigAutoField(primary_key=True)
#     lab_id = models.PositiveBigIntegerField(db_index=True)
#     bank_name = models.CharField(max_length=120)
#     account_holder_name = models.CharField(max_length=180)
#     account_last4 = models.CharField(max_length=4)
#     ifsc_code = models.CharField(max_length=11)
#     account_type = models.CharField(
#         max_length=10,
#         choices=AccountType.choices
#     )
#     status = models.CharField(
#         max_length=24,
#         default="Pending verification"
#     )
#     is_default = models.BooleanField(default=False)
#     created_at = models.DateTimeField()
#     updated_at = models.DateTimeField()

#     class Meta:
#         db_table = "lab_payout_methods"
#         managed = False
#         ordering = ["-is_default", "created_at"]

#     def __str__(self):
#         return f"{self.bank_name} ending {self.account_last4}"


class DoctorPayoutMethod(models.Model):
    class AccountType(models.TextChoices):
        SAVINGS = "Savings", "Savings"
        CURRENT = "Current", "Current"
        NRI = "NRI", "NRI"

    doctor_id = models.PositiveBigIntegerField(db_index=True)
    bank_name = models.CharField(max_length=120)
    account_holder_name = models.CharField(max_length=180)
    account_last4 = models.CharField(max_length=4)
    ifsc_code = models.CharField(max_length=11)
    account_type = models.CharField(max_length=10, choices=AccountType.choices)
    status = models.CharField(max_length=24, default="Pending verification")
    is_default = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "doctor_payout_methods"
        ordering = ["-is_default", "created_at"]

    def __str__(self):
        return f"{self.bank_name} ending {self.account_last4}"
