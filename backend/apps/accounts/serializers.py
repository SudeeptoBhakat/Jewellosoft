from rest_framework import serializers
from .models import Shop, Karigar
<<<<<<< HEAD
from .validators import (
    validate_mobile_number,
    validate_owner_name,
    validate_registration_email,
    validate_shop_name,
)

=======
>>>>>>> 440271d24b871773b4b442a48eb0e12893cebbbb

class ShopSerializer(serializers.ModelSerializer):
    class Meta:
        model = Shop
        fields = [
            'id', 'name', 'owner_name', 'phone', 'email', 'gst_number', 'address',
            'language', 'theme', 'pdf_template', 'watermark_logo', 'pan_number',
            'date_format', 'default_gst_rate', 'default_igst_rate',
            'decimal_precision', 'hallmark_value', 'supabase_email',
            'require_full_payment_for_delivery', 'credit_note_validity_days'
        ]
        read_only_fields = ['id', 'supabase_email', 'watermark_logo']

<<<<<<< HEAD
    def _validate_with(self, fn, value):
        try:
            return fn(value)
        except ValueError as exc:
            raise serializers.ValidationError(str(exc))

    def validate_name(self, value):
        return self._validate_with(validate_shop_name, value)

    def validate_owner_name(self, value):
        if value and value.strip():
            return self._validate_with(validate_owner_name, value)
        return ''

    def validate_phone(self, value):
        if value and value.strip():
            return self._validate_with(validate_mobile_number, value)
        return ''

    def validate_email(self, value):
        if value and value.strip():
            return self._validate_with(validate_registration_email, value)
        return None

=======
>>>>>>> 440271d24b871773b4b442a48eb0e12893cebbbb

class KarigarSerializer(serializers.ModelSerializer):
    class Meta:
        model = Karigar
        fields = ['id', 'name', 'phone', 'specialty', 'is_active', 'created_at', 'updated_at']
        read_only_fields = ['id', 'created_at', 'updated_at']
