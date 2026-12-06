import { useState, useEffect } from 'react';
import api, { extractList } from '../../lib/axios';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme, THEMES } from '../../contexts/ThemeContext';
import { toast } from '../../utils/toast';
import { getSuggestions, addSuggestion, updateSuggestion, deleteSuggestion, resetToDefaults } from '../../utils/productSuggestions';
import {
  getPrinterSettings,
  savePrinterSettings,
  getBillPrinterSettings,
  saveBillPrinterSettings,
  listSystemPrinters,
  printBarcodeLabel,
  printTestBill,
  DEFAULT_PRINTER_SETTINGS,
  DEFAULT_BILL_PRINTER_SETTINGS,
} from '../../utils/labelPrinter';
import { verifyAdminPassword } from '../../services/authService';
import ResetDataModal from './ResetDataModal';
import '../auth/auth.css';

const themeCardStyle = (preview, isActive) => ({
  position: 'relative',
  flex: '1 1 220px',
  maxWidth: 300,
  borderRadius: 'var(--radius-lg)',
  border: isActive
    ? '2px solid var(--color-primary)'
    : '2px solid var(--border-primary)',
  cursor: 'pointer',
  overflow: 'hidden',
  transition: 'all 0.25s ease',
  boxShadow: isActive ? '0 0 0 3px var(--color-primary-muted)' : 'var(--shadow-sm)',
  transform: isActive ? 'scale(1.02)' : 'scale(1)',
});

const previewWindowStyle = (preview) => ({
  display: 'flex',
  height: 100,
  background: preview.bg,
  borderBottom: `1px solid ${preview.accent}22`,
});

const previewSidebarStyle = (preview) => ({
  width: 50,
  background: preview.sidebar,
  borderRight: `1px solid ${preview.accent}22`,
  padding: 8,
  display: 'flex',
  flexDirection: 'column',
  gap: 5,
});

const previewBarStyle = (preview, w) => ({
  height: 5,
  width: w,
  borderRadius: 3,
  background: preview.accent,
  opacity: 0.5,
});

const previewContentStyle = (preview) => ({
  flex: 1,
  padding: 10,
  display: 'flex',
  flexDirection: 'column',
  gap: 6,
});

const previewCardStyle = (preview) => ({
  background: preview.card,
  borderRadius: 4,
  height: 26,
  border: `1px solid ${preview.accent}18`,
});

const previewTextStyle = (preview, w) => ({
  height: 4,
  width: w,
  borderRadius: 2,
  background: preview.text,
  opacity: 0.25,
});

function ThemeCard({ themeDef, isActive, onClick }) {
  const { preview } = themeDef;
  return (
    <div
      id={`theme-card-${themeDef.key}`}
      style={themeCardStyle(preview, isActive)}
      onClick={onClick}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') onClick(); }}
    >
      {/* Mini Window Preview */}
      <div style={previewWindowStyle(preview)}>
        <div style={previewSidebarStyle(preview)}>
          <div style={previewBarStyle(preview, '100%')} />
          <div style={previewBarStyle(preview, '70%')} />
          <div style={previewBarStyle(preview, '85%')} />
          <div style={previewBarStyle(preview, '60%')} />
        </div>
        <div style={previewContentStyle(preview)}>
          <div style={{ display: 'flex', gap: 6 }}>
            <div style={{ ...previewCardStyle(preview), flex: 1 }} />
            <div style={{ ...previewCardStyle(preview), flex: 1 }} />
          </div>
          <div style={{ ...previewCardStyle(preview), flex: 1 }} />
          <div style={{ display: 'flex', gap: 4, marginTop: 'auto' }}>
            <div style={previewTextStyle(preview, 30)} />
            <div style={previewTextStyle(preview, 50)} />
          </div>
        </div>
      </div>

      {/* Label Area */}
      <div style={{
        padding: '12px 14px',
        background: 'var(--bg-card)',
        display: 'flex',
        alignItems: 'center',
        gap: 10,
      }}>
        <div style={{
          width: 32,
          height: 32,
          borderRadius: 'var(--radius-md)',
          background: isActive ? 'var(--color-primary-muted)' : 'var(--bg-elevated)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: isActive ? 'var(--color-primary)' : 'var(--text-tertiary)',
          fontSize: 'var(--text-md)',
          flexShrink: 0,
        }}>
          <i className={themeDef.icon} />
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{
            fontSize: 'var(--text-base)',
            fontWeight: 600,
            color: 'var(--text-primary)',
            lineHeight: 1.3,
          }}>
            {themeDef.label}
          </div>
          <div style={{
            fontSize: 'var(--text-xs)',
            color: 'var(--text-tertiary)',
            lineHeight: 1.4,
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}>
            {themeDef.description}
          </div>
        </div>

        {isActive && (
          <div style={{
            width: 22,
            height: 22,
            borderRadius: '50%',
            background: 'var(--color-primary)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}>
            <i className="fa-solid fa-check" style={{ fontSize: 10, color: 'white' }} />
          </div>
        )}
      </div>
    </div>
  );
}

function BarcodeTagVisualizer({ settings }) {
  const isDumbbell = settings.tagType === 'dumbbell';
  const leftMargin = settings.leftMarginMm !== undefined ? settings.leftMarginMm : 0;
  const topMargin = settings.topMarginMm !== undefined ? settings.topMarginMm : 0.5;
  const bodyW = settings.bodyWidthMm || 50;

  return (
    <div style={{
      marginTop: 'var(--space-4)',
      padding: 'var(--space-3)',
      background: 'var(--bg-elevated)',
      borderRadius: 'var(--radius-md)',
      border: '1px solid var(--border-primary)',
    }}>
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 8,
      }}>
        <span style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--text-secondary)' }}>
          <i className="fa-solid fa-eye" style={{ marginRight: 6 }}></i>Live Label Preview ({settings.labelWidthMm}mm × {settings.labelHeightMm}mm)
        </span>
        <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-tertiary)' }}>
          {isDumbbell ? `Wide Body: ${bodyW}mm | Left Margin: ${leftMargin}mm | Top: ${topMargin}mm` : 'Rectangular Sticker'}
        </span>
      </div>

      <div style={{
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        padding: '16px 12px',
        background: '#1a1d24',
        borderRadius: 'var(--radius-sm)',
        overflowX: 'auto',
      }}>
        {isDumbbell ? (
          /* Jewelry Tag */
          <div style={{
            display: 'flex',
            alignItems: 'center',
            height: 52,
            boxShadow: '0 4px 12px rgba(0,0,0,0.3)',
          }}>
            {/* Wide Printable Body*/}
            <div style={{
              width: 240,
              height: 52,
              background: '#ffffff',
              borderRadius: '4px 0 0 4px',
              display: 'flex',
              position: 'relative',
              boxSizing: 'border-box',
              borderRight: '1px solid #e0e0e0',
            }}>
              {/* Left Flap */}
              <div style={{
                width: '50%',
                height: '100%',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'center',
                paddingLeft: `${Math.max(4, leftMargin * 3)}px`,
                paddingTop: `${Math.max(2, topMargin * 3)}px`,
                paddingRight: 4,
                overflow: 'hidden',
              }}>
                <div style={{ fontSize: 9.5, fontWeight: 'bold', color: '#000', lineHeight: 1.1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  Maa Sabramangala Jewellers
                </div>
                <div style={{ fontSize: 8.5, fontWeight: 600, color: '#222', lineHeight: 1.1, marginTop: 2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  Chik Necklace
                </div>
                <div style={{ fontSize: 7.5, color: '#444', lineHeight: 1.1, marginTop: 2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  22K | 3.694g | H:HUID21
                </div>
              </div>

              {/* Center Fold Crease Line */}
              <div style={{
                position: 'absolute',
                left: '50%',
                top: 0,
                bottom: 0,
                width: 0,
                borderLeft: '1px dashed #ff4d4f',
                zIndex: 2,
              }} title="Center Fold Line" />

              {/* Right Flap */}
              <div style={{
                width: '50%',
                height: '100%',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '2px 4px',
                paddingTop: `${Math.max(2, topMargin * 3)}px`,
                background: '#ffffff',
              }}>
                <div style={{
                  width: '95%',
                  height: `${Math.min(40, Math.max(22, (settings.barcodeHeightMm || 8.5) * 4))}px`,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                  {/* SVG Code128 Auto Barcode */}
                  <svg width="100%" height="80%" viewBox="0 0 100 24" preserveAspectRatio="none" style={{ shapeRendering: 'crispEdges' }}>
                    <rect x="2" y="0" width="4" height="24" fill="#000"/>
                    <rect x="8" y="0" width="2" height="24" fill="#000"/>
                    <rect x="13" y="0" width="5" height="24" fill="#000"/>
                    <rect x="20" y="0" width="3" height="24" fill="#000"/>
                    <rect x="25" y="0" width="6" height="24" fill="#000"/>
                    <rect x="33" y="0" width="3" height="24" fill="#000"/>
                    <rect x="38" y="0" width="5" height="24" fill="#000"/>
                    <rect x="45" y="0" width="3" height="24" fill="#000"/>
                    <rect x="50" y="0" width="6" height="24" fill="#000"/>
                    <rect x="58" y="0" width="4" height="24" fill="#000"/>
                    <rect x="64" y="0" width="3" height="24" fill="#000"/>
                    <rect x="69" y="0" width="5" height="24" fill="#000"/>
                    <rect x="76" y="0" width="3" height="24" fill="#000"/>
                    <rect x="81" y="0" width="6" height="24" fill="#000"/>
                    <rect x="89" y="0" width="4" height="24" fill="#000"/>
                    <rect x="95" y="0" width="3" height="24" fill="#000"/>
                  </svg>
              <span style={{ fontSize: 7, fontFamily: 'monospace', color: '#000', fontWeight: 'bold' }}>10042</span>
                </div>
              </div>
            </div>

            {/* Narrow Tail Strip */}
            <div style={{
              width: 90,
              height: 20,
              background: '#f8f9fa',
              borderRadius: '0 999px 999px 0',
              border: '1px dashed #bbb',
              borderLeft: 'none',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}>
              <span style={{ fontSize: 7.5, color: '#888', fontStyle: 'italic' }}>Tail Loop</span>
            </div>
          </div>
        ) : (
          /* Rectangular Sticker Label view */
          <div style={{
            width: 280,
            height: 52,
            background: '#ffffff',
            borderRadius: 4,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingLeft: `${Math.max(6, leftMargin * 4)}px`,
            paddingTop: `${Math.max(2, topMargin * 3)}px`,
            paddingRight: 8,
            boxShadow: '0 4px 12px rgba(0,0,0,0.3)',
          }}>
            <div style={{ flex: 1, overflow: 'hidden' }}>
              <div style={{ fontSize: 9.5, fontWeight: 'bold', color: '#000' }}>Maa Sabramangala Jewellers</div>
              <div style={{ fontSize: 8.5, fontWeight: 600, color: '#222', marginTop: 2 }}>Chik Necklace</div>
              <div style={{ fontSize: 7.5, color: '#444', marginTop: 2 }}>22K | 3.694g | H:HUID21</div>
            </div>
            <div style={{ width: 95, height: `${Math.min(40, (settings.barcodeHeightMm || 8.5) * 4)}px`, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
              <svg width="100%" height="80%" viewBox="0 0 100 24" preserveAspectRatio="none">
                <rect x="2" y="0" width="4" height="24" fill="#000"/>
                <rect x="8" y="0" width="2" height="24" fill="#000"/>
                <rect x="13" y="0" width="5" height="24" fill="#000"/>
                <rect x="20" y="0" width="3" height="24" fill="#000"/>
                <rect x="25" y="0" width="6" height="24" fill="#000"/>
                <rect x="33" y="0" width="3" height="24" fill="#000"/>
                <rect x="38" y="0" width="5" height="24" fill="#000"/>
                <rect x="45" y="0" width="3" height="24" fill="#000"/>
                <rect x="50" y="0" width="6" height="24" fill="#000"/>
                <rect x="58" y="0" width="4" height="24" fill="#000"/>
                <rect x="64" y="0" width="3" height="24" fill="#000"/>
                <rect x="69" y="0" width="5" height="24" fill="#000"/>
                <rect x="76" y="0" width="3" height="24" fill="#000"/>
                <rect x="81" y="0" width="6" height="24" fill="#000"/>
                <rect x="89" y="0" width="4" height="24" fill="#000"/>
                <rect x="95" y="0" width="3" height="24" fill="#000"/>
              </svg>
              <span style={{ fontSize: 7, fontFamily: 'monospace', color: '#000', fontWeight: 'bold' }}>10042</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function PrintersPanel() {
  const [printers, setPrinters] = useState([]);
  const [billSettings, setBillSettings] = useState(getBillPrinterSettings());
  const [barcodeSettings, setBarcodeSettings] = useState(getPrinterSettings());
  const [testingBill, setTestingBill] = useState(false);
  const [testingBarcode, setTestingBarcode] = useState(false);

  useEffect(() => {
    listSystemPrinters().then(setPrinters).catch(() => setPrinters([]));
  }, []);

  const updateBill = (patch) => {
    const next = { ...billSettings, ...patch };
    setBillSettings(next);
    saveBillPrinterSettings(next);
  };

  const updateBarcode = (patch) => {
    const next = { ...barcodeSettings, ...patch };
    setBarcodeSettings(next);
    savePrinterSettings(next);
  };

  const handleResetBillDefaults = () => {
    setBillSettings({ ...DEFAULT_BILL_PRINTER_SETTINGS });
    saveBillPrinterSettings({ ...DEFAULT_BILL_PRINTER_SETTINGS });
    toast.success('Bill printer settings reset to defaults.');
  };

  const handleResetBarcodeDefaults = () => {
    setBarcodeSettings({ ...DEFAULT_PRINTER_SETTINGS });
    savePrinterSettings({ ...DEFAULT_PRINTER_SETTINGS });
    toast.success('Barcode printer settings reset to defaults.');
  };

  const handleTestBillPrint = async () => {
    setTestingBill(true);
    try {
      const res = await printTestBill('JewelloSoft Jewellery', billSettings);
      if (res?.success) toast.success('Test bill sent to printer successfully.');
      else if (res?.reason !== 'canceled') toast.error(res?.error || 'Test bill print failed.');
    } catch (err) {
      toast.error(err.message || 'Test bill print failed.');
    } finally {
      setTestingBill(false);
    }
  };

  const handleTestBarcodePrint = async () => {
    setTestingBarcode(true);
    try {
      const res = await printBarcodeLabel(
        { barcode: '10042', name: 'Chik Necklace', purity: '22K', net_weight: 3.694, huid: 'HUID21' },
        'JewelloSoft Jewellers',
        barcodeSettings
      );
      if (res?.success) toast.success('Test label sent to printer.');
      else toast.error(res?.error || 'Test label print failed.');
    } catch (err) {
      toast.error(err.message || 'Test label print failed.');
    } finally {
      setTestingBarcode(false);
    }
  };

  return (
    <div className="animate-fade-in-up">
      {/* ── Bill & Document Printer ── */}
      <div className="billing-form" style={{ marginBottom: 'var(--space-5)' }}>
        <div className="billing-form__header">
          <span className="billing-form__header-title">
            <i className="fa-solid fa-receipt" style={{ marginRight: 8, opacity: 0.6 }}></i>Bill & Document Printer
          </span>
          <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', fontWeight: 400 }}>
            Configures default printer for Sales Invoices, Estimates, Vouchers, Receipts & Credit Notes
          </span>
        </div>
        <div className="billing-form__body">
          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Selected Bill Printer</label>
              <select
                className="form-input form-select"
                id="settings-bill-printer"
                value={billSettings.printerName || ''}
                onChange={e => updateBill({ printerName: e.target.value })}
              >
                <option value="">System Default Printer</option>
                {printers.map(p => (
                  <option key={p.name} value={p.name}>{p.displayName || p.name}{p.isDefault ? ' (OS Default)' : ''}</option>
                ))}
              </select>
              {printers.length === 0 && (
                <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 4, display: 'block' }}>
                  Printer list automatically loaded in Desktop App.
                </span>
              )}
            </div>

            <div className="form-group">
              <label className="form-label">Default Output Mode</label>
              <select
                className="form-input form-select"
                value={billSettings.outputMode || 'direct'}
                onChange={e => updateBill({ outputMode: e.target.value })}
              >
                <option value="direct">Direct Print (Send to Physical Printer)</option>
                <option value="pdf">Export PDF (Show Save As PDF Dialog)</option>
              </select>
              <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 2, display: 'block' }}>
                Direct print immediately sends to the selected printer on confirmation.
              </span>
            </div>

            <div className="form-group">
              <label className="form-label">Default Paper Size</label>
              <select
                className="form-input form-select"
                value={billSettings.paperSize || 'A4'}
                onChange={e => updateBill({ paperSize: e.target.value })}
              >
                <option value="A4">A4 (Standard Full Sheet - 210 x 297 mm)</option>
                <option value="A5">A5 (Half Sheet Voucher - 148 x 210 mm)</option>
                <option value="80mm">80mm POS Thermal Receipt</option>
              </select>
              <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 2, display: 'block' }}>
                Vouchers & advance receipts automatically adapt to compact layout.
              </span>
            </div>

            <div className="form-group">
              <label className="form-label">Default Copies</label>
              <input
                className="form-input"
                type="number"
                step="1"
                min="1"
                max="5"
                value={billSettings.copies || 1}
                onChange={e => updateBill({ copies: Math.max(1, parseInt(e.target.value) || 1) })}
              />
              <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 2, display: 'block' }}>
                Default: <strong>1 copy</strong>
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 'var(--space-3)', marginTop: 'var(--space-4)' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 'var(--text-sm)', color: 'var(--text-secondary)', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={billSettings.silent !== false}
                onChange={e => updateBill({ silent: e.target.checked })}
              />
              Silent Print (Print directly without opening OS print dialog)
            </label>
            <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
              <button className="btn btn--secondary btn--sm" onClick={handleResetBillDefaults}>
                <i className="fa-solid fa-rotate-left"></i> Reset Defaults
              </button>
              <button className="btn btn--primary btn--sm" onClick={handleTestBillPrint} disabled={testingBill}>
                <i className={`fa-solid ${testingBill ? 'fa-spinner fa-spin' : 'fa-print'}`}></i> {testingBill ? 'Printing...' : 'Print Test Bill'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ── Barcode Label Printer ── */}
      <div className="billing-form" style={{ marginBottom: 'var(--space-5)' }}>
        <div className="billing-form__header">
          <span className="billing-form__header-title">
            <i className="fa-solid fa-barcode" style={{ marginRight: 8, opacity: 0.6 }}></i>Barcode Label Printer Setup
          </span>
          <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', fontWeight: 400 }}>
            Calibrated for RP-3160 GOLD, TSC, Zebra, TVS & standard thermal printers
          </span>
        </div>
        <div className="billing-form__body">
          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Selected Barcode Printer</label>
              <select
                className="form-input form-select"
                id="settings-barcode-printer"
                value={barcodeSettings.printerName || ''}
                onChange={e => updateBarcode({ printerName: e.target.value })}
              >
                <option value="">System Default Printer</option>
                {printers.map(p => (
                  <option key={p.name} value={p.name}>{p.displayName || p.name}{p.isDefault ? ' (OS Default)' : ''}</option>
                ))}
              </select>
              {printers.length === 0 && (
                <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 4, display: 'block' }}>
                  Printer list automatically loaded in Desktop App.
                </span>
              )}
            </div>

            <div className="form-group">
              <label className="form-label">Tag Layout Format</label>
              <select
                className="form-input form-select"
                value={barcodeSettings.tagType || 'dumbbell'}
                onChange={e => updateBarcode({ tagType: e.target.value })}
              >
                <option value="dumbbell">Jewelry Dumbbell / Barbell Tag (70x11 mm)</option>
                <option value="rectangle">Standard Rectangular Label</option>
              </select>
              <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 2, display: 'block' }}>
                Dumbbell layout: 50mm body (Details + Barcode) & 20mm tail.
              </span>
            </div>

            <div className="form-group">
              <label className="form-label">Total Label Width (mm)</label>
              <input
                className="form-input"
                type="number"
                step="0.5"
                min="20"
                max="120"
                value={barcodeSettings.labelWidthMm}
                onChange={e => updateBarcode({ labelWidthMm: parseFloat(e.target.value) || DEFAULT_PRINTER_SETTINGS.labelWidthMm })}
              />
              <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 2, display: 'block' }}>
                Standard Jewellery Tag: <strong>70 mm</strong>
              </span>
            </div>

            <div className="form-group">
              <label className="form-label">Total Label Height (mm)</label>
              <input
                className="form-input"
                type="number"
                step="0.5"
                min="5"
                max="80"
                value={barcodeSettings.labelHeightMm}
                onChange={e => updateBarcode({ labelHeightMm: parseFloat(e.target.value) || DEFAULT_PRINTER_SETTINGS.labelHeightMm })}
              />
              <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 2, display: 'block' }}>
                Standard Jewellery Tag: <strong>11 mm</strong>
              </span>
            </div>
          </div>

          <div className="form-row" style={{ marginTop: 'var(--space-3)' }}>
            <div className="form-group">
              <label className="form-label">Left Safety Margin (mm)</label>
              <input
                className="form-input"
                type="number"
                step="0.1"
                min="0"
                max="10"
                value={barcodeSettings.leftMarginMm !== undefined ? barcodeSettings.leftMarginMm : 1.5}
                onChange={e => updateBarcode({ leftMarginMm: parseFloat(e.target.value) ?? 1.5 })}
              />
              <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 2, display: 'block' }}>
                Fixes text clipping on left edge (Default: <strong>1.5 mm</strong>)
              </span>
            </div>

            <div className="form-group">
              <label className="form-label">Top Safety Margin (mm)</label>
              <input
                className="form-input"
                type="number"
                step="0.1"
                min="0"
                max="5"
                value={barcodeSettings.topMarginMm !== undefined ? barcodeSettings.topMarginMm : 0.5}
                onChange={e => updateBarcode({ topMarginMm: parseFloat(e.target.value) ?? 0.5 })}
              />
              <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 2, display: 'block' }}>
                Adjust vertical alignment (Default: <strong>0.5 mm</strong>)
              </span>
            </div>

            <div className="form-group">
              <label className="form-label">Printable Body Width (mm)</label>
              <input
                className="form-input"
                type="number"
                step="0.5"
                min="20"
                max="60"
                value={barcodeSettings.bodyWidthMm || 50}
                onChange={e => updateBarcode({ bodyWidthMm: parseFloat(e.target.value) || 50 })}
              />
              <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 2, display: 'block' }}>
                Wide section before tail (Default: <strong>50 mm</strong>)
              </span>
            </div>

            <div className="form-group">
              <label className="form-label">Barcode Height (mm)</label>
              <input
                className="form-input"
                type="number"
                step="0.5"
                min="3"
                max="20"
                value={barcodeSettings.barcodeHeightMm || 8.5}
                onChange={e => updateBarcode({ barcodeHeightMm: parseFloat(e.target.value) || 8.5 })}
              />
              <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 2, display: 'block' }}>
                Tall barcode for fast scanning (Default: <strong>8.5 mm</strong>)
              </span>
            </div>
          </div>

          <div className="form-row" style={{ marginTop: 'var(--space-3)' }}>
            <div className="form-group">
              <label className="form-label">Barcode Zoom / Thickness (x)</label>
              <input
                className="form-input"
                type="number"
                step="0.1"
                min="1.0"
                max="4.0"
                value={barcodeSettings.moduleWidth || 2.0}
                onChange={e => updateBarcode({ moduleWidth: parseFloat(e.target.value) || 2.0 })}
              />
              <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 2, display: 'block' }}>
                Thick bars for instant scanning (Default: <strong>2.0x</strong>)
              </span>
            </div>

            <div className="form-group">
              <label className="form-label">Copies per Print</label>
              <input
                className="form-input"
                type="number"
                step="1"
                min="1"
                max="10"
                value={barcodeSettings.copies}
                onChange={e => updateBarcode({ copies: Math.max(1, parseInt(e.target.value) || 1) })}
              />
              <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 2, display: 'block' }}>
                Default: <strong>1 copy</strong>
              </span>
            </div>
          </div>

          <BarcodeTagVisualizer settings={barcodeSettings} />

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 'var(--space-3)', marginTop: 'var(--space-4)' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 'var(--text-sm)', color: 'var(--text-secondary)', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={barcodeSettings.autoPrintOnCreate}
                onChange={e => updateBarcode({ autoPrintOnCreate: e.target.checked })}
              />
              Automatically print a barcode label when a new product is added
            </label>
            <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
              <button className="btn btn--secondary btn--sm" onClick={handleResetBarcodeDefaults}>
                <i className="fa-solid fa-rotate-left"></i> Reset Defaults
              </button>
              <button className="btn btn--primary btn--sm" onClick={handleTestBarcodePrint} disabled={testingBarcode}>
                <i className={`fa-solid ${testingBarcode ? 'fa-spinner fa-spin' : 'fa-print'}`}></i> {testingBarcode ? 'Printing...' : 'Print Test Label'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function KarigarPanel() {
  const [karigars, setKarigars] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [specialty, setSpecialty] = useState('');

  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editSpecialty, setEditSpecialty] = useState('');

  const fetchKarigars = async () => {
    try {
      setLoading(true);
      const res = await api.get('/accounts/karigars/');
      const list = extractList(res.data);
      setKarigars(list);
    } catch (err) {
      console.error(err);
      toast.error('Failed to load karigars list.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchKarigars();
  }, []);

  const handleAdd = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!name.trim()) {
      toast.warning('Please enter karigar name.');
      return;
    }
    try {
      setSaving(true);
      const res = await api.post('/accounts/karigars/', {
        name: name.trim(),
        phone: phone.trim(),
        specialty: specialty.trim(),
        is_active: true,
      });
      setKarigars(prev => [...prev, res.data]);
      setName('');
      setPhone('');
      setSpecialty('');
      toast.success(`Karigar "${res.data.name}" added successfully.`);
    } catch (err) {
      console.error(err);
      toast.error(err.response?.data?.detail || err.response?.data?.name?.[0] || 'Failed to add karigar.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (k) => {
    try {
      const res = await api.patch(`/accounts/karigars/${k.id}/`, {
        is_active: !k.is_active,
      });
      setKarigars(prev => prev.map(item => item.id === k.id ? res.data : item));
      toast.info(`Status updated for ${k.name}.`);
    } catch (err) {
      console.error(err);
      toast.error('Failed to update karigar status.');
    }
  };

  const startEdit = (k) => {
    setEditingId(k.id);
    setEditName(k.name || '');
    setEditPhone(k.phone || '');
    setEditSpecialty(k.specialty || '');
  };

  const cancelEdit = () => {
    setEditingId(null);
  };

  const saveEdit = async (id) => {
    if (!editName.trim()) {
      toast.warning('Karigar name cannot be empty.');
      return;
    }
    try {
      const res = await api.patch(`/accounts/karigars/${id}/`, {
        name: editName.trim(),
        phone: editPhone.trim(),
        specialty: editSpecialty.trim(),
      });
      setKarigars(prev => prev.map(item => item.id === id ? res.data : item));
      setEditingId(null);
      toast.success('Karigar details updated.');
    } catch (err) {
      console.error(err);
      toast.error('Failed to update karigar.');
    }
  };

  const handleDelete = async (k) => {
    if (!window.confirm(`Are you sure you want to remove karigar "${k.name}"?`)) return;
    try {
      await api.delete(`/accounts/karigars/${k.id}/`);
      setKarigars(prev => prev.filter(item => item.id !== k.id));
      toast.info(`Removed karigar "${k.name}".`);
    } catch (err) {
      console.error(err);
      toast.error('Failed to delete karigar.');
    }
  };

  const filtered = karigars.filter(k => {
    const q = search.toLowerCase();
    return !q || k.name.toLowerCase().includes(q) || (k.phone && k.phone.includes(q)) || (k.specialty && k.specialty.toLowerCase().includes(q));
  });

  return (
    <div className="animate-fade-in-up">
      <div className="billing-form" style={{ marginBottom: 'var(--space-5)' }}>
        <div className="billing-form__header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="billing-form__header-title">
              <i className="fa-solid fa-user-gear" style={{ marginRight: 8, opacity: 0.6 }}></i>
              Karigar & Workshop Craftsmen
            </span>
          </div>
          <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
            {karigars.length} registered
          </span>
        </div>

        <div className="billing-form__body">
          <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', marginBottom: 'var(--space-4)', lineHeight: 1.6 }}>
            Manage the list of karigars and craftsmen for workshop assignments in customer orders.
          </p>

          <form onSubmit={handleAdd} style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr 1.5fr auto', gap: 'var(--space-3)', marginBottom: 'var(--space-5)', alignItems: 'flex-end' }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Karigar Name *</label>
              <input
                className="form-input"
                type="text"
                placeholder="e.g. Ramesh Kumar"
                value={name}
                onChange={e => setName(e.target.value)}
              />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Mobile Number</label>
              <input
                className="form-input"
                type="tel"
                placeholder="e.g. 9876543210"
                value={phone}
                onChange={e => setPhone(e.target.value)}
              />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Specialty / Role</label>
              <input
                className="form-input"
                type="text"
                placeholder="e.g. Gold Specialist, Stone Setter"
                value={specialty}
                onChange={e => setSpecialty(e.target.value)}
              />
            </div>
            <button
              type="submit"
              className="btn btn--primary"
              disabled={saving || !name.trim()}
              style={{ height: 38, whiteSpace: 'nowrap' }}
            >
              <i className={`fa-solid ${saving ? 'fa-spinner fa-spin' : 'fa-plus'}`}></i> Add Karigar
            </button>
          </form>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-3)' }}>
            <div style={{ position: 'relative', width: 280 }}>
              <i className="fa-solid fa-magnifying-glass" style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', fontSize: 'var(--text-xs)', pointerEvents: 'none' }} />
              <input
                className="form-input"
                type="text"
                placeholder="Search karigars..."
                value={search}
                onChange={e => setSearch(e.target.value)}
                style={{ paddingLeft: 34, height: 34, fontSize: 'var(--text-sm)' }}
              />
            </div>
            <button className="btn btn--ghost btn--sm" onClick={fetchKarigars} disabled={loading}>
              <i className={`fa-solid ${loading ? 'fa-spinner fa-spin' : 'fa-rotate-right'}`}></i> Refresh
            </button>
          </div>

          <div style={{ border: '1px solid var(--border-primary)', borderRadius: 'var(--radius-md)', overflow: 'hidden' }}>
            <table className="billing-items-table" style={{ margin: 0 }}>
              <thead>
                <tr>
                  <th style={{ width: '5%' }}>#</th>
                  <th style={{ width: '30%' }}>Name</th>
                  <th style={{ width: '20%' }}>Phone</th>
                  <th style={{ width: '25%' }}>Specialty</th>
                  <th style={{ width: '10%' }}>Status</th>
                  <th style={{ width: '10%', textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', padding: 'var(--space-6)', color: 'var(--text-muted)' }}>
                      <i className="fa-solid fa-spinner fa-spin" style={{ marginRight: 8 }}></i> Loading karigars...
                    </td>
                  </tr>
                ) : filtered.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', padding: 'var(--space-6)', color: 'var(--text-muted)' }}>
                      {search ? 'No karigars match your search.' : 'No karigars added yet. Use the form above to add your first worker.'}
                    </td>
                  </tr>
                ) : (
                  filtered.map((k, idx) => {
                    const isEditing = editingId === k.id;
                    return (
                      <tr key={k.id}>
                        <td style={{ color: 'var(--text-muted)', fontWeight: 600 }}>{idx + 1}</td>
                        <td>
                          {isEditing ? (
                            <input
                              className="form-input"
                              type="text"
                              value={editName}
                              onChange={e => setEditName(e.target.value)}
                              style={{ height: 30, fontSize: 'var(--text-sm)' }}
                              autoFocus
                            />
                          ) : (
                            <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{k.name}</span>
                          )}
                        </td>
                        <td>
                          {isEditing ? (
                            <input
                              className="form-input"
                              type="text"
                              value={editPhone}
                              onChange={e => setEditPhone(e.target.value)}
                              style={{ height: 30, fontSize: 'var(--text-sm)' }}
                            />
                          ) : (
                            <span style={{ color: 'var(--text-secondary)' }}>{k.phone || '—'}</span>
                          )}
                        </td>
                        <td>
                          {isEditing ? (
                            <input
                              className="form-input"
                              type="text"
                              value={editSpecialty}
                              onChange={e => setEditSpecialty(e.target.value)}
                              style={{ height: 30, fontSize: 'var(--text-sm)' }}
                            />
                          ) : (
                            <span style={{ color: 'var(--text-muted)' }}>{k.specialty || 'General Craftsman'}</span>
                          )}
                        </td>
                        <td>
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(k)}
                            style={{
                              border: 'none',
                              background: k.is_active ? 'var(--color-accent-muted, #dcfce7)' : 'var(--bg-elevated)',
                              color: k.is_active ? 'var(--color-accent, #15803d)' : 'var(--text-muted)',
                              borderRadius: 'var(--radius-sm)',
                              padding: '3px 8px',
                              fontSize: 'var(--text-xs)',
                              fontWeight: 600,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                            }}
                            title="Click to toggle status"
                          >
                            <i className={`fa-solid ${k.is_active ? 'fa-check' : 'fa-xmark'}`} style={{ fontSize: '0.65rem' }}></i>
                            {k.is_active ? 'Active' : 'Inactive'}
                          </button>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          {isEditing ? (
                            <div style={{ display: 'inline-flex', gap: 4 }}>
                              <button
                                className="btn btn--primary btn--sm btn--icon"
                                onClick={() => saveEdit(k.id)}
                                title="Save"
                              >
                                <i className="fa-solid fa-check"></i>
                              </button>
                              <button
                                className="btn btn--ghost btn--sm btn--icon"
                                onClick={cancelEdit}
                                title="Cancel"
                              >
                                <i className="fa-solid fa-xmark"></i>
                              </button>
                            </div>
                          ) : (
                            <div style={{ display: 'inline-flex', gap: 4 }}>
                              <button
                                className="btn btn--ghost btn--sm btn--icon"
                                onClick={() => startEdit(k)}
                                title="Edit"
                                style={{ opacity: 0.6 }}
                              >
                                <i className="fa-solid fa-pen-to-square"></i>
                              </button>
                              <button
                                className="btn btn--ghost btn--sm btn--icon"
                                onClick={() => handleDelete(k)}
                                title="Delete"
                                style={{ opacity: 0.6, color: 'var(--color-danger)' }}
                              >
                                <i className="fa-solid fa-trash-can"></i>
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

function AdminAuthModal({ title, message, onConfirm, onClose, danger = false }) {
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
      await onConfirm(password);
      onClose();
    } catch (err) {
      setError(err?.response?.data?.detail || err.message || 'Verification failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <div className="overlay" onClick={onClose} />
      <div className="modal" style={{ maxWidth: 420 }}>
        <div className="modal__header">
          <h2 className="modal__title" style={{ color: danger ? 'var(--color-danger)' : 'var(--text-primary)' }}>
            <i className={`fa-solid ${danger ? 'fa-triangle-exclamation' : 'fa-shield-halved'}`} style={{ marginRight: 8 }}></i>
            {title}
          </h2>
          <button className="btn btn--ghost btn--sm btn--icon" onClick={onClose}><i className="fa-solid fa-xmark"></i></button>
        </div>
        <div className="modal__body">
          {message && (
            <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-secondary)', marginBottom: 'var(--space-4)', lineHeight: 1.5 }}>
              {message}
            </p>
          )}
          <div className="form-group" style={{ marginBottom: 0 }}>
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
          <button className={`btn ${danger ? 'btn--danger' : 'btn--primary'}`} onClick={handleVerify} disabled={loading || !password}>
            <i className={`fa-solid ${loading ? 'fa-spinner fa-spin' : 'fa-check'}`}></i> Confirm
          </button>
        </div>
      </div>
    </>
  );
}

export default function Settings() {
  const { syncShop } = useAuth();
  const { theme: activeTheme, setTheme } = useTheme();
  const [tab, setTab] = useState('General');
  const tabs = ['General', 'Business', 'Printers', 'Numbering', 'Suggestions', 'Karigar', 'Security'];

  const [formData, setFormData] = useState({
    theme: 'default',
    language: 'English',
    date_format: 'DD/MM/YYYY',
    default_gst_rate: 3,
    default_igst_rate: 3,
    decimal_precision: 2,
    hallmark_value: 53,
    name: '',
    owner_name: '',
    phone: '',
    email: '',
    gst_number: '',
    address: '',
    pan_number: '',
    pdf_template: 'classic',
    watermark_logo: null,
    require_full_payment_for_delivery: false,
    credit_note_validity_days: 0,
  });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState({ text: '', type: '' });

  const [showResetModal, setShowResetModal] = useState(false);
  const [authModalConfig, setAuthModalConfig] = useState(null);

  const [suggestions, setSuggestions] = useState([]);
  const [suggestionSearch, setSuggestionSearch] = useState('');
  const [newSuggestionName, setNewSuggestionName] = useState('');
  const [editingIdx, setEditingIdx] = useState(-1);
  const [editingValue, setEditingValue] = useState('');

  const [numberingData, setNumberingData] = useState([]);
  const [numberingYear, setNumberingYear] = useState(new Date().getFullYear());
  const [numberingInputs, setNumberingInputs] = useState({});
  const [loadingNumbering, setLoadingNumbering] = useState(true);
  const [savingNumbering, setSavingNumbering] = useState(false);

  const fetchNumbering = async () => {
    try {
      setLoadingNumbering(true);
      const res = await api.get('/accounts/shop/numbering/');
      if (res.data?.sequences) {
        setNumberingData(res.data.sequences);
        setNumberingYear(res.data.year || new Date().getFullYear());
        const initialInputs = {};
        res.data.sequences.forEach((seq) => {
          initialInputs[seq.key] = seq.next_number;
        });
        setNumberingInputs(initialInputs);
      }
    } catch (err) {
      console.error('Failed to fetch numbering sequences', err);
    } finally {
      setLoadingNumbering(false);
    }
  };

  const handleNumberingChange = (key, value) => {
    const parsed = parseInt(value, 10);
    setNumberingInputs((prev) => ({
      ...prev,
      [key]: isNaN(parsed) ? '' : Math.max(1, parsed)
    }));
  };

  const handleSaveNumbering = async () => {
    try {
      setSavingNumbering(true);
      const res = await api.post('/accounts/shop/numbering/', {
        year: numberingYear,
        sequences: numberingInputs
      });
      if (res.data?.sequences) {
        setNumberingData(res.data.sequences);
        const updatedInputs = {};
        res.data.sequences.forEach((seq) => {
          updatedInputs[seq.key] = seq.next_number;
        });
        setNumberingInputs(updatedInputs);
      }
      toast.success(res.data?.message || 'Document numbering updated successfully!');
    } catch (err) {
      console.error('Failed to save numbering sequences', err);
      toast.error(err.response?.data?.detail || 'Failed to update numbering sequences.');
    } finally {
      setSavingNumbering(false);
    }
  };

  useEffect(() => {
    fetchSettings();
    fetchNumbering();
    setSuggestions(getSuggestions());
  }, []);

  const fetchSettings = async () => {
    try {
      const res = await api.get('/accounts/shop/current/');
      const data = { ...res.data };

      const legacyMap = {
        'System Default': 'default',
        'Dark Mode': 'dark',
        'Light Mode': 'light',
        'halloween': 'default',
      };
      if (data.theme && legacyMap[data.theme]) {
        data.theme = legacyMap[data.theme];
      }
      if (!THEMES.some((t) => t.key === data.theme)) {
        data.theme = 'default';
      }

      setFormData(prev => ({ ...prev, ...data }));

      setTheme(data.theme);

      if (res.data.hallmark_value) {
        localStorage.setItem('jewellosoft_hallmark_value', res.data.hallmark_value);
      }
    } catch (err) {
      console.error('Failed to load settings', err);
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e) => {
    const { id, value } = e.target;

    const fieldMap = {
      'settings-language': 'language',
      'settings-dateformat': 'date_format',
      'settings-gst': 'default_gst_rate',
      'settings-igst': 'default_igst_rate',
      'settings-decimal': 'decimal_precision',
      'settings-hallmark-value': 'hallmark_value',
      'settings-shop-name': 'name',
      'settings-owner': 'owner_name',
      'settings-phone': 'phone',
      'settings-email': 'email',
      'settings-gst-number': 'gst_number',
      'settings-address': 'address',
      'settings-pan-number': 'pan_number',
      'settings-pdf-template': 'pdf_template',
      'settings-cn-validity': 'credit_note_validity_days'
    };
    
    const key = fieldMap[id] || id;
    setFormData(prev => ({ ...prev, [key]: value }));

    if (key === 'hallmark_value') {
      try { localStorage.setItem('jewellosoft_hallmark_value', value); } catch {}
    }
  };

  const handleThemeSelect = (themeKey) => {
    setFormData(prev => ({ ...prev, theme: themeKey }));
    setTheme(themeKey); // live apply
  };

  const handleWatermarkUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const fd = new FormData();
      fd.append('watermark_logo', file);
      const res = await api.post('/accounts/shop/watermark/', fd);
      setFormData(prev => ({ ...prev, watermark_logo: res.data.watermark_logo }));
      setMessage({ text: 'Watermark uploaded successfully!', type: 'success' });
      if (syncShop) await syncShop();
    } catch (err) {
      const detail = err.response?.data?.detail || 'Failed to upload watermark.';
      setMessage({ text: detail, type: 'error' });
    }
  };

  const handleWatermarkDelete = async () => {
    try {
        await api.delete('/accounts/shop/watermark/');
        setFormData(prev => ({ ...prev, watermark_logo: null }));
        setMessage({ text: 'Watermark deleted successfully!', type: 'success' });
        if (syncShop) await syncShop();
    } catch (err) {
        setMessage({ text: 'Failed to delete watermark.', type: 'error' });
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setMessage({ text: '', type: '' });
    
    try {
      
      const { watermark_logo: _wl, ...restFormData } = formData;
      const sanitizedData = {
        ...restFormData,
        default_gst_rate: parseFloat(formData.default_gst_rate) || 0,
        default_igst_rate: parseFloat(formData.default_igst_rate) || 0,
        decimal_precision: parseInt(formData.decimal_precision) || 2,
        hallmark_value: parseFloat(formData.hallmark_value) || 0,
        name: (formData.name || '').trim() || 'My Jewellery Shop',
        owner_name: (formData.owner_name || '').trim(),
        phone: (formData.phone || '').trim(),
        address: (formData.address || '').trim(),
        gst_number: (formData.gst_number || '').trim(),
        email: (formData.email || '').trim(),
        pan_number: (formData.pan_number || '').trim(),
        pdf_template: formData.pdf_template || 'classic',
        credit_note_validity_days: parseInt(formData.credit_note_validity_days) || 0,
      };

      delete sanitizedData.id;
      delete sanitizedData.supabase_email;
      delete sanitizedData.supabase_user_id;

      await api.patch('/accounts/shop/current/', sanitizedData);
      
      if (syncShop) await syncShop();
      
      setMessage({ text: 'Settings saved successfully!', type: 'success' });
      setTimeout(() => setMessage({ text: '', type: '' }), 3000);
    } catch (err) {
      console.error('Save failed', err);
      const detail = err.response?.data?.detail || 'Failed to save settings. Please check all fields.';
      setMessage({ text: detail, type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div style={{ padding: '2rem', textAlign: 'center' }}>Loading Settings...</div>;

  return (
    <div className="animate-fade-in">
      <div className="page-header">
        <div className="page-header__top">
          <h1 className="page-header__title">Settings</h1>
          <div className="page-header__actions">
            <button className="btn btn--primary" onClick={handleSave} disabled={saving}>
              <i className="fa-solid fa-save"></i> {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </div>
        <p className="page-header__subtitle">Configure your application preferences and business settings.</p>
        
        {message.text && (
          <div style={{ 
            marginTop: 12, 
            padding: '10px 14px', 
            borderRadius: 6, 
            backgroundColor: message.type === 'success' ? 'var(--color-accent-muted, #f0fdf4)' : 'var(--color-danger-muted, #fef2f2)',
            color: message.type === 'success' ? 'var(--color-accent, #166534)' : 'var(--color-danger, #991b1b)',
            border: `1px solid ${message.type === 'success' ? 'var(--color-accent, #bbf7d0)' : 'var(--color-danger, #fecaca)'}`,
            fontSize: 'var(--text-sm)',
            fontWeight: 500,
          }}>
            <i className={`fa-solid ${message.type === 'success' ? 'fa-circle-check' : 'fa-circle-exclamation'}`} style={{ marginRight: 8 }} />
            {message.text}
          </div>
        )}
      </div>

      <div className="tabs">
        {tabs.map((t) => (
          <button
            key={t}
            className={`tabs__tab${tab === t ? ' tabs__tab--active' : ''}`}
            onClick={() => {
              setTab(t);
              if (t === 'Numbering') fetchNumbering();
            }}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === 'General' && (
        <div className="animate-fade-in-up">
          {/* ── Theme Picker ──────────────────────────────── */}
          <div className="billing-form" style={{ marginBottom: 'var(--space-5)' }}>
            <div className="billing-form__header">
              <span className="billing-form__header-title">
                <i className="fa-solid fa-palette" style={{ marginRight: 8, opacity: 0.6 }}></i>Theme
              </span>
              <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', fontWeight: 400 }}>
                Changes apply instantly — click Save to persist
              </span>
            </div>
            <div className="billing-form__body">
              <div style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 'var(--space-4)',
              }}>
                {THEMES.map((t) => (
                  <ThemeCard
                    key={t.key}
                    themeDef={t}
                    isActive={formData.theme === t.key}
                    onClick={() => handleThemeSelect(t.key)}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* ── Appearance ────────────────────────────────── */}
          <div className="billing-form" style={{ marginBottom: 'var(--space-5)' }}>
            <div className="billing-form__header">
              <span className="billing-form__header-title"><i className="fa-solid fa-globe" style={{ marginRight: 8, opacity: 0.6 }}></i>Regional</span>
            </div>
            <div className="billing-form__body">
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Language</label>
                  <select className="form-input form-select" id="settings-language" value={formData.language} onChange={handleChange}>
                    <option value="English">English</option>
                    <option value="Hindi">Hindi</option>
                    <option value="Gujarati">Gujarati</option>
                    <option value="Marathi">Marathi</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Date Format</label>
                  <select className="form-input form-select" id="settings-dateformat" value={formData.date_format} onChange={handleChange}>
                    <option value="DD/MM/YYYY">DD/MM/YYYY</option>
                    <option value="MM/DD/YYYY">MM/DD/YYYY</option>
                    <option value="YYYY-MM-DD">YYYY-MM-DD</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* ── Preferences ───────────────────────────────── */}
          <div className="billing-form">
            <div className="billing-form__header">
              <span className="billing-form__header-title"><i className="fa-solid fa-sliders" style={{ marginRight: 8, opacity: 0.6 }}></i>Preferences</span>
            </div>
            <div className="billing-form__body">
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Default GST Rate (%)</label>
                  <input className="form-input" type="number" step="0.01" id="settings-gst" value={formData.default_gst_rate} onChange={handleChange} />
                </div>
                <div className="form-group">
                  <label className="form-label">Default IGST Rate (%)</label>
                  <input className="form-input" type="number" step="0.01" id="settings-igst" value={formData.default_igst_rate} onChange={handleChange} />
                  <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 4, display: 'block' }}>
                    Applicable only for Interstate Billing / Orders
                </span>
                </div>
                <div className="form-group">
                  <label className="form-label">Decimal Precision</label>
                  <select className="form-input form-select" id="settings-decimal" value={formData.decimal_precision} onChange={handleChange}>
                    <option value={2}>2 decimal places</option>
                    <option value={3}>3 decimal places</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Hallmark Value (₹ per item)</label>
                  <input className="form-input" type="number" step="0.01" id="settings-hallmark-value" value={formData.hallmark_value} onChange={handleChange} />
                  <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 4, display: 'block' }}>
                    Used in billing: Hallmark Count × ₹{formData.hallmark_value || 0}
                  </span>
                </div>
                <div className="form-group">
                  <label className="form-label">Credit Note Validity (Days)</label>
                  <input className="form-input" type="number" step="1" id="settings-cn-validity" value={formData.credit_note_validity_days || 0} onChange={handleChange} />
                  <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 4, display: 'block' }}>
                    Validity period for credit notes. Set 0 for no expiry.
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Business Settings */}
      {tab === 'Business' && (
        <div className="animate-fade-in-up">
          <div className="billing-form" style={{ marginBottom: 'var(--space-5)' }}>
            <div className="billing-form__header">
              <span className="billing-form__header-title"><i className="fa-solid fa-building" style={{ marginRight: 8, opacity: 0.6 }}></i>Business Information</span>
            </div>
            <div className="billing-form__body">
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Shop Name *</label>
                  <input className="form-input" type="text" id="settings-shop-name" value={formData.name} onChange={handleChange} />
                </div>
                <div className="form-group">
                  <label className="form-label">Owner Name</label>
                  <input className="form-input" type="text" id="settings-owner" value={formData.owner_name} onChange={handleChange} />
                </div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">GST Number</label>
                  <input className="form-input" type="text" id="settings-gst-number" value={formData.gst_number} onChange={handleChange} />
                </div>
                <div className="form-group">
                  <label className="form-label">Phone</label>
                  <input className="form-input" type="tel" id="settings-phone" value={formData.phone} onChange={handleChange} />
                </div>
                <div className="form-group">
                  <label className="form-label">PAN Number</label>
                  <input className="form-input" type="text" id="settings-pan-number" value={formData.pan_number} onChange={handleChange} style={{ textTransform: 'uppercase' }} />
                </div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Email</label>
                  <input className="form-input" type="email" id="settings-email" value={formData.email} onChange={handleChange} />
                </div>
                <div className="form-group">
                  <label className="form-label">Address</label>
                  <input className="form-input" type="text" id="settings-address" value={formData.address} onChange={handleChange} />
                </div>
              </div>
            </div>
          </div>

          <div className="billing-form" style={{ marginBottom: 'var(--space-5)' }}>
            <div className="billing-form__header">
              <span className="billing-form__header-title"><i className="fa-solid fa-file-pdf" style={{ marginRight: 8, opacity: 0.6 }}></i>PDF & Branding</span>
            </div>
            <div className="billing-form__body">
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Billing PDF Template</label>
                  <select className="form-input form-select" id="settings-pdf-template" value={formData.pdf_template} onChange={handleChange}>
                    <option value="classic">Classic (Original)</option>
                    <option value="standard">Standard (Minimal Professional)</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Watermark Logo</label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
                    {formData.watermark_logo ? (
                      <>
                        <img src={formData.watermark_logo} alt="Watermark" style={{ height: 40, width: 40, objectFit: 'contain', background: 'var(--bg-deep)', borderRadius: 'var(--radius-sm)' }} />
                        <button className="btn btn--danger btn--sm" onClick={handleWatermarkDelete}>Delete Watermark</button>
                      </>
                    ) : (
                      <>
                        <input type="file" id="watermark-upload" accept="image/*" style={{ display: 'none' }} onChange={handleWatermarkUpload} />
                        <label htmlFor="watermark-upload" className="btn btn--outline btn--sm" style={{ cursor: 'pointer' }}>
                            <i className="fa-solid fa-upload" style={{ marginRight: 6 }}></i> Upload Logo
                        </label>
                      </>
                    )}
                  </div>
                  <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 4, display: 'block' }}>
                    Transparent PNG recommended. This will appear as a background watermark on printed bills.
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Order Management */}
          <div className="billing-form" style={{ marginBottom: 'var(--space-5)' }}>
            <div className="billing-form__header">
              <span className="billing-form__header-title"><i className="fa-solid fa-cart-flatbed" style={{ marginRight: 8, opacity: 0.6 }}></i>Order Management</span>
            </div>
            <div className="billing-form__body">
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 'var(--space-4)', padding: 'var(--space-3) 0' }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 600, fontSize: 'var(--text-sm)', color: 'var(--text-primary)', marginBottom: 4 }}>
                    Block Delivery Without Full Payment
                  </div>
                  <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                    When enabled, orders cannot be marked as <strong>Delivered</strong> or <strong>Completed</strong> unless the customer's balance due is ₹0.00.
                  </div>
                </div>
                <button
                  id="settings-delivery-block-toggle"
                  type="button"
                  onClick={() => setFormData(prev => ({ ...prev, require_full_payment_for_delivery: !prev.require_full_payment_for_delivery }))}
                  style={{
                    flexShrink: 0,
                    width: 48,
                    height: 26,
                    borderRadius: 13,
                    border: 'none',
                    cursor: 'pointer',
                    background: formData.require_full_payment_for_delivery ? 'var(--color-primary)' : 'var(--border-primary)',
                    position: 'relative',
                    transition: 'background 0.2s ease',
                    padding: 0,
                  }}
                  aria-label="Toggle delivery block"
                  aria-checked={formData.require_full_payment_for_delivery}
                  role="switch"
                >
                  <span style={{
                    position: 'absolute',
                    top: 3,
                    left: formData.require_full_payment_for_delivery ? 25 : 3,
                    width: 20,
                    height: 20,
                    borderRadius: '50%',
                    background: 'white',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.2)',
                    transition: 'left 0.2s ease',
                    display: 'block',
                  }} />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Numbering Tab  */}
      {tab === 'Numbering' && (
        <div className="animate-fade-in-up">
          <div className="billing-form" style={{ marginBottom: 'var(--space-5)' }}>
            <div className="billing-form__header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
              <div>
                <span className="billing-form__header-title">
                  <i className="fa-solid fa-list-ol" style={{ marginRight: 8, opacity: 0.6 }}></i>
                  Custom Document Starting Numbers
                </span>
              </div>
              <button
                className="btn btn--primary"
                onClick={handleSaveNumbering}
                disabled={savingNumbering || loadingNumbering || numberingData.length === 0}
                style={{ whiteSpace: 'nowrap', flexShrink: 0 }}
              >
                <i className={`fa-solid ${savingNumbering ? 'fa-spinner fa-spin' : 'fa-floppy-disk'}`}></i>
                {savingNumbering ? ' Saving...' : ' Save Starting Numbers'}
              </button>
            </div>

            <div className="billing-form__body">
              {loadingNumbering ? (
                <div style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-muted)' }}>
                  <i className="fa-solid fa-spinner fa-spin" style={{ fontSize: '1.4rem', display: 'block', marginBottom: 12, opacity: 0.5 }}></i>
                  Loading numbering configuration...
                </div>
              ) : numberingData.length === 0 ? (
                <div style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-muted)' }}>
                  <i className="fa-solid fa-list-ol" style={{ fontSize: '2rem', display: 'block', marginBottom: 12, opacity: 0.3 }}></i>
                  <div style={{ fontWeight: 600, marginBottom: 8 }}>Could not load numbering configuration</div>
                  <div style={{ fontSize: 'var(--text-sm)', marginBottom: 16 }}>Check your connection or try reloading.</div>
                  <button className="btn btn--outline btn--sm" onClick={fetchNumbering}>
                    <i className="fa-solid fa-rotate-right"></i> Reload
                  </button>
                </div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(310px, 1fr))', gap: 'var(--space-4)' }}>
                  {numberingData.map((seq) => {
                    const currentVal = numberingInputs[seq.key] !== undefined ? numberingInputs[seq.key] : seq.next_number;
                    const numVal = parseInt(currentVal, 10) || 1;
                    const paddedNum = numVal < 1000 ? String(numVal).padStart(3, '0') : String(numVal);
                    const previewStr = `${seq.prefix}${paddedNum}`;
                    const nextPreviewStr = `${seq.prefix}${numVal < 999 ? String(numVal + 1).padStart(3, '0') : String(numVal + 1)}`;
                    const icons = {
                      invoice: 'fa-file-invoice-dollar',
                      estimate: 'fa-file-lines',
                      order_invoice: 'fa-box',
                      order_estimate: 'fa-boxes-stacked',
                      purchase_voucher: 'fa-coins',
                      credit_note: 'fa-receipt',
                      advance_receipt: 'fa-hand-holding-dollar',
                      refund_receipt: 'fa-arrow-rotate-left',
                    };
                    const iconClass = icons[seq.key] || 'fa-hashtag';

                    return (
                      <div
                        key={seq.key}
                        style={{
                          border: '1px solid var(--border-primary)',
                          borderRadius: 'var(--radius-md)',
                          background: 'var(--bg-card)',
                          padding: '16px',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '12px',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <div style={{
                            width: 36,
                            height: 36,
                            borderRadius: 'var(--radius-sm)',
                            background: 'var(--color-primary-muted)',
                            color: 'var(--color-primary)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: '0.95rem',
                            flexShrink: 0
                          }}>
                            <i className={`fa-solid ${iconClass}`} />
                          </div>
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontWeight: 600, fontSize: 'var(--text-base)', color: 'var(--text-primary)' }}>
                              {seq.label}
                            </div>
                            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontFamily: 'monospace' }}>
                              {seq.prefix}<span style={{ opacity: 0.5 }}>NNN</span>
                            </div>
                          </div>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.72rem', color: 'var(--text-secondary)', background: 'var(--bg-elevated)', padding: '5px 10px', borderRadius: 4 }}>
                          <span>Last issued: <strong>{seq.last_number || '—'}</strong></span>
                          <span style={{ color: seq.last_number > 0 ? 'var(--color-primary)' : 'var(--text-muted)' }}>
                            {seq.last_number > 0 ? `${seq.prefix}${seq.last_number < 1000 ? String(seq.last_number).padStart(3, '0') : seq.last_number}` : 'Not started yet'}
                          </span>
                        </div>

                        <div className="form-group" style={{ marginBottom: 0 }}>
                          <label className="form-label" style={{ fontSize: 'var(--text-xs)', fontWeight: 600 }}>
                            My next document should start from number:
                          </label>
                          <input
                            className="form-input"
                            type="number"
                            min="1"
                            step="1"
                            value={currentVal}
                            onChange={(e) => handleNumberingChange(seq.key, e.target.value)}
                            placeholder="e.g. 256"
                            style={{ fontSize: '1rem', fontWeight: 600 }}
                          />
                        </div>

                        <div style={{
                          borderTop: '1px solid var(--border-primary)',
                          paddingTop: 10,
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 4
                        }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>1st document after save:</span>
                            <span style={{
                              fontFamily: 'monospace',
                              fontWeight: 700,
                              fontSize: '0.88rem',
                              color: 'var(--color-primary)',
                              background: 'var(--color-primary-muted)',
                              padding: '3px 10px',
                              borderRadius: 4,
                              letterSpacing: '0.5px',
                            }}>
                              {previewStr}
                            </span>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>2nd document:</span>
                            <span style={{
                              fontFamily: 'monospace',
                              fontWeight: 600,
                              fontSize: '0.8rem',
                              color: 'var(--text-secondary)',
                              padding: '3px 10px',
                            }}>
                              {nextPreviewStr}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {numberingData.length > 0 && (
                <div style={{ marginTop: 'var(--space-5)', padding: '12px 16px', borderRadius: 'var(--radius-md)', background: 'var(--bg-elevated)', border: '1px solid var(--border-primary)', display: 'flex', alignItems: 'center', gap: 10 }}>
                  <i className="fa-solid fa-circle-info" style={{ color: 'var(--color-primary)', opacity: 0.7, flexShrink: 0 }}></i>
                  <span style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                    Numbers you set here are the <strong>starting points</strong> for each series. After saving, every new document automatically increments from there. You can update these at any time — only future documents are affected, existing ones stay unchanged.
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Security */}
      {tab === 'Security' && (
        <div className="animate-fade-in-up">
          <div className="billing-form" style={{ marginBottom: 'var(--space-5)' }}>
            <div className="billing-form__header">
              <span className="billing-form__header-title"><i className="fa-solid fa-lock" style={{ marginRight: 8, opacity: 0.6 }}></i>Change Password</span>
            </div>
            <div className="billing-form__body">
              <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', marginBottom: 12 }}>
                Please use the Supabase hosted authentication portal to change your password securely.
              </p>
              <button className="btn btn--outline" disabled>Change Password via Portal</button>
            </div>
          </div>

          <div className="billing-form">
            <div className="billing-form__header">
              <span className="billing-form__header-title"><i className="fa-solid fa-database" style={{ marginRight: 8, opacity: 0.6 }}></i>Data & Backup</span>
            </div>
            <div className="billing-form__body">
              <div className="flex gap-3" style={{ flexWrap: 'wrap', gap: 10 }}>
                <button
                  className="btn btn--ghost"
                  onClick={() => {
                    setAuthModalConfig({
                      title: 'Authorize Data Export',
                      message: 'Enter your admin password to authorize the database export.',
                      onConfirm: async () => {
                        if (window.electronAPI) {
                          const res = await window.electronAPI.backupDB();
                          if (res.success) toast.success(`Backup saved successfully to: ${res.path}`);
                          else if (res.reason !== 'canceled') toast.error(`Backup failed: ${res.error}`);
                        } else {
                          toast.warning('Offline backups are only supported in the Desktop app.');
                        }
                      },
                    });
                  }}
                >
                  <i className="fa-solid fa-download"></i> Export All Data
                </button>

                <button
                  className="btn btn--outline"
                  onClick={() => {
                    setAuthModalConfig({
                      title: 'Reset Bill & Order Numbering',
                      message: 'Are you sure you want to reset all bill and order numbering sequences to start from 001? Subsequent bills/orders will restart from 1. Enter your admin password to confirm.',
                      danger: true,
                      onConfirm: async () => {
                        try {
                          const res = await api.post('/accounts/shop/reset-numbering/');
                          toast.success(res.data.message || res.data.detail || 'Numbering sequences reset successfully!');
                        } catch (err) {
                          toast.error(err.response?.data?.detail || 'Failed to reset numbering sequences.');
                        }
                      },
                    });
                  }}
                >
                  <i className="fa-solid fa-rotate-left"></i> Reset Bill Numbering
                </button>

                <button
                  className="btn btn--danger"
                  style={{ marginLeft: 'auto' }}
                  onClick={() => setShowResetModal(true)}
                >
                  <i className="fa-solid fa-trash-can"></i> Reset Data
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ═══ Suggestions Tab ═══ */}
      {tab === 'Suggestions' && (
        <div className="animate-fade-in-up">
          <div className="billing-form" style={{ marginBottom: 'var(--space-5)' }}>
            <div className="billing-form__header">
              <span className="billing-form__header-title">
                <i className="fa-solid fa-lightbulb" style={{ marginRight: 8, opacity: 0.6 }}></i>
                Product Name Suggestions
              </span>
              <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', fontWeight: 400 }}>
                {suggestions.length} names in database
              </span>
            </div>
            <div className="billing-form__body">
              <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', marginBottom: 'var(--space-4)', lineHeight: 1.6 }}>
                Manage the autocomplete suggestions shown when typing product names in Billing, Orders, and Inventory.
                Names you type will also be auto-recorded into this list.
              </p>

              {/* Add new suggestion */}
              <div style={{ display: 'flex', gap: 'var(--space-2)', marginBottom: 'var(--space-4)' }}>
                <input
                  className="form-input"
                  type="text"
                  placeholder="Enter a new product name..."
                  value={newSuggestionName}
                  onChange={(e) => setNewSuggestionName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && newSuggestionName.trim()) {
                      setSuggestions(addSuggestion(newSuggestionName));
                      setNewSuggestionName('');
                      toast.success(`Added "${newSuggestionName.trim()}"`);
                    }
                  }}
                  style={{ flex: 1 }}
                  id="settings-add-suggestion"
                />
                <button
                  className="btn btn--primary"
                  disabled={!newSuggestionName.trim()}
                  onClick={() => {
                    setSuggestions(addSuggestion(newSuggestionName));
                    toast.success(`Added "${newSuggestionName.trim()}"`);
                    setNewSuggestionName('');
                  }}
                >
                  <i className="fa-solid fa-plus" /> Add
                </button>
              </div>

              {/* Search + Reset */}
              <div style={{ display: 'flex', gap: 'var(--space-2)', marginBottom: 'var(--space-3)' }}>
                <div style={{ position: 'relative', flex: 1 }}>
                  <i className="fa-solid fa-magnifying-glass" style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', fontSize: 'var(--text-xs)', pointerEvents: 'none' }} />
                  <input
                    className="form-input"
                    type="text"
                    placeholder="Search suggestions..."
                    value={suggestionSearch}
                    onChange={(e) => setSuggestionSearch(e.target.value)}
                    style={{ paddingLeft: 34, height: 36, fontSize: 'var(--text-sm)' }}
                    id="settings-search-suggestions"
                  />
                </div>
                <button
                  className="btn btn--ghost btn--sm"
                  onClick={() => {
                    if (confirm('Reset all suggestions to the default list? This will remove any custom names you added.')) {
                      setSuggestions(resetToDefaults());
                      toast.info('Suggestions reset to defaults.');
                    }
                  }}
                  style={{ height: 36, whiteSpace: 'nowrap' }}
                >
                  <i className="fa-solid fa-rotate-right" /> Reset to Defaults
                </button>
              </div>

              {/* Suggestion List */}
              <div style={{
                maxHeight: 400,
                overflowY: 'auto',
                border: '1px solid var(--border-primary)',
                borderRadius: 'var(--radius-md)',
              }}>
                {(() => {
                  const q = suggestionSearch.toLowerCase();
                  const filtered = q ? suggestions.filter(s => s.toLowerCase().includes(q)) : suggestions;

                  if (filtered.length === 0) {
                    return (
                      <div style={{ textAlign: 'center', padding: 'var(--space-6)', color: 'var(--text-muted)' }}>
                        <i className="fa-solid fa-search" style={{ fontSize: '1.2rem', opacity: 0.3, display: 'block', marginBottom: 8 }} />
                        {q ? 'No matching suggestions found.' : 'No suggestions yet. Add some above!'}
                      </div>
                    );
                  }

                  return filtered.map((name, idx) => {
                    const globalIdx = suggestions.indexOf(name);
                    const isEditing = editingIdx === globalIdx;

                    return (
                      <div
                        key={name}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 'var(--space-2)',
                          padding: '8px 12px',
                          borderBottom: '1px solid var(--border-secondary)',
                          fontSize: 'var(--text-sm)',
                          transition: 'background 0.15s ease',
                          background: isEditing ? 'var(--color-primary-muted)' : 'transparent',
                        }}
                      >
                        {isEditing ? (
                          <>
                            <input
                              className="form-input"
                              type="text"
                              value={editingValue}
                              onChange={(e) => setEditingValue(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' && editingValue.trim()) {
                                  setSuggestions(updateSuggestion(name, editingValue));
                                  setEditingIdx(-1);
                                  setEditingValue('');
                                  toast.success('Updated successfully.');
                                } else if (e.key === 'Escape') {
                                  setEditingIdx(-1);
                                  setEditingValue('');
                                }
                              }}
                              style={{ flex: 1, height: 30, fontSize: 'var(--text-sm)' }}
                              autoFocus
                            />
                            <button
                              className="btn btn--primary btn--sm btn--icon"
                              onClick={() => {
                                if (editingValue.trim()) {
                                  setSuggestions(updateSuggestion(name, editingValue));
                                  setEditingIdx(-1);
                                  setEditingValue('');
                                  toast.success('Updated successfully.');
                                }
                              }}
                              title="Save"
                            >
                              <i className="fa-solid fa-check" />
                            </button>
                            <button
                              className="btn btn--ghost btn--sm btn--icon"
                              onClick={() => { setEditingIdx(-1); setEditingValue(''); }}
                              title="Cancel"
                            >
                              <i className="fa-solid fa-xmark" />
                            </button>
                          </>
                        ) : (
                          <>
                            <span style={{ flex: 1, color: 'var(--text-primary)' }}>{name}</span>
                            <button
                              className="btn btn--ghost btn--sm btn--icon"
                              onClick={() => { setEditingIdx(globalIdx); setEditingValue(name); }}
                              title="Edit"
                              style={{ opacity: 0.5 }}
                            >
                              <i className="fa-solid fa-pen-to-square" />
                            </button>
                            <button
                              className="btn btn--ghost btn--sm btn--icon"
                              onClick={() => {
                                setSuggestions(deleteSuggestion(name));
                                toast.info(`Removed "${name}"`);
                              }}
                              title="Delete"
                              style={{ opacity: 0.5, color: 'var(--color-danger)' }}
                            >
                              <i className="fa-solid fa-trash-can" />
                            </button>
                          </>
                        )}
                      </div>
                    );
                  });
                })()}
              </div>

              <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 'var(--space-2)' }}>
                <i className="fa-solid fa-circle-info" style={{ marginRight: 4, opacity: 0.5 }} />
                Tip: Product names you type during billing or order creation are automatically added to this list.
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'Printers' && <PrintersPanel />}

      {tab === 'Karigar' && <KarigarPanel />}

      {/* ═══ Reset Data Modal ═══ */}
      {showResetModal && (
        <ResetDataModal
          onClose={() => setShowResetModal(false)}
          onReset={() => {
            fetchSettings();
            setSuggestions(getSuggestions());
          }}
        />
      )}

      {/* ═══ Admin Auth Modal ═══ */}
      {authModalConfig && (
        <AdminAuthModal
          title={authModalConfig.title}
          message={authModalConfig.message}
          danger={authModalConfig.danger}
          onConfirm={authModalConfig.onConfirm}
          onClose={() => setAuthModalConfig(null)}
        />
      )}
    </div>
  );
}
