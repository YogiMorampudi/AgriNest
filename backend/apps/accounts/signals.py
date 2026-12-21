from django.contrib.auth import get_user_model
from django.db.models.signals import post_save
from django.dispatch import receiver

from .models import AccountProfile

User = get_user_model()


@receiver(post_save, sender=User)
def create_account_profile(sender, instance, created, **kwargs):
    if not created:
        return
    if instance.is_superuser:
        role = AccountProfile.Role.SUPER_ADMIN
    elif instance.is_staff:
        role = AccountProfile.Role.FARM_ADMIN
    else:
        role = AccountProfile.Role.FARMER
    AccountProfile.objects.get_or_create(
        user=instance,
        defaults={
            "full_name": " ".join(
                name for name in (instance.first_name, instance.last_name) if name
            ) or instance.username,
            "mobile_number": "",
            "country": "",
            "state": "",
            "role": role,
            "email_verified": instance.is_staff,
        },
    )
