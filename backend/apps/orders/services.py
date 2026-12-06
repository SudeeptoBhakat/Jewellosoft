import base64
import uuid
from decimal import Decimal
from django.core.files.base import ContentFile
from django.db import transaction

from apps.orders.models import Order, OrderItem, OrderImage
from apps.billing.models import CreditNoteUsage
from apps.old_purchases.services import release_voucher, apply_voucher
from apps.old_purchases.models import OldPurchaseVoucher
from apps.payments.models import LedgerEntry, CashBookEntry


@transaction.atomic
def update_order(order_id, payload, shop):
    from django.core.exceptions import ObjectDoesNotExist
    order = Order.objects.select_for_update().get(id=order_id, shop=shop)

    try:
        final_inv = order.final_invoice
        if final_inv and final_inv.pk:
            raise ValueError(
                f"Order {order.order_no} is already billed as Invoice {final_inv.invoice_no}. "
                "Edit the final invoice directly to modify financial details."
            )
    except ObjectDoesNotExist:
        pass

    customer_id = payload.get("customer") or payload.get("customer_id")
    if customer_id:
        from apps.customers.models import Customer
        order.customer = Customer.objects.get(id=customer_id, shop=shop)

    old_cn_usages = CreditNoteUsage.objects.select_for_update().filter(applied_to_order=order)
    for usage in old_cn_usages:
        cn = usage.credit_note
        cn.used_amount = max(Decimal('0'), cn.used_amount - usage.amount_used)
        if cn.used_amount <= Decimal('0'):
            cn.status = 'open'
        elif cn.used_amount < cn.credit_amount:
            cn.status = 'partial'
        else:
            cn.status = 'closed'
        cn.save(update_fields=['used_amount', 'status'])
        LedgerEntry.objects.filter(shop=shop, reference_type='credit_note_usage', reference_id=str(usage.id)).delete()
        usage.delete()

    order.credit_applied = Decimal('0')
    order.save(update_fields=['credit_applied'])

    credit_apps = payload.get('credit_note_applications', [])
    if credit_apps:
        from apps.billing.services.credit_note_service import apply_credit_note_to_order
        for app in credit_apps:
            cn_id = app.get("credit_note_id") or app.get("id")
            cn_amt = Decimal(str(app.get("amount", 0)))
            if cn_id and cn_amt > 0:
                apply_credit_note_to_order(
                    credit_note_id=cn_id,
                    order_id=order.id,
                    amount_to_apply=cn_amt,
                    note=f"Applied to Order {order.order_no}"
                )

    order.refresh_from_db()

    if order.old_purchase_voucher:
        release_voucher(order.old_purchase_voucher)
        order.old_purchase_voucher = None
        order.save(update_fields=['old_purchase_voucher'])

    old_voucher_val = None
    old_voucher_rate_used_val = payload.get("old_voucher_rate_used", "saved")
    has_voucher = (
        payload.get("old_settlement_mode") in ("voucher", "both")
        or bool(payload.get("old_purchase_voucher") or payload.get("old_purchase_voucher_id") or payload.get("old_purchase_voucher_no"))
    )
    if has_voucher:
        v_id = payload.get("old_purchase_voucher") or payload.get("old_purchase_voucher_id")
        v_no = payload.get("old_purchase_voucher_no")
        if v_id:
            old_voucher_val = OldPurchaseVoucher.objects.get(id=v_id, shop=shop)
        elif v_no:
            old_voucher_val = OldPurchaseVoucher.objects.get(voucher_no__iexact=v_no.strip(), shop=shop)

    if old_voucher_val:
        if order.order_type == 'estimate':
            apply_voucher(old_voucher_val, estimate_no=order.order_no)
        else:
            apply_voucher(old_voucher_val, invoice_no=order.order_no)
        order.old_purchase_voucher = old_voucher_val
        order.old_voucher_rate_used = old_voucher_rate_used_val

    new_advance = Decimal(str(payload.get('advance') or 0))
    old_advance = order.advance or Decimal('0')
    if new_advance != old_advance:
        LedgerEntry.objects.filter(shop=shop, reference_type='order_advance', reference_id=str(order.id)).delete()
        CashBookEntry.objects.filter(shop=shop, reference_number=order.order_no, notes__startswith='Order advance at booking').delete()
        if new_advance > 0:
            payment_method = (payload.get('payment_method') or order.payment_method or 'cash').lower()
            if payment_method not in ['cash', 'upi', 'card', 'bank_transfer', 'cheque']:
                payment_method = 'cash'
            LedgerEntry.objects.create(
                shop=shop,
                customer=order.customer,
                entry_type='credit',
                amount=new_advance,
                description=f"Order advance at booking: {order.order_no}",
                reference_type='order_advance',
                reference_id=str(order.id),
            )
            CashBookEntry.objects.create(
                shop=shop,
                entry_type='in',
                amount=new_advance,
                payment_mode=payment_method,
                reference_number=order.order_no,
                notes=f"Order advance at booking — {order.order_no}",
            )
        order.advance = new_advance

    new_grand_total = Decimal(str(payload.get('grand_total') or 0))
    order_ledger = LedgerEntry.objects.filter(shop=shop, reference_type='order', reference_id=str(order.id)).first()
    if order_ledger:
        order_ledger.amount = new_grand_total
        order_ledger.save(update_fields=['amount'])
    elif order.customer:
        LedgerEntry.objects.create(
            shop=shop,
            customer=order.customer,
            entry_type='debit',
            amount=new_grand_total,
            description=f"Order created: {order.order_no}",
            reference_type='order',
            reference_id=str(order.id),
        )

    items_data = payload.get('items')
    if items_data is not None:
        order.items.all().delete()
        for it in items_data:
            OrderItem.objects.create(
                order=order,
                product_name=it.get('product_name') or it.get('name', ''),
                design_remarks=it.get('design_remarks') or it.get('specialNotes', ''),
                size=it.get('size', ''),
                metal_type=order.metal_type,
                expected_weight=Decimal(str(it.get('expected_weight') or it.get('weight') or 0)),
                metal_value=Decimal(str(it.get('metal_value') or it.get('metalValue') or 0)),
                making_charge=Decimal(str(it.get('making_charge') or it.get('makingCharges') or 0)),
                total=Decimal(str(it.get('total') or 0)),
                status=it.get('status', 'created'),
                karigar_id=it.get('karigar') or None,
                estimate_date=it.get('estimate_date') or it.get('estimateDate') or None,
                urgency_note=it.get('urgency_note') or it.get('urgencyNote', ''),
                karigar_note_status=it.get('karigar_note_status', 'active'),
                inventory_item_id=it.get('inventory_item') or None,
            )

    design_images_data = payload.get('design_images', [])
    for b64 in design_images_data:
        if isinstance(b64, str) and b64.startswith('data:image'):
            format_info, imgstr = b64.split(';base64,')
            ext = format_info.split('/')[-1]
            img_data = ContentFile(base64.b64decode(imgstr), name=f"{uuid.uuid4().hex[:10]}.{ext}")
            OrderImage.objects.create(order=order, image=img_data)

    order.metal_type = payload.get('metal_type', order.metal_type)
    order.metal_rate = Decimal(str(payload.get('metal_rate') or 0))
    order.making_rate = Decimal(str(payload.get('making_rate') or 0))
    order.priority = payload.get('priority', order.priority)
    order.worker = payload.get('worker', order.worker)
    order.design_notes = payload.get('design_notes', order.design_notes)
    order.weight_total = Decimal(str(payload.get('weight_total') or 0))
    order.making_total = Decimal(str(payload.get('making_total') or 0))
    order.subtotal = Decimal(str(payload.get('subtotal') or 0))
    order.old_weight = Decimal(str(payload.get('old_weight') or 0))
    order.old_amount = Decimal(str(payload.get('old_amount') or 0))
    order.old_value_direct = Decimal(str(payload.get('old_value_direct') or 0))
    order.old_settlement_mode = payload.get('old_settlement_mode', order.old_settlement_mode)
    order.old_metal_raw_value = Decimal(str(payload.get('old_metal_raw_value') or 0))
    order.old_deduct_percent = Decimal(str(payload.get('old_deduct_percent') or 0))
    order.old_deduct_amount = Decimal(str(payload.get('old_deduct_amount') or 0))
    order.cgst = Decimal(str(payload.get('cgst') or 0))
    order.sgst = Decimal(str(payload.get('sgst') or 0))
    order.igst = Decimal(str(payload.get('igst') or 0))
    order.hallmark = Decimal(str(payload.get('hallmark') or 0))
    order.others = Decimal(str(payload.get('others') or 0))
    order.discount = Decimal(str(payload.get('discount') or 0))
    order.round_off = Decimal(str(payload.get('round_off') or 0))
    order.grand_total = new_grand_total
    order.delivery_date = payload.get('delivery_date') or None
    order.payment_method = payload.get('payment_method', order.payment_method)
    order.save()

    order.recalculate_payment_state()
    return order
