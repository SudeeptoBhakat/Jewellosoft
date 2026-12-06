from django.db import transaction
import time
from datetime import date
from decimal import Decimal
from django.contrib.contenttypes.models import ContentType

from .inventory_service import deduct_inventory
from .payment_service import process_payments
from apps.billing.models import Invoice, BillingItem, Estimate

def generate_invoice_no(shop, max_retries=100):
    from apps.accounts.models import NumberingSequence
    from apps.billing.models import Invoice
    year = date.today().year
    seq_key = f'invoice_{year}'
    prefix = f"INV-{year}-"

    for _ in range(max_retries):
        next_num = NumberingSequence.get_next_number(shop, seq_key)
        candidate = f"INV-{year}-{next_num:03d}"
        if not Invoice.objects.filter(shop=shop, invoice_no__iexact=candidate).exists():
            return candidate

    existing_nos = Invoice.objects.filter(shop=shop, invoice_no__istartswith=prefix).values_list('invoice_no', flat=True)
    max_num = 0
    for no in existing_nos:
        try:
            parts = no.split('-')
            if len(parts) >= 3 and parts[2].isdigit():
                max_num = max(max_num, int(parts[2]))
        except Exception:
            pass

    max_num += 1
    candidate = f"INV-{year}-{max_num:03d}"
    while Invoice.objects.filter(shop=shop, invoice_no__iexact=candidate).exists():
        max_num += 1
        candidate = f"INV-{year}-{max_num:03d}"

    NumberingSequence.set_next_number(shop, seq_key, max_num + 1)
    return candidate

def generate_estimate_no(shop, max_retries=100):
    from apps.accounts.models import NumberingSequence
    from apps.billing.models import Estimate
    year = date.today().year
    seq_key = f'estimate_{year}'
    prefix = f"EST-{year}-"

    for _ in range(max_retries):
        next_num = NumberingSequence.get_next_number(shop, seq_key)
        candidate = f"EST-{year}-{next_num:03d}"
        if not Estimate.objects.filter(shop=shop, estimate_no__iexact=candidate).exists():
            return candidate

    existing_nos = Estimate.objects.filter(shop=shop, estimate_no__istartswith=prefix).values_list('estimate_no', flat=True)
    max_num = 0
    for no in existing_nos:
        try:
            parts = no.split('-')
            if len(parts) >= 3 and parts[2].isdigit():
                max_num = max(max_num, int(parts[2]))
        except Exception:
            pass

    max_num += 1
    candidate = f"EST-{year}-{max_num:03d}"
    while Estimate.objects.filter(shop=shop, estimate_no__iexact=candidate).exists():
        max_num += 1
        candidate = f"EST-{year}-{max_num:03d}"

    NumberingSequence.set_next_number(shop, seq_key, max_num + 1)
    return candidate


@transaction.atomic
def create_invoice(payload):
    items_data = payload.get("items", [])
    payment_splits = payload.get("payments", [])
    totals = payload.get("totals", {})
    
    rate_10gm = payload.get("rate_10gm") or 0
    making_rate_val = Decimal(str(payload.get("making_rate") or 0))

    shop_id = payload.get("shop_id")
    customer_id = payload.get("customer_id")
    order_id = payload.get("order_id")
    
    if not customer_id:
        from apps.customers.models import Customer
        customer_phone = payload.get("customer_mobile", "0000000000")
        customer, created = Customer.objects.get_or_create(
            shop_id=shop_id,
            phone=customer_phone,
            defaults={
                "name": payload.get("customer_name", "Walk-in Customer"),
                "address": payload.get("customer_address", ""),
                "customer_code": f"CUST-{int(time.time())}"
            }
        )
        customer_id = customer.id

    from apps.accounts.models import Shop
    shop = Shop.objects.get(id=shop_id)
    invoice_no = payload.get("invoice_no")
    if not invoice_no or Invoice.objects.filter(shop=shop, invoice_no=invoice_no).exists():
        invoice_no = generate_invoice_no(shop)

    # Resolve linked order + optional delivery block
    linked_order = None
    if order_id:
        try:
            from apps.orders.models import Order
            linked_order = Order.objects.select_for_update().get(id=order_id)

            try:
                existing_inv = linked_order.final_invoice
                raise ValueError(
                    f"A bill ({existing_inv.invoice_no}) already exists for order {linked_order.order_no}."
                )
            except Invoice.DoesNotExist:
                pass

            if shop.require_full_payment_for_delivery and linked_order.payment_status != 'paid':
                receipts = linked_order.advance_payments.filter(status='active', is_refund=False)
                refunds = linked_order.advance_payments.filter(status='active', is_refund=True)
                receipt_total = sum((r.amount for r in receipts), Decimal('0')) - sum((r.amount for r in refunds), Decimal('0'))
                order_advance = linked_order.advance or Decimal('0')
                credit_val = getattr(linked_order, 'credit_applied', Decimal('0')) or Decimal('0')
                balance = linked_order.grand_total - order_advance - receipt_total - credit_val
                if balance > Decimal('0'):
                    raise ValueError(
                        f"Invoice blocked: order {linked_order.order_no} has an outstanding balance of "
                        f"₹{balance:,.2f}. Collect full payment before finalising the invoice."
                    )
        except ValueError:
            raise
        except Exception:
            linked_order = None

    old_purchase_voucher_val = None
    old_voucher_rate_used_val = totals.get("old_voucher_rate_used", "saved")
    has_voucher_settlement = (
        totals.get("old_settlement_mode") in ("voucher", "both")
        or bool(payload.get("old_purchase_voucher_id") or totals.get("old_purchase_voucher_id") or payload.get("old_purchase_voucher_no") or totals.get("old_purchase_voucher_no"))
        or (linked_order and linked_order.old_settlement_mode in ("voucher", "both"))
    )
    if has_voucher_settlement:
        from apps.old_purchases.models import OldPurchaseVoucher
        voucher_id = (
            payload.get("old_purchase_voucher_id")
            or totals.get("old_purchase_voucher_id")
            or payload.get("old_purchase_voucher")
            or totals.get("old_purchase_voucher")
        )
        voucher_no_lookup = payload.get("old_purchase_voucher_no") or totals.get("old_purchase_voucher_no")
        if voucher_id:
            old_purchase_voucher_val = OldPurchaseVoucher.objects.get(id=voucher_id, shop_id=shop_id)
        elif voucher_no_lookup:
            old_purchase_voucher_val = OldPurchaseVoucher.objects.get(
                voucher_no__iexact=voucher_no_lookup.strip(), shop_id=shop_id
            )
        elif linked_order and linked_order.old_purchase_voucher:
            old_purchase_voucher_val = linked_order.old_purchase_voucher
            old_voucher_rate_used_val = linked_order.old_voucher_rate_used or old_voucher_rate_used_val

    invoice = Invoice.objects.create(
        shop_id=shop_id,
        customer_id=customer_id,
        order=linked_order,
        invoice_no=invoice_no,
        metal_type=payload.get("metal_type", "gold"),
        metal_rate=rate_10gm,
        making_rate=making_rate_val,
        weight_total=totals.get("total_weight", 0),
        making_total=totals.get("making_total", 0),
        subtotal=totals.get("subtotal", 0),
        old_weight=totals.get("old_weight", 0),
        old_amount=totals.get("old_amount", 0),
        old_value_direct=totals.get("old_value_direct", 0),
        old_settlement_mode=totals.get("old_settlement_mode", "none"),
        old_metal_raw_value=totals.get("old_metal_raw_value", 0),
        old_deduct_percent=totals.get("old_deduct_percent", 0),
        old_deduct_amount=totals.get("old_deduct_amount", 0),
        old_purchase_voucher=old_purchase_voucher_val,
        old_voucher_rate_used=old_voucher_rate_used_val,
        advance=totals.get("advance", 0),
        discount=totals.get("discount", 0),
        hallmark=totals.get("hallmark", 0),
        others=totals.get("others", 0),
        cgst=totals.get("cgst", 0),
        sgst=totals.get("sgst", 0),
        igst=totals.get("igst", 0),
        round_off=totals.get("round_off", 0),
        grand_total=totals.get("grand_total", 0),
        transaction_type=totals.get("transaction_type", "payable"),
        payment_method=payment_splits[0].get("mode") if payment_splits else "cash"
    )

    if old_purchase_voucher_val:
        from apps.old_purchases.services import apply_voucher
        apply_voucher(
            old_purchase_voucher_val,
            invoice_no=invoice_no,
            order_no=linked_order.order_no if linked_order else None
        )

    credit_applications = payload.get("credit_note_applications", []) or totals.get("credit_note_applications", [])
    existing_order_usages = {}
    if linked_order:
        for usage in linked_order.credit_note_usages.all():
            usage.applied_to_invoice = invoice
            usage.save(update_fields=['applied_to_invoice'])
            existing_order_usages[str(usage.credit_note_id)] = usage.amount_used
            invoice.credit_applied += usage.amount_used
        if not existing_order_usages and getattr(linked_order, 'credit_applied', 0):
            invoice.credit_applied += linked_order.credit_applied
        invoice.save(update_fields=['credit_applied'])

    if credit_applications:
        from apps.billing.services.credit_note_service import apply_credit_note
        for app in credit_applications:
            cn_id = app.get("credit_note_id") or app.get("id")
            if not cn_id or str(cn_id).startswith('order-'):
                continue
            cn_amt = Decimal(str(app.get("amount", 0)))
            already_applied = existing_order_usages.get(str(cn_id), Decimal('0'))
            additional_amt = cn_amt - already_applied
            if additional_amt > 0:
                apply_credit_note(
                    credit_note_id=cn_id,
                    invoice_id=invoice.id,
                    amount_to_apply=additional_amt,
                    note=f"Applied to Invoice {invoice.invoice_no}"
                )
        invoice.refresh_from_db()

    # 3. Write BillingItems
    invoice_ctype = ContentType.objects.get_for_model(Invoice)
    inventory_ids_to_deduct = []

    for idx, item in enumerate(items_data):
        inv_id = item.get("inventory_id")
        if inv_id:
            inventory_ids_to_deduct.append(inv_id)
            
        BillingItem.objects.create(
            content_type=invoice_ctype,
            object_id=invoice.id,
            inventory_id=inv_id,
            product_name=item.get("product_name", f"Item {idx}"),
            metal_type=payload.get("metal_type", "gold"),
            purity=item.get("purity", "22K"),
            net_weight=item.get("weight", 0),
            metal_value=item.get("metalValue", 0),
            making_charge=item.get("making", 0),
            total=item.get("total", 0)
        )

    # 4. Deduct inventory
    deduct_inventory(inventory_ids_to_deduct)

    if payment_splits:
        process_payments(invoice, payment_splits)
    else:
        net_due = (
            invoice.grand_total
            - (invoice.advance or Decimal('0'))
            - (getattr(invoice, 'credit_applied', Decimal('0')) or Decimal('0'))
        )
        if net_due <= Decimal('0.01'):
            invoice.is_paid = True
            invoice.save(update_fields=['is_paid'])

    from apps.payments.models import LedgerEntry, CashBookEntry
    total_paid_now = sum(
        Decimal(str(p.get("amount", 0)))
        for p in payment_splits
        if Decimal(str(p.get("amount", 0))) > 0
    )

    if total_paid_now > 0:
        from apps.customers.models import Customer as CustomerModel
        try:
            customer_obj = CustomerModel.objects.get(id=customer_id)
        except CustomerModel.DoesNotExist:
            customer_obj = None

        if customer_obj:
            LedgerEntry.objects.create(
                shop=shop,
                customer=customer_obj,
                entry_type='credit',
                amount=total_paid_now,
                description=f"Invoice payment received: {invoice_no}",
                reference_type='invoice',
                reference_id=str(invoice.id)
            )

        for p in payment_splits:
            split_amt = Decimal(str(p.get("amount", 0)))
            if split_amt > 0:
                CashBookEntry.objects.create(
                    shop=shop,
                    entry_type='in',
                    amount=split_amt,
                    payment_mode=p.get("mode", "cash"),
                    reference_number=invoice_no,
                    notes=f"Invoice {invoice_no} payment"
                )

    if linked_order:
        linked_order.recalculate_payment_state()

    return invoice

@transaction.atomic
def create_estimate(payload):
    """
    Creates an Estimate securely. Does NOT deduct inventory or log payments.
    """
    items_data = payload.get("items", [])
    totals = payload.get("totals", {})
    rate_10gm = payload.get("rate_10gm") or 0
    making_rate_val = Decimal(str(payload.get("making_rate") or 0))

    shop_id = payload.get("shop_id")
    customer_id = payload.get("customer_id")
    
    if not customer_id:
        from apps.customers.models import Customer
        customer_phone = payload.get("customer_mobile", "0000000000")
        customer, created = Customer.objects.get_or_create(
            shop_id=shop_id,
            phone=customer_phone,
            defaults={
                "name": payload.get("customer_name", "Walk-in Customer"),
                "address": payload.get("customer_address", ""),
                "customer_code": f"CUST-{int(time.time())}"
            }
        )
        customer_id = customer.id

    from apps.accounts.models import Shop
    shop = Shop.objects.get(id=shop_id)
    estimate_no = payload.get("estimate_no") or payload.get("invoice_no")
    if not estimate_no or Estimate.objects.filter(shop=shop, estimate_no=estimate_no).exists():
        estimate_no = generate_estimate_no(shop)

    order_id = payload.get("order_id")
    linked_order = None
    if order_id:
        try:
            from apps.orders.models import Order
            linked_order = Order.objects.get(id=order_id)
        except Exception:
            linked_order = None

    old_purchase_voucher_val = None
    old_voucher_rate_used_val = totals.get("old_voucher_rate_used", "saved")
    has_voucher_settlement = (
        totals.get("old_settlement_mode") in ("voucher", "both")
        or bool(payload.get("old_purchase_voucher_id") or totals.get("old_purchase_voucher_id") or payload.get("old_purchase_voucher_no") or totals.get("old_purchase_voucher_no"))
        or (linked_order and linked_order.old_settlement_mode in ("voucher", "both"))
    )
    if has_voucher_settlement:
        from apps.old_purchases.models import OldPurchaseVoucher
        voucher_id = (
            payload.get("old_purchase_voucher_id")
            or totals.get("old_purchase_voucher_id")
            or payload.get("old_purchase_voucher")
            or totals.get("old_purchase_voucher")
        )
        voucher_no_lookup = payload.get("old_purchase_voucher_no") or totals.get("old_purchase_voucher_no")
        if voucher_id:
            old_purchase_voucher_val = OldPurchaseVoucher.objects.get(id=voucher_id, shop_id=shop_id)
        elif voucher_no_lookup:
            old_purchase_voucher_val = OldPurchaseVoucher.objects.get(
                voucher_no__iexact=voucher_no_lookup.strip(), shop_id=shop_id
            )
        elif linked_order and linked_order.old_purchase_voucher:
            old_purchase_voucher_val = linked_order.old_purchase_voucher
            old_voucher_rate_used_val = linked_order.old_voucher_rate_used or old_voucher_rate_used_val

    estimate = Estimate.objects.create(
        shop_id=shop_id,
        customer_id=customer_id,
        order=linked_order,
        estimate_no=estimate_no,
        metal_type=payload.get("metal_type", "gold"),
        metal_rate=rate_10gm,
        making_rate=making_rate_val,
        weight_total=totals.get("total_weight", 0),
        making_total=totals.get("making_total", 0),
        subtotal=totals.get("subtotal", 0),
        old_weight=totals.get("old_weight", 0),
        old_amount=totals.get("old_amount", 0),
        old_value_direct=totals.get("old_value_direct", 0),
        old_settlement_mode=totals.get("old_settlement_mode", "none"),
        old_metal_raw_value=totals.get("old_metal_raw_value", 0),
        old_deduct_percent=totals.get("old_deduct_percent", 0),
        old_deduct_amount=totals.get("old_deduct_amount", 0),
        old_purchase_voucher=old_purchase_voucher_val,
        old_voucher_rate_used=old_voucher_rate_used_val,
        advance=totals.get("advance", 0),
        discount=totals.get("discount", 0),
        hallmark=totals.get("hallmark", 0),
        others=totals.get("others", 0),
        cgst=0,
        sgst=0,
        igst=0,
        round_off=totals.get("round_off", 0),
        grand_total=totals.get("grand_total", 0),
        transaction_type=totals.get("transaction_type", "payable"),
        payment_method="cash"
    )

    if old_purchase_voucher_val:
        from apps.old_purchases.services import apply_voucher
        apply_voucher(
            old_purchase_voucher_val,
            estimate_no=estimate_no,
            order_no=linked_order.order_no if linked_order else None
        )

    if linked_order:
        for usage in linked_order.credit_note_usages.all():
            usage.applied_to_estimate = estimate
            usage.save(update_fields=['applied_to_estimate'])

    estimate_ctype = ContentType.objects.get_for_model(Estimate)

    for idx, item in enumerate(items_data):
        inv_id = item.get("inventory_id")
        BillingItem.objects.create(
            content_type=estimate_ctype,
            object_id=estimate.id,
            inventory_id=inv_id,
            product_name=item.get("product_name", f"Item {idx}"),
            metal_type=payload.get("metal_type", "gold"),
            purity=item.get("purity", "22K"),
            net_weight=item.get("weight", 0),
            metal_value=item.get("metalValue", 0),
            making_charge=item.get("making", 0),
            total=item.get("total", 0)
        )

    return estimate

@transaction.atomic
def convert_estimate_to_invoice(estimate_id, rate_override=None):
    """
    Converts a draft Estimate into a real Invoice.
    """
    estimate = Estimate.objects.get(id=estimate_id)
    # Basic clone logic
    invoice = Invoice.objects.create(
        shop=estimate.shop,
        customer=estimate.customer,
        invoice_no=generate_invoice_no(estimate.shop),
        metal_type=estimate.metal_type,
        metal_rate=rate_override or estimate.metal_rate,
        making_rate=estimate.making_rate,
        weight_total=estimate.weight_total,
        making_total=estimate.making_total,
        subtotal=estimate.subtotal,
        grand_total=estimate.grand_total,
        payment_method=estimate.payment_method
    )
    return invoice

@transaction.atomic
def update_invoice(invoice_id, payload, shop):
    invoice = Invoice.objects.select_for_update().get(id=invoice_id, shop=shop)
    items_data = payload.get("items", [])
    payment_splits = payload.get("payments", [])
    totals = payload.get("totals", {})
    rate_10gm = payload.get("rate_10gm") or 0
    making_rate_val = Decimal(str(payload.get("making_rate") or 0))

    customer_id = payload.get("customer_id")
    if customer_id:
        from apps.customers.models import Customer
        invoice.customer = Customer.objects.get(id=customer_id, shop=shop)

    order_id = payload.get("order_id")
    if invoice.order:
        if order_id and str(order_id) != str(invoice.order.id):
            raise ValueError(
                f"Cannot change the order number directly because the entire bill depends on order {invoice.order.order_no}. "
                "Remove the linked order first if you wish to detach order dependencies."
            )
        elif not order_id:
            old_order = invoice.order
            invoice.order = None
            invoice.save(update_fields=['order'])
            old_order.recalculate_payment_state()
    elif order_id:
        from apps.orders.models import Order
        linked_order = Order.objects.select_for_update().get(id=order_id, shop=shop)
        try:
            if hasattr(linked_order, 'final_invoice') and linked_order.final_invoice and linked_order.final_invoice.id != invoice.id:
                raise ValueError(f"Order {linked_order.order_no} is already billed to {linked_order.final_invoice.invoice_no}.")
        except Exception:
            pass
        invoice.order = linked_order

    from apps.billing.models import CreditNoteUsage
    old_usages = CreditNoteUsage.objects.select_for_update().filter(applied_to_invoice=invoice)
    for usage in old_usages:
        cn = usage.credit_note
        cn.used_amount = max(Decimal('0'), cn.used_amount - usage.amount_used)
        if cn.used_amount <= Decimal('0'):
            cn.status = 'open'
        elif cn.used_amount < cn.credit_amount:
            cn.status = 'partial'
        else:
            cn.status = 'closed'
        cn.save(update_fields=['used_amount', 'status'])
        from apps.payments.models import LedgerEntry
        LedgerEntry.objects.filter(shop=shop, reference_type='credit_note_usage', reference_id=str(usage.id)).delete()
        usage.delete()

    invoice.credit_applied = Decimal('0')
    invoice.save(update_fields=['credit_applied'])

    existing_order_usages = {}
    if invoice.order:
        for usage in invoice.order.credit_note_usages.all():
            usage.applied_to_invoice = invoice
            usage.save(update_fields=['applied_to_invoice'])
            existing_order_usages[str(usage.credit_note_id)] = usage.amount_used
            invoice.credit_applied += usage.amount_used
        if not existing_order_usages and getattr(invoice.order, 'credit_applied', 0):
            invoice.credit_applied += invoice.order.credit_applied
        invoice.save(update_fields=['credit_applied'])

    credit_applications = payload.get("credit_note_applications", []) or totals.get("credit_note_applications", [])
    if credit_applications:
        from apps.billing.services.credit_note_service import apply_credit_note
        for app in credit_applications:
            cn_id = app.get("credit_note_id") or app.get("id")
            if not cn_id or str(cn_id).startswith('order-'):
                continue
            cn_amt = Decimal(str(app.get("amount", 0)))
            already_applied = existing_order_usages.get(str(cn_id), Decimal('0'))
            additional_amt = cn_amt - already_applied
            if additional_amt > 0:
                apply_credit_note(
                    credit_note_id=cn_id,
                    invoice_id=invoice.id,
                    amount_to_apply=additional_amt,
                    note=f"Applied to Invoice {invoice.invoice_no}"
                )
    invoice.refresh_from_db()

    from apps.old_purchases.services import release_voucher, apply_voucher
    from apps.old_purchases.models import OldPurchaseVoucher

    if invoice.old_purchase_voucher:
        release_voucher(invoice.old_purchase_voucher)
        invoice.old_purchase_voucher = None
        invoice.save(update_fields=['old_purchase_voucher'])

    old_purchase_voucher_val = None
    old_voucher_rate_used_val = totals.get("old_voucher_rate_used", "saved")
    has_voucher_settlement = (
        totals.get("old_settlement_mode") in ("voucher", "both")
        or bool(payload.get("old_purchase_voucher_id") or totals.get("old_purchase_voucher_id") or payload.get("old_purchase_voucher_no") or totals.get("old_purchase_voucher_no"))
        or (invoice.order and invoice.order.old_settlement_mode in ("voucher", "both"))
    )
    if has_voucher_settlement:
        voucher_id = (
            payload.get("old_purchase_voucher_id")
            or totals.get("old_purchase_voucher_id")
            or payload.get("old_purchase_voucher")
            or totals.get("old_purchase_voucher")
        )
        voucher_no_lookup = payload.get("old_purchase_voucher_no") or totals.get("old_purchase_voucher_no")
        if voucher_id:
            old_purchase_voucher_val = OldPurchaseVoucher.objects.get(id=voucher_id, shop=shop)
        elif voucher_no_lookup:
            old_purchase_voucher_val = OldPurchaseVoucher.objects.get(voucher_no__iexact=voucher_no_lookup.strip(), shop=shop)
        elif invoice.order and invoice.order.old_purchase_voucher:
            old_purchase_voucher_val = invoice.order.old_purchase_voucher
            old_voucher_rate_used_val = invoice.order.old_voucher_rate_used or old_voucher_rate_used_val

    if old_purchase_voucher_val:
        apply_voucher(
            old_purchase_voucher_val,
            invoice_no=invoice.invoice_no,
            order_no=invoice.order.order_no if invoice.order else None
        )

    from .inventory_service import return_inventory, deduct_inventory
    old_items = invoice.items.all()
    old_inv_ids = [it.inventory_id for it in old_items if it.inventory_id]
    if old_inv_ids:
        return_inventory(old_inv_ids)
    old_items.delete()

    invoice_ctype = ContentType.objects.get_for_model(Invoice)
    inventory_ids_to_deduct = []
    for idx, item in enumerate(items_data):
        inv_id = item.get("inventory_id") or item.get("inventory")
        if inv_id:
            inventory_ids_to_deduct.append(inv_id)
        BillingItem.objects.create(
            content_type=invoice_ctype,
            object_id=invoice.id,
            inventory_id=inv_id,
            product_name=item.get("product_name", f"Item {idx}"),
            metal_type=payload.get("metal_type", "gold"),
            purity=item.get("purity", "22K"),
            net_weight=item.get("weight", 0),
            metal_value=item.get("metalValue", 0),
            making_charge=item.get("making", 0),
            total=item.get("total", 0)
        )
    if inventory_ids_to_deduct:
        deduct_inventory(inventory_ids_to_deduct)

    from apps.payments.models import Payment, LedgerEntry, CashBookEntry
    Payment.objects.filter(invoice=invoice).delete()
    LedgerEntry.objects.filter(shop=shop, reference_type='invoice', reference_id=str(invoice.id)).delete()
    CashBookEntry.objects.filter(shop=shop, reference_number=invoice.invoice_no).delete()

    invoice.metal_type = payload.get("metal_type", invoice.metal_type)
    invoice.metal_rate = rate_10gm
    invoice.making_rate = making_rate_val
    invoice.weight_total = totals.get("total_weight", 0)
    invoice.making_total = totals.get("making_total", 0)
    invoice.subtotal = totals.get("subtotal", 0)
    invoice.old_weight = totals.get("old_weight", 0)
    invoice.old_amount = totals.get("old_amount", 0)
    invoice.old_value_direct = totals.get("old_value_direct", 0)
    invoice.old_settlement_mode = totals.get("old_settlement_mode", "none")
    invoice.old_metal_raw_value = totals.get("old_metal_raw_value", 0)
    invoice.old_deduct_percent = totals.get("old_deduct_percent", 0)
    invoice.old_deduct_amount = totals.get("old_deduct_amount", 0)
    invoice.old_purchase_voucher = old_purchase_voucher_val
    invoice.old_voucher_rate_used = old_voucher_rate_used_val
    invoice.advance = totals.get("advance", 0)
    invoice.discount = totals.get("discount", 0)
    invoice.hallmark = totals.get("hallmark", 0)
    invoice.others = totals.get("others", 0)
    invoice.cgst = totals.get("cgst", 0)
    invoice.sgst = totals.get("sgst", 0)
    invoice.igst = totals.get("igst", 0)
    invoice.round_off = totals.get("round_off", 0)
    invoice.grand_total = totals.get("grand_total", 0)
    invoice.transaction_type = totals.get("transaction_type", "payable")
    invoice.payment_method = payment_splits[0].get("mode") if payment_splits else invoice.payment_method
    invoice.save()

    if payment_splits:
        process_payments(invoice, payment_splits)
    else:
        net_due = (
            invoice.grand_total
            - (invoice.advance or Decimal('0'))
            - (getattr(invoice, 'credit_applied', Decimal('0')) or Decimal('0'))
        )
        invoice.is_paid = (net_due <= Decimal('0.01'))
        invoice.save(update_fields=['is_paid'])

    total_paid_now = sum(
        Decimal(str(p.get("amount", 0)))
        for p in payment_splits
        if Decimal(str(p.get("amount", 0))) > 0
    )
    if total_paid_now > 0:
        if invoice.customer:
            LedgerEntry.objects.create(
                shop=shop,
                customer=invoice.customer,
                entry_type='credit',
                amount=total_paid_now,
                description=f"Invoice payment received: {invoice.invoice_no}",
                reference_type='invoice',
                reference_id=str(invoice.id)
            )
        for p in payment_splits:
            split_amt = Decimal(str(p.get("amount", 0)))
            if split_amt > 0:
                CashBookEntry.objects.create(
                    shop=shop,
                    entry_type='in',
                    amount=split_amt,
                    payment_mode=p.get("mode", "cash"),
                    reference_number=invoice.invoice_no,
                    notes=f"Invoice {invoice.invoice_no} payment"
                )

    if invoice.order:
        invoice.order.recalculate_payment_state()

    return invoice

@transaction.atomic
def update_estimate(estimate_id, payload, shop):
    estimate = Estimate.objects.select_for_update().get(id=estimate_id, shop=shop)
    items_data = payload.get("items", [])
    totals = payload.get("totals", {})
    rate_10gm = payload.get("rate_10gm") or 0
    making_rate_val = Decimal(str(payload.get("making_rate") or 0))

    customer_id = payload.get("customer_id")
    if customer_id:
        from apps.customers.models import Customer
        estimate.customer = Customer.objects.get(id=customer_id, shop=shop)

    order_id = payload.get("order_id")
    if estimate.order:
        if order_id and str(order_id) != str(estimate.order.id):
            raise ValueError(
                f"Cannot change the order number directly because the estimate depends on order {estimate.order.order_no}. "
                "Remove the linked order first if you wish to detach order dependencies."
            )
        elif not order_id:
            old_order = estimate.order
            estimate.order = None
            estimate.save(update_fields=['order'])
            old_order.recalculate_payment_state()
    elif order_id:
        from apps.orders.models import Order
        estimate.order = Order.objects.select_for_update().get(id=order_id, shop=shop)

    from apps.billing.models import CreditNoteUsage
    old_usages = CreditNoteUsage.objects.select_for_update().filter(applied_to_estimate=estimate)
    for usage in old_usages:
        cn = usage.credit_note
        cn.used_amount = max(Decimal('0'), cn.used_amount - usage.amount_used)
        if cn.used_amount <= Decimal('0'):
            cn.status = 'open'
        elif cn.used_amount < cn.credit_amount:
            cn.status = 'partial'
        else:
            cn.status = 'closed'
        cn.save(update_fields=['used_amount', 'status'])
        from apps.payments.models import LedgerEntry
        LedgerEntry.objects.filter(shop=shop, reference_type='credit_note_usage', reference_id=str(usage.id)).delete()
        usage.delete()

    from apps.old_purchases.services import release_voucher, apply_voucher
    from apps.old_purchases.models import OldPurchaseVoucher

    if estimate.old_purchase_voucher:
        release_voucher(estimate.old_purchase_voucher)
        estimate.old_purchase_voucher = None
        estimate.save(update_fields=['old_purchase_voucher'])

    old_purchase_voucher_val = None
    old_voucher_rate_used_val = totals.get("old_voucher_rate_used", "saved")
    has_voucher_settlement = (
        totals.get("old_settlement_mode") in ("voucher", "both")
        or bool(payload.get("old_purchase_voucher_id") or totals.get("old_purchase_voucher_id") or payload.get("old_purchase_voucher_no") or totals.get("old_purchase_voucher_no"))
        or (estimate.order and estimate.order.old_settlement_mode in ("voucher", "both"))
    )
    if has_voucher_settlement:
        voucher_id = (
            payload.get("old_purchase_voucher_id")
            or totals.get("old_purchase_voucher_id")
            or payload.get("old_purchase_voucher")
            or totals.get("old_purchase_voucher")
        )
        voucher_no_lookup = payload.get("old_purchase_voucher_no") or totals.get("old_purchase_voucher_no")
        if voucher_id:
            old_purchase_voucher_val = OldPurchaseVoucher.objects.get(id=voucher_id, shop=shop)
        elif voucher_no_lookup:
            old_purchase_voucher_val = OldPurchaseVoucher.objects.get(voucher_no__iexact=voucher_no_lookup.strip(), shop=shop)
        elif estimate.order and estimate.order.old_purchase_voucher:
            old_purchase_voucher_val = estimate.order.old_purchase_voucher
            old_voucher_rate_used_val = estimate.order.old_voucher_rate_used or old_voucher_rate_used_val

    if old_purchase_voucher_val:
        apply_voucher(
            old_purchase_voucher_val,
            estimate_no=estimate.estimate_no,
            order_no=estimate.order.order_no if estimate.order else None
        )

    estimate.items.all().delete()
    estimate_ctype = ContentType.objects.get_for_model(Estimate)
    for idx, item in enumerate(items_data):
        inv_id = item.get("inventory_id") or item.get("inventory")
        BillingItem.objects.create(
            content_type=estimate_ctype,
            object_id=estimate.id,
            inventory_id=inv_id,
            product_name=item.get("product_name", f"Item {idx}"),
            metal_type=payload.get("metal_type", "gold"),
            purity=item.get("purity", "22K"),
            net_weight=item.get("weight", 0),
            metal_value=item.get("metalValue", 0),
            making_charge=item.get("making", 0),
            total=item.get("total", 0)
        )

    estimate.metal_type = payload.get("metal_type", estimate.metal_type)
    estimate.metal_rate = rate_10gm
    estimate.making_rate = making_rate_val
    estimate.weight_total = totals.get("total_weight", 0)
    estimate.making_total = totals.get("making_total", 0)
    estimate.subtotal = totals.get("subtotal", 0)
    estimate.old_weight = totals.get("old_weight", 0)
    estimate.old_amount = totals.get("old_amount", 0)
    estimate.old_value_direct = totals.get("old_value_direct", 0)
    estimate.old_settlement_mode = totals.get("old_settlement_mode", "none")
    estimate.old_metal_raw_value = totals.get("old_metal_raw_value", 0)
    estimate.old_deduct_percent = totals.get("old_deduct_percent", 0)
    estimate.old_deduct_amount = totals.get("old_deduct_amount", 0)
    estimate.old_purchase_voucher = old_purchase_voucher_val
    estimate.old_voucher_rate_used = old_voucher_rate_used_val
    estimate.advance = totals.get("advance", 0)
    estimate.discount = totals.get("discount", 0)
    estimate.hallmark = totals.get("hallmark", 0)
    estimate.others = totals.get("others", 0)
    estimate.round_off = totals.get("round_off", 0)
    estimate.grand_total = totals.get("grand_total", 0)
    estimate.transaction_type = totals.get("transaction_type", "payable")
    estimate.save()

    if estimate.order:
        estimate.order.recalculate_payment_state()

    return estimate

