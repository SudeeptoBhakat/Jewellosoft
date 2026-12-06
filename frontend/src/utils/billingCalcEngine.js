/**
 * ═══════════════════════════════════════════════════════════════
 *  JewelloSoft — Shared Billing Calculation Engine
 *  
 *  Single source of truth for all bill & order calculations.
 *  Supports Gold and Silver identically.
 *
 *  Three scenarios:
 *   1. Normal (no old metal)
 *   2. Old Weight < New Weight → Customer pays balance
 *   3. Old Weight > New Weight → Shop returns balance
 *
 *  GST Rule: Always calculated on FULL new product value + hallmark
 *            (never on the net/difference amount)
 * ═══════════════════════════════════════════════════════════════
 */

// ── Safe number parser (prevents NaN propagation) ──
const safe = (v) => {
  if (v === '' || v === null || v === undefined) return 0;
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

// ── Round to 2 decimal places ──
const r2 = (v) => Math.round(safe(v) * 100) / 100;

/**
 * Main calculation function.
 *
 * @param {Object}  p
 * @param {Array}   p.items            - [{weight, makingCharges}]
 * @param {number}  p.metalRate        - Rate per gram (₹/g)
 * @param {string}  p.oldSettlementMode - 'none' | 'weight' | 'value'
 * @param {number}  p.oldWeight        - Old metal weight (g), used when mode='weight'
 * @param {number}  p.oldDeductPct     - Deduction %, used when mode='weight' AND old>new
 * @param {number}  p.oldValueDirect   - Direct old value (₹), used when mode='value'
 * @param {string}  p.oldVoucherRateMode - 'saved' | 'current', used when mode='voucher'
 * @param {number}  p.hallmarkCount    - Number of hallmark items
 * @param {number}  p.hallmarkValue    - Cost per hallmark (₹)
 * @param {boolean} p.isInvoice        - Whether GST applies (3% = 1.5 CGST + 1.5 SGST)
 * @param {number}  p.otherCharges     - Other charges (₹)
 * @param {number}  p.advance          - Advance payment (₹)
 * @param {number}  p.discount         - Discount (₹)
 * @param {number}  p.cashAmt          - Cash paid (for billing balance calc, optional)
 * @param {number}  p.onlineAmt        - Online paid (for billing balance calc, optional)
 * @returns {Object} Full calculation breakdown
 */
export function calculateBill(p) {
  // ── 1. Parse all inputs safely ──
  const metalRate      = safe(p.metalRate);
  const hallmarkCount  = Math.floor(safe(p.hallmarkCount));
  const hallmarkValue  = safe(p.hallmarkValue);
  const otherCharges   = safe(p.otherCharges);
  const advance        = safe(p.advance);
  const discount       = safe(p.discount);
  const creditApplied  = safe(p.creditApplied || p.creditNoteAmount || 0);
  const cashP          = safe(p.cashAmt);
  const onlineP        = safe(p.onlineAmt);
  const isInvoice      = !!p.isInvoice;
  const isIgst         = !!p.isIgst;
  const gstRate        = safe(p.gstRate) || 3.0;
  const igstRate       = safe(p.igstRate) || 3.0;

  const oldMode        = p.oldSettlementMode || 'none';
  const oldWt          = safe(p.oldWeight);
  const oldDeductPct   = safe(p.oldDeductPct);
  const oldValueDirect = safe(p.oldValueDirect);
  const oldVoucherRateMode = p.oldVoucherRateMode || 'saved';

  // ── 2. Aggregate item-level values ──
  const items = Array.isArray(p.items) ? p.items : [];
  const totalWeight = r2(items.reduce((s, i) => s + safe(i.weight), 0));
  const totalMaking = r2(items.reduce((s, i) => s + safe(i.makingCharges), 0));
  const totalMetalValue = r2(totalWeight * metalRate);

  // Full new product value = metal + making on FULL new weight
  const newProductValue = r2(totalMetalValue + totalMaking);

  // ── 3. Hallmark ──
  const hallmarkAmt = r2(hallmarkCount * hallmarkValue);

  // ── 4. GST Base — ALWAYS on full new product + hallmark ──
  const gstBase  = r2(newProductValue + hallmarkAmt);
  let cgst = 0;
  let sgst = 0;
  let igst = 0;

  if (isInvoice) {
    if (isIgst) {
      igst = r2(gstBase * (igstRate / 100));
    } else {
      cgst = r2(gstBase * ((gstRate / 2) / 100));
      sgst = r2(gstBase * ((gstRate / 2) / 100));
    }
  }

  const totalGst = r2(cgst + sgst + igst);

  const oldVoucherAmount = safe(p.oldVoucherAmount);

  let effectiveOldValue = 0;
  let oldMV = 0;
  let oldDeductAmt = 0;
  let hasOld = false;
  let effectiveOldVoucherValue = 0;

  if (oldMode === 'value' && oldValueDirect > 0) {
    effectiveOldValue = oldValueDirect;
    oldMV = oldValueDirect;
    oldDeductAmt = 0;
    hasOld = true;
  } else if (oldMode === 'voucher') {
    hasOld = true;
    if (oldVoucherRateMode === 'current' && oldWt > 0) {
      oldMV = r2(oldWt * metalRate);
      if (oldWt <= totalWeight) {
        effectiveOldValue = oldMV;
        oldDeductAmt = 0;
      } else {
        const excessWt = r2(oldWt - totalWeight);
        const excessValue = r2(excessWt * metalRate);
        oldDeductAmt = r2(excessValue * (oldDeductPct / 100));
        effectiveOldValue = r2(excessValue - oldDeductAmt);
      }
    } else {
      const val = oldVoucherAmount > 0 ? oldVoucherAmount : oldValueDirect;
      effectiveOldValue = val;
      oldMV = val;
      oldDeductAmt = 0;
    }
    effectiveOldVoucherValue = effectiveOldValue;
  } else if (oldMode === 'weight' && oldWt > 0) {
    oldMV = r2(oldWt * metalRate);
    hasOld = true;
    if (oldWt <= totalWeight) {
      effectiveOldValue = oldMV;
      oldDeductAmt = 0;
    } else {
      const excessWt = r2(oldWt - totalWeight);
      const excessValue = r2(excessWt * metalRate);
      oldDeductAmt = r2(excessValue * (oldDeductPct / 100));
      effectiveOldValue = r2(excessValue - oldDeductAmt);
    }
  } else if (oldMode === 'both') {
    hasOld = true;
    if (oldVoucherAmount > 0 || (p.oldVoucherNo && String(p.oldVoucherNo).trim())) {
      let vVal = oldVoucherAmount;
      if (oldVoucherRateMode === 'current' && oldWt > 0) {
        oldMV = r2(oldWt * metalRate);
        if (oldWt <= totalWeight) {
          vVal = oldMV;
        } else {
          const excessWt = r2(oldWt - totalWeight);
          const excessValue = r2(excessWt * metalRate);
          oldDeductAmt = r2(excessValue * (oldDeductPct / 100));
          vVal = r2(excessValue - oldDeductAmt);
        }
      } else {
        oldMV = vVal;
      }
      effectiveOldVoucherValue = vVal;
      effectiveOldValue = r2(vVal + oldValueDirect);
    } else if (oldWt > 0) {
      oldMV = r2(oldWt * metalRate);
      let wtVal = 0;
      if (oldWt <= totalWeight) {
        wtVal = oldMV;
      } else {
        const excessWt = r2(oldWt - totalWeight);
        const excessValue = r2(excessWt * metalRate);
        oldDeductAmt = r2(excessValue * (oldDeductPct / 100));
        wtVal = r2(excessValue - oldDeductAmt);
      }
      effectiveOldValue = r2(wtVal + oldValueDirect);
    } else {
      effectiveOldValue = oldValueDirect;
      oldMV = oldValueDirect;
    }
  }

  let subtotal, netTotal, grandTotal, preRound;
  let transactionType = 'payable';

  const isValueLike = oldMode === 'value' || (oldMode === 'voucher' && oldVoucherRateMode === 'saved') || (oldMode === 'both' && (oldVoucherAmount > 0 || oldWt <= totalWeight));
  const isWeightLike = oldMode === 'weight' || (oldMode === 'voucher' && oldVoucherRateMode === 'current') || (oldMode === 'both' && oldVoucherAmount === 0 && oldWt > 0);

  if (!hasOld) {
    // ═══ SCENARIO 1: Normal (no old metal) ═══
    // Subtotal = newProductValue
    subtotal = newProductValue;
    netTotal = r2(subtotal + hallmarkAmt + totalGst);
    preRound = r2(netTotal + otherCharges - advance - discount);
    transactionType = 'payable';

  } else if (isValueLike) {
    // ═══ DIRECT VALUE MODE / VOUCHER SAVED RATE ═══
    // Treat identically to old < new logic: subtract old value from product
    subtotal = r2(newProductValue - effectiveOldValue);
    netTotal = r2(subtotal + hallmarkAmt + totalGst);
    preRound = r2(netTotal + otherCharges - advance - discount);
    // If result is negative, customer gets money back
    transactionType = preRound >= 0 ? 'payable' : 'return';

  } else if (oldWt <= totalWeight) {
    // ═══ SCENARIO 2: Old < New (customer pays) ═══
    // Subtotal = newProductValue − oldValue
    subtotal = r2(newProductValue - effectiveOldValue);
    netTotal = r2(subtotal + hallmarkAmt + totalGst);
    preRound = r2(netTotal + otherCharges - advance - discount);
    transactionType = preRound >= 0 ? 'payable' : 'return';

  } else {
    // ═══ SCENARIO 3: Old > New (shop returns to customer) ═══
    // Smart Return Logic:
    //   1. effectiveOldValue = excess weight value after deduction (shop owes this)
    //   2. Subtract ALL charges: making, hallmark, GST, other charges; Exception ADD: discount
    //   3. Add advance (customer already paid → shop owes this back too)
    //   4. If balance > 0 → return to customer; ≤ 0 → customer pays difference
    subtotal = r2(effectiveOldValue - totalMaking);
    netTotal = r2(subtotal - hallmarkAmt - totalGst);
    preRound = r2(netTotal - otherCharges + advance + discount);
    transactionType = preRound > 0 ? 'return' : 'payable';
  }

  // ── 6b. Build return waterfall breakdown (Scenario 3 display) ──
  let returnBreakdown = null;
  if (hasOld && isWeightLike && oldWt > totalWeight) {
    const excessWt = r2(oldWt - totalWeight);
    const excessValue = r2(excessWt * metalRate);

    const chargeList = [];
    if (totalMaking > 0) chargeList.push({ label: 'Making Charges', amount: totalMaking, detail: totalWeight + 'g new product' });
    if (otherCharges > 0) chargeList.push({ label: 'Other Charges', amount: otherCharges });
    if (hallmarkAmt > 0) chargeList.push({ label: 'Hallmark Charges', amount: hallmarkAmt, detail: hallmarkCount + ' × ₹' + hallmarkValue });
    if (cgst > 0) chargeList.push({ label: 'CGST (1.5%)', amount: cgst });
    if (sgst > 0) chargeList.push({ label: 'SGST (1.5%)', amount: sgst });

    let bal = effectiveOldValue;
    const steps = [];
    let flipIdx = -1;

    for (let i = 0; i < chargeList.length; i++) {
      const ch = chargeList[i];
      const prev = bal;
      bal = r2(bal - ch.amount);
      const didFlip = prev > 0 && bal <= 0 && flipIdx === -1;
      if (didFlip) flipIdx = steps.length;
      steps.push({
        label: ch.label, amount: ch.amount, detail: ch.detail || null,
        absorbed: didFlip ? r2(prev) : (prev > 0 ? ch.amount : 0),
        balance: bal, isFlip: didFlip, isSubtract: true,
      });
    }

    if (advance > 0) {
      bal = r2(bal + advance);
      steps.push({
        label: 'Advance Paid (Customer Credit)', amount: advance,
        absorbed: advance, balance: bal, detail: null,
        isFlip: false, isSubtract: false,
      });
    }

    if (discount > 0) {
      bal = r2(bal + discount);
      steps.push({
        label: 'Discount by Shop', amount: discount,
        absorbed: discount, balance: bal, detail: 'Added to return — shop concession',
        isFlip: false, isSubtract: false,
      });
    }

    returnBreakdown = {
      excessWeight: excessWt, excessMetalValue: excessValue,
      deductionPct: oldDeductPct, deductionAmt: oldDeductAmt,
      afterDeduction: effectiveOldValue, steps, flipIndex: flipIdx,
    };
  }

  // ── 7. Rounding ──
  const roundOff = Math.round(preRound);
  const roundOffVal = r2(roundOff - preRound);
  const finalAmt = roundOff;

  const netPayable = Math.max(0, r2(Math.abs(finalAmt) - creditApplied));
  const totalPaid = r2(cashP + onlineP);
  const balance   = r2(netPayable - totalPaid);

  return {
    totalWeight,
    totalMaking,
    totalMetalValue,
    newProductValue,

    hasOld,
    oldMode,
    oldWt: (oldMode === 'weight' || (oldMode === 'both' && !oldVoucherAmount)) ? oldWt : 0,
    oldMV,
    oldDeductAmt,
    oldDeductPct: (oldMode === 'weight' || (oldMode === 'both' && !oldVoucherAmount)) ? oldDeductPct : 0,
    effectiveOldValue,
    effectiveOldVoucherValue,
    oldValueDirect: (oldMode === 'value' || oldMode === 'both') ? oldValueDirect : 0,
    oldVoucherAmount: (oldMode === 'voucher' || oldMode === 'both') ? oldVoucherAmount : 0,

    hallmarkAmt,
    gstBase,
    cgst,
    sgst,
    igst,
    isIgst,

    subtotal,
    netTotal,
    otherChargesVal: otherCharges,
    advanceVal:      advance,
    discountVal:     discount,
    preRound,
    roundOffVal,
    finalAmt,
    creditApplied,
    netPayable,

    transactionType,

    returnBreakdown,

    totalPaid,
    balance,

    amountInWords: amountWords(finalAmt),
  };
}


/* ═══ Indian Number-to-Words ═══ */
function numToWords(n) {
  if (n === 0) return 'Zero';
  const o = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
    'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const t = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  function c(num) {
    if (num === 0) return '';
    if (num < 20) return o[num] + ' ';
    if (num < 100) return t[Math.floor(num / 10)] + (num % 10 ? ' ' + o[num % 10] : '') + ' ';
    if (num < 1000) return o[Math.floor(num / 100)] + ' Hundred ' + c(num % 100);
    if (num < 100000) return c(Math.floor(num / 1000)).trim() + ' Thousand ' + c(num % 1000);
    if (num < 10000000) return c(Math.floor(num / 100000)).trim() + ' Lakh ' + c(num % 100000);
    return c(Math.floor(num / 10000000)).trim() + ' Crore ' + c(num % 10000000);
  }
  return c(Math.abs(Math.floor(n))).replace(/\s+/g, ' ').trim();
}

export function amountWords(amt) {
  const absAmt = Math.abs(amt);
  const r = Math.floor(absAmt);
  const p = Math.round((absAmt - r) * 100);
  let s = numToWords(r) + ' Rupees';
  if (p > 0) s += ' and ' + numToWords(p) + ' Paise';
  return s + ' Only';
}

/* ═══ Safe currency formatter ═══ */
export const fmtCurrency = (v) => {
  const n = Number(v);
  if (!Number.isFinite(n) || n === 0) return '₹0.00';
  return '₹' + Math.abs(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

export const fmtInt = (v) => {
  const n = Number(v);
  if (!Number.isFinite(n) || n === 0) return '₹0';
  return '₹' + Math.abs(n).toLocaleString('en-IN');
};
