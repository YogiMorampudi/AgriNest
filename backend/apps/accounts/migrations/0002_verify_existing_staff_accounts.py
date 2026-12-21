from django.conf import settings
from django.db import migrations


def verify_staff_accounts(apps, schema_editor):
    AccountProfile = apps.get_model("accounts", "AccountProfile")
    app_label, model_name = settings.AUTH_USER_MODEL.split(".")
    User = apps.get_model(app_label, model_name)
    database = schema_editor.connection.alias
    staff_user_ids = User.objects.using(database).filter(is_staff=True).values("pk")
    AccountProfile.objects.using(database).filter(
        user_id__in=staff_user_ids,
        email_verified=False,
    ).update(email_verified=True)


class Migration(migrations.Migration):
    dependencies = [
        ("accounts", "0001_initial"),
    ]

    operations = [
        migrations.RunPython(verify_staff_accounts, migrations.RunPython.noop),
    ]
