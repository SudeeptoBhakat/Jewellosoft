import React from "react";
import "../../../assets/styles/pdf-standard-v2.css";
import FallbackWatermarkSVG from "../../../assets/icons/b503ee48-1ece-4256-8ef5-72c1d9f0a8de.png";
import api from "../../../lib/axios";

const resolveMediaUrl = (url) => {
  if (!url) return "";
  const s = String(url).trim();
  if (!s) return "";
  if (/^(https?:|data:|blob:)/i.test(s)) return s;
  if (s.startsWith("/media/")) {
    const base = String(api.defaults.baseURL || "http://127.0.0.1:8000/api").replace(/\/api\/?$/, "");
    return `${base}${s}`;
  }
  return s;
};

const fmt = (n) => {
  const num = Number(n);
  if (!Number.isFinite(num)) return "₹ 0.00";
  return `₹ ${num.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
};

const has = (v) => {
  const n = Number(v);
  return Number.isFinite(n) && n !== 0;
};

const safe = (v) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : 0;
};

const fmtDate = (d) => {
  if (!d) return "";
  try {
    return new Date(d).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  } catch {
    return String(d);
  }
};

export default function StandardTemplate({ data }) {
  if (!data) return null;

  const {
    docType = "TAX INVOICE",
    shop = {},
    customer = {},
    meta = {},
    rates = {},
    items = [],
    oldMetal = null,
    totals = {},
    payment = null,
    advanceHistory = [],
    theme = "gold",
    hideMetalValue = false,
    hideMaking = false,
    hideCustomerDetails = false,
    designNotes = "",
    designImages = [],
    returnBreakdown = null,
    isCancelled = false,
    paymentStatus = null,
  } = data;

  const itemList = Array.isArray(items) ? items.filter(Boolean) : [];

  /* ── Shop & Branding ── */
  const shopName = shop.name || "My Jewellery Shop";
  const shopAddress = shop.address || "";
  const shopPhone = shop.phone || "";
  const shopEmail = shop.email || "";
  const shopGST = shop.gst_number || "";
  const shopPAN = shop.pan_number || "";

  const uploadedLogo = resolveMediaUrl(
    shop.watermark_logo_url || shop.watermark_logo || shop.logo_url || shop.logo || ""
  );
  const watermarkSrc = uploadedLogo || FallbackWatermarkSVG;
  const customBg = resolveMediaUrl(
    data.backgroundImage || shop.background_image_url || shop.custom_bg_url || ""
  );

  /* ── Document Mode & Theme ── */
  const isSilver = String(theme).toLowerCase() === "silver";
  const rateLabel = isSilver ? "SILVER" : "GOLD";
  const isOrderReceipt = docType === "ORDER RECEIPT";
  const isInvoice =
    docType.includes("INVOICE") ||
    String(data.orderType || "").toLowerCase() === "invoice";

  const docTitle = isOrderReceipt
    ? data.orderType?.toLowerCase() === "invoice"
      ? "ORDER INVOICE"
      : "ORDER RECEIPT"
    : docType;

  /* ── Dynamic Item Columns & Totals ── */
  const hasHuid = itemList.some(
    (i) => i.huid && String(i.huid).trim() && i.huid !== "—"
  );
  const hasMetalVal =
    !hideMetalValue && itemList.some((i) => has(i.metalValue));
  const hasMaking = !hideMaking && itemList.some((i) => has(i.making));

  const totalWeight = itemList.reduce((sum, i) => sum + safe(i.weight), 0);
  const totalMetalValue = hasMetalVal
    ? itemList.reduce((sum, i) => sum + safe(i.metalValue), 0)
    : 0;
  const totalMaking = hasMaking
    ? itemList.reduce((sum, i) => sum + safe(i.making), 0)
    : 0;
  const totalItemsAmount = itemList.reduce((sum, i) => sum + safe(i.total), 0);

  const colCount =
    4 + (hasHuid ? 1 : 0) + (hasMetalVal ? 1 : 0) + (hasMaking ? 1 : 0);

  const displayItems = [...itemList];
  while (displayItems.length < 5) {
    displayItems.push({ _isEmpty: true });
  }

  /* ── Old Metal & Voucher ── */
  const hasOldMetal = oldMetal && (has(oldMetal.value) || has(oldMetal.weight));
  const hasVoucher =
    hasOldMetal &&
    (oldMetal.mode === "voucher" || Boolean(oldMetal.voucherNo)) &&
    oldMetal.voucherNo &&
    String(oldMetal.voucherNo).trim();

  const oldMetalLabel = hasOldMetal
    ? oldMetal.mode === "value"
      ? "Old Metal (Direct Entry)"
      : hasVoucher
      ? `Old Metal (Voucher #${oldMetal.voucherNo})`
      : `Old Metal (${safe(oldMetal.weight).toFixed(3)}g)`
    : "";

  /* ── Credit Notes ── */
  const appliedCreditNotes = (() => {
    const fromTotals = Array.isArray(totals?.appliedCreditNotes)
      ? totals.appliedCreditNotes
      : [];
    const fromUsages = Array.isArray(data?.creditNoteUsages)
      ? data.creditNoteUsages
      : [];

    if (fromTotals.length > 0) {
      return fromTotals.map((n) => ({
        creditNoteNo: n.credit_note_no || n.creditNoteNo || "",
        amount: safe(n.amount),
        reason: n.reason || "",
        date: n.date || n.created_at || "",
      }));
    }
    return fromUsages.map((u) => ({
      creditNoteNo: u.credit_note_no || u.creditNoteNo || "",
      amount: safe(u.amount_used || u.amount),
      reason: u.reason || "",
      date: u.created_at || u.date || "",
    }));
  })();

  const totalCreditFromNotes = appliedCreditNotes.reduce(
    (s, n) => s + n.amount,
    0
  );
  const creditAppliedAmt = has(totals?.creditApplied)
    ? safe(totals.creditApplied)
    : totalCreditFromNotes;
  const hasCreditNotes =
    appliedCreditNotes.length > 0 && totalCreditFromNotes > 0;

  /* ── Advance History ── */
  const activeAdvances = (() => {
    let list = Array.isArray(advanceHistory)
      ? advanceHistory.filter((a) => a && a.status !== "cancelled")
      : [];
    const hasBookingInHistory = list.some((a) =>
      String(a.receiptNo || "").toLowerCase().includes("booking")
    );
    const bookingAmt = safe(
      totals?.orderAdvance ||
        data.orderTimeAdvance ||
        (isOrderReceipt ? totals?.advance : 0)
    );
    if (!hasBookingInHistory && bookingAmt > 0) {
      list = [
        {
          receiptNo: data.orderNumber
            ? `Order #${data.orderNumber} (Booking)`
            : meta?.orderNo
            ? `Order #${meta.orderNo} (Booking)`
            : meta?.number
            ? `Order #${meta.number} (Booking)`
            : "Booking Advance",
          date: data.orderDate || meta?.orderDate || meta?.date || "",
          amount: bookingAmt,
          isRefund: false,
        },
        ...list,
      ];
    }
    return list;
  })();

  const allAdvanceRows = Array.isArray(advanceHistory)
    ? advanceHistory.filter(Boolean)
    : [];
  const hasAdvances = activeAdvances.length > 0 || allAdvanceRows.length > 0;

  /* ── Transaction Direction & Final Payable ── */
  const transactionType = totals?.transactionType || "payable";
  const isReturn = transactionType === "return";
  const finalLabel =
    creditAppliedAmt > 0
      ? "NET PAYABLE"
      : isReturn
      ? "RETURN TO CUSTOMER"
      : "CUSTOMER PAYABLE";
  const finalDisplayAmount =
    creditAppliedAmt > 0
      ? Math.max(0, safe(totals?.finalAmount) - creditAppliedAmt)
      : safe(totals?.finalAmount);

  /* ── Payment Methods ── */
  const paymentAmounts = Array.isArray(payment?.amounts)
    ? payment.amounts.filter((p) => p && has(p.amount))
    : [];

  const statusClass =
    paymentStatus === "paid"
      ? "is-paid"
      : paymentStatus === "partially_paid"
      ? "is-partial"
      : "is-unpaid";

  const showRateBox =
    has(rates?.rate10gm) ||
    has(rates?.makingRate || rates?.makingPerGm) ||
    Boolean(rates?.priority);

  return (
    <div className={`std-bill-root ${isSilver ? "std-theme-silver" : ""}`}>
      {/* Optional custom uploaded background */}
      {customBg &&
        (String(customBg).toLowerCase().endsWith(".pdf") ? (
          <embed
            src={`${customBg}#toolbar=0&navpanes=0&scrollbar=0&view=FitH`}
            type="application/pdf"
            aria-hidden="true"
            className="std-bill-custom-bg"
          />
        ) : (
          <img
            src={customBg}
            alt=""
            aria-hidden="true"
            className="std-bill-custom-bg"
            onError={(e) => {
              e.currentTarget.style.display = "none";
            }}
          />
        ))}

      {/* Subtle centered watermark */}
      <img
        src={watermarkSrc}
        alt=""
        aria-hidden="true"
        className="std-bill-watermark"
        onError={(e) => {
          e.currentTarget.style.display = "none";
        }}
      />

      {/* Cancelled Stamp */}
      {isCancelled && (
        <div className="std-bill-cancelled-stamp">CANCELLED</div>
      )}

      <div className="std-bill-frame">
        {/* ═══════════════ HEADER ═══════════════ */}
        <header className="std-bill-header">
          <div className="std-bill-brand">
            {uploadedLogo && (
              <div className="std-bill-logo-box">
                <img
                  src={uploadedLogo}
                  alt={shopName}
                  className="std-bill-logo-img"
                  onError={(e) => {
                    e.currentTarget.parentElement.style.display = "none";
                  }}
                />
              </div>
            )}
            <div className="std-bill-shop-info">
              <h1 className="std-bill-shop-name">{shopName}</h1>
              {shopAddress && (
                <div className="std-bill-shop-line">{shopAddress}</div>
              )}
              {(shopPhone || shopEmail) && (
                <div className="std-bill-shop-line">
                  {shopPhone && <span>Mob: {shopPhone}</span>}
                  {shopPhone && shopEmail && <span> &nbsp;|&nbsp; </span>}
                  {shopEmail && <span>Email: {shopEmail}</span>}
                </div>
              )}
              {(shopGST || shopPAN) && (
                <div className="std-bill-shop-ids">
                  {shopGST && (
                    <span>
                      <strong>GSTIN:</strong> {shopGST}
                    </span>
                  )}
                  {shopPAN && (
                    <span>
                      <strong>PAN:</strong> {shopPAN}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="std-bill-doc-meta">
            <div className="std-bill-doc-badge">{docTitle}</div>
            <div className="std-bill-meta-lines">
              {meta?.number && (
                <div>
                  <strong>No:</strong> #{meta.number}
                </div>
              )}
              {meta?.date && (
                <div>
                  <strong>Date:</strong> {meta.date}
                </div>
              )}
              {meta?.orderNo && meta.orderNo !== meta?.number && (
                <div>
                  <strong>Order:</strong> #{meta.orderNo}
                </div>
              )}
            </div>
            {paymentStatus && (
              <div className={`std-bill-status-pill ${statusClass}`}>
                {String(paymentStatus).replace(/_/g, " ")}
              </div>
            )}
          </div>
        </header>

        {/* ═══════════════ CUSTOMER & RATES ═══════════════ */}
        <section className="std-bill-info-grid">
          <div
            className="std-bill-card"
            style={hideCustomerDetails ? { visibility: "hidden" } : undefined}
          >
            <div className="std-bill-card-title">Billed To</div>
            <div className="std-bill-cust-name">
              {customer?.name || "Walk-in Customer"}
            </div>
            {customer?.phone && (
              <div className="std-bill-cust-line">Mob: {customer.phone}</div>
            )}
            {customer?.address && (
              <div className="std-bill-cust-line">{customer.address}</div>
            )}
            {customer?.gst_number && (
              <div className="std-bill-cust-line">
                <strong>GSTIN:</strong> {customer.gst_number}
              </div>
            )}
          </div>

          <div className="std-bill-card">
            <div className="std-bill-card-title">Rate &amp; Metal Details</div>
            <div className="std-bill-rate-rows">
              <div className="std-bill-rate-item">
                <span>Metal</span>
                <strong>{rateLabel}</strong>
              </div>
              {has(rates?.rate10gm) && (
                <>
                  <div className="std-bill-rate-item">
                    <span>Rate / 10g</span>
                    <strong>{fmt(rates.rate10gm)}</strong>
                  </div>
                  <div className="std-bill-rate-item">
                    <span>Rate / 1g</span>
                    <strong>{fmt(safe(rates.rate10gm) / 10)}</strong>
                  </div>
                </>
              )}
              {has(rates?.makingRate || rates?.makingPerGm) && (
                <div className="std-bill-rate-item">
                  <span>Making / 1g</span>
                  <strong>{fmt(rates.makingRate || rates.makingPerGm)}</strong>
                </div>
              )}
              {rates?.priority && (
                <div className="std-bill-rate-item">
                  <span>Priority</span>
                  <strong>{rates.priority}</strong>
                </div>
              )}
              {!showRateBox && (
                <div className="std-bill-rate-item">
                  <span>Currency</span>
                  <strong>INR (₹)</strong>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* ═══════════════ ITEMS TABLE ═══════════════ */}
        <table className="std-bill-table">
          <thead>
            <tr>
              <th className="ctr" style={{ width: "36px" }}>
                Sl.
              </th>
              <th>Description</th>
              {hasHuid && (
                <th className="ctr" style={{ width: "84px" }}>
                  HUID
                </th>
              )}
              <th className="num" style={{ width: "86px" }}>
                Weight (g)
              </th>
              {hasMetalVal && (
                <th className="num" style={{ width: "102px" }}>
                  {rateLabel} Value
                </th>
              )}
              {hasMaking && (
                <th className="num" style={{ width: "92px" }}>
                  Making
                </th>
              )}
              <th className="num" style={{ width: "108px" }}>
                Total
              </th>
            </tr>
          </thead>
          <tbody>
            {itemList.length === 0 ? (
              <tr>
                <td
                  colSpan={colCount}
                  className="ctr"
                  style={{ padding: "18px", color: "#7b7065" }}
                >
                  No items recorded
                </td>
              </tr>
            ) : (
              displayItems.map((item, idx) =>
                item._isEmpty ? (
                  <tr key={`empty-${idx}`} className="std-bill-empty-row">
                    <td>&nbsp;</td>
                    <td />
                    {hasHuid && <td />}
                    <td />
                    {hasMetalVal && <td />}
                    {hasMaking && <td />}
                    <td />
                  </tr>
                ) : (
                  <tr key={`item-${idx}`}>
                    <td className="ctr">{idx + 1}</td>
                    <td>{item.name || "—"}</td>
                    {hasHuid && <td className="ctr">{item.huid || "—"}</td>}
                    <td className="num">{safe(item.weight).toFixed(3)} g</td>
                    {hasMetalVal && (
                      <td className="num">{fmt(item.metalValue)}</td>
                    )}
                    {hasMaking && <td className="num">{fmt(item.making)}</td>}
                    <td className="num" style={{ fontWeight: 600 }}>
                      {fmt(item.total)}
                    </td>
                  </tr>
                )
              )
            )}

            {itemList.length > 0 && (
              <tr className="std-bill-total-row">
                <td colSpan={2 + (hasHuid ? 1 : 0)} className="num">
                  TOTAL ({itemList.length}{" "}
                  {itemList.length === 1 ? "ITEM" : "ITEMS"})
                </td>
                <td className="num">{totalWeight.toFixed(3)} g</td>
                {hasMetalVal && (
                  <td className="num">{fmt(totalMetalValue)}</td>
                )}
                {hasMaking && <td className="num">{fmt(totalMaking)}</td>}
                <td className="num">{fmt(totalItemsAmount)}</td>
              </tr>
            )}
          </tbody>
        </table>

        {/* ═══════════════ OLD METAL WEIGHT EXCHANGE STRIP ═══════════════ */}
        {!returnBreakdown &&
          hasOldMetal &&
          (oldMetal.mode === "weight" ||
            (oldMetal.mode === "both" && !oldMetal.voucherNo) ||
            (oldMetal.mode === "voucher" && oldMetal.rateUsed === "current")) &&
          safe(oldMetal.weight) > 0 &&
          (() => {
            const oldW = safe(oldMetal.weight);
            const newW = safe(totals?.weightTotal || totalWeight);
            const rateG = safe(rates?.rate10gm) / 10;
            const isOldHeavier = oldW > newW;
            const diffWeight = Math.abs(oldW - newW);
            const diffMetalValue = isOldHeavier
              ? safe(oldMetal.value)
              : diffWeight * rateG;

            return (
              <div className="std-bill-old-strip">
                <strong>
                  {isOldHeavier
                    ? `Old Metal (${oldW.toFixed(3)}g) − New Metal (${newW.toFixed(3)}g)`
                    : `New Metal (${newW.toFixed(3)}g) − Old Metal (${oldW.toFixed(3)}g)`}{" "}
                  = {diffWeight.toFixed(3)} g
                </strong>
                <span>|</span>
                <span>Net Metal: {fmt(diffMetalValue)}</span>
                {has(totals?.makingTotal || totalMaking) && (
                  <>
                    <span>{isOldHeavier ? "−" : "+"}</span>
                    <span>
                      Making: {fmt(totals?.makingTotal || totalMaking)}
                    </span>
                  </>
                )}
                <span>=</span>
                <strong>{fmt(totals?.subtotal)}</strong>
              </div>
            );
          })()}

        {/* ═══════════════ BOTTOM SUMMARY GRID ═══════════════ */}
        <div className="std-bill-bottom-grid">
          {/* Left Column: Words, Payments, Advances, References, Design */}
          <div className="std-bill-left-col">
            <div className="std-bill-words-box">
              <div className="std-bill-words-label">Amount in Words</div>
              <div className="std-bill-words-text">
                {totals?.amountInWords && String(totals.amountInWords).trim()
                  ? String(totals.amountInWords)
                  : "—"}
              </div>
            </div>

            {paymentAmounts.length > 0 && (
              <div className="std-bill-subbox">
                <div className="std-bill-subbox-head">
                  <span>Payment Received</span>
                </div>
                <div className="std-bill-pay-chips">
                  {paymentAmounts.map((p) => (
                    <span key={p.mode} className="std-bill-pay-chip">
                      {String(p.mode).toUpperCase()}: {fmt(p.amount)}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {(hasVoucher || hasCreditNotes || hasAdvances) && (
              <div className="std-bill-subbox">
                <div className="std-bill-subbox-head">
                  <span>Adjustments &amp; Reference Details</span>
                </div>
                <table className="std-bill-ref-table">
                  <thead>
                    <tr>
                      <th>Reference</th>
                      <th>Date</th>
                      <th className="num">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {hasVoucher && (
                      <tr>
                        <td>
                          <strong>PV #{oldMetal.voucherNo}</strong>
                        </td>
                        <td>
                          {oldMetal.voucherDate || oldMetal.date
                            ? fmtDate(oldMetal.voucherDate || oldMetal.date)
                            : "—"}
                        </td>
                        <td className="num">
                          <strong>
                            −{fmt(oldMetal.voucherValue || oldMetal.value)}
                          </strong>
                        </td>
                      </tr>
                    )}
                    {hasCreditNotes &&
                      appliedCreditNotes.map((cn, idx) =>
                        cn.creditNoteNo ? (
                          <tr key={`cn-${idx}`}>
                            <td>
                              <strong>CN #{cn.creditNoteNo}</strong>
                            </td>
                            <td>{cn.date ? fmtDate(cn.date) : "—"}</td>
                            <td className="num">
                              <strong>−{fmt(cn.amount)}</strong>
                            </td>
                          </tr>
                        ) : null
                      )}
                    {activeAdvances.map((adv, idx) => (
                      <tr key={`adv-${idx}`}>
                        <td>
                          <strong>{adv.receiptNo || "Advance"}</strong>
                        </td>
                        <td>{adv.date ? fmtDate(adv.date) : "—"}</td>
                        <td className="num">
                          <strong>
                            {adv.isRefund ? "+" : "−"}
                            {fmt(adv.amount)}
                          </strong>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {isOrderReceipt &&
              ((designNotes && String(designNotes).trim()) ||
                (Array.isArray(designImages) && designImages.length > 0)) && (
                <div className="std-bill-subbox">
                  <div className="std-bill-subbox-head">
                    <span>Order Design Notes</span>
                    {Array.isArray(designImages) && designImages.length > 0 && (
                      <span>
                        {designImages.length}{" "}
                        {designImages.length === 1 ? "Ref Image" : "Ref Images"}
                      </span>
                    )}
                  </div>
                  {designNotes && String(designNotes).trim() && (
                    <div style={{ marginBottom: 4 }}>{designNotes}</div>
                  )}
                  {Array.isArray(designImages) && designImages.length > 0 && (
                    <div className="std-bill-design-thumbs">
                      {designImages.slice(0, 4).map((src, i) => (
                        <img
                          key={i}
                          src={src}
                          alt={`Design ${i + 1}`}
                          className="std-bill-design-thumb"
                          onError={(e) => {
                            e.currentTarget.style.display = "none";
                          }}
                        />
                      ))}
                    </div>
                  )}
                </div>
              )}
          </div>

          {/* Right Column: Financial Breakdown */}
          <div className="std-bill-summary-card">
            <table className="std-bill-summary-table">
              <tbody>
                {returnBreakdown ? (
                  <>
                    <tr className="is-sub">
                      <td>
                        Old: {safe(oldMetal?.weight).toFixed(3)}g → New:{" "}
                        {totalWeight.toFixed(3)}g
                      </td>
                      <td style={{ color: "var(--sb-success)" }}>
                        +{safe(returnBreakdown.excessWeight).toFixed(3)}g extra
                      </td>
                    </tr>
                    <tr>
                      <td>
                        Excess Value (
                        {safe(returnBreakdown.excessWeight).toFixed(3)}g)
                      </td>
                      <td>{fmt(returnBreakdown.excessMetalValue)}</td>
                    </tr>
                    {safe(returnBreakdown.deductionAmt) > 0 && (
                      <tr className="is-deduct">
                        <td>
                          Less Deduction ({returnBreakdown.deductionPct}%)
                        </td>
                        <td>−{fmt(returnBreakdown.deductionAmt)}</td>
                      </tr>
                    )}
                    <tr className="is-credit">
                      <td>
                        <strong>Return Base</strong>
                      </td>
                      <td>
                        <strong>{fmt(returnBreakdown.afterDeduction)}</strong>
                      </td>
                    </tr>
                    {Array.isArray(returnBreakdown.steps) &&
                      returnBreakdown.steps.map((step, i) => (
                        <React.Fragment key={i}>
                          {step.isFlip && (
                            <tr className="is-flip">
                              <td colSpan={2}>
                                RETURN FULFILLED — CUSTOMER NOW PAYS
                              </td>
                            </tr>
                          )}
                          <tr
                            className={
                              step.isSubtract ? "is-deduct" : "is-credit"
                            }
                          >
                            <td>
                              {step.isSubtract ? "(−) " : "(+) "}
                              {step.label}
                            </td>
                            <td>
                              {step.isSubtract ? "−" : "+"}
                              {fmt(step.amount)}
                            </td>
                          </tr>
                        </React.Fragment>
                      ))}
                    {has(totals?.roundOff) && (
                      <tr className="is-sub">
                        <td>Round Off</td>
                        <td>
                          {safe(totals.roundOff) >= 0 ? "+" : ""}
                          {safe(totals.roundOff).toFixed(2)}
                        </td>
                      </tr>
                    )}
                  </>
                ) : (
                  <>
                    <tr>
                      <td>Subtotal (Metal + Making)</td>
                      <td>{fmt(totals?.subtotal)}</td>
                    </tr>

                    {hasOldMetal && (
                      <>
                        {has(oldMetal.weight) && oldMetal.mode !== "value" && (
                          <tr className="is-sub">
                            <td>
                              Old Metal Weight:{" "}
                              {safe(oldMetal.weight).toFixed(3)}g
                            </td>
                            <td>
                              {has(oldMetal.rawValue)
                                ? fmt(oldMetal.rawValue)
                                : ""}
                            </td>
                          </tr>
                        )}
                        {has(oldMetal.deductPct) &&
                          safe(oldMetal.deductPct) > 0 && (
                            <tr className="is-sub is-deduct">
                              <td>
                                Less {safe(oldMetal.deductPct).toFixed(1)}%
                                Deduction
                              </td>
                              <td>−{fmt(oldMetal.deductAmt)}</td>
                            </tr>
                          )}
                        <tr className="is-deduct">
                          <td>{oldMetalLabel} (−)</td>
                          <td>
                            −
                            {fmt(
                              oldMetal.voucherValue ||
                                oldMetal.directValue ||
                                oldMetal.value
                            )}
                          </td>
                        </tr>
                      </>
                    )}

                    {has(totals?.hallmark) && (
                      <tr>
                        <td>Hallmark Charges (+)</td>
                        <td>{fmt(totals.hallmark)}</td>
                      </tr>
                    )}

                    {has(totals?.otherCharges) && (
                      <tr>
                        <td>Other Charges (+)</td>
                        <td>{fmt(totals.otherCharges)}</td>
                      </tr>
                    )}

                    {isInvoice &&
                      (totals?.isIgst ? (
                        has(totals?.igst) && (
                          <tr>
                            <td>IGST ({totals.igstRate || 3}%) (+)</td>
                            <td>{fmt(totals.igst)}</td>
                          </tr>
                        )
                      ) : (
                        <>
                          {has(totals?.cgst) && (
                            <tr>
                              <td>
                                CGST ({(totals.gstRate || 3) / 2}%) (+)
                              </td>
                              <td>{fmt(totals.cgst)}</td>
                            </tr>
                          )}
                          {has(totals?.sgst) && (
                            <tr>
                              <td>
                                SGST ({(totals.gstRate || 3) / 2}%) (+)
                              </td>
                              <td>{fmt(totals.sgst)}</td>
                            </tr>
                          )}
                        </>
                      ))}

                    {has(totals?.discount) && (
                      <tr className="is-deduct">
                        <td>Discount (−)</td>
                        <td>−{fmt(totals.discount)}</td>
                      </tr>
                    )}

                    {has(totals?.prevAdvance) || has(totals?.newAdvance) ? (
                      <>
                        {has(totals?.prevAdvance) && (
                          <tr className="is-credit">
                            <td>Prev Advance Paid (−)</td>
                            <td>−{fmt(totals.prevAdvance)}</td>
                          </tr>
                        )}
                        {has(totals?.newAdvance) && (
                          <tr className="is-deduct">
                            <td>New Advance / Payment (−)</td>
                            <td>−{fmt(totals.newAdvance)}</td>
                          </tr>
                        )}
                      </>
                    ) : (
                      has(totals?.advance) && (
                        <tr className="is-deduct">
                          <td>Advance Deducted (−)</td>
                          <td>−{fmt(totals.advance)}</td>
                        </tr>
                      )
                    )}

                    {creditAppliedAmt > 0 && (
                      <tr className="is-deduct">
                        <td>Credit Note Applied (−)</td>
                        <td>−{fmt(creditAppliedAmt)}</td>
                      </tr>
                    )}

                    {has(totals?.roundOff) && (
                      <tr className="is-sub">
                        <td>Round Off</td>
                        <td>
                          {safe(totals.roundOff) >= 0 ? "+" : ""}
                          {safe(totals.roundOff).toFixed(2)}
                        </td>
                      </tr>
                    )}
                  </>
                )}

                <tr
                  className={`std-bill-grand-row ${
                    isReturn ? "is-return" : ""
                  }`}
                >
                  <td>{finalLabel}</td>
                  <td>{fmt(finalDisplayAmount)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* ═══════════════ FOOTER & SIGNATURES ═══════════════ */}
        <footer className="std-bill-footer">
          <div className="std-bill-terms">
            <strong>Declaration:</strong> Goods once sold will be exchanged as
            per shop policy. Subject to local jurisdiction.
          </div>
          <div className="std-bill-sig-group">
            <div className="std-bill-sig">Customer Signature</div>
            <div className="std-bill-sig">For {shopName}</div>
          </div>
        </footer>
        <div className="std-bill-thank">Thank You &bull; Visit Again</div>
      </div>
    </div>
  );
}
