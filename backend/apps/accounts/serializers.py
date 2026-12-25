import re

from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.db.models import Q
from rest_framework import serializers

from .models import AccountProfile

User = get_user_model()


class RegistrationSerializer(serializers.Serializer):
    full_name = serializers.CharField(max_length=150, trim_whitespace=True)
    email = serializers.EmailField(max_length=254)
    mobile_number = serializers.CharField(max_length=16)
    password = serializers.CharField(write_only=True, trim_whitespace=False, max_length=128)
    password_confirmation = serializers.CharField(write_only=True, trim_whitespace=False, max_length=128)
    country = serializers.CharField(max_length=100, trim_whitespace=True)
    state = serializers.CharField(max_length=100, trim_whitespace=True)
    account_type = serializers.ChoiceField(choices=AccountProfile.AccountType.choices)
    terms_accepted = serializers.BooleanField(write_only=True)

    def validate_email(self, value):
        value = value.strip().lower()
        if User.objects.filter(Q(username__iexact=value) | Q(email__iexact=value)).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return value

    def validate_mobile_number(self, value):
        normalized = value.replace(" ", "").replace("-", "").replace("(", "").replace(")", "")
        if not re.fullmatch(r"\+?[1-9]\d{7,14}", normalized):
            raise serializers.ValidationError("Enter a valid phone number, including its country code.")
        return normalized

    def validate(self, attrs):
        if attrs["password"] != attrs["password_confirmation"]:
            raise serializers.ValidationError({"password_confirmation": "Passwords do not match."})
        if not attrs["terms_accepted"]:
            raise serializers.ValidationError({"terms_accepted": "You must accept the terms to register."})
        first_name, _, last_name = attrs["full_name"].partition(" ")
        validate_password(
            attrs["password"],
            user=User(username=attrs["email"], email=attrs["email"], first_name=first_name, last_name=last_name),
        )
        return attrs


class LoginSerializer(serializers.Serializer):
    email = serializers.EmailField(max_length=254)
    password = serializers.CharField(write_only=True, trim_whitespace=False, max_length=128)
    remember_me = serializers.BooleanField(default=False)
    client_type = serializers.ChoiceField(choices=("web", "mobile"), default="web")

    def validate_email(self, value):
        return value.strip().lower()


class ClientTypeSerializer(serializers.Serializer):
    client_type = serializers.ChoiceField(choices=("web", "mobile"), default="web")
    refresh = serializers.CharField(required=False, write_only=True, allow_blank=False)


class VerifyEmailSerializer(serializers.Serializer):
    token = serializers.CharField(max_length=2048, trim_whitespace=True)


class ForgotPasswordSerializer(serializers.Serializer):
    email = serializers.EmailField(max_length=254)

    def validate_email(self, value):
        return value.strip().lower()


class ResetPasswordSerializer(serializers.Serializer):
    uid = serializers.CharField(max_length=128)
    token = serializers.CharField(max_length=256)
    password = serializers.CharField(write_only=True, trim_whitespace=False, max_length=128)
    password_confirmation = serializers.CharField(write_only=True, trim_whitespace=False, max_length=128)

    def validate(self, attrs):
        if attrs["password"] != attrs["password_confirmation"]:
            raise serializers.ValidationError({"password_confirmation": "Passwords do not match."})
        return attrs


class DeleteAccountSerializer(serializers.Serializer):
    password = serializers.CharField(
        write_only=True,
        trim_whitespace=False,
        max_length=128,
        required=False,
        allow_blank=True,
        default="",
    )
    confirmation = serializers.CharField(max_length=16, trim_whitespace=True)

    def validate_confirmation(self, value):
        if value.strip().upper() != "DELETE":
            raise serializers.ValidationError("Type DELETE to confirm permanent account deletion.")
        return "DELETE"


class RequestAccountDeletionSerializer(serializers.Serializer):
    email = serializers.EmailField(max_length=254)
    reason = serializers.CharField(max_length=300, required=False, allow_blank=True, default="")

    def validate_email(self, value):
        return value.strip().lower()


class ConfirmAccountDeletionSerializer(serializers.Serializer):
    token = serializers.CharField(max_length=2048, trim_whitespace=True)
    confirmation = serializers.CharField(max_length=16, trim_whitespace=True)

    def validate_confirmation(self, value):
        if value.strip().upper() != "DELETE":
            raise serializers.ValidationError("Type DELETE to confirm permanent account deletion.")
        return "DELETE"


class AccountProfileSerializer(serializers.ModelSerializer):
    email = serializers.EmailField(source="user.email", read_only=True)
    role = serializers.CharField(read_only=True)
    account_type = serializers.CharField(read_only=True)
    email_verified = serializers.BooleanField(read_only=True)

    class Meta:
        model = AccountProfile
        fields = (
            "email",
            "full_name",
            "mobile_number",
            "country",
            "state",
            "upi_id",
            "account_type",
            "role",
            "email_verified",
        )
        read_only_fields = ("email", "account_type", "role", "email_verified")

    def validate_mobile_number(self, value):
        normalized = value.replace(" ", "").replace("-", "").replace("(", "").replace(")", "")
        if not re.fullmatch(r"\+?[1-9]\d{7,14}", normalized):
            raise serializers.ValidationError("Enter a valid phone number, including its country code.")
        return normalized

    def validate_upi_id(self, value):
        from apps.marketplace.payments import validate_real_upi_id

        cleaned = (value or "").strip()
        if not cleaned:
            return ""
        ok, normalized, reason = validate_real_upi_id(cleaned)
        if not ok:
            raise serializers.ValidationError(reason)
        return normalized
