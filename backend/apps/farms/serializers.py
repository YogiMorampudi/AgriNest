from django.contrib.auth import get_user_model
from django.db.models import Q
from rest_framework import serializers

from apps.accounts.models import AccountProfile
from apps.core.uploads import validate_activity_attachment, validate_image_upload
from apps.crops.models import Crop
from .models import Farm, FarmActivity, FarmMembership

User = get_user_model()


class FarmSerializer(serializers.ModelSerializer):
    owner_id = serializers.IntegerField(read_only=True)
    can_manage = serializers.BooleanField(read_only=True)
    has_cover_image = serializers.SerializerMethodField()
    crop_count = serializers.IntegerField(read_only=True, default=0)
    member_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Farm
        fields = (
            "id",
            "owner_id",
            "can_manage",
            "name",
            "location",
            "land_area_acres",
            "soil_type",
            "water_source",
            "irrigation_type",
            "cover_image",
            "has_cover_image",
            "crop_count",
            "member_count",
            "created_at",
            "updated_at",
        )
        read_only_fields = (
            "id",
            "owner_id",
            "can_manage",
            "has_cover_image",
            "crop_count",
            "member_count",
            "created_at",
            "updated_at",
        )
        extra_kwargs = {
            "cover_image": {"write_only": True, "required": False, "allow_null": True},
        }

    def get_has_cover_image(self, obj):
        return bool(obj.cover_image)

    def validate_cover_image(self, value):
        if value is not None:
            validate_image_upload(value)
        return value


class FarmActivitySerializer(serializers.ModelSerializer):
    farm = serializers.PrimaryKeyRelatedField(queryset=Farm.objects.none())
    farm_name = serializers.CharField(source="farm.name", read_only=True)
    crop = serializers.PrimaryKeyRelatedField(
        queryset=Crop.objects.none(),
        required=False,
        allow_null=True,
    )
    crop_name = serializers.CharField(source="crop.name", read_only=True, default="")
    activity_type_label = serializers.CharField(source="get_activity_type_display", read_only=True)
    created_by_name = serializers.SerializerMethodField()
    has_attachment = serializers.SerializerMethodField()
    can_edit = serializers.BooleanField(read_only=True, default=False)
    can_delete = serializers.BooleanField(read_only=True, default=False)

    class Meta:
        model = FarmActivity
        fields = (
            "id",
            "farm",
            "farm_name",
            "crop",
            "crop_name",
            "activity_type",
            "activity_type_label",
            "title",
            "description",
            "performed_on",
            "quantity",
            "unit",
            "cost",
            "attachment",
            "has_attachment",
            "created_by_name",
            "can_edit",
            "can_delete",
            "created_at",
            "updated_at",
        )
        read_only_fields = (
            "id",
            "farm_name",
            "crop_name",
            "activity_type_label",
            "has_attachment",
            "created_by_name",
            "can_edit",
            "can_delete",
            "created_at",
            "updated_at",
        )
        extra_kwargs = {
            "attachment": {"write_only": True, "required": False, "allow_null": True},
        }

    def get_created_by_name(self, obj):
        if not obj.created_by:
            return "System"
        profile = getattr(obj.created_by, "account_profile", None)
        if profile and profile.full_name:
            return profile.full_name
        full = " ".join(p for p in (obj.created_by.first_name, obj.created_by.last_name) if p)
        return full or obj.created_by.username

    def get_has_attachment(self, obj):
        return bool(obj.attachment)

    def validate_attachment(self, value):
        if value is not None:
            validate_activity_attachment(value)
        return value

    def validate(self, attrs):
        farm = attrs.get("farm", getattr(self.instance, "farm", None))
        crop = attrs.get("crop", getattr(self.instance, "crop", None))
        if crop is not None and farm is not None and crop.farm_id != farm.pk:
            raise serializers.ValidationError({"crop": "Selected crop does not belong to this farm."})
        return attrs


class FarmMembershipSerializer(serializers.ModelSerializer):
    user_email = serializers.EmailField(source="user.email", read_only=True)
    full_name = serializers.SerializerMethodField()
    is_owner = serializers.SerializerMethodField()

    class Meta:
        model = FarmMembership
        fields = ("id", "farm", "user_email", "full_name", "role", "is_owner", "created_at")
        read_only_fields = ("id", "farm", "user_email", "full_name", "is_owner", "created_at")

    def get_full_name(self, obj):
        profile = getattr(obj.user, "account_profile", None)
        if profile and profile.full_name:
            return profile.full_name
        name = " ".join(part for part in (obj.user.first_name, obj.user.last_name) if part)
        return name or obj.user.username

    def get_is_owner(self, obj):
        return obj.farm.owner_id == obj.user_id


class FarmMembershipCreateSerializer(serializers.Serializer):
    email = serializers.EmailField(max_length=254)
    role = serializers.ChoiceField(choices=FarmMembership.Role.choices)

    def validate_email(self, value):
        normalized = value.strip().lower()
        user = User.objects.filter(
            Q(email__iexact=normalized) | Q(username__iexact=normalized),
            is_active=True,
        ).first()
        if user is None:
            raise serializers.ValidationError("No active AgriNest account found with that email.")
        profile = AccountProfile.objects.filter(user=user).first()
        if profile and not profile.email_verified:
            raise serializers.ValidationError("This user must verify their email before joining a farm.")
        self.context["target_user"] = user
        return normalized


class FarmMembershipUpdateSerializer(serializers.Serializer):
    role = serializers.ChoiceField(choices=FarmMembership.Role.choices)
