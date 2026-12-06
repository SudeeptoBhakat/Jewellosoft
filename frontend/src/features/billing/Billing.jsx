import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import api, { extractList } from '../../lib/axios';
import PrintPreviewModal from '../pdfs/PrintPreviewModal';
import { useAuth } from '../../contexts/AuthContext';
import ProductNameInput from '../../components/elements/ProductNameInput';
import { calculateBill, fmtCurrency as fmt, fmtInt } from '../../utils/billingCalcEngine';
import { useTabs } from '../../contexts/TabContext';
import { toast } from '../../utils/toast';
import { useBarcode } from '../../contexts/BarcodeContext';
import CreditNoteApplicator from '../credit-notes/CreditNoteApplicator';



/* ─── Products are fetched from inventory API ─── */

/* ═══════════════════════════════════════════
   BILL SETUP MODAL
   ═══════════════════════════════════════════ */
function BillSetupModal({ onStart, onClose }) {
  const [metal, setMetal] = useState('');
  const [billType, setBillType] = useState('');
  const [liveRates, setLiveRates] = useState({ Gold: 0, Silver: 0 });
  const [ratesData, setRatesData] = useState({ Gold: { rate: 0, making: 0 }, Silver: { rate: 0, making: 0 } });

  useEffect(() => {
    api.get('/rates/latest/').then(res => {
      const d = res.data;
      const goldRateObj = d.gold22k || d.gold24k || {};
      const silverRateObj = d.silver925 || d.silver999 || {};
      setRatesData({
        Gold: { rate: goldRateObj.rate_per_gram || 0, making: goldRateObj.making_per_gram || 0 },
        Silver: { rate: silverRateObj.rate_per_gram || 0, making: silverRateObj.making_per_gram || 0 }
      });
      setLiveRates({
        Gold: goldRateObj.rate_per_gram || 0,
        Silver: silverRateObj.rate_per_gram || 0,
      });
    }).catch(() => { });
  }, []);

  return (
    <>
      <div className="overlay" onClick={onClose} />
      <div className="modal" style={{ maxWidth: 520, overflow: 'visible' }}>
        <div className="modal__header" style={{ borderBottom: '1px solid var(--border-primary)', position: 'relative' }}>

          {/* Close Button */}
          <button
            onClick={onClose}
            style={{
              position: 'absolute',
              right: 16,
              top: 16,
              background: 'transparent',
              border: 'none',
              fontSize: 18,
              cursor: 'pointer',
              color: 'var(--text-secondary)'
            }}
          >
            <i className="fa-solid fa-xmark"></i>
          </button>

          <h2 className="modal__title">
            <i className="fa-solid fa-file-invoice-dollar" style={{ marginRight: 10, color: 'var(--color-primary)' }}></i>
            Start New Bill
          </h2>
        </div>

        <div className="modal__body" style={{ padding: 'var(--space-6)' }}>
          {/* Metal Type */}
          <div style={{ marginBottom: 'var(--space-5)' }}>
            <label style={{ fontSize: 'var(--text-sm)', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: 'var(--space-3)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              Select Metal Type
            </label>
            <div className="bsetup-grid">
              <button
                type="button"
                className={`bsetup-card${metal === 'Gold' ? ' bsetup-card--active' : ''}`}
                onClick={() => setMetal('Gold')}
              >
                <div className="bsetup-card__icon" style={{ background: 'linear-gradient(135deg, #fbbf24, #f59e0b)', color: '#78350f' }}>
                  <i className="fa-solid fa-coins"></i>
                </div>
                <div className="bsetup-card__title">Gold</div>
                <div className="bsetup-card__rate">{liveRates.Gold ? fmt(liveRates.Gold) + '/g' : 'Loading...'}</div>
              </button>

              <button
                type="button"
                className={`bsetup-card${metal === 'Silver' ? ' bsetup-card--active' : ''}`}
                onClick={() => setMetal('Silver')}
              >
                <div className="bsetup-card__icon" style={{ background: 'linear-gradient(135deg, #e2e8f0, #94a3b8)', color: '#1e293b' }}>
                  <i className="fa-solid fa-coins"></i>
                </div>
                <div className="bsetup-card__title">Silver</div>
                <div className="bsetup-card__rate">{liveRates.Silver ? fmt(liveRates.Silver) + '/g' : 'Loading...'}</div>
              </button>
            </div>
          </div>

          {/* Bill Type */}
          <div>
            <label style={{ fontSize: 'var(--text-sm)', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: 'var(--space-3)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              Select Bill Type
            </label>
            <div className="bsetup-grid">
              <button
                type="button"
                className={`bsetup-card${billType === 'Invoice' ? ' bsetup-card--active' : ''}`}
                onClick={() => setBillType('Invoice')}
              >
                <div className="bsetup-card__icon" style={{ background: 'var(--color-primary-muted)', color: 'var(--color-primary)' }}>
                  <i className="fa-solid fa-file-invoice"></i>
                </div>
                <div className="bsetup-card__title">Invoice</div>
                <div className="bsetup-card__rate">With GST (3%)</div>
              </button>

              <button
                type="button"
                className={`bsetup-card${billType === 'Estimate' ? ' bsetup-card--active' : ''}`}
                onClick={() => setBillType('Estimate')}
              >
                <div className="bsetup-card__icon" style={{ background: 'var(--color-info-muted)', color: 'var(--color-info)' }}>
                  <i className="fa-solid fa-file-lines"></i>
                </div>
                <div className="bsetup-card__title">Estimate</div>
                <div className="bsetup-card__rate">No GST</div>
              </button>
            </div>
          </div>
        </div>

        <div className="modal__footer">
          <button
            className="btn btn--primary btn--lg"
            style={{ width: '100%', gap: 10 }}
            disabled={!metal || !billType}
            onClick={() => onStart(metal, billType, ratesData[metal]?.rate || 0, ratesData[metal]?.making || 0)}
          >
            <i className="fa-solid fa-arrow-right"></i>
            Start Billing
          </button>
        </div>
      </div>
    </>
  );
}

function FetchOrderModal({ order, onClose, onConfirm }) {
  const isItemBillable = useCallback((item) => {
    return item.status === 'complete' && Boolean(item.inventory_item);
  }, []);

  const billableItems = useMemo(() => {
    return (order.items || []).filter(isItemBillable);
  }, [order.items, isItemBillable]);

  const [selectedIds, setSelectedIds] = useState(() => {
    return new Set(billableItems.map(i => i.id));
  });

  const toggleItem = (id) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAllBillable = () => {
    if (selectedIds.size === billableItems.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(billableItems.map(i => i.id)));
    }
  };

  const handleImport = () => {
    if (selectedIds.size === 0) return;
    onConfirm(order, selectedIds);
  };

  const orderDateStr = order.created_at
    ? new Date(order.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
    : '';

  return (
    <>
      <div className="overlay" style={{ zIndex: 10000 }} onClick={onClose} />
      <div className="modal" style={{ maxWidth: 780, maxHeight: '90vh', zIndex: 10001, display: 'flex', flexDirection: 'column' }}>
        <div className="modal__header">
          <h2 className="modal__title">
            <i className="fa-solid fa-file-invoice" style={{ marginRight: 8, color: 'var(--color-primary)' }}></i>
            Order Details — {order.order_no}
          </h2>
          <button className="btn btn--ghost btn--icon" onClick={onClose}><i className="fa-solid fa-xmark"></i></button>
        </div>

        <div className="modal__body" style={{ padding: 'var(--space-4)', overflowY: 'auto' }}>
          <div style={{ background: 'var(--bg-surface)', borderRadius: 'var(--radius-md)', padding: 'var(--space-4)', marginBottom: 'var(--space-4)', border: '1px solid var(--border-primary)' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 'var(--space-3)', fontSize: 'var(--text-xs)' }}>
              <div>
                <span style={{ color: 'var(--text-muted)', display: 'block', marginBottom: 2 }}>Customer</span>
                <strong style={{ fontSize: 'var(--text-sm)' }}>{order.customer_detail?.name || 'Walk-in Customer'}</strong>
                {order.customer_detail?.phone && <div style={{ color: 'var(--text-secondary)', marginTop: 2 }}>{order.customer_detail.phone}</div>}
              </div>
              <div>
                <span style={{ color: 'var(--text-muted)', display: 'block', marginBottom: 2 }}>Order Type & Metal</span>
                <strong style={{ fontSize: 'var(--text-sm)', textTransform: 'capitalize' }}>
                  {order.order_type || 'Invoice'} • {order.metal_type || 'Gold'}
                </strong>
                <div style={{ color: 'var(--text-secondary)', marginTop: 2 }}>{orderDateStr}</div>
              </div>
              <div>
                <span style={{ color: 'var(--text-muted)', display: 'block', marginBottom: 2 }}>Order Rate</span>
                <strong style={{ fontSize: 'var(--text-sm)' }}>
                  ₹{(order.metal_type?.toLowerCase() === 'silver'
                    ? (parseFloat(order.metal_rate || 0) > 300 ? parseFloat(order.metal_rate || 0) / 10 : parseFloat(order.metal_rate || 0))
                    : (parseFloat(order.metal_rate || 0) > 2000 ? parseFloat(order.metal_rate || 0) / 10 : parseFloat(order.metal_rate || 0))
                  ).toLocaleString('en-IN')}/g
                </strong>
                <div style={{ color: 'var(--text-secondary)', marginTop: 2 }}>Making: ₹{parseFloat(order.making_rate || 0).toLocaleString('en-IN')}/g</div>
              </div>
              <div>
                <span style={{ color: 'var(--text-muted)', display: 'block', marginBottom: 2 }}>Financial Summary</span>
                <div>Total: <strong>₹{fmtInt(order.grand_total || 0)}</strong></div>
                <div style={{ color: 'var(--color-accent)' }}>Advance: ₹{fmtInt(order.advance || 0)}</div>
                {parseFloat(order.credit_applied || 0) > 0 && (
                  <div style={{ color: 'var(--color-primary, #d97706)' }}>Credit: ₹{fmtInt(order.credit_applied || 0)}</div>
                )}
                {(order.old_purchase_voucher_no || order.old_purchase_voucher_detail?.voucher_no) && (
                  <div style={{ color: 'var(--color-info)' }}>Voucher: {order.old_purchase_voucher_no || order.old_purchase_voucher_detail?.voucher_no}</div>
                )}
              </div>
            </div>
          </div>

          {billableItems.length === 0 ? (
            <div style={{ padding: 'var(--space-3) var(--space-4)', background: 'var(--color-warning-muted)', border: '1px solid var(--color-warning)', borderRadius: 'var(--radius-md)', marginBottom: 'var(--space-4)', display: 'flex', alignItems: 'center', gap: 10, fontSize: 'var(--text-sm)' }}>
              <i className="fa-solid fa-triangle-exclamation" style={{ color: 'var(--color-warning)', fontSize: '1.1rem' }}></i>
              <div>
                <strong>No products in this order are eligible for billing yet.</strong>
                <div style={{ fontSize: 'var(--text-xs)', marginTop: 2 }}>
                  Products must be both <strong>Completed</strong> and <strong>Added to Stock Inventory</strong> before generating a bill.
                </div>
              </div>
            </div>
          ) : (
            <div style={{ padding: 'var(--space-3) var(--space-4)', background: 'var(--color-info-muted)', border: '1px solid var(--color-info)', borderRadius: 'var(--radius-md)', marginBottom: 'var(--space-4)', display: 'flex', alignItems: 'center', gap: 10, fontSize: 'var(--text-sm)' }}>
              <i className="fa-solid fa-circle-info" style={{ color: 'var(--color-info)', fontSize: '1.1rem' }}></i>
              <div>
                <strong>{billableItems.length} of {(order.items || []).length} product(s)</strong> are completed and in stock inventory, ready for billing. Select the items to import.
              </div>
            </div>
          )}

          <div style={{ border: '1px solid var(--border-primary)', borderRadius: 'var(--radius-md)', overflow: 'hidden' }}>
            <table className="billing-items-table" style={{ margin: 0 }}>
              <thead>
                <tr>
                  <th style={{ width: 40, textAlign: 'center' }}>
                    <input
                      type="checkbox"
                      checked={billableItems.length > 0 && selectedIds.size === billableItems.length}
                      disabled={billableItems.length === 0}
                      onChange={toggleAllBillable}
                    />
                  </th>
                  <th style={{ width: 36 }}>#</th>
                  <th>Product Name</th>
                  <th style={{ width: 100 }}>Weight (g)</th>
                  <th style={{ width: 120 }}>Status</th>
                  <th style={{ width: 140 }}>Stock Status</th>
                  <th style={{ width: 140 }}>Eligibility</th>
                </tr>
              </thead>
              <tbody>
                {(order.items || []).map((item, idx) => {
                  const isComplete = item.status === 'complete';
                  const hasInventory = Boolean(item.inventory_item);
                  const isBillable = isComplete && hasInventory;
                  const isSelected = selectedIds.has(item.id);

                  return (
                    <tr
                      key={item.id || idx}
                      style={{
                        background: isBillable ? (isSelected ? 'var(--bg-surface)' : 'transparent') : 'var(--bg-muted, rgba(0,0,0,0.02))',
                        opacity: isBillable ? 1 : 0.65
                      }}
                    >
                      <td style={{ textAlign: 'center' }}>
                        <input
                          type="checkbox"
                          checked={isSelected}
                          disabled={!isBillable}
                          onChange={() => toggleItem(item.id)}
                        />
                      </td>
                      <td>{idx + 1}</td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{item.product_name}</div>
                        {(item.size || item.design_remarks) && (
                          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                            {item.size ? `Size: ${item.size} ` : ''}{item.design_remarks ? `• ${item.design_remarks}` : ''}
                          </div>
                        )}
                      </td>
                      <td>{parseFloat(item.expected_weight || 0).toFixed(3)}g</td>
                      <td>
                        <span className={`badge badge--${isComplete ? 'success' : 'info'}`} style={{ textTransform: 'capitalize' }}>
                          {isComplete ? <i className="fa-solid fa-check" style={{ marginRight: 4 }}></i> : null}
                          {item.status?.replace('_', ' ') || 'Created'}
                        </span>
                      </td>
                      <td>
                        {hasInventory ? (
                          <span className="badge badge--accent" style={{ fontSize: '0.65rem' }}>
                            <i className="fa-solid fa-boxes-stacked" style={{ marginRight: 4 }}></i>
                            In Inventory {item.inventory_item_detail?.barcode ? `(${item.inventory_item_detail.barcode})` : ''}
                          </span>
                        ) : (
                          <span className="badge badge--neutral" style={{ fontSize: '0.65rem' }}>
                            Not in Stock
                          </span>
                        )}
                      </td>
                      <td>
                        {isBillable ? (
                          <span style={{ fontSize: 'var(--text-xs)', color: 'var(--color-success)', fontWeight: 600 }}>
                            <i className="fa-solid fa-circle-check" style={{ marginRight: 4 }}></i> Ready
                          </span>
                        ) : isComplete && !hasInventory ? (
                          <span style={{ fontSize: 'var(--text-xs)', color: 'var(--color-warning)', fontWeight: 500 }}>
                            Add to stock first
                          </span>
                        ) : (
                          <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                            Incomplete item
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="modal__footer">
          <button type="button" className="btn btn--ghost" onClick={onClose}>Cancel</button>
          <button
            type="button"
            className="btn btn--primary"
            disabled={selectedIds.size === 0}
            onClick={handleImport}
          >
            <i className="fa-solid fa-arrow-down-to-bracket"></i>
            Import {selectedIds.size} Completed Product{selectedIds.size === 1 ? '' : 's'} to Bill
          </button>
        </div>
      </div>
    </>
  );
}

export default function Billing({ tabId, isActive }) {
  const navigate = useNavigate();
  const { shop } = useAuth();
  const { closeTab, closeTabAndSwitch, tabs } = useTabs();
  const { registerBillingListener, triggerScanAlert } = useBarcode();
  const searchRef = useRef(null);
  const searchWrapRef = useRef(null);

  const currentTab = tabs?.find(t => t.id === tabId);
  const searchParams = useMemo(() => {
    if (currentTab?.path && currentTab.path.includes('?')) {
      return new URLSearchParams(currentTab.path.split('?')[1]);
    }
    return new URLSearchParams(window.location.search);
  }, [currentTab?.path]);

  const isEdit = searchParams.get('edit') === 'true' || Boolean(tabId && tabId.startsWith('edit-bill-'));
  const editBillId = searchParams.get('bill_id') || (tabId && tabId.startsWith('edit-bill-') ? tabId.replace('edit-bill-', '') : null);
  const editType = searchParams.get('type') || 'Invoice';

  /* ─── Modal State ─── */
  const [showModal, setShowModal] = useState(!isEdit);
  const [loadingBill, setLoadingBill] = useState(isEdit);
  const [showDetachOrderModal, setShowDetachOrderModal] = useState(false);
  const [metalType, setMetalType] = useState('');
  const [billType, setBillType] = useState('');
  const [isIgst, setIsIgst] = useState(false);

  /* ─── Customer Warning Modal State ─── */
  const [showCustWarning, setShowCustWarning] = useState(false);
  const [pendingAction, setPendingAction] = useState(null); // 'save' | 'print'

  /* ─── Bill Info ─── */
  const [billDate, setBillDate] = useState(new Date().toISOString().split('T')[0]);
  const [orderNumber, setOrderNumber] = useState('');
  const [orderDate, setOrderDate] = useState('');
  const [orderAdvances, setOrderAdvances] = useState([]);
  const [linkedOrderId, setLinkedOrderId] = useState(null);
  const [loadedOrderTotal, setLoadedOrderTotal] = useState(0);
  const [orderTimeAdvance, setOrderTimeAdvance] = useState(0);
  const [billNumber, setBillNumber] = useState('');  // populated from API response after save
  const [fetchOrderData, setFetchOrderData] = useState(null);

  /* ─── Customer ─── */
  const [customerId, setCustomerId] = useState(null);
  const [custName, setCustName] = useState('');
  const [custMobile, setCustMobile] = useState('');
  const [custAddress, setCustAddress] = useState('');
  const [custSuggestions, setCustSuggestions] = useState([]);
  const [showCustSuggestions, setShowCustSuggestions] = useState(false);
  const custWrapRef = useRef(null);

  const [appliedCreditNotes, setAppliedCreditNotes] = useState([]);
  const creditAppliedAmount = appliedCreditNotes.reduce((sum, n) => sum + parseFloat(n.amount || 0), 0);
  const prevCustIdRef = useRef(customerId);
  const skipCreditResetRef = useRef(false);

  useEffect(() => {
    if (skipCreditResetRef.current) {
      skipCreditResetRef.current = false;
      prevCustIdRef.current = customerId;
      return;
    }
    if (prevCustIdRef.current !== customerId) {
      prevCustIdRef.current = customerId;
      setAppliedCreditNotes(prev => linkedOrderId ? prev.filter(n => n.from_order) : []);
    }
  }, [customerId, linkedOrderId]);

  // Debounced Customer Search
  useEffect(() => {
    const handler = setTimeout(async () => {
      if (custName.length > 2 && !customerId) {
        try {
          const res = await api.get(`/customers/?search=${encodeURIComponent(custName)}`);
          setCustSuggestions(extractList(res.data));
          setShowCustSuggestions(true);
        } catch (e) {
          console.error(e);
        }
      } else {
        setShowCustSuggestions(false);
      }
    }, 400);
    return () => clearTimeout(handler);
  }, [custName, customerId]);

  const selectCustomer = (c) => {
    setCustomerId(c.id);
    setCustName(c.name);
    setCustMobile(c.phone || '');
    setCustAddress(c.address || '');
    setShowCustSuggestions(false);
  };

  /* ─── Metal Rate (editable) ─── */
  const [metalRate, setMetalRate] = useState(0);
  const [makingRate, setMakingRate] = useState(0);
  // console.log(makingRate);
  const [allRates, setAllRates] = useState({});

  useEffect(() => {
    api.get('/rates/latest/').then(res => setAllRates(res.data)).catch(() => { });
  }, []);

  const rateOptions = useMemo(() => {
    const isGold = metalType.toLowerCase() === 'gold';
    const prefix = isGold ? 'gold' : 'silver';
    const labels = isGold
      ? { gold24k: 'Gold 24K (999)', gold22k: 'Gold 22K (916)', gold18k: 'Gold 18K (750)' }
      : { silver999: 'Silver 999 (Pure)', silver925: 'Silver 925 (Sterling)' };
    return Object.entries(labels)
      .filter(([key]) => allRates[key]?.rate_per_gram > 0)
      .map(([key, label]) => ({ key, label, rate: allRates[key].rate_per_gram, making: allRates[key].making_per_gram || 0 }));
  }, [metalType, allRates]);

  /* ─── Items ─── */
  const [items, setItems] = useState([]);

  /* ─── Product Search ─── */
  const [searchQ, setSearchQ] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);

  useEffect(() => {
    const handler = setTimeout(async () => {
      if (searchQ.length > 1) {
        try {
          const mTypeParam = metalType ? `&metal_type=${metalType.toLowerCase()}` : '';
          const res = await api.get(`/inventory/?status=available&search=${encodeURIComponent(searchQ)}${mTypeParam}`);
          setSuggestions(extractList(res.data));
          if (extractList(res.data).length > 0) setShowSuggestions(true);
        } catch (e) {
          console.error(e);
          setSuggestions([]);
        }
      } else {
        setSuggestions([]);
      }
    }, 300);
    return () => clearTimeout(handler);
  }, [searchQ, metalType]);

  /* ─── Old Exchange ─── */
  const [useOldWeight, setUseOldWeight] = useState(false);
  const [useOldDirect, setUseOldDirect] = useState(false);
  const [useOldVoucher, setUseOldVoucher] = useState(false);
  const [oldWeight, setOldWeight] = useState('');
  const [oldDeductPct, setOldDeductPct] = useState('10');
  const [oldValueDirect, setOldValueDirect] = useState('');
  const [oldVoucherNo, setOldVoucherNo] = useState('');
  const [oldVoucherData, setOldVoucherData] = useState(null);
  const [oldVoucherRateMode, setOldVoucherRateMode] = useState('saved');
  const [oldVoucherError, setOldVoucherError] = useState(null);
  const [oldVoucherLoading, setOldVoucherLoading] = useState(false);

  const oldSettlementMode = (() => {
    if (billType === 'Invoice') {
      if (useOldDirect && useOldVoucher) return 'both';
      if (useOldVoucher) return 'voucher';
      if (useOldDirect) return 'value';
      return 'none';
    } else {
      if (useOldDirect && useOldWeight) return 'both';
      if (useOldWeight) return 'weight';
      if (useOldDirect) return 'value';
      return 'none';
    }
  })();

  /* ─── Tax & Charges ─── */
  const [otherCharges, setOtherCharges] = useState('');
  const [hallmarkCount, setHallmarkCount] = useState('');
  const [advance, setAdvance] = useState('');
  const [discount, setDiscount] = useState('');

  /* ─── Payment ─── */
  const [cashAmt, setCashAmt] = useState('');
  const [onlineAmt, setOnlineAmt] = useState('');



  /* ─── Print Preview ─── */
  const [printData, setPrintData] = useState(null);

  /* ─── Settings (from localStorage) ─── */
  const hallmarkValue = useMemo(() => {
    try { return Number(localStorage.getItem('jewellosoft_hallmark_value')) || 53; }
    catch { return 53; }
  }, []);

  /* ─── Modal Handler ─── */
  const handleStart = useCallback((metal, type, rate, making) => {
    setMetalType(metal);
    setBillType(type);
    setMetalRate(rate || 0);
    setMakingRate(making || 0);
    setItems([createEmptyItem()]);
    setShowModal(false);
    setTimeout(() => searchRef.current?.focus(), 100);
  }, []);

  /* ─── Item Helpers ─── */
  const createEmptyItem = () => ({
    id: Date.now() + Math.random(),
    name: '', huid: '', weight: '', makingCharges: '', metalValue: 0, total: 0,
  });

  const recalcItem = (item, rate, mRate) => {
    const w = parseFloat(item.weight) || 0;
    const _autoMaking = Math.round(w * mRate * 100) / 100;
    
    let mkStr = item.makingCharges;
    if (!mkStr || mkStr === String(item._autoMaking || '')) {
       mkStr = _autoMaking ? String(_autoMaking) : '';
    }

    const mk = parseFloat(mkStr) || 0;
    const mv = Math.round(w * rate * 100) / 100;
    return { ...item, makingCharges: mkStr, metalValue: mv, total: Math.round((mv + mk) * 100) / 100, _autoMaking: _autoMaking ? String(_autoMaking) : '' };
  };

  const updateItem = useCallback((id, field, value) => {
    setItems(prev => prev.map(it => {
      if (it.id !== id) return it;
      const updated = { ...it, [field]: value };
      if (field === 'makingCharges') {
        updated._autoMaking = undefined;
      }
      if (field === 'weight' || field === 'makingCharges') {
        return recalcItem(updated, metalRate, makingRate);
      }
      return updated;
    }));
  }, [metalRate, makingRate]);

  useEffect(() => {
    if (!isEdit || !editBillId) return;
    let isCancelled = false;

    const fetchBill = async () => {
      try {
        setLoadingBill(true);
        const endpoint = editType.toLowerCase() === 'estimate' ? `/billing/estimates/${editBillId}/` : `/billing/invoices/${editBillId}/`;
        const res = await api.get(endpoint);
        const b = res.data;
        if (isCancelled || !b) return;

        skipCreditResetRef.current = true;
        const bType = b.invoice_no ? 'Invoice' : 'Estimate';
        setBillType(bType);
        setBillNumber(b.invoice_no || b.estimate_no || '');

        const metal = b.metal_type ? b.metal_type.charAt(0).toUpperCase() + b.metal_type.slice(1).toLowerCase() : 'Gold';
        setMetalType(metal);

        let mRate = parseFloat(b.metal_rate || b.rate_10gm || 0);
        if (mRate > 0) {
          if (metal.toLowerCase() === 'silver') {
            if (mRate > 300) mRate = mRate / 10;
          } else {
            if (mRate > 2000) mRate = mRate / 10;
          }
          setMetalRate(mRate);
        }
        setMakingRate(parseFloat(b.making_rate || 0));

        if (b.customer) setCustomerId(b.customer);
        if (b.customer_detail?.id) setCustomerId(b.customer_detail.id);
        if (b.customer_detail?.name || b.customer_name) setCustName(b.customer_detail?.name || b.customer_name || '');
        if (b.customer_detail?.phone || b.customer_mobile) setCustMobile(b.customer_detail?.phone || b.customer_mobile || '');
        if (b.customer_detail?.address || b.customer_address) setCustAddress(b.customer_detail?.address || b.customer_address || '');

        setBillDate(b.bill_date || (b.created_at ? b.created_at.split('T')[0] : new Date().toISOString().split('T')[0]));
        setIsIgst(Boolean(parseFloat(b.igst || 0) > 0));

        if (b.others && parseFloat(b.others) > 0) setOtherCharges(String(parseFloat(b.others)));
        if (b.discount && parseFloat(b.discount) > 0) setDiscount(String(parseFloat(b.discount)));
        if (b.hallmark && parseFloat(b.hallmark) > 0) {
          const derivedCount = Math.round(parseFloat(b.hallmark) / (hallmarkValue || 53));
          if (derivedCount > 0) setHallmarkCount(String(derivedCount));
        }

        if (b.cash_amount && parseFloat(b.cash_amount) > 0) setCashAmt(String(parseFloat(b.cash_amount)));
        if (b.online_amount && parseFloat(b.online_amount) > 0) setOnlineAmt(String(parseFloat(b.online_amount)));

        if (b.order) {
          const ordId = typeof b.order === 'object' ? b.order.id : b.order;
          setLinkedOrderId(ordId);
          try {
            const ordRes = await api.get(`/orders/${ordId}/`);
            const ord = ordRes.data;
            if (ord) {
              setOrderNumber(ord.order_no || '');
              setOrderDate(ord.created_at ? ord.created_at.split('T')[0] : '');
              setLoadedOrderTotal(parseFloat(ord.grand_total || 0));
              setOrderTimeAdvance(parseFloat(ord.advance || 0));
              let receiptsList = ord.advance_payments || [];
              setOrderAdvances(receiptsList.filter(p => p.status === 'active'));
            }
          } catch (ordErr) {
            console.error(ordErr);
          }
        } else {
          setLinkedOrderId(null);
          setOrderNumber('');
          setOrderDate('');
          setOrderAdvances([]);
          setOrderTimeAdvance(0);
          if (b.advance && parseFloat(b.advance) > 0) {
            setAdvance(String(parseFloat(b.advance)));
          }
        }

        const smode = b.old_settlement_mode || 'none';
        if (smode === 'voucher') {
          setUseOldVoucher(true);
          setUseOldDirect(false);
          setUseOldWeight(false);
        } else if (smode === 'weight') {
          setUseOldWeight(true);
          setUseOldDirect(false);
          setUseOldVoucher(false);
        } else if (smode === 'value') {
          setUseOldDirect(true);
          setUseOldWeight(false);
          setUseOldVoucher(false);
        } else if (smode === 'both') {
          if (bType === 'Invoice') {
            setUseOldVoucher(true);
            setUseOldDirect(true);
            setUseOldWeight(false);
          } else {
            setUseOldWeight(true);
            setUseOldDirect(true);
            setUseOldVoucher(false);
          }
        } else {
          setUseOldWeight(false);
          setUseOldDirect(false);
          setUseOldVoucher(false);
        }

        if (b.old_weight && parseFloat(b.old_weight) > 0) setOldWeight(String(parseFloat(b.old_weight)));
        if (b.old_value_direct && parseFloat(b.old_value_direct) > 0) setOldValueDirect(String(parseFloat(b.old_value_direct)));
        if (b.old_deduct_percent && parseFloat(b.old_deduct_percent) > 0) setOldDeductPct(String(parseFloat(b.old_deduct_percent)));

        if (b.old_purchase_voucher_no || b.old_purchase_voucher) {
          const vNo = b.old_purchase_voucher_no || '';
          setOldVoucherNo(vNo);
          setOldVoucherRateMode(b.old_voucher_rate_used || 'saved');
          if (vNo) {
            api.get(`/old-purchases/vouchers/lookup/?no=${encodeURIComponent(vNo)}`)
              .then(vRes => {
                if (vRes.data?.voucher) setOldVoucherData(vRes.data.voucher);
              })
              .catch(() => {});
          }
        }

        if (b.credit_note_usages && b.credit_note_usages.length > 0) {
          setAppliedCreditNotes(b.credit_note_usages.map(u => ({
            credit_note_id: u.credit_note_id,
            credit_note_no: u.credit_note_no,
            amount: parseFloat(u.amount_used || 0),
            reason: u.reason || 'Applied to Bill',
            from_order: false,
          })));
        }

        if (b.items && b.items.length > 0) {
          const mappedItems = b.items.map(it => {
            const w = it.net_weight !== undefined ? it.net_weight : (it.weight !== undefined ? it.weight : '');
            const mk = it.making_charge !== undefined ? it.making_charge : (it.making_charges !== undefined ? it.making_charges : (it.making !== undefined ? it.making : ''));
            const isFromOrder = Boolean(b.order && (it.order_item || it.from_order));
            const baseItem = {
              id: it.id || Date.now() + Math.random(),
              inventory_id: it.inventory || it.inventory_id || it.inventory_item || null,
              name: it.product_name || '',
              huid: it.huid || '',
              weight: String(parseFloat(w) || ''),
              makingCharges: String(parseFloat(mk) || ''),
              metalValue: parseFloat(it.metal_value || 0),
              total: parseFloat(it.total || it.subtotal || 0),
              _fromOrder: isFromOrder,
            };
            return recalcItem(baseItem, mRate, parseFloat(b.making_rate || 0));
          });
          setItems(mappedItems);
        } else {
          setItems([createEmptyItem()]);
        }
      } catch (err) {
        console.error(err);
        toast.error('Failed to load bill details.');
      } finally {
        if (!isCancelled) setLoadingBill(false);
      }
    };

    fetchBill();
    return () => { isCancelled = true; };
  }, [isEdit, editBillId, editType, hallmarkValue]);

  const handleConfirmDetachOrder = () => {
    setLinkedOrderId(null);
    setOrderNumber('');
    setOrderDate('');
    setOrderAdvances([]);
    setOrderTimeAdvance(0);
    setItems(prev => {
      const remaining = prev.filter(it => !it._fromOrder);
      return remaining.length > 0 ? remaining : [createEmptyItem()];
    });
    setAppliedCreditNotes(prev => prev.filter(n => !n.from_order));
    setShowDetachOrderModal(false);
    toast.info('Linked order detached and imported order items removed.');
  };

  const addItemFromSearch = useCallback((product) => {
    const newItem = recalcItem({
      ...createEmptyItem(),
      inventory_id: product.id,
      name: product.name,
      huid: product.huid || '',
      weight: product.net_weight || product.gross_weight || ''
    }, metalRate, makingRate);
    setItems(prev => [...prev, newItem]);
    setSearchQ('');
    setShowSuggestions(false);
  }, [metalRate, makingRate]);

  /* ─── Barcode Scanner (keyboard-wedge) ─── */
  const handleBarcodeScan = useCallback(async (code) => {
    setSearchQ('');
    setShowSuggestions(false);
    try {
      const res = await api.get(`/inventory/scan/?barcode=${encodeURIComponent(code)}`);
      const product = res.data?.product;
      if (!product) return;

      if (product.metal_type && metalType && product.metal_type.toLowerCase() !== metalType.toLowerCase()) {
        triggerScanAlert({
          title: 'Metal Type Conflict',
          barcode: code,
          message: `'${product.name}' is ${product.metal_type.toUpperCase()}, but this bill is set for ${metalType.toUpperCase()}.`,
          type: 'warning'
        });
        return;
      }

      let duplicate = false;
      setItems(prev => {
        if (prev.some(it => it.inventory_id === product.id)) {
          duplicate = true;
          return prev;
        }
        const newItem = recalcItem({
          ...createEmptyItem(),
          inventory_id: product.id,
          name: product.name,
          huid: product.huid || '',
          weight: product.net_weight || ''
        }, metalRate, makingRate);
        return [...prev, newItem];
      });

      if (duplicate) {
        triggerScanAlert({
          title: 'Item Already on Bill',
          barcode: code,
          message: `'${product.name}' (${product.barcode}) is already added to this bill.`,
          type: 'warning'
        });
      } else {
        toast.success(`Scanned: ${product.name} (${product.barcode})`);
      }
    } catch (err) {
      const status = err.response?.status;
      const detail = err.response?.data?.detail;
      if (status === 404) {
        triggerScanAlert({
          title: 'Product Out of Inventory',
          barcode: code,
          message: detail || `No product found in inventory with barcode '${code}'.`,
          type: 'danger'
        });
      } else if (status === 409) {
        triggerScanAlert({
          title: 'Product Out of Inventory',
          barcode: code,
          message: detail || `Product with barcode '${code}' is already sold or out of inventory.`,
          type: 'danger'
        });
      } else {
        triggerScanAlert({
          title: 'Scan Lookup Error',
          barcode: code,
          message: 'Barcode lookup failed. Check backend server connection.',
          type: 'danger'
        });
      }
    }
  }, [metalType, metalRate, makingRate, triggerScanAlert]);

  useEffect(() => {
    if (!tabId) return;
    return registerBillingListener(tabId, handleBarcodeScan);
  }, [tabId, registerBillingListener, handleBarcodeScan]);

  /* ─── Click-outside & Keyboard Shortcuts ─── */
  useEffect(() => {
    const mouseHandler = (e) => {
      if (!isActive) return;
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target)) {
        setShowSuggestions(false);
      }
      if (custWrapRef.current && !custWrapRef.current.contains(e.target)) {
        setShowCustSuggestions(false);
      }
    };

    const keyHandler = (e) => {
      if (!isActive) return;
      if (e.ctrlKey && e.key === 's') { e.preventDefault(); handleSave(); }
      if (e.ctrlKey && e.key === 'p') { e.preventDefault(); handlePrint(); }
      if (e.key === 'Escape' && !showModal) { handleCancel(); }
    };

    document.addEventListener('mousedown', mouseHandler);
    document.addEventListener('keydown', keyHandler);
    return () => {
      document.removeEventListener('mousedown', mouseHandler);
      document.removeEventListener('keydown', keyHandler);
    };
  }, [showModal, isActive]);


  const addEmptyItem = useCallback(() => {
    setItems(prev => [...prev, createEmptyItem()]);
  }, []);

  const removeItem = useCallback((id) => {
    setItems(prev => prev.filter(it => it.id !== id));
  }, []);

  /* ─── Recalc all items when rate changes ─── */
  useEffect(() => {
    if (metalRate > 0) {
      setItems(prev => prev.map(it => recalcItem(it, metalRate, makingRate)));
    }
  }, [metalRate, makingRate]);

  const prevAdvanceTotal = useMemo(() => {
    return orderAdvances
      .filter(p => p.status === 'active' && !p.is_refund)
      .reduce((sum, p) => sum + parseFloat(p.amount || 0), 0)
    - orderAdvances
      .filter(p => p.status === 'active' && p.is_refund)
      .reduce((sum, p) => sum + parseFloat(p.amount || 0), 0);
  }, [orderAdvances]);

  const calc = useMemo(() => {
    return calculateBill({
      items,
      metalRate,
      oldSettlementMode,
      oldWeight: (useOldWeight || (useOldVoucher && oldVoucherRateMode === 'current')) ? oldWeight : 0,
      oldDeductPct,
      oldValueDirect: useOldDirect ? oldValueDirect : 0,
      oldVoucherAmount: useOldVoucher ? (oldVoucherData?.amount || 0) : 0,
      oldVoucherNo: useOldVoucher ? oldVoucherNo : '',
      oldVoucherRateMode,
      hallmarkCount,
      hallmarkValue,
      isInvoice: billType === 'Invoice',
      otherCharges,
      advance: orderTimeAdvance + prevAdvanceTotal + (billType === 'Invoice' ? 0 : (parseFloat(advance) || 0)),
      discount,
      creditApplied: creditAppliedAmount,
      cashAmt,
      onlineAmt,
      isIgst,
      gstRate: parseFloat(shop?.default_gst_rate) || 3.0,
      igstRate: parseFloat(shop?.default_igst_rate) || 3.0,
    });
  }, [items, metalRate, oldSettlementMode, useOldWeight, useOldDirect, useOldVoucher, oldWeight, oldDeductPct, oldValueDirect, oldVoucherData, oldVoucherNo, oldVoucherRateMode, hallmarkCount, hallmarkValue, billType, otherCharges, advance, orderTimeAdvance, prevAdvanceTotal, discount, creditAppliedAmount, cashAmt, onlineAmt, isIgst, shop]);

  /* ─── Order Integration ─── */
  const [orderLoading, setOrderLoading] = useState(false);

  const handleLoadOrder = async () => {
    if (!orderNumber.trim()) return;
    setOrderLoading(true);
    try {
      const res = await api.get(`/orders/?search=${encodeURIComponent(orderNumber)}`);
      const ordersList = extractList(res.data);
      const targetNo = orderNumber.trim().toLowerCase();
      const ord = ordersList.find(o => {
        const orderNoLower = o.order_no.trim().toLowerCase();
        return orderNoLower === targetNo || orderNoLower.endsWith(targetNo) || orderNoLower.includes(targetNo);
      }) || ordersList[0];

      if (!ord) {
        toast.error('Order not found or invalid.');
        return;
      }

      setFetchOrderData(ord);
    } catch (err) {
      console.error(err);
      toast.error('Error fetching order.');
    } finally {
      setOrderLoading(false);
    }
  };

  const handleConfirmImportOrder = (ord, selectedItemIds) => {
    skipCreditResetRef.current = true;
    if (ord.customer) setCustomerId(ord.customer);
    if (ord.customer_detail?.name)    setCustName(ord.customer_detail.name);
    if (ord.customer_detail?.phone)   setCustMobile(ord.customer_detail.phone);
    if (ord.customer_detail?.address) setCustAddress(ord.customer_detail.address);

    setOrderDate(ord.created_at?.split('T')[0] || '');
    setLinkedOrderId(ord.id);
    setLoadedOrderTotal(parseFloat(ord.grand_total || 0));

    const orderMetal = ord.metal_type
      ? ord.metal_type.charAt(0).toUpperCase() + ord.metal_type.slice(1).toLowerCase()
      : '';
    if (orderMetal && ['Gold', 'Silver'].includes(orderMetal)) {
      setMetalType(orderMetal);
    }

    const orderBillType = ord.order_type === 'estimate' ? 'Estimate' : 'Invoice';
    setBillType(orderBillType);

    let orderMetalRate = parseFloat(ord.metal_rate || 0);
    if (orderMetalRate > 0) {
      if (ord.metal_type?.toLowerCase() === 'silver') {
        if (orderMetalRate > 300) orderMetalRate = orderMetalRate / 10;
      } else {
        if (orderMetalRate > 2000) orderMetalRate = orderMetalRate / 10;
      }
      setMetalRate(orderMetalRate);
    }
    const orderMakingRate = parseFloat(ord.making_rate || 0);
    if (orderMakingRate > 0) setMakingRate(orderMakingRate);

    const orderOtherCharges = parseFloat(ord.others || 0);
    if (orderOtherCharges > 0) setOtherCharges(String(orderOtherCharges));

    const orderDiscount = parseFloat(ord.discount || 0);
    if (orderDiscount > 0) setDiscount(String(orderDiscount));

    const orderHallmarkAmt = parseFloat(ord.hallmark || 0);
    if (orderHallmarkAmt > 0) {
      const derivedCount = Math.round(orderHallmarkAmt / (hallmarkValue || 53));
      if (derivedCount > 0) setHallmarkCount(String(derivedCount));
    }

    const ordOldMode = ord.old_settlement_mode || 'none';
    const ordOldWt   = parseFloat(ord.old_weight || 0);
    const ordOldDirect = parseFloat(ord.old_value_direct || 0);
    const ordOldDeductPct = parseFloat(ord.old_deduct_percent || 0);

    if (ordOldMode && ordOldMode !== 'none') {
      if (ordOldMode === 'voucher') {
        setUseOldVoucher(true);
        setUseOldDirect(false);
        setUseOldWeight(false);
      } else if (ordOldMode === 'weight') {
        setUseOldWeight(true);
        setUseOldDirect(false);
        setUseOldVoucher(false);
      } else if (ordOldMode === 'value') {
        setUseOldDirect(true);
        setUseOldWeight(false);
        setUseOldVoucher(false);
      } else if (ordOldMode === 'both') {
        if (orderBillType === 'Invoice') {
          setUseOldVoucher(true);
          setUseOldDirect(true);
          setUseOldWeight(false);
        } else {
          setUseOldWeight(true);
          setUseOldDirect(true);
          setUseOldVoucher(false);
        }
      }
      if (ordOldWt > 0)      setOldWeight(String(ordOldWt));
      if (ordOldDirect > 0)  setOldValueDirect(String(ordOldDirect));
      if (ordOldDeductPct > 0) setOldDeductPct(String(ordOldDeductPct));

      if (ordOldMode === 'voucher') {
        const vNo = ord.old_purchase_voucher_no || ord.old_purchase_voucher_detail?.voucher_no || '';
        const vData = ord.old_purchase_voucher_detail || null;
        const rateMode = ord.old_voucher_rate_used || 'saved';
        setOldVoucherNo(vNo);
        setOldVoucherRateMode(rateMode);
        if (vData) {
          setOldVoucherData(vData);
          if (rateMode === 'saved') {
            setOldValueDirect(String(vData.amount || ordOldDirect || 0));
            setOldWeight(String(vData.net_weight || ordOldWt || 0));
          } else {
            setOldWeight(String(vData.net_weight || ordOldWt || 0));
          }
        } else if (vNo) {
          api.get(`/old-purchases/vouchers/lookup/?no=${encodeURIComponent(vNo)}&order_no=${encodeURIComponent(ord.order_no)}`)
            .then(res => {
              if (res.data?.voucher) {
                setOldVoucherData(res.data.voucher);
                if (rateMode === 'saved') {
                  setOldValueDirect(String(res.data.voucher.amount || ordOldDirect || 0));
                  setOldWeight(String(res.data.voucher.net_weight || ordOldWt || 0));
                } else {
                  setOldWeight(String(res.data.voucher.net_weight || ordOldWt || 0));
                }
              }
            })
            .catch(() => {});
        }
      }
    }

    const orderAdv = parseFloat(ord.advance || 0);
    setOrderTimeAdvance(orderAdv);

    let receiptsList = ord.advance_payments || [];
    setOrderAdvances(receiptsList.filter(p => p.status === 'active'));
    setAdvance('');

    if (ord.credit_note_usages && ord.credit_note_usages.length > 0) {
      const orderCNs = ord.credit_note_usages.map(u => ({
        credit_note_id: u.credit_note_id,
        credit_note_no: u.credit_note_no,
        amount: parseFloat(u.amount_used || 0),
        reason: u.reason || 'Applied to Order',
        from_order: true,
      }));
      setAppliedCreditNotes(orderCNs);
    } else if (parseFloat(ord.credit_applied || 0) > 0) {
      setAppliedCreditNotes([{
        credit_note_id: 'order-credit',
        credit_note_no: `Order #${ord.order_no} Credit`,
        amount: parseFloat(ord.credit_applied || 0),
        reason: 'Applied to Order',
        from_order: true,
      }]);
    } else {
      setAppliedCreditNotes([]);
    }

    const currentRate  = orderMetalRate || metalRate;
    const currentMRate = parseFloat(ord.making_rate || 0) || makingRate;

    const selectedItems = (ord.items || []).filter(i => selectedItemIds.has(i.id));

    if (selectedItems.length > 0) {
      const mappedItems = selectedItems.map(i => {
        const weight = String(parseFloat(i.inventory_item_detail?.net_weight || i.expected_weight || i.weight || 0) || '');
        const makingCharges = String(parseFloat(i.making_charge || 0) || '');

        const baseItem = {
          id: Date.now() + Math.random(),
          inventory_id: i.inventory_item || i.inventory_item_detail?.id || null,
          name: i.inventory_item_detail?.name || i.product_name || '',
          huid: i.inventory_item_detail?.huid || '',
          weight,
          makingCharges,
          metalValue: parseFloat(i.metal_value || 0) || 0,
          total:      parseFloat(i.total || 0) || 0,
          _fromOrder: true,
        };

        return recalcItem(baseItem, currentRate, currentMRate);
      });

      setItems(mappedItems);
      toast.success(`Imported ${mappedItems.length} completed item(s) from order ${ord.order_no}.`);
    }

    setFetchOrderData(null);
  };

  const handleFetchVoucher = async () => {
    if (!oldVoucherNo.trim()) return;
    setOldVoucherLoading(true);
    setOldVoucherError(null);
    setOldVoucherData(null);
    try {
      const orderParam = orderNumber.trim() ? `&order_no=${encodeURIComponent(orderNumber.trim())}` : '';
      const res = await api.get(`/old-purchases/vouchers/lookup/?no=${encodeURIComponent(oldVoucherNo.trim())}${orderParam}`);
      const data = res.data;
      if (!data.found) {
        setOldVoucherError(data.error_message || 'Voucher not found.');
        toast.error(data.error_message || 'Voucher not found.');
        return;
      }
      if (!data.can_use) {
        setOldVoucherError(data.error_message || 'This voucher is already adjusted.');
        toast.error('This voucher is already adjusted!');
        setOldVoucherData(data.voucher);
        return;
      }
      const v = data.voucher;
      setOldVoucherData(v);
      setOldWeight(String(v.net_weight));
      if (!useOldDirect) {
        setOldValueDirect('');
      }
      setOldDeductPct('0');
      
      // Auto-populate customer details if empty or Walk-in
      if (v.customer_detail) {
        if (!custName.trim() || custName === 'Walk-in Customer' || custName === 'Walk-in') {
          setCustName(v.customer_detail.name || '');
          setCustMobile(v.customer_detail.phone || '');
          setCustAddress(v.customer_detail.address || '');
          setCustomerId(v.customer_detail.id || null);
          toast.info(`Auto-populated customer details from voucher: ${v.customer_detail.name}`);
        }
      }
      
      toast.success(`Voucher ${v.voucher_no} loaded successfully!`);
    } catch (err) {
      console.error(err);
      const msg = err.response?.data?.detail || 'Voucher not found or error occurred.';
      setOldVoucherError(msg);
      toast.error(msg);
    } finally {
      setOldVoucherLoading(false);
    }
  };


  /* ─── Actions ─── */
  const handleSave = async (redirectList = true, bypassWarning = false) => {
    if (!custName.trim() && !bypassWarning) {
      setPendingAction(redirectList ? 'save' : 'save_silent');
      setShowCustWarning(true);
      return false;
    }
    try {
      const finalCustName = custName.trim() || 'Walk-in';
      let finalId = customerId;
      if (!finalId) {
        const cr = await api.post('/customers/', {
          shop: 1, name: finalCustName, phone: custMobile || `NA-${Date.now().toString().slice(-8)}`, address: custAddress
        });
        finalId = cr.data.id;
        setCustomerId(finalId);
      }

      const payload = {
        shop_id: 1,
        customer_id: finalId, // Explicit backend FK
        customer_name: finalCustName,
        customer_mobile: custMobile,
        customer_address: custAddress,
        metal_type: metalType,
        rate_10gm: (metalRate * 10) || 0,
        making_rate: makingRate || 0,
        invoice_no: billType === 'Invoice' ? null : undefined,
        old_purchase_voucher_id: useOldVoucher ? (oldVoucherData?.id || null) : null,
        old_purchase_voucher_no: useOldVoucher ? (oldVoucherNo || null) : null,
        old_voucher_rate_used: useOldVoucher ? (oldVoucherRateMode || 'saved') : 'saved',
        items: items.map(it => ({
          inventory_id: it.inventory_id,
          weight: it.weight || 0,
          making: it.makingCharges || 0,
          metalValue: it.metalValue || 0,
          total: it.total || 0,
          product_name: it.name,
          purity: metalType.toLowerCase() === 'silver' ? '925' : '22K'
        })),
        totals: {
          total_weight: calc.totalWeight,
          making_total: calc.totalMaking,
          subtotal: calc.subtotal,
          old_weight: calc.oldWt,
          old_amount: calc.effectiveOldValue || 0,
          old_value_direct: useOldDirect ? (parseFloat(oldValueDirect) || 0) : 0,
          old_settlement_mode: oldSettlementMode,
          old_metal_raw_value: calc.oldMV || 0,
          old_deduct_percent: calc.oldDeductPct || 0,
          old_deduct_amount: calc.oldDeductAmt || 0,
          old_purchase_voucher_id: useOldVoucher ? (oldVoucherData?.id || null) : null,
          old_purchase_voucher_no: useOldVoucher ? (oldVoucherNo || null) : null,
          old_voucher_rate_used: useOldVoucher ? (oldVoucherRateMode || 'saved') : 'saved',
          advance: calc.advanceVal,
          discount: calc.discountVal,
          hallmark: calc.hallmarkAmt,
          others: calc.otherChargesVal,
          cgst: calc.cgst,
          sgst: calc.sgst,
          igst: calc.igst,
          round_off: calc.roundOffVal,
          grand_total: calc.finalAmt,
          transaction_type: calc.transactionType
        },
        payments: [
          { mode: 'cash', amount: cashAmt },
          { mode: 'upi', amount: onlineAmt }
        ].filter(p => p.amount > 0),
        credit_note_applications: appliedCreditNotes.map(n => ({ credit_note_id: n.credit_note_id, amount: n.amount })),
        ...(linkedOrderId ? { order_id: linkedOrderId } : {}),
      };

      let savedNo = '';
      if (isEdit) {
        const endpoint = billType === 'Invoice' ? `/billing/invoices/${editBillId}/` : `/billing/estimates/${editBillId}/`;
        const res = await api.put(endpoint, payload);
        savedNo = res.data?.invoice_no || res.data?.estimate_no || billNumber;
        if (savedNo) setBillNumber(savedNo);
        if (redirectList) {
          toast.success(`${billType} updated successfully!`);
          closeTabAndSwitch(tabId, '/billing/list', 'Bills List');
        }
      } else {
        if (billType === 'Invoice') {
          const res = await api.post('/billing/invoices/', payload);
          savedNo = res.data?.invoice_no || res.data?.data?.invoice_no || '';
        } else {
          const res = await api.post('/billing/estimates/', payload);
          savedNo = res.data?.estimate_no || res.data?.data?.estimate_no || '';
        }
        if (savedNo) setBillNumber(savedNo);
        if (redirectList) {
          toast.success('Bill saved successfully!');
          closeTabAndSwitch(tabId, '/billing/list', 'Bills List');
        }
      }
      return { success: true, billNo: savedNo };
    } catch (err) {
      console.error(err);
      toast.error('Failed to save bill on backend.');
      return false;
    }
  };

  const handlePrint = async () => {
    if (!custName.trim()) {
      setPendingAction('print');
      setShowCustWarning(true);
      return;
    }
    // Open the print preview from current form state WITHOUT saving.
    // The bill is persisted only when the user clicks "Confirm Print"
    // inside the preview (see handleConfirmPrint below).
    setPrintData(buildBillDocData(billNumber || 'TBD'));
  };

  // Persist the bill to the backend. Invoked by the preview modal's
  // "Confirm Print" action. Returns { success, data } so the modal can
  // print the freshly-numbered document.
  const handleConfirmPrint = async () => {
    const result = await handleSave(false, true);
    const success = result === true || result?.success;
    if (!success) return { success: false };
    const assignedBillNo = (result?.billNo) || billNumber || 'TBD';
    return { success: true, data: buildBillDocData(assignedBillNo) };
  };

  const buildBillDocData = (assignedBillNo) => {
    {
      const finalCustName = custName.trim() || 'Walk-in';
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
        docType: billType === 'Invoice' ? 'TAX INVOICE' : 'ESTIMATE',
        theme: metalType.toLowerCase() === 'silver' ? 'silver' : 'gold',
        customer: { name: finalCustName, phone: custMobile, address: custAddress },
        meta: {
          number: assignedBillNo,
          date: new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true }),
        },
        rates: { rate10gm: metalRate * 10, makingRate: makingRate },
        items: items.map(it => ({
          name: it.name,
          huid: billType === 'Invoice' ? it.huid : undefined,
          weight: it.weight || 0,
          metalValue: it.metalValue || 0,
          making: it.makingCharges || 0,
          total: it.total || 0
        })),
        orderNumber: orderNumber || '',
        orderDate: orderDate || '',
        oldMetal: calc.hasOld ? {
          weight: calc.oldWt,
          value: calc.effectiveOldValue,
          mode: oldSettlementMode,
          rawValue: calc.oldMV,
          deductPct: calc.oldDeductPct,
          deductAmt: calc.oldDeductAmt,
          voucherNo: useOldVoucher ? (oldVoucherNo || null) : null,
          voucherDate: useOldVoucher ? (oldVoucherData?.date || null) : null,
          voucherValue: useOldVoucher ? (calc.effectiveOldVoucherValue || parseFloat(oldVoucherData?.amount) || 0) : 0,
          directValue: useOldDirect ? (parseFloat(oldValueDirect) || 0) : 0,
          rateUsed: oldVoucherRateMode
        } : null,
        returnBreakdown: calc.returnBreakdown || null,
        totals: {
          weightTotal: calc.totalWeight,
          makingTotal: calc.totalMaking,
          subtotal: calc.subtotal,
          cgst: calc.cgst,
          sgst: calc.sgst,
          igst: calc.igst,
          isIgst: calc.isIgst,
          gstRate: shop?.default_gst_rate || 3,
          igstRate: shop?.default_igst_rate || 3,
          otherCharges: calc.otherChargesVal,
          hallmark: calc.hallmarkAmt,
          advance: calc.advanceVal,
          orderAdvance: orderTimeAdvance,
          receiptAdvance: prevAdvanceTotal,
          newAdvance: billType === 'Invoice' ? 0 : (parseFloat(advance) || 0),
          discount: calc.discountVal,
          roundOff: calc.roundOffVal,
          finalAmount: calc.finalAmt,
          amountInWords: calc.amountInWords,
          transactionType: calc.transactionType,
          creditApplied: creditAppliedAmount,
          appliedCreditNotes: appliedCreditNotes,
        },
        payment: {
          amounts: [
            { mode: 'CASH', amount: parseFloat(cashAmt) || 0 },
            { mode: 'ONLINE', amount: parseFloat(onlineAmt) || 0 }
          ].filter(x => x.amount > 0)
        },
        advanceHistory: (() => {
          const list = (orderAdvances && orderAdvances.length > 0)
            ? orderAdvances.map(adv => ({
                receiptNo: adv.receipt_no || '',
                amount: parseFloat(adv.amount) || 0,
                paymentMode: adv.payment_mode || 'cash',
                date: adv.payment_date || '',
                notes: adv.notes || '',
                status: adv.status || 'active',
                isRefund: adv.is_refund || false,
              }))
            : [];
          if (orderTimeAdvance > 0) {
            list.unshift({
              receiptNo: orderNumber ? `Order #${orderNumber} (Booking)` : 'Booking Advance',
              amount: orderTimeAdvance,
              paymentMode: 'cash',
              date: orderDate || '',
              notes: 'Advance at order booking',
              status: 'active',
              isRefund: false,
            });
          }
          return list;
        })()

      };

      return docData;
    }
  };

  const handleCancel = () => {
    closeTab(tabId);
  };

  const handleProceedWalkin = async () => {
    setShowCustWarning(false);
    if (pendingAction === 'save') {
      await handleSave(true, true);
    } else if (pendingAction === 'save_silent') {
      await handleSave(false, true);
    } else if (pendingAction === 'print') {
      // Open preview from form state; save happens on Confirm Print.
      setPrintData(buildBillDocData(billNumber || 'TBD'));
    }
    setPendingAction(null);
  };

  const handleCancelWarning = () => {
    setShowCustWarning(false);
    setPendingAction(null);
    setTimeout(() => {
      const nameInput = document.getElementById('bill-cust-name');
      if (nameInput) nameInput.focus();
    }, 100);
  };


  /* ═══ RENDER ═══ */
  if (showModal) {
    return <BillSetupModal onStart={handleStart} onClose={() => navigate('/dashboard')} />;
  }

  if (loadingBill) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: 400, gap: 16 }}>
        <i className="fa-solid fa-spinner fa-spin" style={{ fontSize: 32, color: 'var(--color-primary)' }}></i>
        <span style={{ color: 'var(--text-secondary)' }}>Loading bill details…</span>
      </div>
    );
  }

  return (
    <div className="animate-fade-in">
      <div className="page-header">
        <div className="page-header__top">
          <div className="flex items-center gap-3">
            <h1 className="page-header__title">
              {isEdit ? `Edit ${metalType} ${billType}` : `New ${metalType} ${billType}`}
            </h1>
            <span className={`badge ${billType === 'Invoice' ? 'badge--primary' : 'badge--info'}`} style={{ fontSize: 'var(--text-sm)', padding: '4px 12px' }}>
              {billNumber || (billType === 'Invoice' ? 'INV-2026-TBD' : 'EST-2026-TBD')}
            </span>
            {isEdit && (
              <span className="badge badge--warning" style={{ fontSize: 'var(--text-xs)', padding: '3px 8px' }}>
                <i className="fa-solid fa-pen-to-square" style={{ marginRight: 4 }}></i>Edit Mode
              </span>
            )}
            <span className="badge badge--warning" style={{ fontSize: 'var(--text-sm)', padding: '4px 12px' }}>
              <i className="fa-solid fa-coins" style={{ marginRight: 4 }}></i>
              {metalType} @ {fmt(metalRate)}/g
            </span>
            <div className="doc-type-toggle" title="Switch between Invoice and Estimate at any time">
              <button
                type="button"
                className={`doc-type-toggle__btn doc-type-toggle__btn--invoice${billType === 'Invoice' ? ' doc-type-toggle__btn--active' : ''}`}
<<<<<<< HEAD
                onClick={() => {
                  setBillType('Invoice');
                  setAdvance('');
                  setUseOldWeight(false);
                  setOldWeight('');
                }}
=======
                onClick={() => { setBillType('Invoice'); setAdvance(''); }}
>>>>>>> 440271d24b871773b4b442a48eb0e12893cebbbb
              >
                <i className="fa-solid fa-file-invoice"></i> Invoice
              </button>
              <button
                type="button"
                className={`doc-type-toggle__btn doc-type-toggle__btn--estimate${billType === 'Estimate' ? ' doc-type-toggle__btn--active' : ''}`}
                onClick={() => {
                  setBillType('Estimate');
                  setUseOldVoucher(false);
                  setOldVoucherNo('');
                  setOldVoucherData(null);
                  setOldVoucherError(null);
                }}
              >
                <i className="fa-solid fa-file-lines"></i> Estimate
              </button>
            </div>
            {billType === 'Invoice' && (
              <span className="badge badge--success" style={{ fontSize: 'var(--text-xs)', padding: '3px 8px' }}>GST 3%</span>
            )}
          </div>
          <div className="page-header__actions">
            <span className="kbd-hint">Ctrl+S Save</span>
            <span className="kbd-hint">Ctrl+P Print</span>
            <button className="btn btn--ghost btn--sm" onClick={handleCancel}>
              <i className="fa-solid fa-xmark"></i> Cancel
            </button>
            <button className="btn btn--ghost" onClick={handlePrint}>
              <i className="fa-solid fa-print"></i> Print Bill
            </button>
            <button className="btn btn--success" onClick={handleSave}>
              <i className={`fa-solid ${isEdit ? 'fa-floppy-disk' : 'fa-check'}`}></i>
              {isEdit ? `Update ${billType}` : 'Save Bill'}
            </button>
          </div>
        </div>
      </div>

      {/* ─── Customer + Bill Info ─── */}
      <div className="billing-form animate-fade-in-up" style={{ marginBottom: 'var(--space-4)' }}>
        <div className="billing-form__header">
          <span className="billing-form__header-title">
            <i className="fa-solid fa-user" style={{ marginRight: 8, opacity: 0.6 }}></i>
            Customer & Bill Information
          </span>
        </div>
        <div className="billing-form__body" style={{ padding: 'var(--space-4) var(--space-5)' }}>
          <div className="form-row" style={{ gridTemplateColumns: '1.5fr 1fr 2fr' }}>
            <div className="form-group" style={{ marginBottom: 'var(--space-3)', position: 'relative' }} ref={custWrapRef}>
              <label className="form-label">Customer Name *</label>
              <input
                className="form-input"
                type="text"
                placeholder="Enter customer name"
                value={custName}
                onChange={e => { setCustName(e.target.value); setCustomerId(null); setShowCustSuggestions(true); }}
                id="bill-cust-name"
              />
              {showCustSuggestions && custSuggestions.length > 0 && (
                <div className="search-ac__dropdown">
                  {custSuggestions.map(c => (
                    <div key={c.id} className="search-ac__item" onClick={() => selectCustomer(c)}>
                      <span>{c.name}</span>
                      <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{c.phone}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="form-group" style={{ marginBottom: 'var(--space-3)' }}>
              <label className="form-label">Mobile Number</label>
              <input className="form-input" type="tel" placeholder="Phone number" value={custMobile} onChange={e => setCustMobile(e.target.value)} id="bill-cust-mobile" />
            </div>
            <div className="form-group" style={{ marginBottom: 'var(--space-3)' }}>
              <label className="form-label">Address</label>
              <input className="form-input" type="text" placeholder="Customer address" value={custAddress} onChange={e => setCustAddress(e.target.value)} id="bill-cust-addr" />
            </div>
          </div>
          <div className="form-row" style={{ gridTemplateColumns: '1fr 1fr 1fr 1fr' }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Bill Date *</label>
              <input className="form-input" type="date" value={billDate} onChange={e => setBillDate(e.target.value)} id="bill-date" />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Order Number</label>
              {isEdit && linkedOrderId ? (
                <div className="flex gap-2" style={{ alignItems: 'center' }}>
                  <div className="form-input" style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 8, background: 'var(--bg-muted)', cursor: 'not-allowed', opacity: 0.85 }}>
                    <i className="fa-solid fa-lock" style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}></i>
                    <span style={{ fontWeight: 600, color: 'var(--text-secondary)', fontSize: 'var(--text-sm)' }}>{orderNumber}</span>
                  </div>
                  <button
                    type="button"
                    className="btn btn--danger btn--sm"
                    style={{ padding: '0 10px', whiteSpace: 'nowrap' }}
                    onClick={() => setShowDetachOrderModal(true)}
                    title="Remove linked order (deletes imported order items)"
                  >
                    <i className="fa-solid fa-unlink"></i>
                  </button>
                </div>
              ) : (
                <div className="flex gap-2">
                  <input
                    className="form-input"
                    type="text"
                    placeholder="Order #"
                    value={orderNumber}
                    onChange={e => setOrderNumber(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleLoadOrder();
                      }
                    }}
                    id="bill-order-num"
                  />
                  <button
                    type="button"
                    className="btn btn--secondary btn--sm"
                    style={{ padding: '0 10px' }}
                    onClick={handleLoadOrder}
                    disabled={orderLoading || !orderNumber.trim()}
                    title="Fetch Order Details"
                  >
                    {orderLoading ? <i className="fa-solid fa-spinner fa-spin"></i> : <i className="fa-solid fa-cloud-arrow-down"></i>}
                  </button>
                </div>
              )}
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Order Date</label>
              <input className="form-input" type="date" value={orderDate} onChange={e => setOrderDate(e.target.value)} id="bill-order-date" />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">{metalType} Rate (₹/g)</label>
              <select
                className="form-input form-select"
                value={`${metalRate}_${makingRate}`}
                onChange={e => {
                   const [rt, mk] = e.target.value.split('_');
                   setMetalRate(parseFloat(rt) || 0);
                   setMakingRate(parseFloat(mk) || 0);
                }}
                id="bill-metal-rate"
                style={{ fontWeight: 700, color: 'var(--color-warning)' }}
              >
                {rateOptions.length === 0 && <option value={`${metalRate}_${makingRate}`}>{metalRate > 0 ? `₹${metalRate}` : 'No rates set'}</option>}
                {rateOptions.map(r => (
                  <option key={r.key} value={`${r.rate}_${r.making}`}>{r.label} — ₹{r.rate.toLocaleString('en-IN')}/g</option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* ─── Product Search + Items Table ─── */}
      <div className="billing-form animate-fade-in-up" style={{ animationDelay: '60ms', animationFillMode: 'both', marginBottom: 'var(--space-4)' }}>
        <div className="billing-form__header">
          <span className="billing-form__header-title">
            <i className="fa-solid fa-gem" style={{ marginRight: 8, opacity: 0.6 }}></i>
            Bill Items
          </span>
          <div className="flex gap-2">
            <div className="search-ac" ref={searchWrapRef} style={{ width: 340 }}>
              <div style={{ position: 'relative' }}>
                <i className="fa-solid fa-magnifying-glass" style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', fontSize: 'var(--text-xs)', pointerEvents: 'none' }}></i>
                <input
                  ref={searchRef}
                  className="form-input"
                  type="text"
                  placeholder="Search product or scan barcode..."
                  value={searchQ}
                  onChange={e => { setSearchQ(e.target.value); setShowSuggestions(true); }}
                  onFocus={() => searchQ && setShowSuggestions(true)}
                  style={{ height: 34, fontSize: 'var(--text-sm)', paddingLeft: 34 }}
                  id="bill-product-search"
                />
              </div>
              {showSuggestions && suggestions.length > 0 && (
                <div className="search-ac__dropdown">
                  {suggestions.map((p, i) => (
                    <div key={p.id || i} className="search-ac__item" onClick={() => addItemFromSearch(p)}>
                      <div style={{ display: 'flex', flexDirection: 'column' }}>
                        <span style={{ fontWeight: 500 }}>{p.name}</span>
                        <span style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>{p.barcode} • {p.purity} • {Number(p.net_weight).toFixed(3)}g</span>
                      </div>
                      <span className={`badge badge--${p.metal_type === 'gold' ? 'warning' : 'info'}`} style={{ fontSize: '0.6rem', padding: '1px 6px', textTransform: 'capitalize' }}>{p.metal_type}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <button className="btn btn--primary btn--sm" onClick={addEmptyItem} title="Add empty row">
              <i className="fa-solid fa-plus"></i> Add Item
            </button>
          </div>
        </div>

        {/* Items Table */}
        <div style={{ overflow: 'visible' }}>
          <table className="billing-items-table">
            <thead>
              <tr>
                <th style={{ width: '3%' }}>#</th>
                <th style={{ width: billType === 'Invoice' ? '22%' : '28%' }}>Product Name</th>
                {billType === 'Invoice' && <th style={{ width: '10%' }}>HUID</th>}
                <th style={{ width: '10%' }}>Weight (g)</th>
                <th style={{ width: '14%' }}>Metal Value (₹)</th>
                <th style={{ width: '12%' }}>Making (₹)</th>
                <th style={{ width: '14%' }}>Total (₹)</th>
                <th style={{ width: '4%' }}></th>
              </tr>
            </thead>
            <tbody>
              {items.length === 0 ? (
                <tr>
                  <td colSpan={billType === 'Invoice' ? 8 : 7} style={{ textAlign: 'center', padding: 'var(--space-8)', color: 'var(--text-muted)' }}>
                    <i className="fa-solid fa-box-open" style={{ fontSize: '1.5rem', marginBottom: 8, display: 'block', opacity: 0.3 }}></i>
                    Search for a product above or click "Add Item"
                  </td>
                </tr>
              ) : items.map((item, idx) => (
                <tr key={item.id}>
                  <td style={{ color: 'var(--text-muted)', fontWeight: 600, fontSize: 'var(--text-sm)' }}>{idx + 1}</td>
                  <td>
                    <ProductNameInput value={item.name} onChange={val => updateItem(item.id, 'name', val)} placeholder="Product name" style={{ height: 32, fontSize: 'var(--text-sm)' }} />
                  </td>
                  {billType === 'Invoice' && (
                    <td>
                      <input className="form-input" type="text" placeholder="HUID" value={item.huid} onChange={e => updateItem(item.id, 'huid', e.target.value)} style={{ height: 32, fontSize: 'var(--text-sm)', fontFamily: 'monospace', letterSpacing: '0.05em' }} maxLength={6} />
                    </td>
                  )}
                  <td>
                    <input className="form-input" type="number" step="0.001" placeholder="0.000" value={item.weight} onChange={e => updateItem(item.id, 'weight', e.target.value)} style={{ height: 32, fontSize: 'var(--text-sm)' }} />
                  </td>
                  <td>
                    <span className="bill-readonly-val">{item.metalValue ? fmt(item.metalValue) : '—'}</span>
                  </td>
                  <td>
                    <input className="form-input" type="number" step="1" placeholder="0" value={item.makingCharges} onChange={e => updateItem(item.id, 'makingCharges', e.target.value)} style={{ height: 32, fontSize: 'var(--text-sm)' }} />
                  </td>
                  <td>
                    <span className="bill-readonly-val bill-readonly-val--highlight">{item.total ? fmt(item.total) : '—'}</span>
                  </td>
                  <td>
                    <button className="btn btn--ghost btn--sm btn--icon" onClick={() => removeItem(item.id)} title="Remove" style={{ color: 'var(--color-danger)', width: 28, height: 28 }}>
                      <i className="fa-solid fa-trash-can" style={{ fontSize: '0.7rem' }}></i>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Totals Row */}
        {items.length > 0 && (
          <div className="bill-totals-bar">
            <div className="bill-totals-item">
              <span className="bill-totals-label">Total Weight</span>
              <span className="bill-totals-value">{calc.totalWeight.toFixed(3)} g</span>
            </div>
            <div className="bill-totals-item">
              <span className="bill-totals-label">Total Metal Value</span>
              <span className="bill-totals-value">{fmt(calc.totalMetalValue)}</span>
            </div>
            <div className="bill-totals-item">
              <span className="bill-totals-label">Total Making</span>
              <span className="bill-totals-value">{fmt(calc.totalMaking)}</span>
            </div>
            <div className="bill-totals-item" style={{ borderLeft: '2px solid var(--color-primary)', paddingLeft: 'var(--space-4)' }}>
              <span className="bill-totals-label" style={{ color: 'var(--color-primary-hover)' }}>{calc.hasOld ? 'Net Weight' : 'Product Value'}</span>
              <span className="bill-totals-value" style={{ color: 'var(--color-primary-hover)', fontSize: 'var(--text-md)', fontWeight: 700 }}>{calc.hasOld ? `${(calc.totalWeight - calc.oldWt).toFixed(3)}g` : fmt(calc.newProductValue)}</span>
            </div>
          </div>
        )}
      </div>

      {/* ─── Bottom Section: 2 Columns ─── */}
      <div className="bill-bottom-grid">
        {/* ═══ LEFT COLUMN ═══ */}
        <div>
          {/* Old Exchange */}
          <div className="billing-form animate-fade-in-up" style={{ animationDelay: '120ms', animationFillMode: 'both', marginBottom: 'var(--space-4)' }}>
            <div className="billing-form__header" style={{ padding: 'var(--space-3) var(--space-5)' }}>
              <span className="billing-form__header-title" style={{ fontSize: 'var(--text-sm)' }}>
                <i className="fa-solid fa-scale-balanced" style={{ marginRight: 8, opacity: 0.6 }}></i>
                Old Metal Exchange
              </span>
            </div>
            <div className="billing-form__body" style={{ padding: 'var(--space-3) var(--space-5) var(--space-4)' }}>
              <div style={{ display: 'flex', gap: 'var(--space-2)', marginBottom: 'var(--space-3)' }}>
                <button
                  type="button"
                  className={`btn btn--sm ${oldSettlementMode === 'none' ? 'btn--primary' : 'btn--ghost'}`}
                  onClick={() => {
                    setUseOldWeight(false);
                    setUseOldDirect(false);
                    setUseOldVoucher(false);
                    setOldWeight('');
                    setOldValueDirect('');
                    setOldVoucherNo('');
                    setOldVoucherData(null);
                    setOldVoucherError(null);
                  }}
                  style={{ flex: 1, fontSize: 'var(--text-xs)', gap: 4 }}
                >
                  <i className="fa-solid fa-xmark"></i> No Old Metal
                </button>
                <button
                  type="button"
                  className={`btn btn--sm ${useOldWeight ? 'btn--primary' : 'btn--ghost'}`}
                  disabled={billType === 'Invoice'}
                  title={billType === 'Invoice' ? 'By Weight is deactivated for Invoice' : ''}
                  onClick={() => {
                    if (billType === 'Invoice') return;
                    setUseOldWeight(prev => {
                      const next = !prev;
                      if (!next) setOldWeight('');
                      return next;
                    });
                  }}
                  style={{
                    flex: 1,
                    fontSize: 'var(--text-xs)',
                    gap: 4,
                    opacity: billType === 'Invoice' ? 0.4 : 1,
                    cursor: billType === 'Invoice' ? 'not-allowed' : 'pointer'
                  }}
                >
                  <i className="fa-solid fa-weight-scale"></i> By Weight
                </button>
                <button
                  type="button"
                  className={`btn btn--sm ${useOldDirect ? 'btn--primary' : 'btn--ghost'}`}
                  onClick={() => {
                    setUseOldDirect(prev => {
                      const next = !prev;
                      if (!next) setOldValueDirect('');
                      return next;
                    });
                  }}
                  style={{ flex: 1, fontSize: 'var(--text-xs)', gap: 4 }}
                >
                  <i className="fa-solid fa-indian-rupee-sign"></i> By Direct Value
                </button>
                <button
                  type="button"
                  className={`btn btn--sm ${useOldVoucher ? 'btn--primary' : 'btn--ghost'}`}
                  disabled={billType === 'Estimate'}
                  title={billType === 'Estimate' ? 'Purchase Voucher is deactivated for Estimate' : ''}
                  onClick={() => {
                    if (billType === 'Estimate') return;
                    setUseOldVoucher(prev => {
                      const next = !prev;
                      if (!next) {
                        setOldVoucherNo('');
                        setOldVoucherData(null);
                        setOldVoucherError(null);
                      }
                      return next;
                    });
                  }}
                  style={{
                    flex: 1,
                    fontSize: 'var(--text-xs)',
                    gap: 4,
                    opacity: billType === 'Estimate' ? 0.4 : 1,
                    cursor: billType === 'Estimate' ? 'not-allowed' : 'pointer'
                  }}
                >
                  <i className="fa-solid fa-ticket"></i> By Purchase Voucher
                </button>
              </div>

              {useOldVoucher && (
                <>
                  <div className="flex gap-2 items-end" style={{ marginBottom: 'var(--space-3)' }}>
                    <div className="form-group" style={{ flex: 1, marginBottom: 0 }}>
                      <label className="form-label">Purchase Voucher Number</label>
                      <input
                        className="form-input"
                        type="text"
                        placeholder="e.g. PV-2026-001"
                        value={oldVoucherNo}
                        onChange={e => setOldVoucherNo(e.target.value)}
                        onKeyDown={e => e.key === 'Enter' && handleFetchVoucher()}
                      />
                    </div>
                    <button
                      type="button"
                      className="btn btn--primary"
                      onClick={handleFetchVoucher}
                      disabled={oldVoucherLoading || !oldVoucherNo.trim()}
                      style={{ height: 38 }}
                    >
                      {oldVoucherLoading ? (
                        <i className="fa-solid fa-spinner fa-spin"></i>
                      ) : (
                        <>
                          <i className="fa-solid fa-magnifying-glass"></i> Fetch
                        </>
                      )}
                    </button>
                  </div>

                  {oldVoucherError && (
                    <div className="alert alert--danger" style={{ marginBottom: 'var(--space-3)', padding: 'var(--space-2) var(--space-3)', borderRadius: 'var(--radius-md)', fontSize: 'var(--text-sm)', color: '#991b1b', background: '#fee2e2', border: '1px solid #fca5a5' }}>
                      <i className="fa-solid fa-circle-xmark" style={{ marginRight: 6 }}></i>
                      {oldVoucherError}
                    </div>
                  )}

                  {oldVoucherData && (
                    <div className="card" style={{ padding: 'var(--space-3)', background: 'var(--bg-surface)', border: '1px solid var(--border-primary)', borderRadius: 'var(--radius-md)', marginBottom: 'var(--space-3)' }}>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px 16px', fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>
                        <div><strong>Voucher Date:</strong> {oldVoucherData.date}</div>
                        <div><strong>Metal:</strong> {oldVoucherData.purity} {oldVoucherData.metal_type?.toUpperCase()}</div>
                        <div><strong>Weight:</strong> {Number(oldVoucherData.net_weight || 0).toFixed(3)}g</div>
                        <div><strong>Voucher Amount:</strong> {fmt(oldVoucherData.amount)}</div>
                      </div>

                      <div style={{ marginTop: 'var(--space-3)', display: 'flex', gap: 'var(--space-2)' }}>
                        <button
                          type="button"
                          className={`btn btn--xs ${oldVoucherRateMode === 'saved' ? 'btn--primary' : 'btn--ghost'}`}
                          onClick={() => {
                            setOldVoucherRateMode('saved');
                          }}
                          style={{ flex: 1 }}
                        >
                          Use Saved Rate ({fmt(oldVoucherData.rate_per_10gm)}/10g)
                        </button>
                        <button
                          type="button"
                          className={`btn btn--xs ${oldVoucherRateMode === 'current' ? 'btn--primary' : 'btn--ghost'}`}
                          onClick={() => {
                            setOldVoucherRateMode('current');
                          }}
                          style={{ flex: 1 }}
                        >
                          Use Current Rate ({fmt(metalRate * 10)}/10g)
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}

              {(useOldWeight || useOldDirect) && (
                <>
                  <div className="form-row" style={{ gridTemplateColumns: useOldWeight && useOldDirect ? '1fr 1fr 1fr' : useOldWeight ? '1fr 1fr' : '1fr' }}>
                    {useOldWeight && (
                      <>
                        <div className="form-group" style={{ marginBottom: 'var(--space-2)' }}>
                          <label className="form-label">Old Metal Weight (g)</label>
                          <input
                            className="form-input" type="number" step="0.001" placeholder="0.000"
                            value={oldWeight}
                            onChange={e => setOldWeight(e.target.value)}
                            id="bill-old-wt"
                          />
                        </div>
                        <div className="form-group" style={{ marginBottom: 'var(--space-2)' }}>
                          <label className="form-label">Deduction %</label>
                          <div className="flex gap-2">
                            <select
                              className="form-input form-select" value={oldDeductPct}
                              onChange={e => setOldDeductPct(e.target.value)}
                              style={{ width: '50%' }}
                              id="bill-old-deduct"
                            >
                              <option value="8">8%</option>
                              <option value="10">10%</option>
                              <option value="12">12%</option>
                            </select>
                            <input
                              className="form-input" type="number" step="0.1" placeholder="Custom %"
                              value={oldDeductPct}
                              onChange={e => setOldDeductPct(e.target.value)}
                              style={{ width: '50%' }}
                            />
                          </div>
                        </div>
                      </>
                    )}
                    {useOldDirect && (
                      <div className="form-group" style={{ marginBottom: 'var(--space-2)' }}>
                        <label className="form-label">Old Value (₹)</label>
                        <input
                          className="form-input" type="number" step="1" placeholder="Enter amount"
                          value={oldValueDirect}
                          onChange={e => setOldValueDirect(e.target.value)}
                          style={{ fontWeight: 600, color: 'var(--color-accent)' }}
                          id="bill-old-value-direct"
                        />
                      </div>
                    )}
                  </div>

                  {calc.hasOld && (
                    <div className="bill-old-summary animate-fade-in">
                      {useOldWeight && (
                        <>
                          <div className="flex justify-between"><span>Old metal Rate</span><span style={{ fontWeight: 600 }}>{fmt(Math.abs((metalRate * (calc.returnBreakdown?.deductionPct ?? calc.oldDeductPct ?? 0) / 100) - metalRate))}</span></div>
                          <div className="flex justify-between"><span>Old Metal Value (Weight)</span><span style={{ fontWeight: 600 }}>{fmt(calc.oldMV)}</span></div>
                          {calc.oldDeductAmt > 0 && (
                            <div className="flex justify-between"><span>Deduction ({oldDeductPct}%)</span><span style={{ color: 'var(--color-danger)' }}>−{fmt(calc.oldDeductAmt)}</span></div>
                          )}
                        </>
                      )}
                      {useOldDirect && (parseFloat(oldValueDirect) || 0) > 0 && (
                        <div className="flex justify-between"><span>Old Value (Direct Entry)</span><span style={{ fontWeight: 600 }}>{fmt(parseFloat(oldValueDirect) || 0)}</span></div>
                      )}
                      <div className="flex justify-between" style={{ fontWeight: 700, color: 'var(--color-accent)', borderTop: (useOldWeight || useOldVoucher) ? '1px solid var(--border-primary)' : 'none', paddingTop: 6, marginTop: 6 }}>
                        <span>Total Old Metal Credit</span>
                        <span>{fmt(calc.effectiveOldValue)}</span>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Tax & Charges */}
          <div className="billing-form animate-fade-in-up" style={{ animationDelay: '150ms', animationFillMode: 'both', marginBottom: 'var(--space-4)' }}>
            <div className="billing-form__header" style={{ padding: 'var(--space-3) var(--space-5)' }}>
              <span className="billing-form__header-title" style={{ fontSize: 'var(--text-sm)' }}>
                <i className="fa-solid fa-calculator" style={{ marginRight: 8, opacity: 0.6 }}></i>
                Charges & Deductions
              </span>
            </div>
            <div className="billing-form__body" style={{ padding: 'var(--space-3) var(--space-5) var(--space-4)' }}>
              <div className="form-row" style={{ gridTemplateColumns: '1fr 1fr' }}>
                <div className="form-group" style={{ marginBottom: 'var(--space-3)' }}>
                  <label className="form-label">Other Charges (₹)</label>
                  <input className="form-input" type="number" step="1" placeholder="0" value={otherCharges} onChange={e => setOtherCharges(e.target.value)} id="bill-other-charges" />
                </div>
                <div className="form-group" style={{ marginBottom: 'var(--space-3)' }}>
                  <label className="form-label">Hallmark Count <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(×₹{hallmarkValue})</span></label>
                  <input className="form-input" type="number" step="1" placeholder="0" value={hallmarkCount} onChange={e => setHallmarkCount(e.target.value)} id="bill-hallmark-count" />
                </div>
              </div>
              {/* IGST Toggle — only for Invoice */}
              {billType === 'Invoice' && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0 4px', marginBottom: 6 }}>
                  <div
                    onClick={() => setIsIgst(v => !v)}
                    role="switch"
                    aria-checked={isIgst}
                    id="bill-igst-toggle"
                    style={{
                      width: 40, height: 22, borderRadius: 11, cursor: 'pointer', transition: 'background 0.2s',
                      background: isIgst ? 'var(--color-primary, #8b5cf6)' : 'var(--border-primary)',
                      position: 'relative', flexShrink: 0,
                    }}
                  >
                    <span style={{
                      position: 'absolute', top: 2, left: isIgst ? 20 : 2,
                      width: 18, height: 18, borderRadius: '50%', background: '#fff',
                      transition: 'left 0.2s', boxShadow: '0 1px 3px rgba(0,0,0,0.25)',
                    }} />
                  </div>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)', color: isIgst ? 'var(--color-primary, #8b5cf6)' : 'var(--text-secondary)' }}>
                      {isIgst ? `Inter-State Sale IGST @ ${shop?.default_igst_rate || 3}% Applied` : 'Same-State Sale CGST + SGST Applied'}
                    </div>
                    <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 2 }}>
                      ON for inter-state / out-of-state customers
                    </div>
                  </div>
                </div>
              )}
              <div className="form-row" style={{ gridTemplateColumns: '1fr 1fr' }}>
                <div className="form-group" style={{ marginBottom: 'var(--space-3)' }}>
                  {/* Advance breakdown — auto-populated when order is loaded */}
                  {(orderTimeAdvance > 0 || prevAdvanceTotal > 0 || creditAppliedAmount > 0) && (
                    <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-primary)', borderRadius: 'var(--radius-md)', padding: '8px 12px', marginBottom: 8, fontSize: 'var(--text-xs)' }}>
                      <div style={{ fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6 }}>Already Collected</div>
                      {orderTimeAdvance > 0 && (
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3, color: 'var(--text-secondary)' }}>
                          <span><i className="fa-solid fa-file-invoice" style={{ marginRight: 5, opacity: 0.6 }} />Order Advance (at booking)</span>
                          <span style={{ fontWeight: 600 }}>₹{orderTimeAdvance.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                        </div>
                      )}
                      {prevAdvanceTotal > 0 && (
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3, color: 'var(--text-secondary)' }}>
                          <span><i className="fa-solid fa-receipt" style={{ marginRight: 5, opacity: 0.6 }} />Advance Receipts ({orderAdvances.filter(p => !p.is_refund && p.status === 'active').length})</span>
                          <span style={{ fontWeight: 600 }}>₹{prevAdvanceTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                        </div>
                      )}
                      {creditAppliedAmount > 0 && (
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3, color: 'var(--text-secondary)' }}>
                          <span><i className="fa-solid fa-ticket" style={{ marginRight: 5, opacity: 0.6 }} />Credit Note(s) Applied</span>
                          <span style={{ fontWeight: 600 }}>₹{creditAppliedAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                        </div>
                      )}
                      <div style={{ borderTop: '1px dashed var(--border-secondary)', paddingTop: 5, marginTop: 3, display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
                        <span style={{ color: 'var(--color-primary)' }}>Balance Due</span>
                        <span style={{ color: 'var(--color-primary)', fontSize: '0.85rem' }}>
                          ₹{Math.max(loadedOrderTotal - orderTimeAdvance - prevAdvanceTotal - creditAppliedAmount, 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                    </div>
                  )}
                  <label className="form-label">Additional Payment Today (₹)</label>
                  <input
                    className="form-input"
                    type="number"
                    step="1"
                    placeholder="0"
                    value={billType === 'Invoice' ? '' : advance}
                    onChange={e => setAdvance(e.target.value)}
                    id="bill-advance"
                    disabled={billType === 'Invoice'}
                    title={billType === 'Invoice' ? 'Manual advance input is disabled for Invoices' : ''}
                  />
                  <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', marginTop: 3 }}>
                    {billType === 'Invoice'
                      ? 'Manual advance input is disabled for Invoices'
                      : 'Any extra amount paid by customer on bill day (added to advance deduction)'}
                  </div>
                </div>
                <div className="form-group" style={{ marginBottom: 'var(--space-3)' }}>
                  <label className="form-label">Discount (₹)</label>
                  <input className="form-input" type="number" step="1" placeholder="0" value={discount} onChange={e => setDiscount(e.target.value)} id="bill-discount" />
                </div>
              </div>
            </div>
          </div>

          {/* Payment */}
          <div className="billing-form animate-fade-in-up" style={{ animationDelay: '180ms', animationFillMode: 'both', marginBottom: 'var(--space-4)' }}>
            <div className="billing-form__header" style={{ padding: 'var(--space-3) var(--space-5)' }}>
              <span className="billing-form__header-title" style={{ fontSize: 'var(--text-sm)' }}>
                <i className="fa-solid fa-wallet" style={{ marginRight: 8, opacity: 0.6 }}></i>
                Payment
              </span>
            </div>
            <div className="billing-form__body" style={{ padding: 'var(--space-3) var(--space-5) var(--space-4)' }}>
              <div className="form-row" style={{ gridTemplateColumns: '1fr 1fr' }}>
                <div className="form-group" style={{ marginBottom: 'var(--space-2)' }}>
                  <label className="form-label"><i className="fa-solid fa-money-bill-wave" style={{ marginRight: 6, color: 'var(--color-accent)' }}></i>Cash (₹)</label>
                  <input className="form-input" type="number" step="1" placeholder="0" value={cashAmt} onChange={e => setCashAmt(e.target.value)} id="bill-cash" style={{ fontSize: 'var(--text-md)', fontWeight: 600 }} />
                </div>
                <div className="form-group" style={{ marginBottom: 'var(--space-2)' }}>
                  <label className="form-label"><i className="fa-solid fa-mobile-screen" style={{ marginRight: 6, color: 'var(--color-info)' }}></i>Online (₹)</label>
                  <input className="form-input" type="number" step="1" placeholder="0" value={onlineAmt} onChange={e => setOnlineAmt(e.target.value)} id="bill-online" style={{ fontSize: 'var(--text-md)', fontWeight: 600 }} />
                </div>
              </div>
              <div style={{ marginTop: 12 }}>
                <CreditNoteApplicator
                  customerId={customerId}
                  netTotal={calc.finalAmt}
                  appliedNotes={appliedCreditNotes}
                  onChange={setAppliedCreditNotes}
                />
              </div>
            </div>
          </div>
        </div>

        {/* ═══ RIGHT COLUMN — SUMMARY ═══ */}
        <div className="bill-summary-card animate-fade-in-up" style={{ animationDelay: '120ms', animationFillMode: 'both' }}>
          <div className="billing-form__header" style={{ padding: 'var(--space-3) var(--space-5)' }}>
            <span className="billing-form__header-title" style={{ fontSize: 'var(--text-sm)' }}>
              <i className="fa-solid fa-receipt" style={{ marginRight: 8, opacity: 0.6 }}></i>
              Bill Summary
            </span>
            <span
              style={{
                fontSize: 'var(--text-xs)', fontWeight: 700, padding: '3px 10px', borderRadius: 999,
                background: billType === 'Invoice' ? 'rgba(34,197,94,0.12)' : 'rgba(59,130,246,0.12)',
                color: billType === 'Invoice' ? 'var(--color-success)' : 'var(--color-info, #3b82f6)',
                transition: 'all 0.2s ease',
              }}
            >
              <i className={`fa-solid ${billType === 'Invoice' ? 'fa-file-invoice' : 'fa-file-lines'}`} style={{ marginRight: 4 }}></i>
              {billType === 'Invoice' ? (isIgst ? `Invoice — IGST ${shop?.default_igst_rate || 3}% Applied` : `Invoice — CGST+SGST ${shop?.default_gst_rate || 3}% Applied`) : 'Estimate — No GST'}
            </span>
          </div>
          <div style={{ padding: 'var(--space-4) var(--space-5)' }}>
            {/* Summary Lines */}
            <div className="bill-summary-lines">
              {calc.returnBreakdown ? (
                <>
                  {/* ── SCENARIO 3: Step-by-step Return Breakdown ── */}
                  <div style={{ padding: '8px 12px', background: 'linear-gradient(135deg, rgba(34,197,94,0.08), rgba(16,185,129,0.04))', borderRadius: 'var(--radius-md)', border: '1px solid rgba(34,197,94,0.2)', marginBottom: 10 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                      <i className="fa-solid fa-scale-balanced" style={{ color: 'var(--color-success)', fontSize: '0.75rem' }}></i>
                      <span style={{ fontWeight: 700, fontSize: 'var(--text-sm)', color: 'var(--color-success)' }}>Old Metal Return Breakdown</span>
                    </div>
                    <div className="bill-sline" style={{ marginBottom: 2 }}>
                      <span style={{ fontSize: 'var(--text-sm)' }}>Old: <strong>{calc.oldWt.toFixed(3)}g</strong> → New: <strong>{calc.totalWeight.toFixed(3)}g</strong></span>
                      <span style={{ fontWeight: 700, color: 'var(--color-success)' }}>+{calc.returnBreakdown.excessWeight.toFixed(3)}g extra</span>
                    </div>
                  </div>

                  <div className="bill-sline">
                    <span>Excess Value <span style={{ color: 'var(--text-muted)', fontSize: '0.7rem' }}>({calc.returnBreakdown.excessWeight.toFixed(3)}g × ₹{metalRate.toLocaleString('en-IN')})</span></span>
                    <span>{fmt(calc.returnBreakdown.excessMetalValue)}</span>
                  </div>
                  {calc.returnBreakdown.deductionAmt > 0 && (
                    <div className="bill-sline" style={{ color: 'var(--color-danger)' }}>
                      <span>(−) Deduction {calc.returnBreakdown.deductionPct}% <span style={{ color: 'var(--text-muted)', fontSize: '0.7rem' }}>({calc.returnBreakdown.excessWeight.toFixed(3)}g × ₹{(metalRate * calc.returnBreakdown.deductionPct/100).toLocaleString('en-IN')})</span></span>
                      <span style={{ color: 'var(--color-danger)' }}>−{fmt(calc.returnBreakdown.deductionAmt)}</span>
                    </div>
                  )}
                  <div className="bill-sline" style={{ fontWeight: 700, borderTop: '1px solid var(--border-primary)', paddingTop: 6, marginTop: 4, marginBottom: 10 }}>
                    <span>Return Base Amount</span>
                    <span style={{ color: 'var(--color-success)' }}>{fmt(calc.returnBreakdown.afterDeduction)}</span>
                  </div>

                  <div style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 4 }}>Charges & Credits Applied to Return</div>
                  {calc.returnBreakdown.steps.map((step, i) => (
                    <div key={i}>
                      {step.isFlip && (
                        <div style={{ textAlign: 'center', margin: '6px 0', padding: '4px 0' }}>
                          <span style={{ fontSize: '0.65rem', padding: '3px 12px', background: 'rgba(251,191,36,0.15)', color: '#b45309', borderRadius: 12, fontWeight: 700, letterSpacing: '0.03em' }}>
                            Return Fulfilled — Customer Now Pays
                          </span>
                        </div>
                      )}
                      <div className="bill-sline" style={{ fontSize: 'var(--text-sm)' }}>
                        <span>
                          {step.isSubtract ? '(−)' : '(+)'} {step.label}
                          {step.detail && <span style={{ color: 'var(--text-muted)', fontSize: '0.65rem' }}> ({step.detail})</span>}
                          {step.isFlip && <span style={{ color: 'var(--text-muted)', fontSize: '0.65rem' }}> — {fmt(step.absorbed)} absorbed</span>}
                        </span>
                        <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span style={{ color: step.isSubtract ? 'var(--color-danger)' : 'var(--color-success)', fontWeight: 600 }}>
                            {step.isSubtract ? '−' : '+'}{fmt(step.amount)}
                          </span>
                          <span style={{ fontSize: '0.6rem', color: step.balance >= 0 ? '#16a34a' : '#dc2626', background: step.balance >= 0 ? 'rgba(34,197,94,0.08)' : 'rgba(239,68,68,0.08)', padding: '1px 6px', borderRadius: 4, fontWeight: 600, minWidth: 55, textAlign: 'right' }}>
                            {step.balance >= 0 ? '↩' : '↑'} {fmt(Math.abs(step.balance))}
                          </span>
                        </span>
                      </div>
                    </div>
                  ))}
                  <div className="bill-sline" style={{ color: 'var(--text-muted)', fontSize: 'var(--text-xs)', marginTop: 4 }}>
                    <span>Round Off</span>
                    <span>{calc.roundOffVal >= 0 ? '+' : ''}{calc.roundOffVal.toFixed(2)}</span>
                  </div>
                </>
              ) : (
                <>
                  <div className="bill-sline"><span>New Product Value <span style={{ color: 'var(--text-muted)', fontSize: '0.7rem' }}>({calc.totalWeight.toFixed(3)}g × ₹{metalRate.toLocaleString('en-IN')} + Making)</span></span><span>{fmt(calc.newProductValue)}</span></div>
                  {calc.hallmarkAmt > 0 && (
                    <div className="bill-sline">
                      <span>(+) Hallmark <span style={{ color: 'var(--text-muted)' }}>({hallmarkCount} × ₹{hallmarkValue})</span></span>
                      <span>{fmt(calc.hallmarkAmt)}</span>
                    </div>
                  )}
                  {billType === 'Invoice' && (
                    <>
                      {calc.isIgst ? (
                        <div className="bill-sline"><span>(+) IGST @ {shop?.default_igst_rate || 3}%</span><span>{fmt(calc.igst)}</span></div>
                      ) : (
                        <>
                          <div className="bill-sline"><span>(+) CGST @ {(shop?.default_gst_rate || 3) / 2}%</span><span>{fmt(calc.cgst)}</span></div>
                          <div className="bill-sline"><span>(+) SGST @ {(shop?.default_gst_rate || 3) / 2}%</span><span>{fmt(calc.sgst)}</span></div>
                        </>
                      )}
                      <div className="bill-sline" style={{ color: 'var(--text-muted)', fontSize: 'var(--text-xs)' }}>
                        <span>GST Base: {fmt(calc.gstBase)}</span><span></span>
                      </div>
                    </>
                  )}
                  {calc.otherChargesVal > 0 && <div className="bill-sline"><span>(+) Other Charges</span><span>{fmt(calc.otherChargesVal)}</span></div>}
                  <div className="bill-sline" style={{ borderTop: '1px solid var(--border-primary)', paddingTop: '4px' }}>
                    <span style={{ fontWeight: 600 }}>Subtotal</span>
                    <span style={{ fontWeight: 600 }}>{fmt(calc.subtotal)}</span>
                  </div>
                  {calc.hasOld && (
                    <>
                      {useOldVoucher && oldVoucherData && (
                        <div style={{ padding: '8px 10px', background: 'var(--bg-surface)', border: '1px solid var(--border-primary)', borderRadius: 'var(--radius-md)', margin: '6px 0', fontSize: 'var(--text-xs)' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, color: 'var(--color-primary)', marginBottom: 3 }}>
                            <span><i className="fa-solid fa-ticket" style={{ marginRight: 5 }} />Voucher #{oldVoucherData.voucher_no}</span>
                            <span style={{ color: 'var(--color-danger)' }}>−{fmt(calc.effectiveOldVoucherValue || calc.oldVoucherAmount || 0)}</span>
                          </div>
                          <div style={{ color: 'var(--text-secondary)', display: 'flex', justifyContent: 'space-between' }}>
                            <span>{oldVoucherData.metal_type?.toUpperCase()} {oldVoucherData.purity} • {Number(oldVoucherData.net_weight || 0).toFixed(3)}g</span>
                            <span>{oldVoucherRateMode === 'saved' ? `Saved: ₹${Number(oldVoucherData.rate_per_10gm || 0).toLocaleString('en-IN')}/10g` : `Current: ₹${(metalRate * 10).toLocaleString('en-IN')}/10g`}</span>
                          </div>
                        </div>
                      )}
                      {useOldWeight && (
                        <div className="bill-sline" style={{ color: 'var(--color-danger)' }}>
                          <span>(−) Old {metalType} ({calc.oldWt.toFixed(3)}g)</span>
                          <span>{fmt(calc.oldMV - calc.oldDeductAmt)}</span>
                        </div>
                      )}
                      {useOldDirect && (parseFloat(oldValueDirect) || 0) > 0 && (
                        <div className="bill-sline" style={{ color: 'var(--color-danger)' }}>
                          <span>(−) Old {metalType} (Direct Value)</span>
                          <span>{fmt(parseFloat(oldValueDirect) || 0)}</span>
                        </div>
                      )}
                    </>
                  )}
                  {orderTimeAdvance > 0 && (
                    <div className="bill-sline bill-sline--deduct" style={{ color: '#059669' }}>
                      <span>(−) Order Advance (booking)</span>
                      <span>{fmt(orderTimeAdvance)}</span>
                    </div>
                  )}
                  {orderAdvances && orderAdvances.length > 0 ? (
                    <>
                      {orderAdvances.filter(p => p.status === 'active' && !p.is_refund).map((adv, idx) => (
                        <div key={adv.id || idx} className="bill-sline bill-sline--deduct" style={{ color: '#059669' }}>
                          <span>(−) Advance {adv.receipt_no || `#${idx + 1}`} <span style={{ color: 'var(--text-muted)', fontSize: '0.7rem' }}>({(adv.payment_mode || 'cash').toUpperCase()})</span></span>
                          <span>{fmt(adv.amount)}</span>
                        </div>
                      ))}
                      {orderAdvances.filter(p => p.status === 'active' && p.is_refund).map((adv, idx) => (
                        <div key={adv.id || idx} className="bill-sline" style={{ color: 'var(--color-danger)' }}>
                          <span>(+) Refund {adv.receipt_no || `#${idx + 1}`} <span style={{ color: 'var(--text-muted)', fontSize: '0.7rem' }}>({(adv.payment_mode || 'cash').toUpperCase()})</span></span>
                          <span>+{fmt(adv.amount)}</span>
                        </div>
                      ))}
                    </>
                  ) : (
                    prevAdvanceTotal > 0 && (
                      <div className="bill-sline bill-sline--deduct" style={{ color: '#059669' }}>
                        <span>(−) Advance Receipts</span>
                        <span>{fmt(prevAdvanceTotal)}</span>
                      </div>
                    )
                  )}
                  {(parseFloat(advance) || 0) > 0 && (
                    <div className="bill-sline bill-sline--deduct" style={{ color: 'var(--color-info, #3b82f6)' }}>
                      <span>(−) Payment Today</span>
                      <span>{fmt(parseFloat(advance) || 0)}</span>
                    </div>
                  )}
                  {calc.discountVal > 0 && <div className="bill-sline bill-sline--deduct"><span>(−) Discount</span><span>{fmt(calc.discountVal)}</span></div>}
                  {appliedCreditNotes.map(n => (
                    <div key={n.credit_note_id} className="bill-sline bill-sline--deduct" style={{ color: 'var(--color-primary, #d97706)', fontWeight: 600 }}>
                      <span>(−) Credit Note Applied ({n.credit_note_no})</span>
                      <span>{fmt(n.amount)}</span>
                    </div>
                  ))}
                  <div className="bill-sline" style={{ color: 'var(--text-muted)', fontSize: 'var(--text-xs)' }}>
                    <span>Round Off</span>
                    <span>{calc.roundOffVal >= 0 ? '+' : ''}{calc.roundOffVal.toFixed(2)}</span>
                  </div>
                </>
              )}
            </div>

            {/* Final Amount */}
            <div className="bill-final-block">
              <div className="bill-final-label">{calc.transactionType === 'return' ? 'RETURN AMOUNT' : 'FINAL AMOUNT'}</div>
              <div className="bill-final-value" style={{ color: calc.transactionType === 'return' ? 'var(--color-success)' : 'var(--text-primary)' }}>
                {fmtInt(Math.abs(calc.finalAmt))}
              </div>
              <div className="bill-final-words">{calc.amountInWords}</div>
            </div>

            {creditAppliedAmount > 0 && (
              <div className="bill-final-block" style={{ marginTop: 'var(--space-3)', background: 'var(--bg-elevated)', border: '1px solid var(--border-primary)' }}>
                <div className="bill-final-label">NET PAYABLE (CASH/ONLINE)</div>
                <div className="bill-final-value" style={{ color: 'var(--color-accent)' }}>
                  {fmtInt(Math.max(0, calc.finalAmt - creditAppliedAmount))}
                </div>
              </div>
            )}

            {calc.finalAmt !== 0 && (
              <div style={{ textAlign: 'center', marginTop: 'var(--space-3)' }}>
                {calc.transactionType === 'payable' ? (
                  creditAppliedAmount > 0 && calc.finalAmt - creditAppliedAmount <= 0 ? (
                    <span className="bill-indicator" style={{ background: 'rgba(34,197,94,0.12)', color: 'var(--color-success, #16a34a)', border: '1px solid rgba(34,197,94,0.3)', padding: '6px 14px', borderRadius: 999, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <i className="fa-solid fa-circle-check"></i> Fully Paid (Credit Note)
                    </span>
                  ) : creditAppliedAmount > 0 ? (
                    <span className="bill-indicator bill-indicator--pay">
                      <i className="fa-solid fa-arrow-up"></i> Customer Pays {fmt(calc.finalAmt - creditAppliedAmount)}
                    </span>
                  ) : (
                    <span className="bill-indicator bill-indicator--pay">
                      <i className="fa-solid fa-arrow-up"></i> Customer Pays
                    </span>
                  )
                ) : (
                  <span className="bill-indicator bill-indicator--return">
                    <i className="fa-solid fa-arrow-down"></i> Return {fmt(Math.abs(calc.finalAmt))} to Customer
                  </span>
                )}
              </div>
            )}

            {/* Payment Balance */}
            {calc.totalPaid > 0 && (
              <div style={{ marginTop: 'var(--space-3)', padding: 'var(--space-3)', background: 'var(--bg-surface)', borderRadius: 'var(--radius-md)', fontSize: 'var(--text-sm)' }}>
                <div className="flex justify-between" style={{ marginBottom: 4 }}>
                  <span style={{ color: 'var(--text-tertiary)' }}>Paid (Cash + Online)</span>
                  <span style={{ fontWeight: 600 }}>{fmtInt(calc.totalPaid)}</span>
                </div>
                <div className="flex justify-between">
                  <span style={{ color: 'var(--text-tertiary)' }}>Balance</span>
                  <span style={{ fontWeight: 700, color: calc.balance > 0 ? 'var(--color-danger)' : 'var(--color-accent)' }}>
                    {calc.balance === 0 ? 'Settled' : fmtInt(Math.abs(calc.balance))}
                    {calc.balance > 0 ? ' Due' : calc.balance < 0 ? ' Return' : ''}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Bottom Actions */}
          <div style={{ padding: 'var(--space-3) var(--space-5) var(--space-4)', borderTop: '1px solid var(--border-primary)', display: 'flex', gap: 'var(--space-3)' }}>
            <button className="btn btn--ghost" onClick={handleCancel} style={{ flex: 1 }}>
              <i className="fa-solid fa-xmark"></i> Cancel
            </button>
            <button className="btn btn--ghost" onClick={handlePrint} style={{ flex: 1 }}>
              <i className="fa-solid fa-print"></i> Print
            </button>
            <button className="btn btn--success" onClick={handleSave} style={{ flex: 1.5 }}>
              <i className={`fa-solid ${isEdit ? 'fa-floppy-disk' : 'fa-check'}`}></i>
              {isEdit ? `Update ${billType}` : 'Save Bill'}
            </button>
          </div>
        </div>
      </div>
      <PrintPreviewModal
        isOpen={!!printData}
        data={printData}
        onClose={() => setPrintData(null)}
        onConfirmPrint={handleConfirmPrint}
        onAfterPrint={() => {
          setPrintData(null);
          closeTabAndSwitch(tabId, '/billing/list', 'Bills List');
        }}
      />
      {showCustWarning && (
        <>
          <div className="overlay" style={{ zIndex: 11000 }} onClick={handleCancelWarning} />
          <div className="modal" style={{ maxWidth: 450, zIndex: 11001, padding: 'var(--space-5)' }}>
            <div className="modal__header" style={{ display: 'flex', alignItems: 'center', gap: 12, borderBottom: '1px solid var(--border-primary)', paddingBottom: 'var(--space-3)' }}>
              <i className="fa-solid fa-triangle-exclamation" style={{ color: 'var(--color-warning, #f59e0b)', fontSize: 24 }}></i>
              <h3 className="modal__title" style={{ margin: 0 }}>Missing Customer Details</h3>
            </div>
            <div className="modal__body" style={{ padding: 'var(--space-4) 0 var(--space-5)' }}>
              <p style={{ margin: 0, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                Customer Name is blank. Would you like to proceed by adding a <strong>&quot;Walk-in&quot;</strong> customer, or go back to enter customer details?
              </p>
            </div>
            <div className="modal__footer" style={{ display: 'flex', gap: 'var(--space-3)', justifyContent: 'flex-end', borderTop: 'none', paddingTop: 0 }}>
              <button className="btn btn--ghost" onClick={handleCancelWarning}>
                Go Back
              </button>
              <button className="btn btn--warning" onClick={handleProceedWalkin}>
                Proceed as Walk-in
              </button>
            </div>
          </div>
        </>
      )}
      {showDetachOrderModal && (
        <>
          <div className="overlay" style={{ zIndex: 11000 }} onClick={() => setShowDetachOrderModal(false)} />
          <div className="modal" style={{ maxWidth: 460, zIndex: 11001, padding: 'var(--space-5)' }}>
            <div className="modal__header" style={{ display: 'flex', alignItems: 'center', gap: 12, borderBottom: '1px solid var(--border-primary)', paddingBottom: 'var(--space-3)' }}>
              <i className="fa-solid fa-triangle-exclamation" style={{ color: 'var(--color-danger)', fontSize: 24 }}></i>
              <h3 className="modal__title" style={{ margin: 0 }}>Remove Linked Order?</h3>
            </div>
            <div className="modal__body" style={{ padding: 'var(--space-4) 0 var(--space-5)' }}>
              <p style={{ margin: 0, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                This will detach <strong>Order #{orderNumber}</strong> from the bill and remove all imported order items and order advances. The linked order will be unlinked in the system. This action cannot be undone without re-saving.
              </p>
            </div>
            <div className="modal__footer" style={{ display: 'flex', gap: 'var(--space-3)', justifyContent: 'flex-end', borderTop: 'none', paddingTop: 0 }}>
              <button className="btn btn--ghost" onClick={() => setShowDetachOrderModal(false)}>
                Keep Order
              </button>
              <button className="btn btn--danger" onClick={handleConfirmDetachOrder}>
                <i className="fa-solid fa-unlink"></i> Remove Order
              </button>
            </div>
          </div>
        </>
      )}
      {fetchOrderData && (
        <FetchOrderModal
          order={fetchOrderData}
          onClose={() => setFetchOrderData(null)}
          onConfirm={handleConfirmImportOrder}
        />
      )}
    </div>
  );
}

