import re

from django.core.exceptions import ValidationError
from django.utils.translation import gettext as _


class StrongPasswordValidator:
    def validate(self, password, user=None):
        requirements = (
            (r"[a-z]", _("Password must include a lowercase letter.")),
            (r"[A-Z]", _("Password must include an uppercase letter.")),
            (r"\d", _("Password must include a number.")),
            (r"[^A-Za-z0-9]", _("Password must include a symbol.")),
        )
        for pattern, message in requirements:
            if not re.search(pattern, password):
                raise ValidationError(message, code="password_not_strong")

    def get_help_text(self):
        return _(
            "Your password must include uppercase and lowercase letters, a number, and a symbol."
        )
