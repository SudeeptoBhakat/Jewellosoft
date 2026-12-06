import React from "react";
<<<<<<< HEAD
import "../../../assets/styles/pdf-standard-v2.css";
import FallbackWatermarkSVG from "../../../assets/media/svg.svg";
import api from "../../../lib/axios";
=======
import "../../../assets/styles/pdf-standard.css";
import FallbackWatermarkSVG from "../../../assets/icons/b503ee48-1ece-4256-8ef5-72c1d9f0a8de.png";
>>>>>>> 440271d24b871773b4b442a48eb0e12893cebbbb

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

<<<<<<< HEAD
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
=======
    /* ── Derived flags ── */
    const watermarkSrc = shop.watermark_logo_url || FallbackWatermarkSVG;
    const hasHuid = Array.isArray(items) && items.some((i) => i && i.huid && String(i.huid).trim() && i.huid !== "—");
    const hasMetalVal = !hideMetalValue && Array.isArray(items) && items.some((i) => i && has(i.metalValue));
    const hasMaking = !hideMaking && Array.isArray(items) && items.some((i) => i && has(i.making));
    const isInvoice = docType.includes("INVOICE") || data.orderType?.toLowerCase() === "invoice";
    const isOrderReceipt = docType === "ORDER RECEIPT";
    const ratePerGm = has(rates?.rate10gm) ? safe(rates.rate10gm) / 10 : 0;
    const rateLabel = theme?.toLowerCase() === "silver" ? "SILVER" : "GOLD";
    const transactionType = totals?.transactionType || "payable";
    const isReturn = transactionType === "return";
    const hasOldMetal = oldMetal && (has(oldMetal.value) || has(oldMetal.weight));

    /* ── Applied credit notes*/
    const appliedCreditNotes = (() => {
        const fromTotals = Array.isArray(totals?.appliedCreditNotes) ? totals.appliedCreditNotes : [];
        const fromUsages = Array.isArray(data?.creditNoteUsages) ? data.creditNoteUsages : [];
>>>>>>> 440271d24b871773b4b442a48eb0e12893cebbbb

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

<<<<<<< HEAD
  const displayItems = [...itemList];
  while (displayItems.length < 5) {
    displayItems.push({ _isEmpty: true });
  }
=======
    /* ── Summary Row-1 columns: TOTAL | [LESS DISCOUNT] | OTHER CHARGES | HALLMARK | [TAX] | SUB TOTAL ── */
    const row1Cols = (() => {
        let cols = 4; // TOTAL | OTHER CHARGES | HALLMARK | SUB TOTAL
        if (hasDiscount) cols++;
        if (isInvoice) cols += totals?.isIgst ? 1 : 2;
        return cols;
    })();

    /* ── Summary Row-2 columns: [PV] | [CN] | [ADVANCE] | ROUND OFF | GRAND TOTAL ── */
    const row2Cols = (() => {
        let cols = 2; // ROUND OFF + GRAND TOTAL always
        if (hasVoucher) cols++;
        if (hasCreditNotes) cols++;
        if (hasAdvances || has(totals?.advance)) cols++;
        return cols;
    })();
>>>>>>> 440271d24b871773b4b442a48eb0e12893cebbbb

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

<<<<<<< HEAD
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
=======
    /* ── Reference table micro-style constants ── */
    const refTh = {
        padding: "4px 6px", fontWeight: 700, fontSize: "8px",
        textTransform: "uppercase", letterSpacing: "0.05em",
        textAlign: "left", borderBottom: "1px solid #1e3b8a33",
    };
    const refTd = {
        padding: "3px 6px", fontSize: "8.5px", borderBottom: "1px solid #f0f0f0",
        textAlign: "left", verticalAlign: "middle",
    };
    const refBadge = (color) => ({
        display: "inline-block",
        background: color + "22",
        color: color,
        border: `1px solid ${color}55`,
        borderRadius: 3,
        padding: "1px 4px",
        fontSize: "7.5px",
        fontWeight: 700,
        letterSpacing: "0.04em",
        textTransform: "uppercase",
    });
    const refRowStyle = { background: "#fff" };

    return (
        <div className="pdf-root">

            {watermarkSrc && String(watermarkSrc).endsWith(".pdf") ? (
                <embed
                    src={`${watermarkSrc}#toolbar=0&navpanes=0&scrollbar=0&view=FitH`}
                    type="application/pdf"
                    aria-hidden="true"
                    style={{
                        position: "absolute",
                        inset: 0,
                        width: "100%",
                        height: "100%",
                        zIndex: 0,
                        pointerEvents: "none",
                        userSelect: "none",
                        border: "none",
                    }}
                />
            ) : (
                <img
                    src={watermarkSrc}
                    alt=""
                    aria-hidden="true"
                    style={{
                        position: "absolute",
                        inset: 0,
                        width: "100%",
                        height: "100%",
                        objectFit: "cover",
                        objectPosition: "center top",
                        zIndex: 0,
                        pointerEvents: "none",
                        userSelect: "none",
                    }}
                />
            )}
>>>>>>> 440271d24b871773b4b442a48eb0e12893cebbbb

  const totalCreditFromNotes = appliedCreditNotes.reduce(
    (s, n) => s + n.amount,
    0
  );
  const creditAppliedAmt = has(totals?.creditApplied)
    ? safe(totals.creditApplied)
    : totalCreditFromNotes;
  const hasCreditNotes =
    appliedCreditNotes.length > 0 && totalCreditFromNotes > 0;

<<<<<<< HEAD
  /* ── Advance History ── */
  const activeAdvances = (() => {
    let list = Array.isArray(advanceHistory)
      ? advanceHistory.filter((a) => a && a.status !== "cancelled")
      : [];
    const hasBookingInHistory = list.some((a) =>
      String(a.receiptNo || "").toLowerCase().includes("booking")
=======
            {/* CANCELLED stamp */}
            {isCancelled && (
                <div style={{
                    position: "absolute", top: "50%", left: "50%",
                    transform: "translate(-50%, -50%) rotate(-35deg)",
                    fontSize: "72px", fontWeight: 900,
                    color: "rgba(220,38,38,0.14)",
                    letterSpacing: "0.1em", whiteSpace: "nowrap",
                    pointerEvents: "none", zIndex: 10, userSelect: "none",
                }}>CANCELLED</div>
            )}

            <div className="pdf-container">

                {/* ═══════════════════ HEADER ═══════════════════ */}
                {/* <div className="pdf-header">
                    <div className="pdf-top-strip-right" />
                    <div className="pdf-top-strip-left" />

                    <div className="pdf-title">
                        {isOrderReceipt ? "ORDER RECEIPT" : docType.includes("INVOICE") ? "INVOICE" : "ESTIMATE"}
                    </div>

                    <div className="pdf-shop-name">
                        {(shop.name || "JEWELLERY SHOP").toUpperCase()}
                    </div>

                    {(shop.address || shop.phone) && (
                        <div className="pdf-shop-address-row">
                            {shop.address && <span>{shop.address}</span>}
                            {shop.phone && <span>MOB: {shop.phone}</span>}
                        </div>
                    )}

                    {(shop.gst_number || shop.pan_number) && (
                        <div className="pdf-shop-meta-row">
                            {shop.gst_number && <span><strong>GSTIN:</strong> {shop.gst_number}</span>}
                            {shop.pan_number && <span><strong>PAN:</strong> {shop.pan_number}</span>}
                        </div>
                    )}
                </div> */}

                {/* ═══════════════════ CUSTOMER + META ═══════════════════ */}
                <div className="pdf-top-row">
                    <div className="pdf-customer" style={hideCustomerDetails ? { visibility: "hidden" } : {}}>
                        <div className="label">ISSUED TO:</div>
                        <div>{customer?.name || "Walk-in Customer"}</div>
                        {customer?.address && <div>{customer.address}</div>}
                        {customer?.phone && <div>{customer.phone}</div>}
                    </div>

                    <div className="pdf-meta">
                        {meta?.number && <div className="bold">#{meta.number}</div>}
                        {meta?.date && <div>Date: {meta.date}</div>}
                    </div>
                </div>

                {/* ═══════════════════ RATE PILL ═══════════════════ */}
                {has(rates?.rate10gm) && (
                    <div className="pdf-rate-pill">
                        {/* <span>RATE OF {rateLabel}: ₹ {ratePerGm.toLocaleString("en-IN")}/g</span> */}
                        <span>PER 10GM: ₹ {safe(rates.rate10gm).toLocaleString("en-IN")}</span> |
                        {has(rates?.makingRate || rates?.makingPerGm) && (
                            <span>MAKING RATE: ₹ {safe(rates.makingRate || rates.makingPerGm).toLocaleString("en-IN")}</span>
                        )}
                    </div>
                )}

                {/* ═══════════════════ ITEMS TABLE ═══════════════════ */}
                <table className="pdf-table">
                    <thead>
                        <tr>
                            <th>SL NO</th>
                            <th>DESCRIPTION</th>
                            {hasHuid && <th>HUID</th>}
                            <th>WEIGHT</th>
                            {hasMetalVal && <th>{rateLabel} VALUE</th>}
                            {hasMaking && <th>MAKING</th>}
                            <th>TOTAL</th>
                        </tr>
                    </thead>
                    <tbody>
                        {displayItems.length === 0 ? (
                            <tr>
                                <td colSpan={3 + (hasHuid ? 1 : 0) + (hasMetalVal ? 1 : 0) + (hasMaking ? 1 : 0)}
                                    style={{ textAlign: "center", padding: 20, color: "#999" }}>
                                    No items
                                </td>
                            </tr>
                        ) : (
                            displayItems.map((item, i) => (
                                <tr key={i}>
                                    {item._isEmpty ? (
                                        <>
                                            <td>&nbsp;</td>
                                            <td></td>
                                            {hasHuid && <td></td>}
                                            <td></td>
                                            {hasMetalVal && <td></td>}
                                            {hasMaking && <td></td>}
                                            <td></td>
                                        </>
                                    ) : (
                                        <>
                                            <td>{i + 1}</td>
                                            <td style={{ textAlign: "left" }}>{item.name || "—"}</td>
                                            {hasHuid && <td>{item.huid || "—"}</td>}
                                            <td>{Number(item.weight || 0).toFixed(3)} g</td>
                                            {hasMetalVal && <td>{fmt(item.metalValue)}</td>}
                                            {hasMaking && <td>{fmt(item.making)}</td>}
                                            <td>{fmt(item.total)}</td>
                                        </>
                                    )}
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>

                {/* ═══════════════════ OLD METAL BREAKDOWN ═══════════════════ */}

                {hasOldMetal &&
                    (oldMetal.mode === "weight" ||
                        (oldMetal.mode === "voucher" && oldMetal.rateUsed === "current")) &&
                    safe(oldMetal.weight) > 0 &&
                    (() => {
                        const oldW = safe(oldMetal.weight);
                        const newW = safe(totals?.weightTotal);
                        const rateG = safe(rates?.rate10gm) / 10;
                        const isOldHeavier = oldW > newW;
                        const diffWeight = Math.abs(oldW - newW);
                        const diffMetalValue = isOldHeavier
                            ? safe(oldMetal.value)
                            : diffWeight * rateG;

                        return (
                            <div className="old-calc-breakdown-row">
                                <span style={{ fontWeight: 700 }}>
                                    {isOldHeavier
                                        ? `Old Metal: ${oldW.toFixed(3)} - New Metal: ${newW.toFixed(3)} `
                                        : `New Metal: ${newW.toFixed(3)} - Old Metal: ${oldW.toFixed(3)} `}
                                    = {diffWeight.toFixed(2)}g
                                </span>
                                <span style={{ color: "#64748b", margin: "0 8px" }}>|</span>
                                <span>{fmt(diffMetalValue)}</span>
                                <span style={{ color: "#64748b", margin: "0 4px" }}>
                                    {isOldHeavier ? "−" : "+"}
                                </span>
                                <span>Making: {fmt(totals?.makingTotal)}</span>
                                <span style={{ fontWeight: 700 }}> = {fmt(totals?.subtotal)}</span>
                            </div>
                        );
                    })()}

                {hasOldMetal && oldMetal.mode === "value" && (
                    <div className="old-calc-breakdown-row">
                        <span style={{ fontWeight: 700 }}>Old Metal (Direct Value)</span>
                        <span style={{ color: "#64748b", margin: "0 8px" }}>|</span>
                        <span>Credit Value: −{fmt(oldMetal.value)}</span>
                    </div>
                )}

                {/* ═══════════════════ SUMMARY BANNER ROW 1 ═══════════════════
                    Columns: TOTAL | [LESS DISCOUNT] | OTHER CHARGES | HALLMARK | [CGST+SGST or IGST] | SUB TOTAL
                ════════════════════════════════════════════════════════════════ */}
                <div style={{ width: "100%", fontFamily: "Arial, sans-serif", padding: "0 25px", marginTop: 6 }}>
                    <div
                        className="pdf-summary-head"
                        style={{ gridTemplateColumns: `repeat(${row1Cols}, 1fr)`, marginTop: 0 }}
                    >
                        <div>TOTAL</div>
                        {hasDiscount && <div>LESS DISCOUNT</div>}
                        <div>OTHER CHARGES</div>
                        <div>HALLMARK</div>
                        {isInvoice && (
                            totals?.isIgst
                                ? <div>IGST</div>
                                : <><div>CGST</div><div>SGST</div></>
                        )}
                        <div>SUB TOTAL</div>
                    </div>
                    <div
                        className="pdf-summary-values"
                        style={{ gridTemplateColumns: `repeat(${row1Cols}, 1fr)` }}
                    >
                        {/* TOTAL = new product value (sum of all items: metalValue + making) */}
                        <div className="bold">{fmt(totals?.subtotal+(totals?.isIgst?totals?.igst?.totals.igst:totals?.cgst+totals?.sgst) + totals?.hallmark + totals?.otherCharges - discountAmt)}</div>
                        {/* LESS DISCOUNT */}
                        {hasDiscount && (
                            <div style={{ fontWeight: 700 }}>{fmt(discountAmt)}</div>
                        )}
                        {/* OTHER CHARGES */}
                        <div>{has(totals?.otherCharges) ? fmt(totals.otherCharges) : "₹ 0.00"}</div>
                        {/* HALLMARK */}
                        <div>{has(totals?.hallmark) ? fmt(totals.hallmark) : "₹ 0.00"}</div>
                        {/* TAX */}
                        {isInvoice && (
                            totals?.isIgst
                                ? <div>{has(totals?.igst) ? fmt(totals.igst) : "₹ 0.00"}</div>
                                : <><div>{fmt(totals?.cgst)}</div><div>{fmt(totals?.sgst)}</div></>
                        )}
                        {/* SUB TOTAL = items total + charges + tax − discount (before PV/CN/Advance) */}
                        <div className="bold">{fmt(totals?.subtotal)}</div>
                    </div>
                </div>

                {/* ═══════════════════ SUMMARY BANNER ROW 2 ═══════════════════
                    Columns: [PV ADJUSTED] | [CN ADJUSTED] | [LESS ADVANCE] | ROUND OFF | GRAND TOTAL
                ════════════════════════════════════════════════════════════════ */}
                <div style={{ width: "100%", fontFamily: "Arial, sans-serif", padding: "0 25px"}}>
                    <div
                        className="pdf-summary-head"
                        style={{ gridTemplateColumns: `repeat(${row2Cols}, 1fr)`, marginTop: 0 }}
                    >
                        {hasVoucher && <div>PV ADJUSTED</div>}
                        {hasCreditNotes && <div>CN ADJUSTED</div>}
                        {(hasAdvances || has(totals?.advance)) && <div>LESS ADVANCE</div>}
                        <div>ROUND OFF</div>
                        <div>GRAND TOTAL</div>
                    </div>
                    <div
                        className="pdf-summary-values"
                        style={{
                            gridTemplateColumns: `repeat(${row2Cols}, 1fr)`,
                            borderBottomLeftRadius: "12px",
                            borderBottomRightRadius: "12px",
                        }}
                    >
                        {/* PV ADJUSTED — old purchase voucher deduction */}
                        {hasVoucher && (
                            <div style={{ fontWeight: 700 }}>{fmt(oldMetal.value)}</div>
                        )}
                        {/* CN ADJUSTED — total credit notes applied */}
                        {hasCreditNotes && (
                            <div style={{ fontWeight: 700 }}>{fmt(totalCreditApplied)}</div>
                        )}
                        {/* LESS ADVANCE — total advance deducted */}
                        {(hasAdvances || has(totals?.advance)) && (
                            <div style={{ fontWeight: 700 }}>
                                {has(totals?.advance) ? fmt(totals.advance) : "₹ 0.00"}
                            </div>
                        )}
                        {/* ROUND OFF */}
                        <div style={{ color: "#64748b" }}>
                            {has(totals?.roundOff)
                                ? (safe(totals.roundOff) >= 0 ? "+" : "") + Number(safe(totals.roundOff)).toFixed(2)
                                : "₹ 0.00"}
                        </div>
                        {/* GRAND TOTAL — final payable / receivable */}
                        <div className="bold" style={{ fontSize: "13px" }}>{fmt(totals?.finalAmount)}</div>
                    </div>
                </div>

                {/* ═══════════════════ AMOUNT IN WORDS ═══════════════════ */}
                <div className="pdf-amount-strip" style={{ marginTop: 8 }}>
                    {totals?.amountInWords && String(totals.amountInWords).trim()
                        ? String(totals.amountInWords).toUpperCase()
                        : "—"}
                </div>

                {/* ═══════════════════ PAYMENT METHOD/RETURN SHOW ═══════════════════ */}
                {transactionType !== "payable" && (
                    <div style={{ padding: "4px 30px", fontSize: "11px", fontWeight: 600 }}>
                        <span>
                            <span style={{ textTransform: "uppercase", color: "#555", marginRight: 6 }}>
                                RETURN TO CUSTOMER:
                            </span>
                            <span>{fmt(totals?.finalAmount)}</span>
                        </span>
                    </div>
                )}


                <div className="bill-info">
                    <div className="order-additional">
                        {/* ═══════════════════ DESIGN NOTES + IMAGE COUNT (Order Receipts only) ═══════════════════ */}
                        {isOrderReceipt && (designNotes || (Array.isArray(designImages) && designImages.length > 0)) && (
                            <div style={{
                                padding: "4px 25px",
                                margin: "4px 0",
                                // display: "flex",
                                alignItems: "flex-start",
                                // gap: 10,
                            }}>
                                {/* Design Notes */}
                                {designNotes && String(designNotes).trim() && (
                                    <div style={{
                                        flex: 1,
                                        // background: "#fafafa",
                                        borderRadius: 4,
                                        fontWeight: 700,
                                        fontSize: "9.5px",
                                        lineHeight: 1.5,
                                        padding: "5px 10px",
                                        border: "1px solid #e8e8e8",
                                    }}>
                                        <div style={{ fontSize: "8px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", color: "#888", marginBottom: 3 }}>
                                            Additional Notes
                                        </div>
                                        {designNotes}
                                    </div>
                                )}
                                {/* Image count badge */}
                                {Array.isArray(designImages) && designImages.length > 0 && (
                                    <div style={{
                                        // display: "flex",
                                        flexDirection: "column",
                                        alignItems: "center",
                                        justifyContent: "center",
                                        minWidth: 54,
                                        // background: "#f0f4ff",
                                        // border: "1px solid #c7d4f0",
                                        borderRadius: 6,
                                        padding: "4px 9px",
                                        fontSize: "9px",
                                        fontWeight: 700,
                                        // color: "#1e3b8a",
                                        gap: 2,
                                    }}>
                                        {/* <span style={{ fontSize: "18px", lineHeight: 1 }}>🖼</span> */}
                                        {/* <span style={{ fontSize: "11px", fontWeight: 800 }}></span> */}
                                        <span style={{ fontSize: "11px", textTransform: "uppercase", fontWeight: 700 }}>
                                            Ref. {designImages.length === 1 ? "Image" : "Images"}: {designImages.length}
                                        </span>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                    <div className="reference-details">
                        {/* ═══════════════════ REFERENCE DETAILS TABLE ═══════════════════
                    Shows: Purchase Voucher # | Credit Note # | Advance Receipts
                    All in a compact sequential table below the totals
                ═══════════════════════════════════════════════════════════════ */}
                        {(hasVoucher || hasCreditNotes || hasAdvances) && (
                            <div style={{ padding: "0 25px", marginTop: 4 }}>
                                <div style={{
                                    fontSize: "8.5px",
                                    fontWeight: 700,
                                    textTransform: "uppercase",
                                    letterSpacing: "0.07em",
                                    color: "#1e3b8a",
                                    borderBottom: "1.5px solid #1e3b8a55",
                                    paddingBottom: 2,
                                    marginBottom: 3,
                                }}>
                                    Reference Details
                                </div>
                                <table style={{
                                    width: "100%",
                                    borderCollapse: "collapse",
                                    fontSize: "9px",
                                }}>
                                    <thead>
                                        <tr style={{ background: "linear-gradient(90deg,#1e3b8a22,#2564eb14)", color: "#1e3b8a" }}>
                                            {/* <th style={refTh}>#</th> */}
                                            {/* <th style={refTh}>TYPE</th> */}
                                            <th style={refTh}>REFERENCE NO.</th>
                                            <th style={refTh}>DATE</th>
                                            {/* <th style={refTh}>DETAILS</th> */}
                                            <th style={{ ...refTh, textAlign: "right" }}>AMOUNT</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {/* Purchase Voucher row */}
                                        {hasVoucher && (
                                            <tr style={refRowStyle}>
                                                {/* <td style={refTd}>1</td> */}
                                                {/* <td style={refTd}>
                                                    <span style={refBadge("#7c3aed")}>PURCHASE VOUCHER</span>
                                                </td> */}
                                                <td style={{ ...refTd, fontWeight: 700 }}>#{oldMetal.voucherNo}</td>
                                                <td style={{refTd, fontWeight: 500}}>—</td>
                                                {/* <td style={refTd}>
                                                    {oldMetal.weight ? `${Number(oldMetal.weight).toFixed(3)} g` : "—"}
                                                    {oldMetal.rateUsed ? ` @ ${oldMetal.rateUsed}` : ""}
                                                </td> */}
                                                <td style={{ ...refTd, textAlign: "right", fontWeight: 700 }}>
                                                    {fmt(oldMetal.value)}
                                                </td>
                                            </tr>
                                        )}
                                        {/* Credit Note rows */}
                                        {hasCreditNotes && appliedCreditNotes.map((cn, idx) => {
                                            if (!cn.creditNoteNo) return null;
                                            const rowNum = (hasVoucher ? 1 : 0) + idx + 1;
                                            return (
                                                <tr key={`cn-${idx}`} style={refRowStyle}>
                                                    {/* <td style={refTd}>{rowNum}</td> */}
                                                    {/* <td style={refTd}>
                                                        <span style={refBadge("#0891b2")}>CREDIT NOTE</span>
                                                    </td> */}
                                                    <td style={{ ...refTd, fontWeight: 700 }}>#{cn.creditNoteNo}</td>
                                                    <td style={{refTd, fontWeight: 500}}>{cn.date ? fmtDate(cn.date) : "—"}</td>
                                                    {/* <td style={{ ...refTd, fontStyle: "italic", color: "#555" }}>
                                                        {cn.reason || "—"}
                                                    </td> */}
                                                    <td style={{ ...refTd, textAlign: "right", fontWeight: 700 }}>
                                                        {fmt(cn.amount)}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                        {/* Advance Receipt rows */}
                                        {hasAdvances && advanceHistory.map((adv, idx) => {
                                            if (!adv) return null;
                                            const rowNum = (hasVoucher ? 1 : 0) + (hasCreditNotes ? appliedCreditNotes.length : 0) + idx + 1;
                                            const advCancelled = adv.status === "cancelled";
                                            return (
                                                <tr key={`adv-${idx}`} style={{ ...refRowStyle, opacity: advCancelled ? 0.5 : 1 }}>
                                                    {/* <td style={refTd}>{rowNum}</td> */}
                                                    {/* <td style={refTd}>
                                                        <span style={refBadge(advCancelled ? "#9ca3af" : "#059669")}>
                                                            {adv.isRefund ? "REFUND" : "ADVANCE"}
                                                            {advCancelled ? " ✕" : ""}
                                                        </span>
                                                    </td> */}
                                                    <td style={{ ...refTd, fontWeight: 700, textDecoration: advCancelled ? "line-through" : "none" }}>
                                                        {adv.receiptNo || "—"}
                                                    </td>
                                                    <td style={{refTd, fontWeight: 500}}>{adv.date || "—"}</td>
                                                    {/* <td style={refTd}>
                                                        {adv.paymentMode ? String(adv.paymentMode).toUpperCase() : "—"}
                                                    </td> */}
                                                    <td style={{ ...refTd, textAlign: "right", fontWeight: 700 }}>
                                                        {adv.isRefund ? "+" : "−"}{fmt(adv.amount)}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                </div>

                {/* ═══════════════════ FOOTER ═══════════════════ */}
                <div className="pdf-footer">
                    <div className="signature">Customer Signature</div>
                    <div className="thank-text">THANK YOU | VISIT US AGAIN</div>
                    <div>
                        <div className="signature">Authorized Signature</div>
                    </div>
                </div>

            </div>
        </div>
>>>>>>> 440271d24b871773b4b442a48eb0e12893cebbbb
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
