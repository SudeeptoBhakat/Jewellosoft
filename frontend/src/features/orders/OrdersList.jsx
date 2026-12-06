import { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import api, { extractList } from '../../lib/axios';
import PrintPreviewModal from '../pdfs/PrintPreviewModal';
import ExportButton from '../../components/elements/ExportButton';
import { useAuth } from '../../contexts/AuthContext';
import { useTabs } from '../../contexts/TabContext';
import { verifyAdminPassword } from '../../services/authService';
import { toast } from '../../utils/toast';
import { shortNo } from '../../utils/formatters';
import '../auth/auth.css';

/* ─── Item Status Pipeline ─── */
const ITEM_STATUSES = [
  { key: 'created', label: 'Created', icon: 'fa-file', color: 'info' },
  { key: 'processing', label: 'Processing', icon: 'fa-spinner', color: 'info' },
  { key: 'karigar_assigned', label: 'Karigar Assigned', icon: 'fa-user-tag', color: 'warning' },
  { key: 'in_progress', label: 'In Progress', icon: 'fa-hammer', color: 'warning' },
  { key: 'hallmarking', label: 'Hallmarking', icon: 'fa-stamp', color: 'primary' },
  { key: 'ready', label: 'Ready for delivery', icon: 'fa-box-open', color: 'success' },
  { key: 'complete', label: 'Complete', icon: 'fa-check-circle', color: 'success' },
  { key: 'cancelled', label: 'Cancelled', icon: 'fa-ban', color: 'danger' },
];

const getStatusIdx = (key) => ITEM_STATUSES.findIndex(s => s.key === key);
const getStatusInfo = (key) => ITEM_STATUSES.find(s => s.key === key) || ITEM_STATUSES[0];
const getNextStatus = (key) => {
  const idx = getStatusIdx(key);
  if (idx < ITEM_STATUSES.length - 2) return ITEM_STATUSES[idx + 1].key; // Stop before cancelled
  return key;
};
const getProgress = (key) => {
  if (key === 'cancelled') return 0;
  const idx = getStatusIdx(key);
  return Math.round(((idx + 1) / (ITEM_STATUSES.length - 1)) * 100);
};

const fmt = (v) => '₹' + Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtInt = (v) => '₹' + Number(v || 0).toLocaleString('en-IN');

import { amountWords } from '../../utils/billingCalcEngine';
import useTabRefresh from '../../hooks/useTabRefresh';

/* ─── Order Status Colors ─── */
const orderStatusMap = { pending: 'warning', in_progress: 'info', completed: 'success', delivered: 'primary', cancelled: 'danger' };

/* ─── Derive order status from item statuses ─── */
function deriveOrderStatus(items, originalStatus) {
  if (originalStatus === 'cancelled' || originalStatus === 'delivered' || originalStatus === 'completed') return originalStatus;
  if (!items || items.length === 0) return originalStatus || 'pending';
  if (items.every(i => i.status === 'complete')) return 'completed';
  if (items.some(i => i.status !== 'created')) return 'in_progress';
  return 'pending';
}

function AdvanceHoverCell({ order }) {
  const [open, setOpen] = useState(false);
  const [placement, setPlacement] = useState('bottom');
  const cellRef = useRef(null);
  const bookingAdv = parseFloat(order.advance || 0);
  const receipts = order.advance_payments || [];
  const activeReceipts = receipts.filter(r => r.status === 'active' && !r.is_refund);
  const refundReceipts = receipts.filter(r => r.status === 'active' && r.is_refund);
  const sumReceipts = activeReceipts.reduce((s, r) => s + parseFloat(r.amount || 0), 0) - refundReceipts.reduce((s, r) => s + parseFloat(r.amount || 0), 0);
  const totalAdv = bookingAdv + sumReceipts;
  const grandTotal = parseFloat(order.grand_total || 0);
  const balanceDue = Math.max(0, grandTotal - totalAdv);
  const totalCount = (bookingAdv > 0 ? 1 : 0) + receipts.length;

  if (totalAdv <= 0 && totalCount === 0) {
    return <span style={{ color: 'var(--text-muted)' }}>—</span>;
  }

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
      {totalCount > 1 && (
        <span className="advance-badge">
          {totalCount} adv
        </span>
      )}
      {totalCount === 1 && (
        <i className="fa-solid fa-circle-info" style={{ fontSize: '0.7rem', color: 'var(--text-muted)', opacity: 0.7 }} />
      )}
      {open && (
        <div className={`advance-popover advance-popover--${placement}`} onClick={e => e.stopPropagation()}>
          <div className="advance-popover__header">
            <div className="advance-popover__title">
              <i className="fa-solid fa-receipt" style={{ color: 'var(--color-primary)' }} />
              Advance Breakdown ({totalCount})
            </div>
            <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
              Total: {fmtInt(totalAdv)}
            </span>
          </div>

          <div className="advance-popover__list">
            {bookingAdv > 0 && (
              <div className="advance-popover__item">
                <div>
                  <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>Booking Advance</div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: 2 }}>
                    {order.created_at ? new Date(order.created_at).toLocaleDateString('en-IN') : 'Order Date'} • Booking
                  </div>
                </div>
                <div style={{ fontWeight: 700, color: 'var(--color-success)' }}>
                  +{fmt(bookingAdv)}
                </div>
              </div>
            )}
            {receipts.map((adv, idx) => {
              const isCancelled = adv.status === 'cancelled';
              const isRefund = adv.is_refund;
              return (
                <div
                  key={adv.id || idx}
                  className="advance-popover__item"
                  style={{ opacity: isCancelled ? 0.5 : 1 }}
                >
                  <div>
                    <div style={{ fontWeight: 600, color: isCancelled ? 'var(--text-muted)' : 'var(--text-primary)', textDecoration: isCancelled ? 'line-through' : 'none' }}>
                      {adv.receipt_no || `Advance #${idx + 1}`}
                    </div>
                    <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: 2 }}>
                      {adv.payment_date ? new Date(adv.payment_date).toLocaleDateString('en-IN') : '—'} • <span style={{ textTransform: 'uppercase' }}>{adv.payment_mode || 'Cash'}</span>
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
            })}
          </div>

          <div className="advance-popover__footer">
            <div className="flex justify-between" style={{ color: 'var(--text-secondary)' }}>
              <span>Total Advance</span>
              <span style={{ fontWeight: 700, color: 'var(--color-accent)' }}>{fmt(totalAdv)}</span>
            </div>
            {grandTotal > 0 && (
              <div className="flex justify-between" style={{ color: 'var(--text-muted)' }}>
                <span>Balance Due</span>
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

<<<<<<< HEAD
function OrderDetailModal({ order, onClose, onPrint, onPrintKarigarNote, onUpdateItemStatus, onAddToInventory, onEdit }) {
=======
function OrderDetailModal({ order, onClose, onPrint, onPrintKarigarNote, onUpdateItemStatus, onAddToInventory }) {
>>>>>>> 440271d24b871773b4b442a48eb0e12893cebbbb
  if (!order) return null;
  const totalWeight = order.items?.reduce((s, i) => s + parseFloat(i.expected_weight || 0), 0) || 0;
  const allComplete = order.items?.every(i => i.status === 'complete');
  const orderProg = order.items && order.items.length > 0 ? Math.round(order.items.reduce((s, i) => s + getProgress(i.status), 0) / order.items.length) : 0;
  const orderSt = deriveOrderStatus(order.items, order.order_status);

  const bookingAdv = parseFloat(order.advance || 0);
  const receipts = order.advance_payments || [];
  const activeReceipts = receipts.filter(r => r.status === 'active' && !r.is_refund);
  const refundReceipts = receipts.filter(r => r.status === 'active' && r.is_refund);
  const sumReceipts = activeReceipts.reduce((s, r) => s + parseFloat(r.amount || 0), 0) - refundReceipts.reduce((s, r) => s + parseFloat(r.amount || 0), 0);
  const totalAdv = bookingAdv + sumReceipts;
  const grandTotal = parseFloat(order.grand_total || 0);
  const balanceDue = Math.max(0, grandTotal - totalAdv);

  const hasAdvances = totalAdv > 0 || receipts.length > 0;
  const hasVoucher = (order.old_settlement_mode === 'voucher' || order.old_settlement_mode === 'both') && order.old_purchase_voucher_no;
  const hasOldMetal = order.old_settlement_mode && order.old_settlement_mode !== 'none' && (parseFloat(order.old_amount || 0) > 0 || parseFloat(order.old_weight || 0) > 0 || parseFloat(order.old_value_direct || 0) > 0);
  const hasCreditNotes = (order.credit_note_usages && order.credit_note_usages.length > 0) || parseFloat(order.credit_applied || 0) > 0;

  return (
    <>
      <div className="overlay" onClick={onClose} />
      <div className="modal" style={{ maxWidth: 860, maxHeight: '94vh', overflow: 'auto' }}>
        <div className="modal__header" style={{ position: 'sticky', top: 0, background: 'var(--bg-card)', zIndex: 10 }}>
          <div>
            <h2 className="modal__title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <i className="fa-solid fa-box" style={{ color: 'var(--color-warning)' }}></i>
              {order.order_no}
            </h2>
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 2 }}>
              {order.metal_type} Order • {order.priority} Priority • {new Date(order.created_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true })}
            </div>
          </div>
          <div className="flex gap-2">
            <span className={`badge badge--${orderStatusMap[orderSt] || 'info'}`} style={{ textTransform: 'capitalize' }}>{orderSt.replace('_', ' ')}</span>
            <button className="btn btn--outline btn--sm" onClick={onPrintKarigarNote} title="Print Karigar Work Note" style={{ gap: 6 }}>
              <i className="fa-solid fa-user-gear"></i> Karigar Note
            </button>
            <button className="btn btn--ghost btn--sm" onClick={onPrint} title="Print Order Invoice"><i className="fa-solid fa-print"></i></button>
            <button className="btn btn--ghost btn--sm btn--icon" onClick={onClose}><i className="fa-solid fa-xmark"></i></button>
          </div>
        </div>

        <div style={{ padding: 'var(--space-5)' }}>
          <div style={{ marginBottom: 'var(--space-5)' }}>
            <div className="flex justify-between" style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginBottom: 6 }}>
              <span>Overall Progress</span>
              <span style={{ fontWeight: 600, color: allComplete ? 'var(--color-accent)' : 'var(--color-primary)' }}>{orderProg}%</span>
            </div>
            <div style={{ height: 8, background: 'var(--bg-surface)', borderRadius: 'var(--radius-full)', overflow: 'hidden' }}>
              <div style={{ height: '100%', width: `${orderProg}%`, background: allComplete ? 'var(--color-accent)' : 'var(--color-primary)', borderRadius: 'var(--radius-full)', transition: 'width 0.5s ease' }} />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-4)', marginBottom: 'var(--space-5)' }}>
            <div style={{ background: 'var(--bg-surface)', borderRadius: 'var(--radius-md)', padding: 'var(--space-4)', border: '1px solid var(--border-primary)' }}>
              <div style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 'var(--space-2)' }}>Customer</div>
              <div style={{ fontWeight: 600, fontSize: 'var(--text-md)', marginBottom: 4 }}>{order.customer_detail?.name || 'Walk-in'}</div>
              <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-secondary)' }}><i className="fa-solid fa-phone" style={{ marginRight: 6, opacity: 0.5 }}></i>{order.customer_detail?.phone || '—'}</div>
              <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-tertiary)', marginTop: 2 }}><i className="fa-solid fa-location-dot" style={{ marginRight: 6, opacity: 0.5 }}></i>{order.customer_detail?.address || '—'}</div>
            </div>
            <div style={{ background: 'var(--bg-surface)', borderRadius: 'var(--radius-md)', padding: 'var(--space-4)', border: '1px solid var(--border-primary)' }}>
              <div style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 'var(--space-2)' }}>Details</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px 16px', fontSize: 'var(--text-sm)' }}>
                <span style={{ color: 'var(--text-muted)' }}>Worker</span><span style={{ textAlign: 'right', fontWeight: 500 }}>{order.worker?.split('—')[0]?.trim() || '—'}</span>
                <span style={{ color: 'var(--text-muted)' }}>Metal</span><span style={{ textAlign: 'right', fontWeight: 500, textTransform: 'capitalize' }}>{order.metal_type} @ {fmt(order.metal_rate)}/g</span>
                <span style={{ color: 'var(--text-muted)' }}>Delivery</span><span style={{ textAlign: 'right', fontWeight: 600 }}>{order.delivery_date ? new Date(order.delivery_date).toLocaleDateString() : '—'}</span>
                <span style={{ color: 'var(--text-muted)' }}>Items</span><span style={{ textAlign: 'right', fontWeight: 500 }}>{order.items?.length || 0}</span>
              </div>
            </div>
          </div>

          {(order.design_notes || (order.images && order.images.length > 0)) && (
            <div style={{ background: 'var(--bg-surface)', borderRadius: 'var(--radius-md)', padding: 'var(--space-3) var(--space-4)', marginBottom: 'var(--space-5)', border: '1px solid var(--border-primary)' }}>
              {order.design_notes && (
                <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-secondary)', lineHeight: 1.6, marginBottom: (order.images && order.images.length > 0) ? 'var(--space-3)' : 0 }}>
                  <i className="fa-solid fa-palette" style={{ marginRight: 6, opacity: 0.5 }}></i>
                  <strong>Design Notes:</strong> {order.design_notes}
                </div>
              )}
              {order.images && order.images.length > 0 && (
                <div style={{ paddingTop: order.design_notes ? 'var(--space-3)' : 0, borderTop: order.design_notes ? '1px dashed var(--border-primary)' : 'none' }}>
                  <div style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--text-muted)', marginBottom: 'var(--space-2)' }}>ATTACHED IMAGES</div>
                  <div style={{ display: 'flex', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
                    {order.images.map((img) => (
                      <a key={img.id} href={img.image} target="_blank" rel="noreferrer" style={{ display: 'block', width: 80, height: 80, borderRadius: 'var(--radius-sm)', overflow: 'hidden', border: '1px solid var(--border-primary)', backgroundColor: 'var(--bg-card)' }}>
                        <img src={img.image} alt="Design Ref" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          <div style={{ marginBottom: 'var(--space-4)' }}>
            <div style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 'var(--space-3)' }}>
              Item Status Tracking
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
              {order.items?.map((item, idx) => {
                const si = getStatusInfo(item.status);
                const prog = getProgress(item.status);
                const isComplete = item.status === 'complete';
                const hasInventory = !!item.inventory_item;

                const mainStatuses = ITEM_STATUSES.filter(st => st.key !== 'cancelled');

                return (
                  <div key={item.id} style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-primary)', borderRadius: 'var(--radius-md)', padding: 'var(--space-4)', transition: 'all 150ms ease' }}>
                    <div className="flex justify-between" style={{ marginBottom: 'var(--space-2)' }}>
                      <div>
                        <div style={{ fontWeight: 600, fontSize: 'var(--text-base)' }}>{idx + 1}. {item.product_name}</div>
                        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 2 }}>
                          {item.expected_weight}g • {fmt(item.total)} • {item.size && `Size: ${item.size}`} {item.design_remarks && `• ${item.design_remarks}`}
                        </div>
                        {(item.karigar_name || item.estimate_date || item.urgency_note) && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', marginTop: 6, flexWrap: 'wrap', fontSize: 'var(--text-xs)' }}>
                            {item.karigar_name && (
                              <span style={{ color: 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                <i className="fa-solid fa-user-gear" style={{ opacity: 0.6, fontSize: '0.7rem' }}></i>
                                Karigar: <strong>{item.karigar_name}</strong>
                              </span>
                            )}
                            {item.estimate_date && (
                              <span style={{ color: 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                <i className="fa-solid fa-calendar-day" style={{ opacity: 0.6, fontSize: '0.7rem' }}></i>
                                Est: <strong>{new Date(item.estimate_date).toLocaleDateString('en-IN')}</strong>
                              </span>
                            )}
                            {item.urgency_note && (
                              <span style={{ color: '#b45309', backgroundColor: '#fef3c7', padding: '1px 6px', borderRadius: 2, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                <i className="fa-solid fa-triangle-exclamation" style={{ fontSize: '0.65rem' }}></i>
                                {item.urgency_note}
                              </span>
                            )}
                            <span style={{
                              color: (item.status === 'complete' || item.karigar_note_status === 'completed') ? 'var(--color-success)' : 'var(--text-muted)',
                              fontWeight: 600,
                              fontSize: '0.68rem',
                              marginLeft: 'auto',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 3
                            }}>
                              <i className={`fa-solid ${(item.status === 'complete' || item.karigar_note_status === 'completed') ? 'fa-circle-check' : 'fa-clock'}`}></i>
                              Karigar Note: {(item.status === 'complete' || item.karigar_note_status === 'completed') ? 'Completed' : 'Active'}
                            </span>
                          </div>
                        )}
                      </div>
                      <div style={{ textAlign: 'right', flexShrink: 0 }}>
                        <span className={`badge badge--${si.color}`}>
                          <i className={`fa-solid ${si.icon}`} style={{ fontSize: '0.6rem' }}></i>
                          {si.label}
                        </span>
                      </div>
                    </div>

                    <div style={{ height: 6, background: 'var(--bg-deep)', borderRadius: 'var(--radius-full)', overflow: 'hidden', marginBottom: 'var(--space-3)' }}>
                      <div style={{ height: '100%', width: `${prog}%`, background: isComplete ? 'var(--color-accent)' : `var(--color-${si.color})`, borderRadius: 'var(--radius-full)', transition: 'width 0.4s ease' }} />
                    </div>

                    <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                      {mainStatuses.map((st, si2) => {
                        const currentIdx = getStatusIdx(item.status);
                        const isPast = si2 <= currentIdx;
                        const isCurrent = si2 === currentIdx;
                        return (
                          <div key={st.key} style={{ display: 'flex', alignItems: 'center', gap: 4, flex: 1 }}>
                            <div style={{
                              width: 20, height: 20, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                              fontSize: '0.5rem', fontWeight: 700,
                              background: isPast ? (st.key === 'complete' && isCurrent ? 'var(--color-accent)' : 'var(--color-primary)') : 'var(--bg-deep)',
                              color: isPast ? 'white' : 'transparent',
                              border: isCurrent ? '2px solid var(--color-primary-hover)' : '2px solid transparent',
                              transition: 'all 0.3s ease',
                            }}>
                              <i className="fa-solid fa-check"></i>
                            </div>
                            {si2 < mainStatuses.length - 1 && (
                              <div style={{ flex: 1, height: 2, background: isPast && si2 < currentIdx ? 'var(--color-primary)' : 'var(--bg-deep)', borderRadius: 1, transition: 'background 0.3s ease' }} />
                            )}
                          </div>
                        );
                      })}
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.55rem', color: 'var(--text-muted)', marginTop: 4, paddingLeft: 2 }}>
                      {mainStatuses.map(st => <span key={st.key} style={{ width: `${100 / mainStatuses.length}%`, textAlign: 'center' }}>{st.label.replace(' ', '\n')}</span>)}
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 'var(--space-3)', marginTop: 'var(--space-3)' }}>
                      {isComplete && !hasInventory && (
                        <button className="btn btn--accent btn--sm" onClick={() => onAddToInventory(item)}>
                          <i className="fa-solid fa-plus-circle"></i> Add to Inventory
                        </button>
                      )}
                      {isComplete && hasInventory && (
                        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-success)', fontWeight: 600 }}>
                          <i className="fa-solid fa-check-double" style={{ marginRight: 4 }}></i> In Inventory
                        </div>
                      )}
                      {!isComplete && item.status !== 'cancelled' && (
                        <button className="btn btn--primary btn--sm" onClick={() => onUpdateItemStatus(order.id, item.id, getNextStatus(item.status))} style={{ gap: 6 }}>
                          <i className="fa-solid fa-arrow-right"></i>
                          Advance to {getStatusInfo(getNextStatus(item.status)).label}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {hasAdvances && (
            <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-primary)', borderRadius: 'var(--radius-md)', padding: 'var(--space-4)', marginBottom: 'var(--space-4)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-3)' }}>
                <div style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <i className="fa-solid fa-receipt" style={{ color: 'var(--color-primary)' }} />
                  Advance Payments History
                </div>
                <span style={{ fontSize: 'var(--text-xs)', fontWeight: 700, color: 'var(--color-accent)' }}>
                  Total Collected: {fmt(totalAdv)}
                </span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {bookingAdv > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 10px', background: 'var(--bg-card)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-primary)', fontSize: 'var(--text-sm)' }}>
                    <div>
                      <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>Booking Advance</span>
                      <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginLeft: 8 }}>
                        {order.created_at ? new Date(order.created_at).toLocaleDateString('en-IN') : 'Order Date'} • Booking
                      </span>
                    </div>
                    <div style={{ fontWeight: 700, color: 'var(--color-success)' }}>
                      +{fmt(bookingAdv)}
                    </div>
                  </div>
                )}
                {receipts.map((adv, idx) => (
                  <div key={adv.id || idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 10px', background: 'var(--bg-card)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-primary)', fontSize: 'var(--text-sm)', opacity: adv.status === 'cancelled' ? 0.6 : 1 }}>
                    <div>
                      <span style={{ fontWeight: 600, color: adv.status === 'cancelled' ? 'var(--text-muted)' : 'var(--text-primary)', textDecoration: adv.status === 'cancelled' ? 'line-through' : 'none' }}>
                        {adv.receipt_no || `Advance #${idx + 1}`}
                      </span>
                      <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginLeft: 8 }}>
                        {adv.payment_date ? new Date(adv.payment_date).toLocaleDateString('en-IN') : '—'} • <span style={{ textTransform: 'uppercase' }}>{adv.payment_mode || 'Cash'}</span>
                      </span>
                      {adv.notes && <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-tertiary)', marginLeft: 8 }}>({adv.notes})</span>}
                    </div>
                    <div style={{ fontWeight: 700, color: adv.status === 'cancelled' ? 'var(--text-muted)' : adv.is_refund ? 'var(--color-danger)' : 'var(--color-success)', textDecoration: adv.status === 'cancelled' ? 'line-through' : 'none' }}>
                      {adv.is_refund ? '−' : '+'}{fmt(adv.amount)}
                      {adv.status === 'cancelled' && <span style={{ fontSize: '0.6rem', color: 'var(--color-danger)', marginLeft: 6 }}>[Cancelled]</span>}
                    </div>
                  </div>
                ))}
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
                    <span style={{ fontWeight: 700, color: 'var(--color-primary)' }}>#{order.old_purchase_voucher_no}</span>
                  </div>
                )}
                <div>
                  <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: 'var(--text-xs)' }}>Settlement Mode</span>
                  <span style={{ fontWeight: 600, textTransform: 'capitalize' }}>{order.old_settlement_mode} {order.old_voucher_rate_used ? `(${order.old_voucher_rate_used} rate)` : ''}</span>
                </div>
                {parseFloat(order.old_weight || 0) > 0 && (
                  <div>
                    <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: 'var(--text-xs)' }}>Old Weight</span>
                    <span style={{ fontWeight: 600 }}>{parseFloat(order.old_weight).toFixed(3)}g</span>
                  </div>
                )}
                {parseFloat(order.old_deduct_percent || 0) > 0 && (
                  <div>
                    <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: 'var(--text-xs)' }}>Deduction</span>
                    <span style={{ fontWeight: 600, color: 'var(--color-danger)' }}>{order.old_deduct_percent}% (−{fmt(order.old_deduct_amount)})</span>
                  </div>
                )}
                <div>
                  <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: 'var(--text-xs)' }}>Old Metal Credit</span>
                  <span style={{ fontWeight: 700, color: 'var(--color-danger)' }}>−{fmt(order.old_value_direct || order.old_amount)}</span>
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
                  Total Credit: −{fmt(order.credit_applied)}
                </span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {(order.credit_note_usages || []).map((cn, idx) => (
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
              <div style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 'var(--space-3)' }}>Cost Breakdown</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 'var(--text-sm)' }}>
                <div className="flex justify-between"><span style={{ color: 'var(--text-tertiary)' }}>Total Weight</span><span style={{ fontWeight: 600 }}>{totalWeight.toFixed(3)}g</span></div>
                <div className="flex justify-between"><span style={{ color: 'var(--text-tertiary)' }}>Metal Value Base</span><span style={{ fontWeight: 600 }}>{fmt(parseFloat(order.subtotal || 0) - parseFloat(order.making_total || 0))}</span></div>
                <div className="flex justify-between"><span style={{ color: 'var(--text-tertiary)' }}>Making Charges</span><span style={{ fontWeight: 600 }}>{fmt(order.making_total)}</span></div>
                {parseFloat(order.hallmark || 0) > 0 && <div className="flex justify-between"><span style={{ color: 'var(--text-tertiary)' }}>(+) Hallmark</span><span>{fmt(order.hallmark)}</span></div>}
                {parseFloat(order.others || 0) > 0 && <div className="flex justify-between"><span style={{ color: 'var(--text-tertiary)' }}>(+) Other Charges</span><span>{fmt(order.others)}</span></div>}
              </div>
            </div>
            <div style={{ background: 'var(--bg-surface)', borderRadius: 'var(--radius-md)', padding: 'var(--space-4)', border: '1px solid var(--border-primary)' }}>
              <div style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 'var(--space-3)' }}>Financial Summary</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 'var(--text-sm)' }}>
                <div className="flex justify-between"><span style={{ color: 'var(--text-tertiary)' }}>Grand Total</span><span style={{ fontWeight: 700 }}>{fmtInt(grandTotal)}</span></div>
                {totalAdv > 0 && (
                  <div className="flex justify-between"><span style={{ color: 'var(--text-tertiary)' }}>(−) Total Advance</span><span style={{ fontWeight: 600, color: 'var(--color-accent)' }}>−{fmt(totalAdv)}</span></div>
                )}
                {parseFloat(order.discount || 0) > 0 && (
                  <div className="flex justify-between"><span style={{ color: 'var(--text-tertiary)' }}>(−) Discount</span><span style={{ color: 'var(--color-danger)' }}>−{fmt(order.discount)}</span></div>
                )}
                <div className="flex justify-between" style={{ borderTop: '1px solid var(--border-primary)', paddingTop: 6 }}>
                  <span style={{ fontWeight: 600 }}>Balance Due</span>
                  <span style={{ fontWeight: 700, color: balanceDue > 0 ? 'var(--color-danger)' : 'var(--color-success)' }}>
                    {balanceDue > 0 ? fmtInt(balanceDue) : 'Settled'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div style={{ padding: 'var(--space-4) var(--space-5)', borderTop: '1px solid var(--border-primary)', display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-3)', position: 'sticky', bottom: 0, background: 'var(--bg-card)' }}>
          {order.final_invoice_no ? (
            <span className="badge badge--danger" style={{ alignSelf: 'center', padding: '6px 14px', fontSize: 'var(--text-sm)' }}>
              <i className="fa-solid fa-lock" style={{ marginRight: 6 }}></i>Billed: {order.final_invoice_no}
            </span>
          ) : (
            <button className="btn btn--outline" onClick={() => { onClose(); onEdit(order); }}><i className="fa-solid fa-pen-to-square"></i> Edit Order</button>
          )}
          <button className="btn btn--ghost" onClick={onClose}>Close</button>
          <button className="btn btn--outline" onClick={onPrintKarigarNote}><i className="fa-solid fa-user-gear"></i> Print Karigar Note</button>
          <button className="btn btn--primary" onClick={onPrint}><i className="fa-solid fa-print"></i> Print Order</button>
        </div>
      </div>
    </>
  );
}

function EditOrderModal({ order, onClose, onConfirm }) {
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
      onConfirm(order);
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
            Edit Order Authorization
          </h2>
          <button className="btn btn--ghost btn--sm btn--icon" onClick={onClose}><i className="fa-solid fa-xmark"></i></button>
        </div>
        <div className="modal__body">
          <p style={{ fontSize: 'var(--text-base)', color: 'var(--text-secondary)', marginBottom: 'var(--space-2)' }}>
            Editing order <strong style={{ color: 'var(--text-primary)' }}>{order?.order_no}</strong> for <strong style={{ color: 'var(--text-primary)' }}>{order?.customer_detail?.name || order?.customer_name || 'Customer'}</strong> is password protected.
          </p>
          <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', marginBottom: 'var(--space-4)' }}>
            Enter your admin password to open this order for modification.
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
                id="edit-order-password"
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




/* ═══════════════════════════════════════════
   INVENTORY MODAL
   ═══════════════════════════════════════════ */
function InventoryModal({ item, orderId, onClose, onSuccess }) {
  const [name, setName] = useState(item?.product_name || '');
  const [weight, setWeight] = useState(item?.expected_weight ? String(item.expected_weight) : '');
  const [huid, setHuid] = useState('');
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);
  const [loading, setLoading] = useState(false);

  const handleImageChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      setImageFile(file);
      const reader = new FileReader();
      reader.onload = (ev) => setImagePreview(ev.target.result);
      reader.readAsDataURL(file);
    }
  };

  const handleRemoveImage = () => {
    setImageFile(null);
    setImagePreview(null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim() || !weight || parseFloat(weight) <= 0) return;
    setLoading(true);
    try {
      const pMetal = (item.metal_type || 'gold').toLowerCase();
      const purity = pMetal === 'silver' ? '925' : '22K';
      const parsedWeight = parseFloat(weight);

      const formData = new FormData();
      formData.append('name', name.trim());
      formData.append('barcode', '');
      formData.append('metal_type', pMetal);
      formData.append('purity', purity);
      formData.append('huid', huid.trim().toUpperCase());
      formData.append('net_weight', parsedWeight);
      formData.append('status', 'available');
      if (imageFile) {
        formData.append('image', imageFile);
      }

      const res = await api.post('/inventory/', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      if (orderId) {
        await api.post(`/orders/${orderId}/link-inventory-item/`, {
          item_id: item.id,
          inventory_id: res.data.id,
          product_name: name.trim(),
          net_weight: parsedWeight
        });
      }

      toast.success(`"${name.trim()}" added to inventory.`);
      onSuccess(item.id, res.data.id, name.trim(), parsedWeight, res.data);
    } catch (err) {
      console.error(err);
      toast.error('Failed to add to inventory.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <div className="overlay" style={{ zIndex: 10000 }} onClick={onClose} />
      <div className="modal" style={{ maxWidth: 480, zIndex: 10001 }}>
        <div className="modal__header">
          <h2 className="modal__title">
            <i className="fa-solid fa-boxes-stacked" style={{ color: 'var(--color-secondary)', marginRight: 10 }}></i>
            Add to Inventory
          </h2>
          <button className="btn btn--ghost btn--icon" onClick={onClose}><i className="fa-solid fa-xmark"></i></button>
        </div>
        <form onSubmit={handleSubmit}>
          <div className="modal__body" style={{ padding: 'var(--space-4)' }}>
            <div style={{ display: 'flex', gap: 'var(--space-4)', marginBottom: 'var(--space-4)', alignItems: 'center' }}>
              <div
                onClick={() => document.getElementById('inventory-modal-img')?.click()}
                style={{
                  width: 84,
                  height: 84,
                  borderRadius: 'var(--radius-md)',
                  border: '2px dashed var(--border-hover)',
                  background: 'var(--bg-surface)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  overflow: 'hidden',
                  flexShrink: 0
                }}
              >
                {imagePreview ? (
                  <img src={imagePreview} alt="Preview" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                ) : (
                  <div style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                    <i className="fa-solid fa-camera" style={{ fontSize: '1.2rem', display: 'block', marginBottom: 2 }}></i>
                    <span style={{ fontSize: '0.65rem' }}>Upload</span>
                  </div>
                )}
              </div>
              <input id="inventory-modal-img" type="file" accept="image/*" style={{ display: 'none' }} onChange={handleImageChange} />
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginBottom: 4 }}>
                  {item.metal_type ? item.metal_type.toUpperCase() : 'GOLD'} {item.size ? `• Size: ${item.size}` : ''}
                </div>
                {imagePreview && (
                  <button type="button" className="btn btn--ghost btn--sm" onClick={handleRemoveImage} style={{ fontSize: 'var(--text-xs)', color: 'var(--color-danger)', padding: '2px 6px' }}>
                    <i className="fa-solid fa-trash-can" style={{ marginRight: 4 }}></i> Remove Image
                  </button>
                )}
              </div>
            </div>

            <div className="form-group" style={{ marginBottom: 'var(--space-3)' }}>
              <label className="form-label">Product Name *</label>
              <input
                className="form-input"
                type="text"
                value={name}
                onChange={e => setName(e.target.value)}
                required
                placeholder="Product name"
              />
            </div>

            <div className="form-row" style={{ gridTemplateColumns: '1fr 1fr', marginBottom: 0 }}>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Net Weight (g) *</label>
                <input
                  className="form-input"
                  type="number"
                  step="0.001"
                  min="0.001"
                  value={weight}
                  onChange={e => setWeight(e.target.value)}
                  required
                  placeholder="0.000"
                />
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">HUID (Optional)</label>
                <input
                  className="form-input"
                  type="text"
                  maxLength={6}
                  placeholder="e.g. A1B2C3"
                  value={huid}
                  onChange={e => setHuid(e.target.value.toUpperCase())}
                  style={{ fontFamily: 'monospace', letterSpacing: '0.1em' }}
                />
              </div>
            </div>
          </div>
          <div className="modal__footer">
            <button type="button" className="btn btn--ghost" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn--secondary" disabled={loading || !name.trim() || !weight}>
              {loading ? <i className="fa-solid fa-spinner fa-spin"></i> : <i className="fa-solid fa-check"></i>}
              Save to Stock
            </button>
          </div>
        </form>
      </div>
    </>
  );
}

/* ═══════════════════════════════════════════
   ORDERS LIST MAIN PAGE
   ═══════════════════════════════════════════ */
export default function OrdersList({ isActive = true }) {
  const { shop } = useAuth();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [priorityFilter, setPriorityFilter] = useState('All');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const { openTab } = useTabs();
  const [viewOrder, setViewOrder] = useState(null);
  const [editOrder, setEditOrder] = useState(null);
  const [inventoryItem, setInventoryItem] = useState(null);
  const [printData, setPrintData] = useState(null);
  const navigate = useNavigate(); 

  const handleEditConfirm = (ord) => {
    openTab(`/orders?id=edit-order-${ord.id}&order_id=${ord.id}&edit=true`, `Edit Order ${ord.order_no}`);
  };

  useEffect(() => {
    fetchOrders();
  }, []);

  useTabRefresh(() => fetchOrders(), isActive);

  const fetchOrders = async () => {
    setLoading(true);
    try {
      const res = await api.get('/orders/');
      setOrders(extractList(res.data));
      // console.log(res.data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handlePrint = (order) => {
    // Build oldMetal with full breakdown
    let oldMetal = null;
    const oldMode = order.old_settlement_mode || 'none';
    const oldWt = parseFloat(order.old_weight || 0);
    const oldAmt = parseFloat(order.old_amount || 0);
    const oldValueDirect = parseFloat(order.old_value_direct || 0);
    if (oldMode === 'weight' && oldWt > 0) {
      oldMetal = {
        weight: oldWt,
        value: oldAmt,
        mode: 'weight',
        rawValue: parseFloat(order.old_metal_raw_value || 0) || oldAmt,
        deductPct: parseFloat(order.old_deduct_percent || 0),
        deductAmt: parseFloat(order.old_deduct_amount || 0),
      };
    } else if (oldMode === 'value' && oldValueDirect > 0) {
      oldMetal = {
        weight: 0,
        value: oldValueDirect,
        mode: 'value',
        rawValue: oldValueDirect,
        deductPct: 0,
        deductAmt: 0,
      };
    } else if (oldMode === 'voucher') {
      oldMetal = {
        weight: oldWt,
        value: oldAmt,
        mode: 'voucher',
        rawValue: parseFloat(order.old_metal_raw_value || 0) || oldAmt,
        deductPct: parseFloat(order.old_deduct_percent || 0),
        deductAmt: parseFloat(order.old_deduct_amount || 0),
        voucherNo: order.old_purchase_voucher_no,
        voucherDate: order.old_purchase_voucher_detail?.date || null,
        voucherValue: oldAmt,
        directValue: 0,
        rateUsed: order.old_voucher_rate_used,
      };
    } else if (oldMode === 'both') {
      oldMetal = {
        weight: oldWt,
        value: oldAmt,
        mode: 'both',
        rawValue: parseFloat(order.old_metal_raw_value || 0) || oldAmt,
        deductPct: parseFloat(order.old_deduct_percent || 0),
        deductAmt: parseFloat(order.old_deduct_amount || 0),
        voucherNo: order.old_purchase_voucher_no,
        voucherDate: order.old_purchase_voucher_detail?.date || null,
        voucherValue: Math.max(0, oldAmt - oldValueDirect),
        directValue: oldValueDirect,
        rateUsed: order.old_voucher_rate_used,
      };
    } else if (oldAmt > 0) {
      oldMetal = { weight: oldWt, value: oldAmt, mode: 'weight', rawValue: oldAmt, deductPct: 0, deductAmt: 0 };
    }

    // Build design images from backend OrderImage relations
    const designImages = (order.images || []).map(img => img.image);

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
        docType: 'ORDER RECEIPT',
        orderType: order.order_type,
        theme: (order.metal_type || 'gold').toLowerCase(),
        customer: { name: order.customer_detail?.name || 'Walk-in', phone: order.customer_detail?.phone, address: order.customer_detail?.address },
        meta: { number: order.order_no, date: new Date(order.created_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true }) },
        rates: { rate10gm: parseFloat(order.metal_rate || 0), makingRate: parseFloat(order.making_rate || 0), makingPerGm: parseFloat(order.making_rate || 0), priority: order.priority },
        items: (order.items || []).map(i => ({ 
            name: i.product_name + (i.size ? ` (Size: ${i.size})` : ''), 
            weight: parseFloat(i.expected_weight) || 0, 
            metalValue: (parseFloat(i.expected_weight) || 0) * (parseFloat(order.metal_rate) / 10), 
            making: parseFloat(i.making_charge) || 0, 
            total: parseFloat(i.total) || 0
        })),
        oldMetal,
        totals: {
            subtotal: parseFloat(order.subtotal || 0),
            cgst: parseFloat(order.cgst || 0),
            sgst: parseFloat(order.sgst || 0),
            igst: parseFloat(order.igst || 0),
            isIgst: parseFloat(order.igst || 0) > 0,
            gstRate: shop?.default_gst_rate || 3,
            igstRate: shop?.default_igst_rate || 3,
            otherCharges: parseFloat(order.others || 0),
            hallmark: parseFloat(order.hallmark || 0),
            advance: parseFloat(order.advance || 0),
            discount: parseFloat(order.discount || 0),
            roundOff: parseFloat(order.round_off || 0),
            finalAmount: parseFloat(order.grand_total || 0),
            amountInWords: amountWords(parseFloat(order.grand_total || 0)),
            transactionType: order.transaction_type || 'payable',
            weightTotal: parseFloat(order.weight_total || 0),
            makingTotal: parseFloat(order.making_total || 0),
        },
        payment: { amounts: [{mode: 'ADVANCE', amount: parseFloat(order.advance || 0)}].filter(x => x.amount > 0) },
        advanceHistory: (order.advance_payments || []).map(adv => ({
            receiptNo: adv.receipt_no || '',
            amount: parseFloat(adv.amount) || 0,
            paymentMode: adv.payment_mode || 'cash',
            date: adv.payment_date || '',
            notes: adv.notes || '',
            status: adv.status || 'active',
            isRefund: adv.is_refund || false,
        })),
        designNotes: order.design_notes || '',
        designImages: designImages,
    };
    setPrintData(docData);
  };

  const handlePrintKarigarNote = (order) => {
    const isCompleted = order.order_status === 'completed' || (order.items?.length > 0 && order.items.every(i => i.status === 'complete' || i.karigar_note_status === 'completed'));
    const designImages = (order.images || []).map(img => img.image);

    let activeShop = shop;
    if (!activeShop?.name) {
      try {
        const cached = localStorage.getItem('jewellosoft_shop_info');
        if (cached) activeShop = JSON.parse(cached);
      } catch {}
    }

    const docData = {
      template: 'karigar_note',
      isKarigarNote: true,
      shop: {
        name: activeShop?.name || 'My Jewellery Shop',
        address: activeShop?.address || '',
        phone: activeShop?.phone || '',
        email: activeShop?.email || '',
        gst_number: activeShop?.gst_number || '',
        pan_number: activeShop?.pan_number || '',
      },
      meta: {
        orderNo: order.order_no,
        orderDate: new Date(order.created_at).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric' }),
        deliveryDate: order.delivery_date ? new Date(order.delivery_date).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric' }) : '—',
        priority: order.priority || 'Normal',
        orderStatus: order.order_status,
      },
      customer: {
        name: order.customer_detail?.name || 'Walk-in',
        phone: order.customer_detail?.phone || '',
      },
      worker: order.worker || '—',
      items: (order.items || []).map(i => ({
        id: i.id,
        name: i.product_name,
        size: i.size,
        metalType: i.metal_type || order.metal_type,
        weight: i.expected_weight,
        designRemarks: i.design_remarks,
        status: i.status,
        karigar: i.karigar_name || (order.worker?.split('—')[0]?.trim()) || 'Unassigned',
        estimateDate: i.estimate_date || '',
        urgencyNote: i.urgency_note || '',
        karigarNoteStatus: i.karigar_note_status || (i.status === 'complete' ? 'completed' : 'active'),
      })),
      designNotes: order.design_notes || '',
      designImages: designImages,
      isCompleted: isCompleted,
    };
    setPrintData(docData);
  };

  const handleUpdateItemStatus = async (orderId, itemId, newStatus) => {
    try {
      await api.patch(`/orders/${orderId}/update-item-status/`, { item_id: itemId, status: newStatus });
      setOrders(prev => prev.map(o => {
        if (o.id !== orderId) return o;
        const mappedItems = o.items.map(i => i.id === itemId ? {
          ...i,
          status: newStatus,
          karigar_note_status: newStatus === 'complete' ? 'completed' : i.karigar_note_status,
        } : i);
        const newOrderStatus = deriveOrderStatus(mappedItems, o.order_status);
        return { ...o, items: mappedItems, order_status: newOrderStatus };
      }));
      setViewOrder(prev => {
        if (!prev || prev.id !== orderId) return prev;
        const mappedItems = prev.items.map(i => i.id === itemId ? {
          ...i,
          status: newStatus,
          karigar_note_status: newStatus === 'complete' ? 'completed' : i.karigar_note_status,
        } : i);
        const newOrderStatus = deriveOrderStatus(mappedItems, prev.order_status);
        return { ...prev, items: mappedItems, order_status: newOrderStatus };
      });
    } catch (e) {
      console.error(e);
      alert('Failed to update status.');
    }
  };

  const handleInventorySuccess = (itemId, invId, updatedName, updatedWeight, invData) => {
    setOrders(prev => prev.map(o => ({
      ...o,
      items: o.items.map(i => i.id === itemId ? {
        ...i,
        inventory_item: invId,
        product_name: updatedName || i.product_name,
        expected_weight: updatedWeight !== undefined ? updatedWeight : i.expected_weight,
        inventory_item_detail: invData || i.inventory_item_detail
      } : i)
    })));
    setViewOrder(prev => {
      if (!prev) return prev;
      return {
        ...prev,
        items: prev.items.map(i => i.id === itemId ? {
          ...i,
          inventory_item: invId,
          product_name: updatedName || i.product_name,
          expected_weight: updatedWeight !== undefined ? updatedWeight : i.expected_weight,
          inventory_item_detail: invData || i.inventory_item_detail
        } : i)
      };
    });
    setInventoryItem(null);
  };

  /* ─── Filtered ─── */
  const filtered = useMemo(() => {
    return orders.filter(o => {
      const q = search.toLowerCase();
      const st = deriveOrderStatus(o.items, o.order_status);
      const matchSearch = o.order_no?.toLowerCase().includes(q) || o.customer_detail?.name?.toLowerCase().includes(q);
      const matchStatus = statusFilter === 'All' || st.toLowerCase() === statusFilter.toLowerCase().replace(' ', '_');
      const matchPriority = priorityFilter === 'All' || o.priority === priorityFilter.toLowerCase();
      const matchFrom = !dateFrom || o.created_at >= dateFrom;
      const matchTo = !dateTo || o.created_at.split('T')[0] <= dateTo;
      return matchSearch && matchStatus && matchPriority && matchFrom && matchTo;
    });
  }, [orders, search, statusFilter, priorityFilter, dateFrom, dateTo]);

  /* ─── Stats ─── */
  const stats = useMemo(() => {
    let pending = 0, inProgress = 0, completed = 0;
    orders.forEach(o => {
      const st = deriveOrderStatus(o.items, o.order_status);
      if (st === 'pending') pending++;
      else if (st === 'in_progress') inProgress++;
      else if (st === 'completed') completed++;
    });
    return { total: orders.length, pending, inProgress, completed };
  }, [orders]);

    const hasFilters = search || statusFilter !== 'All' || priorityFilter !== 'All' || dateFrom || dateTo;
  const clearFilters = () => { setSearch(''); setStatusFilter('All'); setPriorityFilter('All'); setDateFrom(''); setDateTo(''); };

  const orderColumns = useMemo(() => [
    { label: 'Order No', key: 'order_no' },
    { label: 'Order Date', key: 'created_at', transform: (val) => val ? new Date(val).toLocaleDateString('en-IN') : '' },
    { label: 'Customer Name', key: 'customer_detail.name' },
    { label: 'Customer Phone', key: 'customer_detail.phone' },
    { label: 'Status', key: 'order_status', transform: (val, row) => deriveOrderStatus(row.items, val) },
    { label: 'Priority', key: 'priority', transform: (val) => String(val || '').toUpperCase() },
    { label: 'Delivery Date', key: 'delivery_date', transform: (val) => val ? new Date(val).toLocaleDateString('en-IN') : '—' },
    { label: 'Estimated Total (₹)', key: 'est_total' },
    { label: 'Advance Paid (₹)', key: 'total_advance' },
    { label: 'Balance Due (₹)', key: 'balance_due', transform: (val, row) => (Number(row.est_total || 0) - Number(row.total_advance || 0)).toFixed(2) },
    { label: 'Notes', key: 'notes' }
  ], []);

  return (
    <div className="animate-fade-in">
      <div className="page-header">
        <div className="page-header__top">
          <h1 className="page-header__title">Orders List</h1>
          <div className="page-header__actions">
            <ExportButton
              data={filtered}
              columns={orderColumns}
              filename="Orders"
              sheetName="Orders"
            />
            <button className="btn btn--primary" onClick={() => navigate('/orders')}><i className="fa-solid fa-plus"></i> New Order</button>
          </div>
        </div>
        <p className="page-header__subtitle">Track, manage, and update all custom jewelry orders.</p>
      </div>

      {/* Stats */}
      <div className="stats-grid stagger" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(165px, 1fr))', marginBottom: 'var(--space-4)' }}>
        {[
          { label: 'Total Orders', value: stats.total, icon: 'fa-box', color: 'primary' },
          { label: 'Pending', value: stats.pending, icon: 'fa-clock', color: 'warning' },
          { label: 'In Progress', value: stats.inProgress, icon: 'fa-hammer', color: 'info' },
          { label: 'Completed', value: stats.completed, icon: 'fa-check-circle', color: 'success' },
        ].map((s, i) => (
          <div key={i} className="card animate-fade-in-up" style={{ padding: 'var(--space-4)' }}>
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

      {/* Filters */}
      <div className="data-table-wrapper animate-fade-in-up">
        <div style={{ padding: 'var(--space-4) var(--space-5)', borderBottom: '1px solid var(--border-primary)' }}>
          <div style={{ display: 'flex', gap: 'var(--space-3)', alignItems: 'flex-end', flexWrap: 'wrap' }}>
            <div style={{ flex: '1 1 240px', minWidth: 180 }}>
              <label className="form-label" style={{ marginBottom: 4 }}>Search</label>
              <div style={{ position: 'relative' }}>
                <i className="fa-solid fa-magnifying-glass" style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', fontSize: 'var(--text-xs)', pointerEvents: 'none' }}></i>
                <input className="form-input" type="text" placeholder="Order #, customer name..." value={search} onChange={e => setSearch(e.target.value)} style={{ paddingLeft: 34, height: 36, fontSize: 'var(--text-sm)' }} />
              </div>
            </div>
            <div style={{ minWidth: 125 }}>
              <label className="form-label" style={{ marginBottom: 4 }}>Status</label>
              <select className="form-input form-select" value={statusFilter} onChange={e => setStatusFilter(e.target.value)} style={{ height: 36, fontSize: 'var(--text-sm)' }}>
                {['All', 'Pending', 'In Progress', 'Completed'].map(s => <option key={s}>{s}</option>)}
              </select>
            </div>
            {hasFilters && <button className="btn btn--ghost btn--sm" onClick={clearFilters} style={{ height: 36 }}><i className="fa-solid fa-xmark"></i> Clear</button>}
          </div>
        </div>

        {/* Table */}
        <table className="data-table">
          <thead>
            <tr>
              <th>Order #</th>
              <th>Customer</th>
              <th className="col-hide-md">Metal</th>
              <th className="col-hide-sm">Items</th>
              <th>Total</th>
              <th className="col-hide-md">Advance</th>
              <th className="col-hide-lg">Priority</th>
              <th>Status</th>
              <th className="col-hide-md">Added On</th>
              <th style={{ textAlign: 'center' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={10} style={{ textAlign: 'center', padding: '20px' }}>Loading...</td></tr>
            ) : filtered.length === 0 ? (
              <tr><td colSpan={10} style={{ textAlign: 'center', padding: 'var(--space-8)' }}>No orders found</td></tr>
            ) : filtered.map(order => {
              const orderSt = deriveOrderStatus(order.items, order.order_status);
              return (
                <tr key={order.id} style={{ cursor: 'pointer' }} onClick={() => setViewOrder(order)}>
                  <td style={{ fontWeight: 600, color: 'var(--color-warning)', whiteSpace: 'nowrap' }} title={order.order_no}>{shortNo(order.order_no)}</td>
                  <td>
                    <div style={{ fontWeight: 500 }}>{order.customer_detail?.name || 'Walk-in'}</div>
                  </td>
                  <td className="col-hide-md" style={{ fontSize: 'var(--text-sm)' }}><span style={{ textTransform: 'capitalize' }}>{order.metal_type}</span></td>
                  <td className="col-hide-sm" style={{ fontWeight: 500 }}>{order.items?.length || 0}</td>
                  <td style={{ fontWeight: 700 }}>{fmtInt(order.grand_total)}</td>
                  <td className="col-hide-md" onClick={e => e.stopPropagation()}>
                    <AdvanceHoverCell order={order} />
                  </td>
                  <td className="col-hide-lg"><span className={`badge badge--${order.priority === 'urgent' ? 'danger' : order.priority === 'high' ? 'warning' : 'primary'}`} style={{ fontSize: '0.6rem', textTransform: 'capitalize' }}>{order.priority}</span></td>
                  <td><span className={`badge badge--${orderStatusMap[orderSt] || 'info'}`} style={{ textTransform: 'capitalize' }}>{orderSt.replace('_', ' ')}</span></td>
                  <td className="col-hide-md" style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>{new Date(order.created_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: true })}</td>
                  <td onClick={e => e.stopPropagation()} style={{ textAlign: 'center' }}>
                    <div className="flex gap-2" style={{ justifyContent: 'center' }}>
                      <button className="btn btn--ghost btn--sm btn--icon" title="View" onClick={() => setViewOrder(order)}><i className="fa-solid fa-eye"></i></button>
                      <button
                        className="btn btn--ghost btn--sm btn--icon"
                        title={order.final_invoice_no ? `Billed as ${order.final_invoice_no} — cannot edit` : 'Edit Order'}
                        onClick={() => !order.final_invoice_no && setEditOrder(order)}
                        disabled={Boolean(order.final_invoice_no)}
                        style={order.final_invoice_no ? { opacity: 0.35, cursor: 'not-allowed' } : {}}
                      >
                        <i className="fa-solid fa-pen-to-square"></i>
                      </button>
                      <button className="btn btn--ghost btn--sm btn--icon" title="Print" onClick={() => handlePrint(order)}><i className="fa-solid fa-print"></i></button>
                      <button className="btn btn--ghost btn--sm btn--icon" title="Print Karigar Note" onClick={() => handlePrintKarigarNote(order)}><i className="fa-solid fa-user-gear"></i></button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {viewOrder && (
        <OrderDetailModal
          order={viewOrder}
          onClose={() => setViewOrder(null)}
          onPrint={() => { setViewOrder(null); handlePrint(viewOrder); }}
          onPrintKarigarNote={() => { setViewOrder(null); handlePrintKarigarNote(viewOrder); }}
          onUpdateItemStatus={handleUpdateItemStatus}
          onAddToInventory={(item) => setInventoryItem({ item, orderId: viewOrder.id })}
<<<<<<< HEAD
          onEdit={(ord) => setEditOrder(ord)}
        />
      )}
      {editOrder && <EditOrderModal order={editOrder} onClose={() => setEditOrder(null)} onConfirm={handleEditConfirm} />}
=======
        />
      )}
>>>>>>> 440271d24b871773b4b442a48eb0e12893cebbbb
      {inventoryItem && <InventoryModal item={inventoryItem.item} orderId={inventoryItem.orderId} onClose={() => setInventoryItem(null)} onSuccess={handleInventorySuccess} />}
      <PrintPreviewModal isOpen={!!printData} data={printData} onClose={() => setPrintData(null)} />
    </div>
  );
}
