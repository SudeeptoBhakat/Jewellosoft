import { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import api, { extractList } from '../../lib/axios';
import PrintPreviewModal from '../pdfs/PrintPreviewModal';
import ExportButton from '../../components/elements/ExportButton';
import { useAuth } from '../../contexts/AuthContext';
import { fmtCurrency as fmt, fmtInt, amountWords } from '../../utils/billingCalcEngine';
import { shortNo } from '../../utils/formatters';
import useTabRefresh from '../../hooks/useTabRefresh';
import { verifyAdminPassword } from '../../services/authService';
import { useTabs } from '../../contexts/TabContext';
import '../auth/auth.css';

const statusMap = { Paid: 'success', Pending: 'warning', Partial: 'info', Cancelled: 'danger' };
const statusBadge = (s) => <span className={`badge badge--${statusMap[s] || 'primary'}`}>{s}</span>;


function AdvanceHoverCell({ advance, advanceHistory = [], grandTotal = 0 }) {
  const [open, setOpen] = useState(false);
  const [placement, setPlacement] = useState('bottom');
  const cellRef = useRef(null);
  const activeHistory = (advanceHistory || []).filter(a => a.status !== 'cancelled' && !a.isRefund);
  const refundHistory = (advanceHistory || []).filter(a => a.status !== 'cancelled' && a.isRefund);
  const historySum = activeHistory.reduce((s, a) => s + (a.amount || 0), 0) - refundHistory.reduce((s, a) => s + (a.amount || 0), 0);
  const totalAdv = Math.max(advance || 0, historySum || 0);
  const count = (advanceHistory || []).length;

  if (totalAdv <= 0 && count === 0) {
    return <span style={{ color: 'var(--text-muted)' }}>—</span>;
  }

  const balanceDue = Math.max(0, grandTotal - totalAdv);

  const handleMouseEnter = () => {
    if (cellRef.current) {
      const rect = cellRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      if (spaceBelow < 280) {
        setPlacement('top');
      } else {
        setPlacement('bottom');
      }
    }
    setOpen(true);
  };

  return (
    <div
      ref={cellRef}
      className="advance-hover-cell"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={() => setOpen(false)}
      style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', gap: 5 }}
    >
      <span style={{ fontWeight: 600, color: 'var(--color-accent)' }}>
        {fmtInt(totalAdv)}
      </span>
      {count > 1 && (
        <span className="advance-badge">
          {count} adv
        </span>
      )}
      {count === 1 && (
        <i className="fa-solid fa-circle-info" style={{ fontSize: '0.7rem', color: 'var(--text-muted)', opacity: 0.7 }} />
      )}
      {open && (
        <div className={`advance-popover advance-popover--${placement}`} onClick={e => e.stopPropagation()}>
          <div className="advance-popover__header">
            <div className="advance-popover__title">
              <i className="fa-solid fa-receipt" style={{ color: 'var(--color-primary)' }} />
              Advance Breakdown ({count || 1})
            </div>
            <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
              Total: {fmtInt(totalAdv)}
            </span>
          </div>

          <div className="advance-popover__list">
            {advanceHistory && advanceHistory.length > 0 ? (
              advanceHistory.map((adv, idx) => {
                const isCancelled = adv.status === 'cancelled';
                const isRefund = adv.isRefund;
                return (
                  <div
                    key={idx}
                    className="advance-popover__item"
                    style={{ opacity: isCancelled ? 0.5 : 1 }}
                  >
                    <div>
                      <div style={{ fontWeight: 600, color: isCancelled ? 'var(--text-muted)' : 'var(--text-primary)', textDecoration: isCancelled ? 'line-through' : 'none' }}>
                        {adv.receiptNo || `Advance #${idx + 1}`}
                      </div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: 2 }}>
                        {adv.date || '—'} • <span style={{ textTransform: 'uppercase' }}>{adv.paymentMode || 'Cash'}</span>
                      </div>
                      {adv.notes && (
                        <div style={{ fontSize: '0.65rem', color: 'var(--text-tertiary)', marginTop: 2 }}>
                          {adv.notes}
                        </div>
                      )}
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{
                        fontWeight: 700,
                        color: isCancelled ? 'var(--text-muted)' : isRefund ? 'var(--color-danger)' : 'var(--color-success)',
                        textDecoration: isCancelled ? 'line-through' : 'none'
                      }}>
                        {isRefund ? '−' : '+'}{fmt(adv.amount)}
                      </div>
                      {isCancelled && (
                        <span style={{ fontSize: '0.6rem', color: 'var(--color-danger)' }}>Cancelled</span>
                      )}
                      {isRefund && !isCancelled && (
                        <span style={{ fontSize: '0.6rem', color: 'var(--color-danger)' }}>Refund</span>
                      )}
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="advance-popover__item">
                <div>
                  <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>Bill Advance</div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: 2 }}>Settled at Billing</div>
                </div>
                <div style={{ fontWeight: 700, color: 'var(--color-success)' }}>
                  +{fmt(totalAdv)}
                </div>
              </div>
            )}
          </div>

          <div className="advance-popover__footer">
            <div className="flex justify-between" style={{ color: 'var(--text-secondary)' }}>
              <span>Total Advance</span>
              <span style={{ fontWeight: 700, color: 'var(--color-accent)' }}>{fmt(totalAdv)}</span>
            </div>
            {grandTotal > 0 && (
              <div className="flex justify-between" style={{ color: 'var(--text-muted)' }}>
                <span>Balance Remaining</span>
                <span style={{ fontWeight: 600, color: balanceDue > 0 ? 'var(--color-danger)' : 'var(--color-success)' }}>
                  {balanceDue > 0 ? fmt(balanceDue) : 'Settled'}
                </span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function BillDetailModal({ bill, onClose, onPrint, onEdit }) {
  const navigate = useNavigate();
  if (!bill) return null;

  const totalWeight = (bill.items || []).reduce((s, i) => s + (i.weight || 0), 0);
  const totalMetalVal = (bill.items || []).reduce((s, i) => s + (i.metalValue || 0), 0);
  const totalMaking = (bill.items || []).reduce((s, i) => s + (i.making || 0), 0);
  const isInvoice = bill.billType === 'Invoice';

  const hasAdvances = (bill.advanceHistory && bill.advanceHistory.length > 0) || bill.advance > 0;
  const hasVoucher = bill.oldSettlementMode === 'voucher' && bill.oldPurchaseVoucherNo;
  const hasOldMetal = bill.oldSettlementMode && bill.oldSettlementMode !== 'none' && (bill.oldValue > 0 || bill.oldWt > 0 || bill.oldValueDirect > 0);
  const hasCreditNotes = (bill.creditNoteUsages && bill.creditNoteUsages.length > 0) || bill.creditApplied > 0;

  return (
    <>
      <div className="overlay" onClick={onClose} />
      <div className="modal" style={{ maxWidth: 840, maxHeight: '92vh', overflow: 'auto' }}>
        <div className="modal__header" style={{ position: 'sticky', top: 0, background: 'var(--bg-card)', zIndex: 10 }}>
          <div>
            <h2 className="modal__title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <i className="fa-solid fa-file-invoice-dollar" style={{ color: 'var(--color-primary)' }}></i>
              {bill.id}
            </h2>
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 2 }}>
              {bill.billType} • {bill.metal} • {new Date(bill.date).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true })}
            </div>
          </div>
          <div className="flex gap-2">
            <button className="btn btn--ghost btn--sm" onClick={onPrint} title="Print"><i className="fa-solid fa-print"></i></button>
            <button className="btn btn--ghost btn--sm btn--icon" onClick={onClose}><i className="fa-solid fa-xmark"></i></button>
          </div>
        </div>

        <div style={{ padding: 'var(--space-5)' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-4)', marginBottom: 'var(--space-5)' }}>
            <div style={{ background: 'var(--bg-surface)', borderRadius: 'var(--radius-md)', padding: 'var(--space-4)', border: '1px solid var(--border-primary)' }}>
              <div style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 'var(--space-2)' }}>Customer</div>
              <div style={{ fontWeight: 600, fontSize: 'var(--text-md)', marginBottom: 4 }}>{bill.customer}</div>
              <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-secondary)' }}><i className="fa-solid fa-phone" style={{ marginRight: 6, opacity: 0.5 }}></i>{bill.phone || '—'}</div>
              <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-tertiary)', marginTop: 2 }}><i className="fa-solid fa-location-dot" style={{ marginRight: 6, opacity: 0.5 }}></i>{bill.address || '—'}</div>
            </div>
            <div style={{ background: 'var(--bg-surface)', borderRadius: 'var(--radius-md)', padding: 'var(--space-4)', border: '1px solid var(--border-primary)' }}>
              <div style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 'var(--space-2)' }}>Bill Info</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px 16px', fontSize: 'var(--text-sm)' }}>
                <span style={{ color: 'var(--text-muted)' }}>Status</span><span style={{ textAlign: 'right' }}>{statusBadge(bill.status)}</span>
                <span style={{ color: 'var(--text-muted)' }}>Payment</span><span style={{ textAlign: 'right', fontWeight: 500 }}>{bill.payment}</span>
                <span style={{ color: 'var(--text-muted)' }}>Items</span><span style={{ textAlign: 'right', fontWeight: 500 }}>{(bill.items || []).length}</span>
                <span style={{ color: 'var(--text-muted)' }}>Total Wt</span><span style={{ textAlign: 'right', fontWeight: 500 }}>{totalWeight.toFixed(3)}g</span>
              </div>
            </div>
          </div>

          <div style={{ marginBottom: 'var(--space-4)' }}>
            <div style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 'var(--space-2)' }}>Items</div>
            <div style={{ border: '1px solid var(--border-primary)', borderRadius: 'var(--radius-md)', overflow: 'hidden' }}>
              <table className="data-table" style={{ marginBottom: 0 }}>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Product</th>
                    {isInvoice && <th>HUID</th>}
                    <th>Weight</th>
                    <th>Metal Val</th>
                    <th>Making</th>
                    <th>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {(bill.items || []).map((item, i) => (
                    <tr key={i}>
                      <td style={{ color: 'var(--text-muted)', fontSize: 'var(--text-sm)' }}>{i + 1}</td>
                      <td style={{ fontWeight: 500 }}>{item.name}</td>
                      {isInvoice && <td style={{ fontFamily: 'monospace', fontSize: 'var(--text-sm)', color: 'var(--text-secondary)' }}>{item.huid || '—'}</td>}
                      <td>{item.weight}g</td>
                      <td style={{ fontVariantNumeric: 'tabular-nums' }}>{fmt(item.metalValue)}</td>
                      <td style={{ fontVariantNumeric: 'tabular-nums' }}>{fmt(item.making)}</td>
                      <td style={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{fmt(item.total)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr style={{ background: 'var(--bg-surface)' }}>
                    <td colSpan={isInvoice ? 3 : 2} style={{ fontWeight: 600, fontSize: 'var(--text-sm)' }}>TOTALS</td>
                    <td style={{ fontWeight: 600 }}>{totalWeight.toFixed(3)}g</td>
                    <td style={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{fmt(totalMetalVal)}</td>
                    <td style={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{fmt(totalMaking)}</td>
                    <td style={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: 'var(--color-primary-hover)' }}>{fmt(bill.subtotal)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {hasAdvances && (
            <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-primary)', borderRadius: 'var(--radius-md)', padding: 'var(--space-4)', marginBottom: 'var(--space-4)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-3)' }}>
                <div style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <i className="fa-solid fa-receipt" style={{ color: 'var(--color-primary)' }} />
                  Advance Payments Applied
                </div>
                <span style={{ fontSize: 'var(--text-xs)', fontWeight: 700, color: 'var(--color-accent)' }}>
                  Total Advance: {fmt(bill.advance || (bill.advanceHistory || []).reduce((s, a) => s + (a.amount || 0), 0))}
                </span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {bill.advanceHistory && bill.advanceHistory.length > 0 ? (
                  bill.advanceHistory.map((adv, idx) => (
                    <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 10px', background: 'var(--bg-card)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-primary)', fontSize: 'var(--text-sm)' }}>
                      <div>
                        <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{adv.receiptNo || `Advance #${idx + 1}`}</span>
                        <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginLeft: 8 }}>
                          {adv.date} • <span style={{ textTransform: 'uppercase' }}>{adv.paymentMode}</span>
                        </span>
                        {adv.notes && <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-tertiary)', marginLeft: 8 }}>({adv.notes})</span>}
                      </div>
                      <div style={{ fontWeight: 700, color: adv.isRefund ? 'var(--color-danger)' : 'var(--color-success)' }}>
                        {adv.isRefund ? '−' : '+'}{fmt(adv.amount)}
                      </div>
                    </div>
                  ))
                ) : (
                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 10px', background: 'var(--bg-card)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-primary)', fontSize: 'var(--text-sm)' }}>
                    <span>Advance Settlement</span>
                    <span style={{ fontWeight: 700, color: 'var(--color-success)' }}>−{fmt(bill.advance)}</span>
                  </div>
                )}
              </div>
            </div>
          )}

          {hasOldMetal && (
            <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-primary)', borderRadius: 'var(--radius-md)', padding: 'var(--space-4)', marginBottom: 'var(--space-4)' }}>
              <div style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 'var(--space-3)', display: 'flex', alignItems: 'center', gap: 6 }}>
                <i className="fa-solid fa-scale-balanced" style={{ color: 'var(--color-warning)' }} />
                Old Metal Exchange Details
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 'var(--space-3)', fontSize: 'var(--text-sm)' }}>
                {hasVoucher && (
                  <div>
                    <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: 'var(--text-xs)' }}>Purchase Voucher</span>
                    <span style={{ fontWeight: 700, color: 'var(--color-primary)' }}>#{bill.oldPurchaseVoucherNo}</span>
                  </div>
                )}
                <div>
                  <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: 'var(--text-xs)' }}>Settlement Mode</span>
                  <span style={{ fontWeight: 600, textTransform: 'capitalize' }}>{bill.oldSettlementMode} {bill.oldVoucherRateUsed ? `(${bill.oldVoucherRateUsed} rate)` : ''}</span>
                </div>
                {bill.oldWt > 0 && (
                  <div>
                    <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: 'var(--text-xs)' }}>Old Weight</span>
                    <span style={{ fontWeight: 600 }}>{bill.oldWt.toFixed(3)}g</span>
                  </div>
                )}
                {bill.oldDeductPercent > 0 && (
                  <div>
                    <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: 'var(--text-xs)' }}>Deduction</span>
                    <span style={{ fontWeight: 600, color: 'var(--color-danger)' }}>{bill.oldDeductPercent}% (−{fmt(bill.oldDeductAmount)})</span>
                  </div>
                )}
                <div>
                  <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: 'var(--text-xs)' }}>Old Metal Credit</span>
                  <span style={{ fontWeight: 700, color: 'var(--color-danger)' }}>−{fmt(bill.oldValueDirect || bill.oldValue)}</span>
                </div>
              </div>
            </div>
          )}

          {hasCreditNotes && (
            <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-primary)', borderRadius: 'var(--radius-md)', padding: 'var(--space-4)', marginBottom: 'var(--space-4)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-3)' }}>
                <div style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <i className="fa-solid fa-wallet" style={{ color: 'var(--color-info)' }} />
                  Credit Notes Applied
                </div>
                <span style={{ fontSize: 'var(--text-xs)', fontWeight: 700, color: 'var(--color-danger)' }}>
                  Total Credit: −{fmt(bill.creditApplied)}
                </span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {(bill.creditNoteUsages || []).map((cn, idx) => (
                  <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 10px', background: 'var(--bg-card)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-primary)', fontSize: 'var(--text-sm)' }}>
                    <div>
                      <span style={{ fontWeight: 600, color: 'var(--color-primary)' }}>{cn.credit_note_no}</span>
                      {cn.reason && <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginLeft: 8 }}>({cn.reason})</span>}
                    </div>
                    <div style={{ fontWeight: 700, color: 'var(--color-danger)' }}>
                      −{fmt(cn.amount_used)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-4)' }}>
            <div style={{ background: 'var(--bg-surface)', borderRadius: 'var(--radius-md)', padding: 'var(--space-4)', border: '1px solid var(--border-primary)' }}>
              <div style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 'var(--space-3)' }}>Payment Details</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 'var(--text-sm)' }}>
                <div className="flex justify-between"><span style={{ color: 'var(--text-tertiary)' }}>Cash</span><span style={{ fontWeight: 600 }}>{fmtInt(bill.paidCash)}</span></div>
                <div className="flex justify-between"><span style={{ color: 'var(--text-tertiary)' }}>Online</span><span style={{ fontWeight: 600 }}>{fmtInt(bill.paidOnline)}</span></div>
                <div className="flex justify-between" style={{ borderTop: '1px solid var(--border-primary)', paddingTop: 6, marginTop: 4 }}>
                  <span style={{ fontWeight: 600 }}>Total Paid</span>
                  <span style={{ fontWeight: 700, color: 'var(--color-accent)' }}>{fmtInt((bill.paidCash || 0) + (bill.paidOnline || 0))}</span>
                </div>
              </div>
            </div>
            <div style={{ background: 'var(--bg-surface)', borderRadius: 'var(--radius-md)', padding: 'var(--space-4)', border: '1px solid var(--border-primary)' }}>
              <div style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 'var(--space-3)' }}>Bill Summary</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 'var(--text-sm)' }}>
                <div className="flex justify-between"><span style={{ color: 'var(--text-tertiary)' }}>Subtotal</span><span>{fmt(bill.subtotal)}</span></div>
                {bill.otherCharges > 0 && <div className="flex justify-between"><span style={{ color: 'var(--text-tertiary)' }}>(+) Other</span><span>{fmt(bill.otherCharges)}</span></div>}
                {bill.hallmark > 0 && <div className="flex justify-between"><span style={{ color: 'var(--text-tertiary)' }}>(+) Hallmark</span><span>{fmt(bill.hallmark)}</span></div>}
                {bill.isIgst ? (
                  bill.igst > 0 && <div className="flex justify-between"><span style={{ color: 'var(--text-tertiary)' }}>(+) IGST</span><span>{fmt(bill.igst)}</span></div>
                ) : (<>
                  {bill.cgst > 0 && <div className="flex justify-between"><span style={{ color: 'var(--text-tertiary)' }}>(+) CGST</span><span>{fmt(bill.cgst)}</span></div>}
                  {bill.sgst > 0 && <div className="flex justify-between"><span style={{ color: 'var(--text-tertiary)' }}>(+) SGST</span><span>{fmt(bill.sgst)}</span></div>}
                </>)}
                {(bill.oldSettlementMode === 'weight' && bill.oldWt > 0) && (
                  <div className="flex justify-between">
                    <span style={{ color: 'var(--text-tertiary)' }}>(−) Old Metal ({bill.oldWt.toFixed(3)}g)</span>
                    <span style={{ color: 'var(--color-danger)' }}>−{fmt(bill.oldValue)}</span>
                  </div>
                )}
                {(bill.oldSettlementMode === 'value' && bill.oldValueDirect > 0) && (
                  <div className="flex justify-between">
                    <span style={{ color: 'var(--text-tertiary)' }}>(−) Old Metal (Direct)</span>
                    <span style={{ color: 'var(--color-danger)' }}>−{fmt(bill.oldValueDirect)}</span>
                  </div>
                )}
                {(bill.oldSettlementMode === 'voucher') && (
                  <div className="flex justify-between">
                    <span style={{ color: 'var(--text-tertiary)' }}>(−) Old Metal (Voucher #{bill.oldPurchaseVoucherNo})</span>
                    <span style={{ color: 'var(--color-danger)' }}>−{fmt(bill.oldValue)}</span>
                  </div>
                )}
                {(bill.oldSettlementMode === 'both') && (
                  <>
                    {bill.oldPurchaseVoucherNo && (
                      <div className="flex justify-between">
                        <span style={{ color: 'var(--text-tertiary)' }}>(−) Voucher #{bill.oldPurchaseVoucherNo}</span>
                        <span style={{ color: 'var(--color-danger)' }}>−{fmt(Math.max(0, bill.oldValue - bill.oldValueDirect))}</span>
                      </div>
                    )}
                    {bill.oldWt > 0 && !bill.oldPurchaseVoucherNo && (
                      <div className="flex justify-between">
                        <span style={{ color: 'var(--text-tertiary)' }}>(−) Old Metal ({bill.oldWt.toFixed(3)}g)</span>
                        <span style={{ color: 'var(--color-danger)' }}>−{fmt(Math.max(0, bill.oldValue - bill.oldValueDirect))}</span>
                      </div>
                    )}
                    {bill.oldValueDirect > 0 && (
                      <div className="flex justify-between">
                        <span style={{ color: 'var(--text-tertiary)' }}>(−) Old Metal (Direct)</span>
                        <span style={{ color: 'var(--color-danger)' }}>−{fmt(bill.oldValueDirect)}</span>
                      </div>
                    )}
                  </>
                )}
                {(!bill.oldSettlementMode || bill.oldSettlementMode === 'none') && bill.oldValue > 0 && (
                  <div className="flex justify-between">
                    <span style={{ color: 'var(--text-tertiary)' }}>(−) Old Value</span>
                    <span style={{ color: 'var(--color-danger)' }}>−{fmt(bill.oldValue)}</span>
                  </div>
                )}
                {bill.advance > 0 && <div className="flex justify-between"><span style={{ color: 'var(--text-tertiary)' }}>(−) Advance</span><span style={{ color: 'var(--color-danger)' }}>−{fmt(bill.advance)}</span></div>}
                {bill.discount > 0 && <div className="flex justify-between"><span style={{ color: 'var(--text-tertiary)' }}>(−) Discount</span><span style={{ color: 'var(--color-danger)' }}>−{fmt(bill.discount)}</span></div>}
                {bill.creditApplied > 0 && <div className="flex justify-between"><span style={{ color: 'var(--text-tertiary)', fontWeight: 600 }}>(−) Credit Note Applied</span><span style={{ color: 'var(--color-danger)', fontWeight: 600 }}>−{fmt(bill.creditApplied)}</span></div>}
              </div>
            </div>
          </div>

          <div className="bill-final-block" style={{ marginTop: 'var(--space-4)' }}>
            <div className="bill-final-label">FINAL AMOUNT</div>
            <div className="bill-final-value">{fmtInt(bill.finalAmount)}</div>
          </div>
        </div>

        <div style={{ padding: 'var(--space-4) var(--space-5)', borderTop: '1px solid var(--border-primary)', display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-3)', position: 'sticky', bottom: 0, background: 'var(--bg-card)' }}>
          {isInvoice && (
            <button
              className="btn btn--outline"
              style={{ color: 'var(--color-primary)', borderColor: 'var(--color-primary)', marginRight: 'auto' }}
              onClick={() => {
                onClose();
                navigate(`/credit-notes?customer_id=${bill.customerId}&invoice_id=${bill.dbId}`);
              }}
            >
              <i className="fa-solid fa-wallet"></i> Issue Credit Note
            </button>
          )}
          <button className="btn btn--outline" onClick={() => { onClose(); onEdit(bill); }}>
            <i className="fa-solid fa-pen-to-square"></i> Edit Bill
          </button>
          <button className="btn btn--ghost" onClick={onClose}>Close</button>
          <button className="btn btn--primary" onClick={onPrint}><i className="fa-solid fa-print"></i> Print Bill</button>
        </div>
      </div>
    </>
  );
}

function EditBillModal({ bill, onClose, onConfirm }) {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleVerify = async () => {
    if (!password) {
      setError('Please enter your admin password.');
      return;
    }

    try {
      setLoading(true);
      setError('');
      const auth = await verifyAdminPassword(password);
      if (!auth.success) {
        setError(auth.error || 'Incorrect admin password.');
        return;
      }
      onConfirm(bill);
      onClose();
    } catch (err) {
      setError('Verification failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <div className="overlay" onClick={onClose} />
      <div className="modal" style={{ maxWidth: 420 }}>
        <div className="modal__header">
          <h2 className="modal__title" style={{ color: 'var(--color-primary)' }}>
            <i className="fa-solid fa-lock" style={{ marginRight: 8 }}></i>
            Edit Bill Authorization
          </h2>
          <button className="btn btn--ghost btn--sm btn--icon" onClick={onClose}><i className="fa-solid fa-xmark"></i></button>
        </div>
        <div className="modal__body">
          <p style={{ fontSize: 'var(--text-base)', color: 'var(--text-secondary)', marginBottom: 'var(--space-2)' }}>
            Editing <strong style={{ color: 'var(--text-primary)' }}>{bill?.id}</strong> for <strong style={{ color: 'var(--text-primary)' }}>{bill?.customer}</strong> is password protected.
          </p>
          <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', marginBottom: 'var(--space-4)' }}>
            Enter your admin password to open this bill for modification.
          </p>
          <div className="form-group" style={{ marginBottom: 'var(--space-2)' }}>
            <label className="form-label">Admin Password *</label>
            <div className="auth-input-wrap">
              <input
                className={`form-input${error ? ' form-input--error' : ''}`}
                type={showPassword ? 'text' : 'password'}
                placeholder="Enter admin password"
                value={password}
                onChange={e => { setPassword(e.target.value); setError(''); }}
                onKeyDown={e => e.key === 'Enter' && handleVerify()}
                autoFocus
                id="edit-bill-password"
              />
              <button
                type="button"
                className="auth-reveal"
                onClick={() => setShowPassword(prev => !prev)}
                tabIndex="-1"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                <i className={`fa-solid ${showPassword ? 'fa-eye-slash' : 'fa-eye'}`}></i>
              </button>
            </div>
            {error && <div className="form-error">{error}</div>}
          </div>
        </div>
        <div className="modal__footer">
          <button className="btn btn--ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn--primary" onClick={handleVerify} disabled={loading || !password}>
            <i className={`fa-solid ${loading ? 'fa-spinner fa-spin' : 'fa-pen-to-square'}`}></i> Verify & Edit
          </button>
        </div>
      </div>
    </>
  );
}

function DeleteModal({ bill, onClose, onConfirm }) {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleDelete = async () => {
    if (!password) {
      setError('Please enter your admin password.');
      return;
    }

    try {
      setLoading(true);
      setError('');
      const auth = await verifyAdminPassword(password);
      if (!auth.success) {
        setError(auth.error || 'Incorrect admin password.');
        return;
      }
      onConfirm(bill.id);
      onClose();
    } catch (err) {
      setError('Verification failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <div className="overlay" onClick={onClose} />
      <div className="modal" style={{ maxWidth: 420 }}>
        <div className="modal__header">
          <h2 className="modal__title" style={{ color: 'var(--color-danger)' }}>
            <i className="fa-solid fa-triangle-exclamation" style={{ marginRight: 8 }}></i>
            Delete Bill
          </h2>
          <button className="btn btn--ghost btn--sm btn--icon" onClick={onClose}><i className="fa-solid fa-xmark"></i></button>
        </div>
        <div className="modal__body">
          <p style={{ fontSize: 'var(--text-base)', color: 'var(--text-secondary)', marginBottom: 'var(--space-2)' }}>
            You are about to permanently delete <strong style={{ color: 'var(--text-primary)' }}>{bill?.id}</strong> for <strong style={{ color: 'var(--text-primary)' }}>{bill?.customer}</strong>.
          </p>
          <p style={{ fontSize: 'var(--text-sm)', color: 'var(--color-danger)', marginBottom: 'var(--space-4)' }}>
            This action cannot be undone. Enter admin password to confirm.
          </p>
          <div className="form-group" style={{ marginBottom: 'var(--space-2)' }}>
            <label className="form-label">Admin Password *</label>
            <div className="auth-input-wrap">
              <input
                className={`form-input${error ? ' form-input--error' : ''}`}
                type={showPassword ? 'text' : 'password'}
                placeholder="Enter password to delete"
                value={password}
                onChange={e => { setPassword(e.target.value); setError(''); }}
                onKeyDown={e => e.key === 'Enter' && handleDelete()}
                autoFocus
                id="delete-bill-password"
              />
              <button
                type="button"
                className="auth-reveal"
                onClick={() => setShowPassword(prev => !prev)}
                tabIndex="-1"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                <i className={`fa-solid ${showPassword ? 'fa-eye-slash' : 'fa-eye'}`}></i>
              </button>
            </div>
            {error && <div className="form-error">{error}</div>}
          </div>
        </div>
        <div className="modal__footer">
          <button className="btn btn--ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn--danger" onClick={handleDelete} disabled={loading || !password}>
            <i className={`fa-solid ${loading ? 'fa-spinner fa-spin' : 'fa-trash-can'}`}></i> Delete Permanently
          </button>
        </div>
      </div>
    </>
  );
}


export default function BillsList({ isActive = true }) {
  const { shop } = useAuth();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [typeFilter, setTypeFilter] = useState('All');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [bills, setBills] = useState([]);
  const [loading, setLoading] = useState(true);

  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const navigate = useNavigate(); 
  

  const mapBill = useCallback((b, type) => ({
    dbId: b.id,
    customerId: b.customer,
    creditApplied: parseFloat(b.credit_applied || 0),
    id: b.invoice_no || b.estimate_no || `BILL-${b.id}`,
    customer: b.customer_detail?.name || 'Walk-in',
    phone: b.customer_detail?.phone || '',
    address: b.customer_detail?.address || '',
    metal: b.metal_type || '—',
    billType: type,
    items: (b.items || []).map(i => ({
      name: i.product_name,
      huid: i.huid || '',
      weight: parseFloat(i.net_weight) || 0,
      rate: parseFloat(b.metal_rate) || 0,
      metalValue: parseFloat(i.metal_value) || (parseFloat(i.net_weight) * (parseFloat(b.metal_rate) / 10)),
      making: parseFloat(i.making_charge) || 0,
      total: parseFloat(i.total) || (parseFloat(i.net_weight) * (parseFloat(b.metal_rate) / 10) + parseFloat(i.making_charge))
    })),
    weightTotal: parseFloat(b.weight_total || 0),
    makingTotal: parseFloat(b.making_total || 0),
    // making_rate: parseFloat(b.making_charge || 0),
    subtotal: parseFloat(b.subtotal) || 0,
    otherCharges: parseFloat(b.others || 0),
    hallmark: parseFloat(b.hallmark || 0),
    cgst: parseFloat(b.cgst || 0),
    sgst: parseFloat(b.sgst || 0),
    igst: parseFloat(b.igst || 0),
    isIgst: parseFloat(b.igst || 0) > 0,
    oldValue: parseFloat(b.old_amount || 0),
    oldWt: parseFloat(b.old_weight || 0),
    oldValueDirect: parseFloat(b.old_value_direct || 0),
    oldSettlementMode: b.old_settlement_mode || 'none',
    oldPurchaseVoucherNo: b.old_purchase_voucher_no || '',
    oldPurchaseVoucherDate: b.old_purchase_voucher_date || '',
    oldVoucherRateUsed: b.old_voucher_rate_used || 'saved',
    oldMetalRawValue: parseFloat(b.old_metal_raw_value || 0),
    oldDeductPercent: parseFloat(b.old_deduct_percent || 0),
    oldDeductAmount: parseFloat(b.old_deduct_amount || 0),
    advance: parseFloat(b.advance || 0),
    discount: parseFloat(b.discount || 0),
    roundOff: parseFloat(b.round_off || 0),
    finalAmount: parseFloat(b.grand_total) || 0,
    transactionType: b.transaction_type || 'payable',
    rate10gm: parseFloat(b.metal_rate || 0),
    makingRate: parseFloat(b.making_rate || 0),
    payment: b.payment_method?.toUpperCase() || 'CASH',
    paidCash: b.payment_method === 'cash' ? parseFloat(b.grand_total) || 0 : 0,
    paidOnline: b.payment_method !== 'cash' ? parseFloat(b.grand_total) || 0 : 0,
    advanceHistory: (b.advance_payments || []).map(adv => ({
      receiptNo: adv.receipt_no || '',
      amount: parseFloat(adv.amount) || 0,
      paymentMode: adv.payment_mode || 'cash',
      date: adv.payment_date || '',
      notes: adv.notes || '',
      status: adv.status || 'active',
      isRefund: adv.is_refund || false,
    })),
    // Credit note usages for reprint (comes from API via get_credit_note_usages serializer method)
    creditNoteUsages: (b.credit_note_usages || []).map(u => ({
      credit_note_no: u.credit_note_no || '',
      amount_used: parseFloat(u.amount_used || 0),
      reason: u.reason || '',
      created_at: u.created_at || '',
    })),
    status: 'Paid',
    date: b.created_at || new Date().toISOString()
  }), []);

  const fetchBills = useCallback(async (currentPage, searchQuery, typeF) => {
    try {
      setLoading(true);
      const queryParams = `?page=${currentPage}${searchQuery ? '&search=' + encodeURIComponent(searchQuery) : ''}`;
      
      let allResults = [];
      let total = 0;

      if (typeF === 'All' || typeF === 'Invoice') {
        try {
          const invRes = await api.get(`/billing/invoices/${queryParams}`);
          const invData = extractList(invRes.data);
          allResults = [...allResults, ...invData.map(b => mapBill(b, 'Invoice'))];
          // console.log(allResults);
          total += invRes.data?.count || invData.length;
        } catch (e) {
          console.error('Failed to fetch invoices:', e);
        }
      }

      if (typeF === 'All' || typeF === 'Estimate') {
        try {
          const estRes = await api.get(`/billing/estimates/${queryParams}`);
          const estData = extractList(estRes.data);
          // console.log(estData);
          allResults = [...allResults, ...estData.map(b => mapBill(b, 'Estimate'))];
          total += estRes.data?.count || estData.length;
        } catch (e) {
          console.error('Failed to fetch estimates:', e);
        }
      }

      setBills(allResults.sort((a, b) => new Date(b.date) - new Date(a.date)));
      setTotalCount(total);
      setTotalPages(Math.max(1, Math.ceil(total / 50)));

    } catch (err) {
      console.error('Failed to load bills', err);
      setBills([]);
    } finally {
      setLoading(false);
    }
  }, [mapBill]);

  // Debounce API calls when search or filters change
  useEffect(() => {
    const delay = setTimeout(() => {
      fetchBills(page, search, typeFilter);
    }, 400);
    return () => clearTimeout(delay);
  }, [page, search, typeFilter, fetchBills]);

  // Re-fetch when this tab regains focus or the global refresh fires
  useTabRefresh(() => fetchBills(page, search, typeFilter), isActive);

  const { openTab } = useTabs();

  /* Modals */
  const [viewBill, setViewBill] = useState(null);
  const [deleteBill, setDeleteBill] = useState(null);
  const [editBill, setEditBill] = useState(null);
  const [printData, setPrintData] = useState(null);

  const handleEditConfirm = (b) => {
    const bType = b.billType === 'Estimate' ? 'Estimate' : 'Invoice';
    openTab(`/billing?id=edit-bill-${b.dbId}&bill_id=${b.dbId}&type=${bType}&edit=true`, `Edit Bill ${b.id}`);
  };

  const statuses = ['All', 'Paid', 'Pending', 'Partial', 'Cancelled'];
  const types = ['All', 'Invoice', 'Estimate'];

  /* Filtered Bills — local date/status filtering */
  const filtered = useMemo(() => {
    return bills.filter(b => {
      const matchStatus = statusFilter === 'All' || b.status === statusFilter;
      const matchDateFrom = !dateFrom || b.date >= dateFrom;
      const matchDateTo = !dateTo || b.date <= dateTo;
      return matchStatus && matchDateFrom && matchDateTo;
    });
  }, [bills, statusFilter, dateFrom, dateTo]);

  /* Stats */
  const stats = useMemo(() => ({
    total: bills.length,
    totalAmount: bills.filter(b => b.status !== 'Cancelled').reduce((s, b) => s + b.finalAmount, 0),
    paid: bills.filter(b => b.status === 'Paid').length,
    pending: bills.filter(b => b.status === 'Pending').length,
  }), [bills]);

  /* Actions */
  const handleDelete = async (id) => {
    try {
      const bill = bills.find(b => b.id === id);
      if (!bill) return;
      if (bill.billType === 'Invoice') {
        await api.delete(`/billing/invoices/${bill.dbId}/`);
      } else {
        await api.delete(`/billing/estimates/${bill.dbId}/`);
      }
      setBills(prev => prev.filter(b => b.id !== id));
    } catch (err) {
      console.error('Delete failed:', err);
      alert("Failed to delete bill from server");
    }
  };

  const handlePrint = (bill) => {
    let oldMetal = null;
    if (bill.oldSettlementMode === 'weight' && bill.oldWt > 0) {
      oldMetal = {
        weight: bill.oldWt,
        value: bill.oldValue,
        mode: 'weight',
        rawValue: bill.oldMetalRawValue || bill.oldValue,
        deductPct: bill.oldDeductPercent || 0,
        deductAmt: bill.oldDeductAmount || 0,
      };
    } else if (bill.oldSettlementMode === 'value' && bill.oldValueDirect > 0) {
      oldMetal = {
        weight: 0,
        value: bill.oldValueDirect,
        mode: 'value',
        rawValue: bill.oldValueDirect,
        deductPct: 0,
        deductAmt: 0,
      };
    } else if (bill.oldSettlementMode === 'voucher') {
      oldMetal = {
        weight: bill.oldWt,
        value: bill.oldValue,
        mode: 'voucher',
        rawValue: bill.oldMetalRawValue || bill.oldValue,
        deductPct: bill.oldDeductPercent || 0,
        deductAmt: bill.oldDeductAmount || 0,
        voucherNo: bill.oldPurchaseVoucherNo,
        voucherDate: bill.oldPurchaseVoucherDate,
        voucherValue: bill.oldValue,
        directValue: 0,
        rateUsed: bill.oldVoucherRateUsed,
      };
    } else if (bill.oldSettlementMode === 'both') {
      oldMetal = {
        weight: bill.oldWt,
        value: bill.oldValue,
        mode: 'both',
        rawValue: bill.oldMetalRawValue || bill.oldValue,
        deductPct: bill.oldDeductPercent || 0,
        deductAmt: bill.oldDeductAmount || 0,
        voucherNo: bill.oldPurchaseVoucherNo,
        voucherDate: bill.oldPurchaseVoucherDate,
        voucherValue: Math.max(0, bill.oldValue - bill.oldValueDirect),
        directValue: bill.oldValueDirect,
        rateUsed: bill.oldVoucherRateUsed,
      };
    } else if (bill.oldValue > 0) {
      // Legacy fallback
      oldMetal = { weight: bill.oldWt, value: bill.oldValue, mode: 'weight', rawValue: bill.oldValue, deductPct: 0, deductAmt: 0 };
    }
    
    const docData = {
        template: shop?.pdf_template || 'classic',
        shop: {
            name: shop?.name || 'My Jewellery Shop',
            address: shop?.address || '',
            phone: shop?.phone || '',
            email: shop?.email || '',
            gst_number: shop?.gst_number || '',
            pan_number: shop?.pan_number || '',
            watermark_logo_url: shop?.watermark_logo || null,
        },
        docType: bill.billType === 'Invoice' ? 'TAX INVOICE' : 'ESTIMATE',
        theme: bill.metal.toLowerCase() === 'silver' ? 'silver' : 'gold',
        customer: { name: bill.customer, phone: bill.phone, address: bill.address },
        meta: { number: bill.id, date: new Date(bill.date).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true }) },
        rates: { rate10gm: bill.rate10gm, makingCharge: bill.makingCharge, makingRate: bill.makingRate, makingPerGm: bill.makingRate },
        items: bill.items,
        oldMetal,
        totals: {
            weightTotal: bill.weightTotal,
            makingTotal: bill.makingTotal,
            subtotal: bill.subtotal,
            cgst: bill.cgst,
            sgst: bill.sgst,
            igst: bill.igst,
            isIgst: bill.isIgst,
            gstRate: shop?.default_gst_rate || 3,
            igstRate: shop?.default_igst_rate || 3,
            otherCharges: bill.otherCharges,
            hallmark: bill.hallmark,
            advance: bill.advance,
            discount: bill.discount,
            roundOff: bill.roundOff,
            finalAmount: bill.finalAmount,
            amountInWords: amountWords(bill.finalAmount),
            transactionType: bill.transactionType || 'payable',
            creditApplied: bill.creditApplied,
        },
        payment: { amounts: [
            { mode: 'CASH', amount: bill.paidCash },
            { mode: 'ONLINE', amount: bill.paidOnline }
        ].filter(x => x.amount > 0) },
        advanceHistory: bill.advanceHistory || [],
        // Pass credit note usages for display in the PDF
        creditNoteUsages: bill.creditNoteUsages || [],
    };

    setPrintData(docData);
  };

  const clearFilters = () => {
    setSearch(''); setStatusFilter('All'); setTypeFilter('All'); setDateFrom(''); setDateTo('');
  };

  const billColumns = useMemo(() => [
    { label: 'Bill / Invoice No', key: 'id' },
    { label: 'Date', key: 'date' },
    { label: 'Customer Name', key: 'customer' },
    { label: 'Customer Phone', key: 'phone' },
    { label: 'Bill Type', key: 'billType' },
    { label: 'Metal Type', key: 'metal' },
    { label: 'Total Weight (g)', key: 'weightTotal' },
    { label: 'Subtotal (₹)', key: 'subtotal' },
    { label: 'Advance (₹)', key: 'advance' },
    { label: 'Discount (₹)', key: 'discount' },
    { label: 'Grand Total (₹)', key: 'finalAmount' },
    { label: 'Payment Method', key: 'payment' },
    { label: 'Status', key: 'status' },
    { label: 'Due Balance (₹)', key: 'balanceDue' }
  ], []);

  const hasActiveFilters = search || statusFilter !== 'All' || typeFilter !== 'All' || dateFrom || dateTo;

  return (
    <div className="animate-fade-in">
      <div className="page-header">
        <div className="page-header__top">
          <h1 className="page-header__title">Bills List</h1>
          <div className="page-header__actions">
            <ExportButton
              data={filtered}
              columns={billColumns}
              filename="Bills"
              sheetName="Bills"
            />
            <button className="btn btn--primary" onClick={() => navigate('/billing')}><i className="fa-solid fa-plus"></i> New Bill</button>
          </div>
        </div>
        <p className="page-header__subtitle">View, search, and manage all invoices & estimates.</p>
      </div>

      <div className="stats-grid stagger" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', marginBottom: 'var(--space-4)' }}>
        {[
          { label: 'Total Bills', value: stats.total, icon: 'fa-file-invoice', color: 'primary' },
          { label: 'Total Revenue', value: fmtInt(stats.totalAmount), icon: 'fa-indian-rupee-sign', color: 'success' },
          { label: 'Paid', value: stats.paid, icon: 'fa-check', color: 'success' },
          { label: 'Pending', value: stats.pending, icon: 'fa-clock', color: 'warning' },
        ].map((s, i) => (
          <div className="card animate-fade-in-up" style={{ padding: 'var(--space-4)' }} key={i}>
            <div className="card__header" style={{ marginBottom: 0 }}>
              <div>
                <div className="card__value" style={{ fontSize: 'var(--text-xl)' }}>{s.value}</div>
                <div className="card__label">{s.label}</div>
              </div>
              <div className={`card__icon card__icon--${s.color}`} style={{ width: 36, height: 36 }}><i className={`fa-solid ${s.icon}`}></i></div>
            </div>
          </div>
        ))}
      </div>

      <div className="data-table-wrapper animate-fade-in-up">
        <div style={{ padding: 'var(--space-4) var(--space-5)', borderBottom: '1px solid var(--border-primary)' }}>
          <div style={{ display: 'flex', gap: 'var(--space-3)', alignItems: 'flex-end', flexWrap: 'wrap' }}>
            <div style={{ flex: '1 1 260px', minWidth: 200 }}>
              <label className="form-label" style={{ marginBottom: 4 }}>Search</label>
              <div style={{ position: 'relative' }}>
                <i className="fa-solid fa-magnifying-glass" style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', fontSize: 'var(--text-xs)', pointerEvents: 'none' }}></i>
                <input className="form-input" type="text" placeholder="Invoice #, customer, phone..." value={search} onChange={e => setSearch(e.target.value)} style={{ paddingLeft: 34, height: 36, fontSize: 'var(--text-sm)' }} id="bills-search" />
              </div>
            </div>
            <div style={{ minWidth: 130 }}>
              <label className="form-label" style={{ marginBottom: 4 }}>Status</label>
              <select className="form-input form-select" value={statusFilter} onChange={e => setStatusFilter(e.target.value)} style={{ height: 36, fontSize: 'var(--text-sm)' }}>
                {statuses.map(s => <option key={s}>{s}</option>)}
              </select>
            </div>
            <div style={{ minWidth: 130 }}>
              <label className="form-label" style={{ marginBottom: 4 }}>Type</label>
              <select className="form-input form-select" value={typeFilter} onChange={e => setTypeFilter(e.target.value)} style={{ height: 36, fontSize: 'var(--text-sm)' }}>
                {types.map(t => <option key={t}>{t}</option>)}
              </select>
            </div>
            <div style={{ minWidth: 140 }}>
              <label className="form-label" style={{ marginBottom: 4 }}>From Date</label>
              <input className="form-input" type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} style={{ height: 36, fontSize: 'var(--text-sm)' }} />
            </div>
            <div style={{ minWidth: 140 }}>
              <label className="form-label" style={{ marginBottom: 4 }}>To Date</label>
              <input className="form-input" type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} style={{ height: 36, fontSize: 'var(--text-sm)' }} />
            </div>
            {hasActiveFilters && (
              <button className="btn btn--ghost btn--sm" onClick={clearFilters} style={{ height: 36 }}>
                <i className="fa-solid fa-xmark"></i> Clear
              </button>
            )}
          </div>
          <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', marginTop: 'var(--space-2)' }}>
            Showing {filtered.length} of {totalCount} bills
            {hasActiveFilters && <span style={{ color: 'var(--color-primary)', marginLeft: 8 }}>(filtered)</span>}
          </div>
        </div>

        <table className="data-table">
          <thead>
            <tr>
              <th>Invoice #</th>
              <th>Customer</th>
              <th>Type</th>
              <th className="col-hide-md">Metal</th>
              <th className="col-hide-sm">Items</th>
              <th>Amount</th>
              <th className="col-hide-md">Advance</th>
              <th className="col-hide-lg">Payment</th>
              <th>Status</th>
              <th className="col-hide-md">Date</th>
              <th style={{ textAlign: 'center' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={11}>
                  <div style={{ textAlign: 'center', padding: 'var(--space-8)' }}>
                    <div className="spinner"></div>
                    <div style={{ marginTop: 'var(--space-2)', color: 'var(--text-secondary)' }}>Loading bills...</div>
                  </div>
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={11}>
                  <div className="empty-state" style={{ padding: 'var(--space-8)' }}>
                    <i className="empty-state__icon fa-solid fa-file-circle-xmark"></i>
                    <div className="empty-state__title">No bills found</div>
                    <div className="empty-state__text">Try adjusting your search or filters</div>
                    {hasActiveFilters && (
                      <button className="btn btn--ghost btn--sm" onClick={clearFilters} style={{ marginTop: 'var(--space-3)' }}>Clear all filters</button>
                    )}
                  </div>
                </td>
              </tr>
            ) : filtered.map(bill => (
              <tr key={bill.id} style={{ cursor: 'pointer' }} onClick={() => setViewBill(bill)}>
                <td style={{ fontWeight: 600, color: 'var(--color-primary-hover)', whiteSpace: 'nowrap' }} title={bill.id}>{shortNo(bill.id)}</td>
                <td>
                  <div style={{ fontWeight: 500 }}>{bill.customer}</div>
                  <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>{bill.phone}</div>
                </td>
                <td><span className={`badge badge--${bill.billType === 'Invoice' ? 'primary' : 'info'}`} style={{ fontSize: '0.6rem' }}>{bill.billType}</span></td>
                <td className="col-hide-md" style={{ fontSize: 'var(--text-sm)' }}>{bill.metal}</td>
                <td className="col-hide-sm" style={{ fontWeight: 500 }}>{(bill.items || []).length}</td>
                <td style={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{fmtInt(bill.finalAmount)}</td>
                <td className="col-hide-md" onClick={e => e.stopPropagation()}>
                  <AdvanceHoverCell advance={bill.advance} advanceHistory={bill.advanceHistory} grandTotal={bill.finalAmount} />
                </td>
                <td className="col-hide-lg" style={{ fontSize: 'var(--text-sm)' }}>{bill.payment}</td>
                <td>{statusBadge(bill.status)}</td>
                <td className="col-hide-md" style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>{new Date(bill.date).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: true })}</td>
                <td onClick={e => e.stopPropagation()} style={{ textAlign: 'center' }}>
                  <div className="flex gap-2" style={{ justifyContent: 'center' }}>
                    <button className="btn btn--ghost btn--sm btn--icon" title="View" onClick={() => setViewBill(bill)}><i className="fa-solid fa-eye"></i></button>
                    <button className="btn btn--ghost btn--sm btn--icon" title="Edit Bill" onClick={() => setEditBill(bill)}><i className="fa-solid fa-pen-to-square"></i></button>
                    <button className="btn btn--ghost btn--sm btn--icon" title="Print" onClick={() => handlePrint(bill)}><i className="fa-solid fa-print"></i></button>
                    <button className="btn btn--ghost btn--sm btn--icon" title="Delete" style={{ color: 'var(--color-danger)' }} onClick={() => setDeleteBill(bill)}><i className="fa-solid fa-trash-can"></i></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {totalPages > 1 && (
          <div className="flex justify-center" style={{ padding: 'var(--space-4)', borderTop: '1px solid var(--border-soft)' }}>
            <div className="flex items-center" style={{ gap: 'var(--space-2)' }}>
              <button className="btn btn--ghost btn--sm" disabled={page <= 1} onClick={() => setPage(p => Math.max(1, p - 1))}>
                <i className="fa-solid fa-chevron-left"></i> Previous
              </button>
              <span style={{ fontSize: 'var(--text-sm)', color: 'var(--text-secondary)' }}>
                Page {page} of {totalPages} <span style={{ opacity: 0.5 }}>({totalCount} records)</span>
              </span>
              <button className="btn btn--ghost btn--sm" disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}>
                Next <i className="fa-solid fa-chevron-right"></i>
              </button>
            </div>
          </div>
        )}
      </div>

      {viewBill && <BillDetailModal bill={viewBill} onClose={() => setViewBill(null)} onPrint={() => { setViewBill(null); handlePrint(viewBill); }} onEdit={(bill) => setEditBill(bill)} />}
      {editBill && <EditBillModal bill={editBill} onClose={() => setEditBill(null)} onConfirm={handleEditConfirm} />}
      {deleteBill && <DeleteModal bill={deleteBill} onClose={() => setDeleteBill(null)} onConfirm={handleDelete} />}
      <PrintPreviewModal isOpen={!!printData} data={printData} onClose={() => setPrintData(null)} />
    </div>
  );
}

