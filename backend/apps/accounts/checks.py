from django.core.checks import Warning, register

from .emailing import get_email_configuration_issues


@register()
def check_email_provider_config(app_configs, **kwargs):
    warnings = []
    for code, message in get_email_configuration_issues():
        warnings.append(Warning(message, id=code))
    return warnings
