import { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Check, X } from 'lucide-react';
import authService from '../../services/authService';
import './TierPricingModal.css';

const PRICE_TYPES = {
  production: [
    { key: 'base_cost', label: 'Base Cost' },
    { key: 'front', label: 'Front' },
    { key: 'back', label: 'Back' },
    { key: 'sleeve_left', label: 'Sleeve Left' },
    { key: 'sleeve_right', label: 'Sleeve Right' },
  ],
  shipping: [
    { key: 'seller_shipping', label: 'Seller Shipping' },
    { key: 'tiktok_shipping', label: 'TikTok Shipping' },
    { key: 'priority_shipping', label: 'Priority Shipping' },
    { key: 'additional_standard', label: 'Additional Standard' },
    { key: 'additional_priority', label: 'Additional Priority' },
  ]
};

const TIER_STYLES = [
  { color: '#64748b', bg: '#f1f5f9', border: '#cbd5e1' },
  { color: '#b45309', bg: '#fef3c7', border: '#fcd34d' },
  { color: '#4338ca', bg: '#e0e7ff', border: '#a5b4fc' },
  { color: '#059669', bg: '#ecfdf5', border: '#6ee7b7' },
  { color: '#0f766e', bg: '#ccfbf1', border: '#5eead4' },
  { color: '#9a3412', bg: '#ffedd5', border: '#fdba74' },
  { color: '#7c2d12', bg: '#fee2e2', border: '#fca5a5' },
  { color: '#1d4ed8', bg: '#dbeafe', border: '#93c5fd' },
];

const buildTierConfig = (tiers = []) => {
  return tiers.reduce((config, tier, index) => {
    config[tier.id] = {
      name: tier.name,
      ...(TIER_STYLES[index % TIER_STYLES.length]),
    };
    return config;
  }, {});
};

const METHOD_LABELS = {
  embroidery: 'Thêu',
  print: 'In',
};

const TierPricingModal = ({ isOpen, onClose, variant, onSave, readOnly = false, tiers = [], methods = ['embroidery'] }) => {
  const { t } = useTranslation();
  const [prices, setPrices] = useState({});
  const [saving, setSaving] = useState(false);
  const [hasChanges, setHasChanges] = useState(false);
  // Channels this product can be decorated in. Prices are per channel: the same
  // garment can cost one amount embroidered and another printed.
  const activeMethods = useMemo(
    () => (methods?.length ? methods : ['embroidery']),
    [methods]
  );
  const [activeMethod, setActiveMethod] = useState(activeMethods[0]);

  useEffect(() => {
    if (!activeMethods.includes(activeMethod)) {
      setActiveMethod(activeMethods[0]);
    }
  }, [activeMethods, activeMethod]);
  // A seller (or SellerPartner) may only see their own pricing tier; admin/staff see all tiers.
  const visibleTiers = useMemo(() => {
    const user = authService.getUser();
    const roleName = user?.role?.name || user?.role;
    const isSellerType = roleName === 'Seller' || roleName === 'SellerPartner';
    const tierId = user?.pricing_tier_id ?? user?.profile?.private_seller;
    if (isSellerType && tierId !== null && tierId !== undefined) {
      // Metadata tiers come as { id: <tier_id>, name }, so `id` IS the business tier_id.
      return tiers.filter((t) => Number(t.id) === Number(tierId));
    }
    return tiers;
  }, [tiers]);
  const tierConfig = useMemo(() => buildTierConfig(visibleTiers), [visibleTiers]);
  const tierEntries = useMemo(() => Object.entries(tierConfig), [tierConfig]);
  // `--tpm-count` de CSS tinh ra be rong toi thieu GIONG NHAU cho hang tieu de
  // va hang du lieu. Truoc day moi hang dung `min-width: max-content` nen tu
  // tinh rieng: chu tieu de ("100/DAY QUANMINH") rong hon o nhap, hang tieu de
  // phinh ra va lech han khoi cac hang duoi.
  const tableGridStyle = useMemo(() => ({
    gridTemplateColumns: `var(--tpm-label, 132px) repeat(${Math.max(tierEntries.length, 1)}, minmax(var(--tpm-col, 112px), 1fr))`,
    '--tpm-count': Math.max(tierEntries.length, 1),
  }), [tierEntries.length]);

  useEffect(() => {
    if (variant && isOpen) {
      // tier_pricing is nested by channel: { embroidery: { Gold: { base_cost: 9.5 } }, print: {...} }
      const initialPrices = {};

      activeMethods.forEach((method) => {
        initialPrices[method] = {};
        tierEntries.forEach(([tierId, config]) => {
          const tierPricing = variant.tier_pricing?.[method]?.[config.name] || {};

          initialPrices[method][tierId] = {};
          [...PRICE_TYPES.production, ...PRICE_TYPES.shipping].forEach(({ key }) => {
            initialPrices[method][tierId][key] = tierPricing[key] ?? '';
          });
        });
      });

      setPrices(initialPrices);
      setHasChanges(false);
    }
  }, [variant, isOpen, tierEntries, activeMethods]);

  // Lock body scroll when modal is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  const handlePriceChange = (tierId, priceType, value) => {
    setPrices(prev => ({
      ...prev,
      [activeMethod]: {
        ...prev[activeMethod],
        [tierId]: {
          ...prev[activeMethod]?.[tierId],
          [priceType]: value
        }
      }
    }));
    setHasChanges(true);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      // Send every channel shown, not just the one on screen — the backend replaces
      // the channels it receives, so omitting a tab would leave its prices stale.
      const priceData = [];
      Object.entries(prices).forEach(([method, tierMap]) => {
        Object.entries(tierMap).forEach(([tierId, tierPrices]) => {
          Object.entries(tierPrices).forEach(([type, price]) => {
            if (price !== '' && price !== null) {
              priceData.push({
                tier_id: parseInt(tierId),
                type,
                method,
                price: parseFloat(price)
              });
            }
          });
        });
      });

      await onSave(variant.variant_id, priceData);
      setHasChanges(false);
    } catch (error) {
      console.error('Failed to save prices:', error);
    } finally {
      setSaving(false);
    }
  };

  const handleClose = () => {
    if (hasChanges) {
      if (window.confirm(t('tierPricing.unsavedConfirm', 'You have unsaved changes. Are you sure you want to close?'))) {
        onClose();
      }
    } else {
      onClose();
    }
  };

  if (!isOpen || !variant) return null;

  const modalContent = (
    <div className="tier-pricing-modal-overlay" onClick={handleClose}>
      <div className="tier-pricing-modal" onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="tier-pricing-header">
          <div className="tier-pricing-title">
            <div>
              <h2>{t('tierPricing.title', 'Tier Pricing')} {readOnly && <span style={{ fontSize: '14px', color: '#6b7280', fontWeight: 'normal' }}>({t('tierPricing.viewOnly', 'View Only')})</span>}</h2>
              <p className="tier-pricing-subtitle">{variant.variant_id}</p>
            </div>
          </div>
          <button className="tier-pricing-close" onClick={handleClose} aria-label="Close"><X size={20} /></button>
        </div>

        {/* Content */}
        <div className="tier-pricing-content">
          {/* Channel tabs — only meaningful when the product supports more than one */}
          {activeMethods.length > 1 && (
            <div className="tier-pricing-methods">
              {activeMethods.map((method) => (
                <button
                  key={method}
                  type="button"
                  className={`tier-pricing-method-tab ${activeMethod === method ? 'active' : ''}`}
                  onClick={() => setActiveMethod(method)}
                >
                  {t(`tierPricing.method.${method}`, METHOD_LABELS[method] || method)}
                </button>
              ))}
              <span className="tier-pricing-method-hint">
                {t(
                  'tierPricing.methodHint',
                  'Giá thêu và giá in tách riêng. Điền cả hai tab rồi bấm Lưu một lần — không cần lưu từng tab.'
                )}
              </span>
            </div>
          )}

          {/* Production Costs */}
          <div className="tier-pricing-section">
            <h3 className="tier-pricing-section-title">{t('tierPricing.productionCosts', 'Production Costs')}</h3>
            <div className="tier-pricing-table">
              <div className="tier-pricing-table-header" style={tableGridStyle}>
                <div className="tier-pricing-cell tier-pricing-label-cell">{t('tierPricing.type', 'Type')}</div>
                {tierEntries.map(([tierId, config]) => (
                  <div
                    key={tierId}
                    className="tier-pricing-cell tier-pricing-tier-header"
                    style={{ backgroundColor: config.bg, color: config.color, borderColor: config.border }}
                  >
                    {config.name}
                  </div>
                ))}
              </div>

              {PRICE_TYPES.production.map(({ key, label }) => (
                <div key={key} className="tier-pricing-table-row" style={tableGridStyle}>
                  <div className="tier-pricing-cell tier-pricing-label-cell">
                    {label}
                  </div>
                  {tierEntries.map(([tierId, config]) => (
                    <div key={tierId} className="tier-pricing-cell">
                      <div className="tier-pricing-input-wrapper">
                        <span className="tier-pricing-currency">$</span>
                        <input
                          type="number"
                          className="tier-pricing-input"
                          value={prices[activeMethod]?.[tierId]?.[key] ?? ''}
                          onChange={(e) => handlePriceChange(tierId, key, e.target.value)}
                          placeholder="0.00"
                          step="0.01"
                          min="0"
                          style={{ borderColor: config.border }}
                          disabled={readOnly}
                          readOnly={readOnly}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>

          {/* Shipping Costs */}
          <div className="tier-pricing-section">
            <h3 className="tier-pricing-section-title">{t('tierPricing.shippingCosts', 'Shipping Costs')}</h3>
            <div className="tier-pricing-table">
              <div className="tier-pricing-table-header" style={tableGridStyle}>
                <div className="tier-pricing-cell tier-pricing-label-cell">{t('tierPricing.type', 'Type')}</div>
                {tierEntries.map(([tierId, config]) => (
                  <div
                    key={tierId}
                    className="tier-pricing-cell tier-pricing-tier-header"
                    style={{ backgroundColor: config.bg, color: config.color, borderColor: config.border }}
                  >
                    {config.name}
                  </div>
                ))}
              </div>

              {PRICE_TYPES.shipping.map(({ key, label }) => (
                <div key={key} className="tier-pricing-table-row" style={tableGridStyle}>
                  <div className="tier-pricing-cell tier-pricing-label-cell">
                    {label}
                  </div>
                  {tierEntries.map(([tierId, config]) => (
                    <div key={tierId} className="tier-pricing-cell">
                      <div className="tier-pricing-input-wrapper">
                        <span className="tier-pricing-currency">$</span>
                        <input
                          type="number"
                          className="tier-pricing-input"
                          value={prices[activeMethod]?.[tierId]?.[key] ?? ''}
                          onChange={(e) => handlePriceChange(tierId, key, e.target.value)}
                          placeholder="0.00"
                          step="0.01"
                          min="0"
                          style={{ borderColor: config.border }}
                          disabled={readOnly}
                          readOnly={readOnly}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="tier-pricing-footer">
          {!readOnly && (
            <>
              <div className="tier-pricing-footer-info">
                {hasChanges && (
                  <span className="tier-pricing-unsaved">
                    <span className="tier-pricing-unsaved-dot"></span>
                    {t('tierPricing.unsavedChanges', 'Unsaved changes')}
                  </span>
                )}
              </div>
              <div className="tier-pricing-footer-actions">
                <button
                  className="tier-pricing-btn tier-pricing-btn-cancel"
                  onClick={handleClose}
                  disabled={saving}
                >
                  {t('common.cancel', 'Cancel')}
                </button>
                <button
                  className="tier-pricing-btn tier-pricing-btn-save"
                  onClick={handleSave}
                  disabled={saving || !hasChanges}
                >
                  {saving ? (
                    <>
                      <span className="tier-pricing-spinner"></span>
                      {t('tierPricing.saving', 'Saving...')}
                    </>
                  ) : (
                    <>
                      <Check size={16} />
                      {t('tierPricing.saveChanges', 'Save Changes')}
                    </>
                  )}
                </button>
              </div>
            </>
          )}
          {readOnly && (
            <div className="tier-pricing-footer-actions" style={{ justifyContent: 'flex-end', width: '100%' }}>
              <button
                className="tier-pricing-btn tier-pricing-btn-cancel"
                onClick={handleClose}
              >
                {t('common.close', 'Close')}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  // Use portal to render modal at document.body level
  return createPortal(modalContent, document.body);
};

export default TierPricingModal;
