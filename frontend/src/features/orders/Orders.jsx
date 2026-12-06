import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import api, { extractList } from '../../lib/axios';
import PrintPreviewModal from '../pdfs/PrintPreviewModal';
import { useAuth } from '../../contexts/AuthContext';
import ProductNameInput from '../../components/elements/ProductNameInput';
import { calculateBill, fmtCurrency as fmt, fmtInt } from '../../utils/billingCalcEngine';
import { useTabs } from '../../contexts/TabContext';
import { toast } from '../../utils/toast';
import CreditNoteApplicator from '../credit-notes/CreditNoteApplicator';

/* ─── Default Workers (for auto-suggestion) ─── */
const defaultWorkers = [
  'Ramesh — Senior Karigar',
  'Sunil — Gold Specialist',
  'Deepak — Silver Specialist',
  'Manoj — Diamond Setter',
  'Ravi — Polisher',
];

/* ═══════════════════════════════════════════
   ORDER SETUP MODAL
   ═══════════════════════════════════════════ */
function OrderSetupModal({ onStart, onClose }) {
  const [metal, setMetal] = useState('');
  const [orderType, setOrderType] = useState('');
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
    }).catch(() => {});
  }, []);

  return (
    <>
      <div className="overlay" onClick={onClose} />
      <div className="modal" style={{ maxWidth: 520, overflow: 'visible' }}>
        <div className="modal__header" style={{ borderBottom: '1px solid var(--border-primary)', position: 'relative' }}>
          <button onClick={onClose} style={{ position: 'absolute', right: 16, top: 16, background: 'transparent', border: 'none', fontSize: 18, cursor: 'pointer', color: 'var(--text-secondary)' }}>
            <i className="fa-solid fa-xmark"></i>
          </button>
          <h2 className="modal__title">
            <i className="fa-solid fa-box" style={{ marginRight: 10, color: 'var(--color-warning)' }}></i>
            Start New Order
          </h2>
        </div>
        <div className="modal__body" style={{ padding: 'var(--space-6)' }}>
          {/* Metal Type */}
          <div style={{ marginBottom: 'var(--space-5)' }}>
            <label style={{ fontSize: 'var(--text-sm)', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: 'var(--space-3)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Select Metal Type</label>
            <div className="bsetup-grid">
              <button type="button" className={`bsetup-card${metal === 'Gold' ? ' bsetup-card--active' : ''}`} onClick={() => setMetal('Gold')}>
                <div className="bsetup-card__icon" style={{ background: 'linear-gradient(135deg, #fbbf24, #f59e0b)', color: '#78350f' }}><i className="fa-solid fa-coins"></i></div>
                <div className="bsetup-card__title">Gold</div>
                <div className="bsetup-card__rate">{liveRates.Gold ? fmt(liveRates.Gold) + '/g' : 'Loading...'}</div>
              </button>
              <button type="button" className={`bsetup-card${metal === 'Silver' ? ' bsetup-card--active' : ''}`} onClick={() => setMetal('Silver')}>
                <div className="bsetup-card__icon" style={{ background: 'linear-gradient(135deg, #e2e8f0, #94a3b8)', color: '#1e293b' }}><i className="fa-solid fa-coins"></i></div>
                <div className="bsetup-card__title">Silver</div>
                <div className="bsetup-card__rate">{liveRates.Silver ? fmt(liveRates.Silver) + '/g' : 'Loading...'}</div>
              </button>
            </div>
          </div>
          {/* Order Type */}
          <div>
            <label style={{ fontSize: 'var(--text-sm)', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: 'var(--space-3)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Select Order Type</label>
            <div className="bsetup-grid">
              <button type="button" className={`bsetup-card${orderType === 'Invoice' ? ' bsetup-card--active' : ''}`} onClick={() => setOrderType('Invoice')}>
                <div className="bsetup-card__icon" style={{ background: 'var(--color-primary-muted)', color: 'var(--color-primary)' }}><i className="fa-solid fa-file-invoice"></i></div>
                <div className="bsetup-card__title">Invoice</div>
                <div className="bsetup-card__rate">With GST (3%)</div>
              </button>
              <button type="button" className={`bsetup-card${orderType === 'Estimate' ? ' bsetup-card--active' : ''}`} onClick={() => setOrderType('Estimate')}>
                <div className="bsetup-card__icon" style={{ background: 'var(--color-info-muted)', color: 'var(--color-info)' }}><i className="fa-solid fa-file-lines"></i></div>
                <div className="bsetup-card__title">Estimate</div>
                <div className="bsetup-card__rate">No GST</div>
              </button>
            </div>
          </div>
        </div>
        <div className="modal__footer">
          <button className="btn btn--primary btn--lg" style={{ width: '100%', gap: 10 }} disabled={!metal || !orderType} onClick={() => onStart(metal, orderType, ratesData[metal]?.rate || 0, ratesData[metal]?.making || 0)}>
            <i className="fa-solid fa-arrow-right"></i> Start Order
          </button>
        </div>
      </div>
    </>
  );
}

/* ═══════════════════════════════════════════
   WORKER AUTO-SUGGESTION INPUT
   ═══════════════════════════════════════════ */
function WorkerInput({ value, onChange, karigars = [] }) {
  const [focused, setFocused] = useState(false);
  const wrapRef = useRef(null);

  const allWorkers = useMemo(() => {
    if (karigars.length > 0) {
      return karigars.map(k => k.name + (k.specialty ? ` — ${k.specialty}` : ''));
    }
    return defaultWorkers;
  }, [karigars]);

  const suggestions = useMemo(() => {
    if (!focused) return [];
    const q = (value || '').toLowerCase();
    return allWorkers.filter(w => !q || w.toLowerCase().includes(q)).slice(0, 8);
  }, [value, focused, allWorkers]);

  const selectWorker = (w) => { onChange(w); setFocused(false); };
  const handleBlur = () => setTimeout(() => setFocused(false), 200);

  return (
    <div className="search-ac" ref={wrapRef}>
      <input
        className="form-input" type="text" placeholder="Type or select worker..."
        value={value} onChange={e => onChange(e.target.value)}
        onFocus={() => setFocused(true)} onBlur={handleBlur}
      />
      {focused && suggestions.length > 0 && (
        <div className="search-ac__dropdown">
          {suggestions.map((w, i) => (
            <div key={i} className="search-ac__item" onMouseDown={() => selectWorker(w)}>
              <span><i className="fa-solid fa-user-gear" style={{ marginRight: 6, opacity: 0.5, fontSize: '0.7rem' }}></i>{w}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════
   MAIN ORDERS COMPONENT
   ═══════════════════════════════════════════ */
export default function Orders({ tabId, isActive }) {
  const navigate = useNavigate();
  const { shop } = useAuth();
  const { closeTab, closeTabAndSwitch, tabs } = useTabs();
  const searchRef = useRef(null);
  const searchWrapRef = useRef(null);
  const fileInputRef = useRef(null);
  const custWrapRef = useRef(null);

  const currentTab = tabs?.find(t => t.id === tabId);
  const searchParams = useMemo(() => {
    if (currentTab?.path && currentTab.path.includes('?')) {
      return new URLSearchParams(currentTab.path.split('?')[1]);
    }
    return new URLSearchParams(window.location.search);
  }, [currentTab?.path]);

  const isEdit = searchParams.get('edit') === 'true' || Boolean(tabId && tabId.startsWith('edit-order-'));
  const editOrderId = searchParams.get('order_id') || (tabId && tabId.startsWith('edit-order-') ? tabId.replace('edit-order-', '') : null);

  /* ─── Customer Warning Modal State ─── */
  const [showCustWarning, setShowCustWarning] = useState(false);
  const [pendingAction, setPendingAction] = useState(null); // 'save' | 'print'

  /* ─── Modal ─── */
  const [showModal, setShowModal] = useState(!isEdit);
  const [loadingOrder, setLoadingOrder] = useState(isEdit);
  const [finalInvoiceNo, setFinalInvoiceNo] = useState(null);
  const [metalType, setMetalType] = useState('');
  const [orderType, setOrderType] = useState('');
  const [isIgst, setIsIgst] = useState(false);

  /* ─── Order Info ─── */
  const [orderNumber, setOrderNumber] = useState('');
  const [orderDate, setOrderDate] = useState(new Date().toISOString().split('T')[0]);
  const [deliveryDate, setDeliveryDate] = useState('');
  const [priority, setPriority] = useState('Normal');
  const [orderStatus, setOrderStatus] = useState('Pending');
  const [assignedWorker, setAssignedWorker] = useState('');
  const [karigarList, setKarigarList] = useState([]);

  useEffect(() => {
    api.get('/accounts/karigars/')
      .then(res => {
        const list = extractList(res.data);
        setKarigarList(list.filter(k => k.is_active));
      })
      .catch(() => {});
  }, []);

  /* ─── Customer ─── */
  const [customerId, setCustomerId] = useState(null);
  const [custName, setCustName] = useState('');
  const [custMobile, setCustMobile] = useState('');
  const [custAddress, setCustAddress] = useState('');
  const [custSuggestions, setCustSuggestions] = useState([]);
  const [showCustSuggestions, setShowCustSuggestions] = useState(false);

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

  // Credit Note states
  const [appliedCreditNotes, setAppliedCreditNotes] = useState([]);
  const creditAppliedAmount = appliedCreditNotes.reduce((sum, n) => sum + parseFloat(n.amount || 0), 0);

  useEffect(() => {
    setAppliedCreditNotes([]);
  }, [customerId]);

  /* ─── Metal Rate ─── */
  const [metalRate, setMetalRate] = useState(0);
  const [makingRate, setMakingRate] = useState(0);
  const [allRates, setAllRates] = useState({});

  useEffect(() => {
    api.get('/rates/latest/').then(res => setAllRates(res.data)).catch(() => {});
  }, []);

  const rateOptions = useMemo(() => {
    const isGold = metalType.toLowerCase() === 'gold';
    const labels = isGold
      ? { gold24k: 'Gold 24K (999)', gold22k: 'Gold 22K (916)', gold18k: 'Gold 18K (750)' }
      : { silver999: 'Silver 999 (Pure)', silver925: 'Silver 925 (Sterling)' };
    return Object.entries(labels)
      .filter(([key]) => allRates[key]?.rate_per_gram > 0)
      .map(([key, label]) => ({ key, label, rate: allRates[key].rate_per_gram, making: allRates[key].making_per_gram || 0 }));
  }, [metalType, allRates]);

  /* ─── Items ─── */
  const [items, setItems] = useState([]);

  /* ─── Product Search Removed for Orders ─── */

  /* ─── Design ─── */
  const [designNotes, setDesignNotes] = useState('');
  const [designImages, setDesignImages] = useState([]);

  const [useOldWeight, setUseOldWeight] = useState(false);
  const [useOldDirect, setUseOldDirect] = useState(false);
  const [useOldVoucher, setUseOldVoucher] = useState(false);
  const [oldWeight, setOldWeight] = useState('');
  const [oldDeductPct, setOldDeductPct] = useState('10');
  const [oldValueDirect, setOldValueDirect] = useState('');
  const [oldVoucherNo, setOldVoucherNo] = useState('');
  const [oldVoucherLoading, setOldVoucherLoading] = useState(false);
  const [oldVoucherError, setOldVoucherError] = useState(null);
  const [oldVoucherData, setOldVoucherData] = useState(null);
  const [oldVoucherRateMode, setOldVoucherRateMode] = useState('saved');

  const oldSettlementMode = (() => {
    if (orderType?.toLowerCase() === 'invoice') {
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

  /* ─── Charges & Deductions ─── */
  const [otherCharges, setOtherCharges] = useState('');
  const [hallmarkCount, setHallmarkCount] = useState('');
  const [advance, setAdvance] = useState('');
  const [discount, setDiscount] = useState('');

  /* ─── Payment ─── */
  const [paymentMode, setPaymentMode] = useState('Cash');

  /* ─── Settings ─── */
  const hallmarkValue = useMemo(() => {
    try { return Number(localStorage.getItem('jewellosoft_hallmark_value')) || 53; }
    catch { return 53; }
  }, []);

  /* ─── Modal Handler ─── */
  const handleStart = useCallback((metal, type, rate, making) => {
    setMetalType(metal);
    setOrderType(type);
    setMetalRate(rate || 0);
    setMakingRate(making || 0); 
    setItems([createEmptyItem()]);
    setShowModal(false);
    setTimeout(() => searchRef.current?.focus(), 100);
  }, []);

  /* ─── Item Helpers ─── */
  const createEmptyItem = () => ({
    id: Date.now() + Math.random(),
    name: '', weight: '', size: '', makingCharges: '', specialNotes: '',
    metalValue: 0, total: 0,
    karigar: '',
    estimateDate: '',
    urgencyNote: '',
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
    return { 
        ...item, 
        makingCharges: mkStr, 
        metalValue: mv, 
        total: Math.round((mv + mk) * 100) / 100, 
        _autoMaking: _autoMaking ? String(_autoMaking) : '' 
    };
  };

  const updateItem = useCallback((id, field, value) => {
    setItems(prev => prev.map(it => {
      if (it.id !== id) return it;
      const updated = { ...it, [field]: value };
      if (field === 'makingCharges') {
        updated._autoMaking = undefined; // User manual override
      }
      if (field === 'weight' || field === 'makingCharges') return recalcItem(updated, metalRate, makingRate);
      return updated;
    }));
  }, [metalRate, makingRate]);

  // Product add from search removed

  const addEmptyItem = useCallback(() => setItems(prev => [...prev, createEmptyItem()]), []);
  const removeItem = useCallback((id) => setItems(prev => prev.filter(it => it.id !== id)), []);

  /* ─── Recalc on rate change ─── */
  useEffect(() => {
    if (metalRate > 0) setItems(prev => prev.map(it => recalcItem(it, metalRate, makingRate)));
  }, [metalRate, makingRate]);

  /* ─── Click-outside ─── */
  useEffect(() => {
    const handler = (e) => { 
        if (!isActive) return;
        if (custWrapRef.current && !custWrapRef.current.contains(e.target)) setShowCustSuggestions(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [isActive]);

  /* ─── Keyboard Shortcuts ─── */
  useEffect(() => {
    const handler = (e) => {
      if (!isActive) return;
      if (e.ctrlKey && e.key === 's') { e.preventDefault(); handleSave(); }
      if (e.ctrlKey && e.key === 'p') { e.preventDefault(); handlePrint(); }
      if (e.key === 'Escape' && !showModal) handleCancel();
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [showModal, isActive]);

  useEffect(() => {
    if (!isEdit || !editOrderId) return;
    let isCancelled = false;

    const fetchOrder = async () => {
      try {
        setLoadingOrder(true);
        const res = await api.get(`/orders/${editOrderId}/`);
        const o = res.data;
        if (isCancelled || !o) return;

        setFinalInvoiceNo(o.final_invoice_no || null);
        setOrderNumber(o.order_no || '');

        const metal = o.metal_type ? o.metal_type.charAt(0).toUpperCase() + o.metal_type.slice(1).toLowerCase() : 'Gold';
        setMetalType(metal);
        const oType = o.order_type === 'estimate' ? 'Estimate' : 'Invoice';
        setOrderType(oType);

        let mRate = parseFloat(o.metal_rate || 0);
        if (mRate > 0) {
          if (metal.toLowerCase() === 'silver') {
            if (mRate > 300) mRate = mRate / 10;
          } else {
            if (mRate > 2000) mRate = mRate / 10;
          }
          setMetalRate(mRate);
        }
        setMakingRate(parseFloat(o.making_rate || 0));

        if (o.customer) setCustomerId(o.customer);
        if (o.customer_detail?.id) setCustomerId(o.customer_detail.id);
        if (o.customer_detail?.name) setCustName(o.customer_detail.name);
        if (o.customer_detail?.phone) setCustMobile(o.customer_detail.phone);
        if (o.customer_detail?.address) setCustAddress(o.customer_detail.address);

        setOrderDate(o.created_at ? o.created_at.split('T')[0] : new Date().toISOString().split('T')[0]);
        setDeliveryDate(o.delivery_date ? (typeof o.delivery_date === 'string' ? o.delivery_date.split('T')[0] : '') : '');
        setPriority(o.priority || 'Normal');
        setOrderStatus(o.order_status ? (o.order_status.charAt(0).toUpperCase() + o.order_status.slice(1).replace('_', ' ')) : 'Pending');
        setAssignedWorker(o.worker || '');
        setDesignNotes(o.design_notes || '');
        setIsIgst(Boolean(parseFloat(o.igst || 0) > 0));

        if (o.others && parseFloat(o.others) > 0) setOtherCharges(String(parseFloat(o.others)));
        if (o.discount && parseFloat(o.discount) > 0) setDiscount(String(parseFloat(o.discount)));
        if (o.hallmark && parseFloat(o.hallmark) > 0) {
          const hv = Number(localStorage.getItem('jewellosoft_hallmark_value')) || 53;
          const derivedCount = Math.round(parseFloat(o.hallmark) / hv);
          if (derivedCount > 0) setHallmarkCount(String(derivedCount));
        }
        if (o.advance && parseFloat(o.advance) > 0) setAdvance(String(parseFloat(o.advance)));
        if (o.payment_method) setPaymentMode(o.payment_method.charAt(0).toUpperCase() + o.payment_method.slice(1));

        const smode = o.old_settlement_mode || 'none';
        if (smode === 'voucher') {
          setUseOldVoucher(true); setUseOldDirect(false); setUseOldWeight(false);
        } else if (smode === 'weight') {
          setUseOldWeight(true); setUseOldDirect(false); setUseOldVoucher(false);
        } else if (smode === 'value') {
          setUseOldDirect(true); setUseOldWeight(false); setUseOldVoucher(false);
        } else if (smode === 'both') {
          if (oType === 'Invoice') {
            setUseOldVoucher(true); setUseOldDirect(true); setUseOldWeight(false);
          } else {
            setUseOldWeight(true); setUseOldDirect(true); setUseOldVoucher(false);
          }
        }

        if (o.old_weight && parseFloat(o.old_weight) > 0) setOldWeight(String(parseFloat(o.old_weight)));
        if (o.old_value_direct && parseFloat(o.old_value_direct) > 0) setOldValueDirect(String(parseFloat(o.old_value_direct)));
        if (o.old_deduct_percent && parseFloat(o.old_deduct_percent) > 0) setOldDeductPct(String(parseFloat(o.old_deduct_percent)));

        if (o.old_purchase_voucher_no || o.old_purchase_voucher) {
          const vNo = o.old_purchase_voucher_no || '';
          setOldVoucherNo(vNo);
          setOldVoucherRateMode(o.old_voucher_rate_used || 'saved');
          if (o.old_purchase_voucher_detail) {
            setOldVoucherData(o.old_purchase_voucher_detail);
          } else if (vNo) {
            api.get(`/old-purchases/vouchers/lookup/?no=${encodeURIComponent(vNo)}`)
              .then(vRes => { if (vRes.data?.voucher) setOldVoucherData(vRes.data.voucher); })
              .catch(() => {});
          }
        }

        if (o.credit_note_usages && o.credit_note_usages.length > 0) {
          setAppliedCreditNotes(o.credit_note_usages.map(u => ({
            credit_note_id: u.credit_note_id,
            credit_note_no: u.credit_note_no,
            amount: parseFloat(u.amount_used || 0),
            reason: u.reason || 'Applied to Order',
          })));
        }

        if (o.items && o.items.length > 0) {
          const mappedItems = o.items.map(it => {
            const w = it.expected_weight !== undefined ? it.expected_weight : (it.weight !== undefined ? it.weight : '');
            const mk = it.making_charge !== undefined ? it.making_charge : '';
            const baseItem = {
              id: it.id || Date.now() + Math.random(),
              name: it.product_name || '',
              weight: String(parseFloat(w) || ''),
              size: it.size || '',
              makingCharges: String(parseFloat(mk) || ''),
              specialNotes: it.design_remarks || '',
              metalValue: parseFloat(it.metal_value || 0),
              total: parseFloat(it.total || 0),
              karigar: it.karigar ? String(it.karigar) : '',
              estimateDate: it.estimate_date ? it.estimate_date.split('T')[0] : '',
              urgencyNote: it.urgency_note || '',
            };
            return recalcItem(baseItem, mRate, parseFloat(o.making_rate || 0));
          });
          setItems(mappedItems);
        } else {
          setItems([createEmptyItem()]);
        }

        setShowModal(false);
      } catch (err) {
        console.error(err);
        toast.error('Failed to load order details.');
      } finally {
        if (!isCancelled) setLoadingOrder(false);
      }
    };

    fetchOrder();
    return () => { isCancelled = true; };
  }, [isEdit, editOrderId]);

  const handleFetchVoucher = async () => {
    if (!oldVoucherNo.trim()) return;
    setOldVoucherLoading(true);
    setOldVoucherError(null);
    setOldVoucherData(null);
    try {
      const res = await api.get(`/old-purchases/vouchers/lookup/?no=${encodeURIComponent(oldVoucherNo.trim())}`);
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

  /* ─── Image Upload ─── */
  const handleImageUpload = (e) => {
    const files = Array.from(e.target.files);
    files.forEach(file => {
      const reader = new FileReader();
      reader.onload = (ev) => { setDesignImages(prev => [...prev, { name: file.name, url: ev.target.result, size: file.size }]); };
      reader.readAsDataURL(file);
    });
    e.target.value = '';
  };
  const removeImage = (idx) => setDesignImages(prev => prev.filter((_, i) => i !== idx));

  /* ═══ INSTANT LOCAL CALCULATIONS (Shared Engine) ═══ */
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
      isInvoice: orderType?.toLowerCase() === 'invoice',
      otherCharges,
      advance,
      discount,
      creditApplied: creditAppliedAmount,
      isIgst,
      gstRate: parseFloat(shop?.default_gst_rate) || 3.0,
      igstRate: parseFloat(shop?.default_igst_rate) || 3.0,
    });
  }, [items, metalRate, oldSettlementMode, useOldWeight, useOldDirect, useOldVoucher, oldWeight, oldDeductPct, oldValueDirect, oldVoucherData, oldVoucherNo, oldVoucherRateMode, hallmarkCount, hallmarkValue, orderType, otherCharges, advance, discount, creditAppliedAmount, isIgst, shop]);

  /* ─── Print Preview ─── */
  const [printData, setPrintData] = useState(null);

  /* ─── Actions ─── */
  const handleSave = async (redirectAfter = true, bypassWarning = false) => {
      if (!custName.trim() && !bypassWarning) {
          setPendingAction(redirectAfter ? 'save' : 'save_silent');
          setShowCustWarning(true);
          return false;
      }
      if (items.length === 0) {
          toast.warning('Validation Error: Order must have at least one item.');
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
              shop: 1, 
              customer: finalId,
              order_no: orderNumber || undefined,
              order_status: orderStatus.toLowerCase().replace(' ', '_'),
              order_type: orderType.toLowerCase(),
              metal_type: metalType,
              metal_rate: (metalRate * 10) || 0,
              making_rate: makingRate || 0,
              priority: priority,
              worker: assignedWorker,
              design_notes: designNotes,
              weight_total: Number(calc.totalWeight || 0).toFixed(3),
              making_total: Number(calc.totalMaking || 0).toFixed(2),
              subtotal: Number(calc.subtotal || 0).toFixed(2),
              old_weight: Number(calc.oldWt || 0).toFixed(3),
              old_amount: Number(calc.effectiveOldValue || 0).toFixed(2),
              old_value_direct: useOldDirect ? Number(oldValueDirect || 0).toFixed(2) : '0.00',
              old_settlement_mode: oldSettlementMode,
              old_metal_raw_value: Number(calc.oldMV || 0).toFixed(2),
              old_deduct_percent: Number(calc.oldDeductPct || 0).toFixed(2),
              old_deduct_amount: Number(calc.oldDeductAmt || 0).toFixed(2),
              old_purchase_voucher: useOldVoucher ? (oldVoucherData?.id || null) : null,
              old_purchase_voucher_no: useOldVoucher ? (oldVoucherNo || null) : null,
              old_voucher_rate_used: useOldVoucher ? (oldVoucherRateMode || 'saved') : 'saved',
              advance: Number(calc.advanceVal || 0).toFixed(2),
              cgst: Number(calc.cgst || 0).toFixed(2),
              sgst: Number(calc.sgst || 0).toFixed(2),
              igst: Number(calc.igst || 0).toFixed(2),
              hallmark: Number(calc.hallmarkAmt || 0).toFixed(2),
              others: Number(calc.otherChargesVal || 0).toFixed(2),
              discount: Number(calc.discountVal || 0).toFixed(2),
              round_off: Number(calc.roundOffVal || 0).toFixed(2),
              grand_total: Number(calc.finalAmt || 0).toFixed(2),
              transaction_type: calc.transactionType || 'payable',
              payment_method: paymentMode.toLowerCase(),
              delivery_date: deliveryDate ? deliveryDate : null,
              items: items.map(it => ({
                  inventory_item: null,
                  product_name: it.name,
                  design_remarks: it.specialNotes,
                  size: it.size,
                  metal_type: metalType,
                  expected_weight: Number(it.weight || 0).toFixed(3),
                  metal_value: Number(it.metalValue || 0).toFixed(2),
                  making_charge: Number(it.makingCharges || 0).toFixed(2),
                  total: Number(it.total || 0).toFixed(2),
                  status: 'created',
                  karigar: it.karigar ? parseInt(it.karigar) : null,
                  estimate_date: it.estimateDate || null,
                  urgency_note: it.urgencyNote || '',
                  karigar_note_status: 'active',
              })),
              design_images: designImages.map(img => img.url),
              credit_note_applications: appliedCreditNotes.map(n => ({ credit_note_id: n.credit_note_id, amount: n.amount }))
          };
          
          let savedNo = '';
          if (isEdit) {
              const res = await api.put(`/orders/${editOrderId}/`, payload);
              savedNo = res.data?.order_no || orderNumber;
              if (savedNo) setOrderNumber(savedNo);
              if (redirectAfter) {
                toast.success('Order updated successfully!');
                closeTabAndSwitch(tabId, '/orders/list', 'Orders List');
              }
              return { success: true, order_no: savedNo, created_at: res.data?.created_at };
          } else {
              const res = await api.post('/orders/', payload);
              savedNo = res.data?.order_no || '';
              if (savedNo) setOrderNumber(savedNo);
              if (redirectAfter) {
                toast.success('Order saved successfully!');
                closeTabAndSwitch(tabId, '/orders/list', 'Orders List');
              }
              return { success: true, order_no: savedNo, created_at: res.data?.created_at };
          }
      } catch (err) {
          console.error(err);
          const msg = err.response?.data?.detail || 'Failed to save order. Make sure customer is selected and items are valid.';
          toast.error(msg);
          return { success: false };
      }
  };

  const handlePrint = async () => {
      if (!custName.trim()) {
          setPendingAction('print');
          setShowCustWarning(true);
          return;
      }
      // Open the print preview from current form state WITHOUT saving.
      // The order is persisted only when the user clicks "Confirm Print"
      // inside the preview (see handleConfirmPrint below).
      setPrintData(buildOrderDocData(orderNumber || 'NEW', null));
  };

  // Persist the order to the backend. Invoked by the preview modal's
  // "Confirm Print" action. Returns { success, data } so the modal can
  // print the freshly-numbered document.
  const handleConfirmPrint = async () => {
      const result = await handleSave(false, true);
      const success = result === true || result?.success;
      if (!success) return { success: false };
      const assignedOrderNo = result?.order_no || orderNumber || 'NEW';
      return { success: true, data: buildOrderDocData(assignedOrderNo, result?.created_at) };
  };

  const buildOrderDocData = (assignedOrderNo, createdAt) => {
      {
          const assignedDate = createdAt
              ? new Date(createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true })
              : new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true });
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
              docType: 'ORDER RECEIPT',
              orderType: orderType,
              theme: metalType.toLowerCase() === 'silver' ? 'silver' : 'gold',
              customer: { name: finalCustName, phone: custMobile, address: custAddress },
              meta: { number: assignedOrderNo, date: assignedDate },
              rates: { rate10gm: metalRate * 10, makingPerGm: makingRate, makingRate: makingRate, priority: priority },
              items: items.map(it => {
                  const matchedK = karigarList.find(k => String(k.id) === String(it.karigar));
                  return {
                      name: it.name + (it.size ? ` (Size: ${it.size})` : ''),
                      weight: it.weight || 0,
                      metalValue: it.metalValue || 0,
                      making: it.makingCharges || 0,
                      total: it.total || 0,
                      karigar: matchedK ? matchedK.name : (assignedWorker || '—'),
                      estimateDate: it.estimateDate || '',
                      urgencyNote: it.urgencyNote || '',
                      designRemarks: it.specialNotes || '',
                  };
              }),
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
                  subtotal: calc.subtotal,
                  cgst: calc.cgst,
                  sgst: calc.sgst,
                  igst: calc.igst,
                  isIgst: isIgst,
                  gstRate: shop?.default_gst_rate || 3,
                  igstRate: shop?.default_igst_rate || 3,
                  otherCharges: calc.otherChargesVal,
                  hallmark: calc.hallmarkAmt,
                  advance: calc.advanceVal,
                  discount: calc.discountVal,
                  roundOff: calc.roundOffVal,
                  finalAmount: calc.finalAmt,
                  amountInWords: calc.amountInWords,
                  transactionType: calc.transactionType,
                  weightTotal: Number(calc.totalWeight || 0).toFixed(2),
                  makingTotal: Number(calc.totalMaking || 0).toFixed(2),
                  creditApplied: creditAppliedAmount,
                  appliedCreditNotes: appliedCreditNotes,
              },
              payment: { amounts: [
                  { mode: 'ADVANCE', amount: calc.advanceVal }
              ].filter(x => x.amount > 0) },
              advanceHistory: calc.advanceVal > 0 ? [{
                  receiptNo: assignedOrderNo && assignedOrderNo !== 'NEW' ? `Order #${assignedOrderNo} (Booking)` : 'Booking Advance',
                  amount: calc.advanceVal,
                  paymentMode: paymentMode.toLowerCase(),
                  date: new Date().toISOString(),
                  notes: 'Advance at order booking',
                  status: 'active',
                  isRefund: false,
              }] : [],
              designNotes: designNotes || '',
              designImages: designImages.map(img => img.url),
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
      setPrintData(buildOrderDocData(orderNumber || 'NEW', null));
    }
    setPendingAction(null);
  };

  const handleCancelWarning = () => {
    setShowCustWarning(false);
    setPendingAction(null);
    setTimeout(() => {
      const nameInput = document.getElementById('order-cust-name');
      if (nameInput) nameInput.focus();
    }, 100);
  };

  const statusColors = { Pending: 'warning', 'In Progress': 'info', Completed: 'success', Delivered: 'primary' };

  /* ═══ RENDER ═══ */
  if (showModal) return <OrderSetupModal onStart={handleStart} onClose={() => navigate('/dashboard')} />;

  if (loadingOrder) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: 400, gap: 16 }}>
        <i className="fa-solid fa-spinner fa-spin" style={{ fontSize: 32, color: 'var(--color-primary)' }}></i>
        <span style={{ color: 'var(--text-secondary)' }}>Loading order details…</span>
      </div>
    );
  }

  if (isEdit && finalInvoiceNo && !loadingOrder) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: 400, gap: 20, padding: 'var(--space-8)' }}>
        <div style={{ width: 64, height: 64, borderRadius: '50%', background: 'var(--color-danger-bg, #fee2e2)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <i className="fa-solid fa-lock" style={{ fontSize: 28, color: 'var(--color-danger)' }}></i>
        </div>
        <h2 style={{ margin: 0, color: 'var(--text-primary)' }}>Order Locked</h2>
        <p style={{ margin: 0, color: 'var(--text-secondary)', textAlign: 'center', maxWidth: 420, lineHeight: 1.6 }}>
          Order <strong>{orderNumber}</strong> has been converted to Invoice <strong>{finalInvoiceNo}</strong> and is now locked for editing. To make changes, edit the final invoice directly.
        </p>
        <button className="btn btn--ghost" onClick={() => closeTabAndSwitch(tabId, '/orders/list', 'Orders List')}>
          <i className="fa-solid fa-arrow-left"></i> Back to Orders
        </button>
      </div>
    );
  }

  return (
    <div className="animate-fade-in">
      <div className="page-header">
        <div className="page-header__top">
          <div className="flex items-center gap-3">
            <h1 className="page-header__title">
              {isEdit ? `Edit ${metalType} Order` : `New ${metalType} Order`}
            </h1>
            <span className={`badge ${orderType === 'Invoice' ? 'badge--primary' : 'badge--info'}`} style={{ fontSize: 'var(--text-sm)', padding: '4px 12px' }}>{orderType}</span>
            {isEdit && (
              <span className="badge badge--warning" style={{ fontSize: 'var(--text-xs)', padding: '3px 8px' }}>
                <i className="fa-solid fa-pen-to-square" style={{ marginRight: 4 }}></i>Edit Mode
              </span>
            )}
            {isEdit && finalInvoiceNo && (
              <span className="badge badge--danger" style={{ fontSize: 'var(--text-xs)', padding: '3px 8px' }}>
                <i className="fa-solid fa-triangle-exclamation" style={{ marginRight: 4 }}></i>
                Billed: {finalInvoiceNo}
              </span>
            )}
            <span className="badge badge--warning" style={{ fontSize: 'var(--text-sm)', padding: '4px 12px' }}>
              <i className="fa-solid fa-coins" style={{ marginRight: 4 }}></i>{metalType} @ {fmt(metalRate)}/g
            </span>
            <div className="doc-type-toggle" title="Switch between Invoice and Estimate at any time">
              <button
                type="button"
                className={`doc-type-toggle__btn doc-type-toggle__btn--invoice${orderType?.toLowerCase() === 'invoice' ? ' doc-type-toggle__btn--active' : ''}`}
                onClick={() => {
                  setOrderType('Invoice');
                  setUseOldWeight(false);
                  setOldWeight('');
                }}
              >
                <i className="fa-solid fa-file-invoice"></i> Invoice
              </button>
              <button
                type="button"
                className={`doc-type-toggle__btn doc-type-toggle__btn--estimate${orderType?.toLowerCase() === 'estimate' ? ' doc-type-toggle__btn--active' : ''}`}
                onClick={() => {
                  setOrderType('Estimate');
                  setUseOldVoucher(false);
                  setOldVoucherNo('');
                  setOldVoucherData(null);
                  setOldVoucherError(null);
                }}
              >
                <i className="fa-solid fa-file-lines"></i> Estimate
              </button>
            </div>
            {orderType === 'Invoice' && <span className="badge badge--success" style={{ fontSize: 'var(--text-xs)', padding: '3px 8px' }}>GST 3%</span>}
            <span className={`badge badge--${statusColors[orderStatus]}`} style={{ fontSize: 'var(--text-sm)', padding: '4px 12px' }}>{orderStatus}</span>
          </div>
          <div className="page-header__actions">
            <span className="kbd-hint">Ctrl+S Save</span>
            <button className="btn btn--ghost btn--sm" onClick={handleCancel}><i className="fa-solid fa-xmark"></i> Cancel</button>
            <button className="btn btn--secondary btn--sm" onClick={handlePrint}><i className="fa-solid fa-print"></i> Print</button>
            <button className="btn btn--primary" onClick={handleSave}>
              <i className={`fa-solid ${isEdit ? 'fa-floppy-disk' : 'fa-check'}`}></i>
              {isEdit ? 'Update Order' : 'Save Order'}
            </button>
          </div>
        </div>
      </div>

      {/* ─── Customer + Order Info ─── */}
      <div className="billing-form animate-fade-in-up" style={{ marginBottom: 'var(--space-4)' }}>
        <div className="billing-form__header">
          <span className="billing-form__header-title"><i className="fa-solid fa-user" style={{ marginRight: 8, opacity: 0.6 }}></i>Customer & Order Details</span>
        </div>
        <div className="billing-form__body" style={{ padding: 'var(--space-4) var(--space-5)' }}>
          <div className="form-row" style={{ gridTemplateColumns: '1.5fr 1fr 2fr' }}>
            <div className="form-group" style={{ marginBottom: 'var(--space-3)', position: 'relative' }} ref={custWrapRef}>
              <label className="form-label">Customer Name *</label>
              <input 
                 className="form-input" 
                 type="text" 
                 placeholder="Search or enter customer..." 
                 value={custName} 
                 onChange={e => { setCustName(e.target.value); setCustomerId(null); setShowCustSuggestions(true); }} 
                 id="order-cust-name"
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
              <input className="form-input" type="tel" placeholder="Phone number" value={custMobile} onChange={e => setCustMobile(e.target.value)} />
            </div>
            <div className="form-group" style={{ marginBottom: 'var(--space-3)' }}>
              <label className="form-label">Address</label>
              <input className="form-input" type="text" placeholder="Customer address" value={custAddress} onChange={e => setCustAddress(e.target.value)} />
            </div>
          </div>
          <div className="form-row" style={{ gridTemplateColumns: '1fr 1fr 1fr 1fr 1fr' }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Order Date *</label>
              <input className="form-input" type="date" value={orderDate} onChange={e => setOrderDate(e.target.value)} />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Delivery Date *</label>
              <input className="form-input" type="date" value={deliveryDate} onChange={e => setDeliveryDate(e.target.value)} style={{ borderColor: !deliveryDate ? 'var(--color-warning)' : undefined }} />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Priority</label>
              <select className="form-input form-select" value={priority} onChange={e => setPriority(e.target.value)}>
                <option>Normal</option><option>High</option><option>Urgent</option>
              </select>
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Status</label>
              <select className="form-input form-select" value={orderStatus} onChange={e => setOrderStatus(e.target.value)}>
                <option>Pending</option><option>In Progress</option><option>Completed</option><option>Delivered</option>
              </select>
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

      {/* ─── Worker Assignment (Auto-Suggestion) ─── */}
      <div className="billing-form animate-fade-in-up" style={{ animationDelay: '40ms', animationFillMode: 'both', marginBottom: 'var(--space-4)' }}>
        <div className="billing-form__header" style={{ padding: 'var(--space-3) var(--space-5)' }}>
          <span className="billing-form__header-title" style={{ fontSize: 'var(--text-sm)' }}>
            <i className="fa-solid fa-user-gear" style={{ marginRight: 8, opacity: 0.6 }}></i>Worker Assignment
          </span>
        </div>
        <div className="billing-form__body" style={{ padding: 'var(--space-3) var(--space-5) var(--space-4)' }}>
          <div className="form-row" style={{ gridTemplateColumns: '1.5fr 1fr 1fr' }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Assigned Worker / Karigar</label>
              <WorkerInput value={assignedWorker} onChange={setAssignedWorker} karigars={karigarList} />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Estimated Days</label>
              <input className="form-input" type="number" placeholder="Days to complete" />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Urgency Note</label>
              <input className="form-input" type="text" placeholder="Any urgency info..." />
            </div>
          </div>
        </div>
      </div>

      {/* ─── Product Search + Items Table ─── */}
      <div className="billing-form animate-fade-in-up" style={{ animationDelay: '80ms', animationFillMode: 'both', marginBottom: 'var(--space-4)' }}>
        <div className="billing-form__header">
          <span className="billing-form__header-title"><i className="fa-solid fa-gem" style={{ marginRight: 8, opacity: 0.6 }}></i>Order Items</span>
          <div className="flex gap-2">
            <button className="btn btn--primary btn--sm" onClick={addEmptyItem}><i className="fa-solid fa-plus"></i> Add Item Details</button>
          </div>
        </div>
        <div style={{ overflow: 'visible' }}>
          <table className="billing-items-table">
            <thead>
              <tr>
                <th style={{ width: '3%' }}>#</th>
                <th style={{ width: '22%' }}>Product / Design</th>
                <th style={{ width: '8%' }}>Size</th>
                <th style={{ width: '10%' }}>Approx Wt (g)</th>
                <th style={{ width: '12%' }}>Metal Value (₹)</th>
                <th style={{ width: '10%' }}>Making (₹)</th>
                <th style={{ width: '12%' }}>Est. Total (₹)</th>
                <th style={{ width: '18%' }}>Special Notes</th>
                <th style={{ width: '4%' }}></th>
              </tr>
            </thead>
            <tbody>
              {items.length === 0 ? (
                <tr><td colSpan={9} style={{ textAlign: 'center', padding: 'var(--space-8)', color: 'var(--text-muted)' }}>
                  <i className="fa-solid fa-box-open" style={{ fontSize: '1.5rem', marginBottom: 8, display: 'block', opacity: 0.3 }}></i>
                  Search for a product or click "Add Item"
                </td></tr>
              ) : items.map((item, idx) => (
                <React.Fragment key={item.id}>
                  <tr>
                    <td style={{ color: 'var(--text-muted)', fontWeight: 600, fontSize: 'var(--text-sm)' }}>{idx + 1}</td>
                    <td><ProductNameInput value={item.name} onChange={val => updateItem(item.id, 'name', val)} placeholder="Product name" style={{ height: 32, fontSize: 'var(--text-sm)' }} /></td>
                    <td><input className="form-input" type="text" placeholder="—" value={item.size} onChange={e => updateItem(item.id, 'size', e.target.value)} style={{ height: 32, fontSize: 'var(--text-sm)' }} /></td>
                    <td><input className="form-input" type="number" step="0.001" placeholder="0.000" value={item.weight} onChange={e => updateItem(item.id, 'weight', e.target.value)} style={{ height: 32, fontSize: 'var(--text-sm)' }} /></td>
                    <td><span className="bill-readonly-val">{item.metalValue ? fmt(item.metalValue) : '—'}</span></td>
                    <td><input className="form-input" type="number" step="1" placeholder="0" value={item.makingCharges} onChange={e => updateItem(item.id, 'makingCharges', e.target.value)} style={{ height: 32, fontSize: 'var(--text-sm)' }} /></td>
                    <td><span className="bill-readonly-val bill-readonly-val--highlight">{item.total ? fmt(item.total) : '—'}</span></td>
                    <td><input className="form-input" type="text" placeholder="Notes..." value={item.specialNotes} onChange={e => updateItem(item.id, 'specialNotes', e.target.value)} style={{ height: 32, fontSize: 'var(--text-sm)' }} /></td>
                    <td><button className="btn btn--ghost btn--sm btn--icon" onClick={() => removeItem(item.id)} style={{ color: 'var(--color-danger)', width: 28, height: 28 }}><i className="fa-solid fa-trash-can" style={{ fontSize: '0.7rem' }}></i></button></td>
                  </tr>
                  <tr style={{ background: 'var(--bg-elevated)', borderBottom: '1px solid var(--border-primary)' }}>
                    <td></td>
                    <td colSpan={8} style={{ padding: '6px 12px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 4 }}>
                            <i className="fa-solid fa-user-gear" style={{ opacity: 0.7 }}></i> Karigar:
                          </span>
                          <select
                            className="form-input form-select"
                            value={item.karigar || ''}
                            onChange={e => updateItem(item.id, 'karigar', e.target.value)}
                            style={{ height: 28, fontSize: 'var(--text-xs)', minWidth: 160, padding: '2px 8px' }}
                          >
                            <option value="">Unassigned (Optional)</option>
                            {karigarList.map(k => (
                              <option key={k.id} value={k.id}>{k.name}{k.specialty ? ` (${k.specialty})` : ''}</option>
                            ))}
                          </select>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 4 }}>
                            <i className="fa-solid fa-calendar-day" style={{ opacity: 0.7 }}></i> Est. Date:
                          </span>
                          <input
                            type="date"
                            className="form-input"
                            value={item.estimateDate || ''}
                            onChange={e => updateItem(item.id, 'estimateDate', e.target.value)}
                            style={{ height: 28, fontSize: 'var(--text-xs)', width: 135, padding: '2px 6px' }}
                          />
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 1, minWidth: 200 }}>
                          <span style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 4, whiteSpace: 'nowrap' }}>
                            <i className="fa-solid fa-bell" style={{ opacity: 0.7 }}></i> Urgency Note:
                          </span>
                          <input
                            type="text"
                            className="form-input"
                            placeholder="Optional urgency info or workshop instructions..."
                            value={item.urgencyNote || ''}
                            onChange={e => updateItem(item.id, 'urgencyNote', e.target.value)}
                            style={{ height: 28, fontSize: 'var(--text-xs)', flex: 1, padding: '2px 8px' }}
                          />
                        </div>
                      </div>
                    </td>
                  </tr>
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
        {items.length > 0 && (
          <div className="bill-totals-bar">
            <div className="bill-totals-item"><span className="bill-totals-label">Total Weight</span><span className="bill-totals-value">{calc.totalWeight.toFixed(3)} g</span></div>
            <div className="bill-totals-item"><span className="bill-totals-label">Total Metal Value</span><span className="bill-totals-value">{fmt(calc.totalWeight * metalRate)}</span></div>
            <div className="bill-totals-item"><span className="bill-totals-label">Total Making</span><span className="bill-totals-value">{fmt(calc.totalMaking)}</span></div>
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
          {/* Design Notes & Image Upload */}
          <div className="billing-form animate-fade-in-up" style={{ animationDelay: '120ms', animationFillMode: 'both', marginBottom: 'var(--space-4)' }}>
            <div className="billing-form__header" style={{ padding: 'var(--space-3) var(--space-5)' }}>
              <span className="billing-form__header-title" style={{ fontSize: 'var(--text-sm)' }}><i className="fa-solid fa-palette" style={{ marginRight: 8, opacity: 0.6 }}></i>Design Details</span>
            </div>
            <div className="billing-form__body" style={{ padding: 'var(--space-3) var(--space-5) var(--space-4)' }}>
              <div className="form-group" style={{ marginBottom: 'var(--space-3)' }}>
                <label className="form-label">Custom Design Notes</label>
                <textarea className="form-input form-textarea" placeholder="Describe the design..." value={designNotes} onChange={e => setDesignNotes(e.target.value)} style={{ minHeight: 80 }}></textarea>
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Design Reference Images</label>
                <div onClick={() => fileInputRef.current?.click()} style={{ border: '2px dashed var(--border-hover)', borderRadius: 'var(--radius-md)', padding: 'var(--space-3)', textAlign: 'center', cursor: 'pointer', background: 'var(--bg-surface)' }}
                  onMouseEnter={e => { e.currentTarget.style.borderColor = 'var(--color-primary)'; }} onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--border-hover)'; }}>
                  <i className="fa-solid fa-cloud-arrow-up" style={{ fontSize: '1.2rem', color: 'var(--text-muted)', marginBottom: 4, display: 'block' }}></i>
                  <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-secondary)' }}>Click to upload</div>
                </div>
                <input ref={fileInputRef} type="file" accept="image/*" multiple style={{ display: 'none' }} onChange={handleImageUpload} />
                {designImages.length > 0 && (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(80px, 1fr))', gap: 'var(--space-2)', marginTop: 'var(--space-2)' }}>
                    {designImages.map((img, i) => (
                      <div key={i} style={{ position: 'relative', borderRadius: 'var(--radius-sm)', overflow: 'hidden', border: '1px solid var(--border-primary)', aspectRatio: '1' }}>
                        <img src={img.url} alt={img.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        <button onClick={() => removeImage(i)} style={{ position: 'absolute', top: 2, right: 2, width: 18, height: 18, borderRadius: '50%', background: 'rgba(239,68,68,0.9)', border: 'none', color: 'white', cursor: 'pointer', fontSize: '0.5rem', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><i className="fa-solid fa-xmark"></i></button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Old Metal Exchange */}
          <div className="billing-form animate-fade-in-up" style={{ animationDelay: '140ms', animationFillMode: 'both', marginBottom: 'var(--space-4)' }}>
            <div className="billing-form__header" style={{ padding: 'var(--space-3) var(--space-5)' }}>
              <span className="billing-form__header-title" style={{ fontSize: 'var(--text-sm)' }}><i className="fa-solid fa-scale-balanced" style={{ marginRight: 8, opacity: 0.6 }}></i>Old Metal Exchange</span>
            </div>
            <div className="billing-form__body" style={{ padding: 'var(--space-3) var(--space-5) var(--space-4)' }}>
              <div style={{ display: 'flex', gap: 'var(--space-2)', marginBottom: 'var(--space-3)', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className={`btn btn--sm ${oldSettlementMode === 'none' ? 'btn--primary' : 'btn--ghost'}`}
                  onClick={() => {
                    setUseOldWeight(false);
                    setUseOldDirect(false);
                    setUseOldVoucher(false);
                    setOldWeight('');
                    setOldValueDirect('');
                    setOldVoucherData(null);
                    setOldVoucherNo('');
                    setOldVoucherError(null);
                  }}
                  style={{ flex: 'auto', fontSize: 'var(--text-xs)', gap: 4, minWidth: 110 }}
                >
                  <i className="fa-solid fa-xmark"></i> No Old Metal
                </button>
                <button
                  type="button"
                  className={`btn btn--sm ${useOldWeight ? 'btn--primary' : 'btn--ghost'}`}
                  disabled={orderType?.toLowerCase() === 'invoice'}
                  title={orderType?.toLowerCase() === 'invoice' ? 'By Weight is deactivated for Invoice' : ''}
                  onClick={() => {
                    if (orderType?.toLowerCase() === 'invoice') return;
                    setUseOldWeight(prev => {
                      const next = !prev;
                      if (!next) setOldWeight('');
                      return next;
                    });
                  }}
                  style={{
                    flex: 'auto',
                    fontSize: 'var(--text-xs)',
                    gap: 4,
                    minWidth: 110,
                    opacity: orderType?.toLowerCase() === 'invoice' ? 0.4 : 1,
                    cursor: orderType?.toLowerCase() === 'invoice' ? 'not-allowed' : 'pointer'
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
                  style={{ flex: 'auto', fontSize: 'var(--text-xs)', gap: 4, minWidth: 110 }}
                >
                  <i className="fa-solid fa-indian-rupee-sign"></i> By Direct Value
                </button>
                <button
                  type="button"
                  className={`btn btn--sm ${useOldVoucher ? 'btn--primary' : 'btn--ghost'}`}
                  disabled={orderType?.toLowerCase() === 'estimate'}
                  title={orderType?.toLowerCase() === 'estimate' ? 'Purchase Voucher is deactivated for Estimate' : ''}
                  onClick={() => {
                    if (orderType?.toLowerCase() === 'estimate') return;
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
                    flex: 'auto',
                    fontSize: 'var(--text-xs)',
                    gap: 4,
                    minWidth: 110,
                    opacity: orderType?.toLowerCase() === 'estimate' ? 0.4 : 1,
                    cursor: orderType?.toLowerCase() === 'estimate' ? 'not-allowed' : 'pointer'
                  }}
                >
                  <i className="fa-solid fa-ticket"></i> By Purchase Voucher
                </button>
              </div>

              {useOldVoucher && (
                <>
                  <div style={{ marginBottom: 'var(--space-3)' }}>
                    <label className="form-label">Purchase Voucher No.</label>
                    <div className="flex gap-2">
                      <input
                        className="form-input"
                        type="text"
                        placeholder="e.g. PV-2026-001"
                        value={oldVoucherNo}
                        onChange={e => setOldVoucherNo(e.target.value)}
                        onKeyDown={e => e.key === 'Enter' && handleFetchVoucher()}
                      />
                      <button className="btn btn--primary btn--sm" onClick={handleFetchVoucher} disabled={oldVoucherLoading} style={{ whiteSpace: 'nowrap' }}>
                        {oldVoucherLoading ? <i className="fa-solid fa-spinner fa-spin"></i> : <i className="fa-solid fa-magnifying-glass"></i>} Fetch
                      </button>
                    </div>
                    {oldVoucherError && (
                      <div style={{ color: 'var(--color-danger)', fontSize: 'var(--text-xs)', marginTop: 4 }}>
                        <i className="fa-solid fa-circle-xmark" style={{ marginRight: 4 }}></i>{oldVoucherError}
                      </div>
                    )}
                  </div>

                  {oldVoucherData && (
                    <>
                      <div style={{ background: 'var(--color-success-bg, #2ffc6d00)', border: '1px solid var(--color-success-border, #bbf7d0)', borderRadius: 'var(--radius-md)', padding: 'var(--space-3)', marginBottom: 'var(--space-3)', fontSize: 'var(--text-sm)' }}>
                        <div className="flex justify-between" style={{ marginBottom: 4 }}>
                          <span style={{ fontWeight: 600 }}>Voucher:</span>
                          <span style={{ fontWeight: 700 }}>{oldVoucherData.voucher_no}</span>
                        </div>
                        <div className="flex justify-between" style={{ marginBottom: 4 }}>
                          <span>Customer:</span>
                          <span>{oldVoucherData.customer_detail?.name || '—'}</span>
                        </div>
                        <div className="flex justify-between" style={{ marginBottom: 4 }}>
                          <span>Metal:</span>
                          <span style={{ textTransform: 'capitalize' }}>{oldVoucherData.metal_type} — {oldVoucherData.purity}</span>
                        </div>
                        <div className="flex justify-between" style={{ marginBottom: 4 }}>
                          <span>Net Weight:</span>
                          <span>{Number(oldVoucherData.net_weight || 0).toFixed(3)} g</span>
                        </div>
                        <div className="flex justify-between" style={{ fontWeight: 700, borderTop: '1px solid var(--color-success-border, #bbf7d0)', paddingTop: 8, marginTop: 4 }}>
                          <span>Voucher Amount:</span>
                          <span style={{ color: 'var(--color-accent)' }}>₹{Number(oldVoucherData.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                        </div>
                      </div>
                      <div style={{ marginBottom: 'var(--space-3)' }}>
                        <label className="form-label">Rate to Use</label>
                        <div className="flex gap-2">
                          {[['saved', 'Saved Rate (from voucher)'], ['current', 'Current Rate (recalculate)']].map(([mode, label]) => (
                            <button
                              key={mode}
                              type="button"
                              className={`btn btn--sm ${oldVoucherRateMode === mode ? 'btn--primary' : 'btn--ghost'}`}
                              onClick={() => setOldVoucherRateMode(mode)}
                              style={{ flex: 1, fontSize: 'var(--text-xs)' }}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </>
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
                          />
                        </div>
                        <div className="form-group" style={{ marginBottom: 'var(--space-2)' }}>
                          <label className="form-label">Deduction %</label>
                          <div className="flex gap-2">
                            <select
                              className="form-input form-select" value={oldDeductPct}
                              onChange={e => setOldDeductPct(e.target.value)}
                              style={{ width: '50%' }}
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

          {/* Charges & Deductions */}
          <div className="billing-form animate-fade-in-up" style={{ animationDelay: '160ms', animationFillMode: 'both', marginBottom: 'var(--space-4)' }}>
            <div className="billing-form__header" style={{ padding: 'var(--space-3) var(--space-5)' }}>
              <span className="billing-form__header-title" style={{ fontSize: 'var(--text-sm)' }}><i className="fa-solid fa-calculator" style={{ marginRight: 8, opacity: 0.6 }}></i>Charges & Deductions</span>
            </div>
            <div className="billing-form__body" style={{ padding: 'var(--space-3) var(--space-5) var(--space-4)' }}>
              <div className="form-row" style={{ gridTemplateColumns: '1fr 1fr' }}>
                <div className="form-group" style={{ marginBottom: 'var(--space-3)' }}>
                  <label className="form-label">Other Charges (₹)</label>
                  <input className="form-input" type="number" step="1" placeholder="0" value={otherCharges} onChange={e => setOtherCharges(e.target.value)} />
                </div>
                <div className="form-group" style={{ marginBottom: 'var(--space-3)' }}>
                  <label className="form-label">Hallmark Count <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(×₹{hallmarkValue})</span></label>
                  <input className="form-input" type="number" step="1" placeholder="0" value={hallmarkCount} onChange={e => setHallmarkCount(e.target.value)} />
                </div>
              </div>
              {/* IGST Toggle — only for Invoice type orders */}
              {orderType === 'Invoice' && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0 4px', marginBottom: 6 }}>
                  <div
                    onClick={() => setIsIgst(v => !v)}
                    role="switch"
                    aria-checked={isIgst}
                    id="order-igst-toggle"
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
                  <label className="form-label">Add Advance (₹)</label>
                  <input className="form-input" type="number" step="1" placeholder="0" value={advance} onChange={e => setAdvance(e.target.value)} />
                </div>
                <div className="form-group" style={{ marginBottom: 'var(--space-3)' }}>
                  <label className="form-label">Discount (₹)</label>
                  <input className="form-input" type="number" step="1" placeholder="0" value={discount} onChange={e => setDiscount(e.target.value)} />
                </div>
              </div>
              <div className="form-row" style={{ gridTemplateColumns: '1fr 1fr' }}>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Payment Mode</label>
                  <select className="form-input form-select" value={paymentMode} onChange={e => setPaymentMode(e.target.value)}>
                    <option>Cash</option><option>Online / UPI</option><option>Card</option><option>Bank Transfer</option>
                  </select>
                </div>
              </div>
              <div style={{ marginTop: 16, paddingTop: 16, borderTop: '1px solid var(--border-secondary)' }}>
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

        {/* ═══ RIGHT COLUMN — ORDER SUMMARY ═══ */}
        <div className="bill-summary-card animate-fade-in-up" style={{ animationDelay: '120ms', animationFillMode: 'both' }}>
          <div className="billing-form__header" style={{ padding: 'var(--space-3) var(--space-5)' }}>
            <span className="billing-form__header-title" style={{ fontSize: 'var(--text-sm)' }}><i className="fa-solid fa-receipt" style={{ marginRight: 8, opacity: 0.6 }}></i>Order Summary</span>
            <span
              style={{
                fontSize: 'var(--text-xs)', fontWeight: 700, padding: '3px 10px', borderRadius: 999,
                background: orderType === 'Invoice' ? 'rgba(34,197,94,0.12)' : 'rgba(59,130,246,0.12)',
                color: orderType === 'Invoice' ? 'var(--color-success)' : 'var(--color-info, #3b82f6)',
                transition: 'all 0.2s ease',
              }}
            >
              <i className={`fa-solid ${orderType === 'Invoice' ? 'fa-file-invoice' : 'fa-file-lines'}`} style={{ marginRight: 4 }}></i>
              {orderType === 'Invoice' ? 'Invoice — GST 3% Applied' : 'Estimate — No GST'}
            </span>
          </div>
          <div style={{ padding: 'var(--space-4) var(--space-5)' }}>
            {/* Order Details Recap */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-2)', marginBottom: 'var(--space-4)', padding: 'var(--space-3)', background: 'var(--bg-surface)', borderRadius: 'var(--radius-md)', fontSize: 'var(--text-sm)' }}>
              <div><span style={{ color: 'var(--text-muted)' }}>Type</span></div>
              <div style={{ textAlign: 'right' }}><span className={`badge ${orderType === 'Invoice' ? 'badge--primary' : 'badge--info'}`}>{orderType}</span></div>
              <div><span style={{ color: 'var(--text-muted)' }}>GST</span></div>
              <div style={{ textAlign: 'right' }}>
                <span style={{
                  fontSize: 'var(--text-xs)', fontWeight: 700, padding: '2px 8px', borderRadius: 999,
                  background: orderType === 'Invoice' ? 'rgba(34,197,94,0.12)' : 'rgba(59,130,246,0.12)',
                  color: orderType === 'Invoice' ? 'var(--color-success)' : 'var(--color-info, #3b82f6)',
                  transition: 'all 0.2s ease',
                }}>
                  {orderType === 'Invoice' ? '3% Applied' : 'Not Applied'}
                </span>
              </div>
              <div><span style={{ color: 'var(--text-muted)' }}>Metal</span></div>
              <div style={{ textAlign: 'right', fontWeight: 600 }}>{metalType} @ {fmt(metalRate)}/g</div>
              <div><span style={{ color: 'var(--text-muted)' }}>Delivery</span></div>
              <div style={{ textAlign: 'right', fontWeight: 600, color: deliveryDate ? 'var(--text-primary)' : 'var(--color-warning)' }}>{deliveryDate || 'Not set'}</div>
              <div><span style={{ color: 'var(--text-muted)' }}>Priority</span></div>
              <div style={{ textAlign: 'right' }}><span className={`badge badge--${priority === 'Urgent' ? 'danger' : priority === 'High' ? 'warning' : 'primary'}`}>{priority}</span></div>
              {assignedWorker && <>
                <div><span style={{ color: 'var(--text-muted)' }}>Worker</span></div>
                <div style={{ textAlign: 'right', fontWeight: 500 }}>{assignedWorker.split('—')[0].trim()}</div>
              </>}
            </div>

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
                      <span>(−) Deduction {calc.returnBreakdown.deductionPct}% <span style={{ color: 'var(--text-muted)', fontSize: '0.7rem' }}>({calc.returnBreakdown.excessWeight.toFixed(3)}g × ₹{(metalRate * calc.returnBreakdown.deductionPct / 100).toLocaleString('en-IN')})</span></span>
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
                  {orderType === 'Invoice' && (<>
                    {calc.isIgst ? (
                      <div className="bill-sline"><span>(+) IGST @ {shop?.default_igst_rate || 3}%</span><span>{fmt(calc.igst)}</span></div>
                    ) : (<>
                      <div className="bill-sline"><span>(+) CGST @ {(shop?.default_gst_rate || 3) / 2}%</span><span>{fmt(calc.cgst)}</span></div>
                      <div className="bill-sline"><span>(+) SGST @ {(shop?.default_gst_rate || 3) / 2}%</span><span>{fmt(calc.sgst)}</span></div>
                    </>)}
                    <div className="bill-sline" style={{ color: 'var(--text-muted)', fontSize: 'var(--text-xs)' }}>
                      <span>GST Base: {fmt(calc.gstBase)}</span><span></span>
                    </div>
                  </>)}
                  {calc.otherChargesVal > 0 && <div className="bill-sline"><span>(+) Other Charges</span><span>{fmt(calc.otherChargesVal)}</span></div>}
                  <div className="bill-sline" style={{ fontWeight: 600, borderBottom: '1px dashed var(--border-primary)', paddingBottom: 8, marginBottom: 8 }}>
                    <span>Subtotal</span><span>{fmt(calc.subtotal)}</span>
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
                  {calc.advanceVal > 0 && (
                    <div className="bill-sline bill-sline--deduct" style={{ color: '#059669' }}>
                      <span>(−) Advance Paid <span style={{ color: 'var(--text-muted)', fontSize: '0.7rem' }}>({paymentMode?.toUpperCase() || 'CASH'})</span></span>
                      <span>{fmt(calc.advanceVal)}</span>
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

            <div className="bill-final-block">
              <div className="bill-final-label">{calc.transactionType === 'return' ? 'RETURN AMOUNT' : 'FINAL AMOUNT'}</div>
              <div className="bill-final-value" style={{ color: calc.transactionType === 'return' ? 'var(--color-success)' : 'var(--text-primary)' }}>{fmtInt(Math.abs(calc.finalAmt))}</div>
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
                  <span className="bill-indicator bill-indicator--return"><i className="fa-solid fa-arrow-down"></i> Return {fmt(Math.abs(calc.finalAmt))} to Customer</span>
                )}
              </div>
            )}

            {parseFloat(advance || 0) > 0 && (
              <div style={{ marginTop: 'var(--space-3)', padding: 'var(--space-3)', background: 'var(--bg-surface)', borderRadius: 'var(--radius-md)', fontSize: 'var(--text-sm)', border: '1px solid var(--border-primary)' }}>
                <div className="flex justify-between" style={{ marginBottom: 4 }}>
                  <span style={{ color: 'var(--text-tertiary)' }}>Advance Paid ({paymentMode})</span>
                  <span style={{ fontWeight: 600, color: 'var(--color-accent)' }}>{fmtInt(parseFloat(advance || 0))}</span>
                </div>
                <div className="flex justify-between">
                  <span style={{ color: 'var(--text-tertiary)' }}>Balance Due at Delivery</span>
                  <span style={{ fontWeight: 700, color: Math.max(0, calc.finalAmt - (parseFloat(advance || 0)) - creditAppliedAmount) > 0 ? 'var(--color-danger)' : 'var(--color-success)' }}>
                    {fmtInt(Math.max(0, calc.finalAmt - (parseFloat(advance || 0)) - creditAppliedAmount))}
                  </span>
                </div>
              </div>
            )}

            {designImages.length > 0 && (
              <div style={{ textAlign: 'center', marginTop: 'var(--space-2)', fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                <i className="fa-solid fa-image" style={{ marginRight: 4 }}></i>
                {designImages.length} design image{designImages.length > 1 ? 's' : ''} attached
              </div>
            )}
          </div>

          <div style={{ padding: 'var(--space-3) var(--space-5) var(--space-4)', borderTop: '1px solid var(--border-primary)', display: 'flex', gap: 'var(--space-3)' }}>
            <button className="btn btn--ghost" onClick={handleCancel} style={{ flex: 1 }}><i className="fa-solid fa-xmark"></i> Cancel</button>
            <button className="btn btn--ghost" onClick={handlePrint} style={{ flex: 1 }}><i className="fa-solid fa-print"></i> Print</button>
            <button className="btn btn--success" onClick={() => handleSave(true)} style={{ flex: 1.5 }}>
              <i className={`fa-solid ${isEdit ? 'fa-floppy-disk' : 'fa-check'}`}></i>
              {isEdit ? 'Update Order' : 'Save Order'}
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
          closeTabAndSwitch(tabId, '/orders/list', 'Orders List');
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
                Customer Name is blank. Would you like to proceed by adding a <strong>"Walk-in"</strong> customer, or go back to enter customer details?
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
    </div>
  );
}
