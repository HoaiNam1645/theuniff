import { useState, useCallback, memo } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Tag, Palette, Check, ArrowLeft, X } from 'lucide-react';
import './OrderTypeModal.css';
import { useEmbFlow } from '../../utils/features';

// Memoized card component to prevent re-renders
const OrderTypeCard = memo(({ type, isSelected, onSelect, t }) => {
  const TypeIcon = type.icon;

  return (
    <div
      className={`order-type-card ${isSelected ? 'selected' : ''} ${!type.available ? 'disabled' : ''}`}
      onClick={() => type.available && onSelect(type.id)}
    >
      {!type.available && <div className="coming-soon-badge">{t('common.comingSoon', 'Coming Soon')}</div>}

      <div className="order-type-icon">{TypeIcon && <TypeIcon size={24} />}</div>
      <h3>{type.title}</h3>
      <p className="order-type-description">{type.description}</p>

      <ul className="order-type-features">
        {type.features.map((feature, index) => (
          <li key={index}>
            <span className="feature-check"><Check size={16} /></span>
            {feature}
          </li>
        ))}
      </ul>

      {isSelected && (
        <div className="selected-indicator">
          <span className="check-icon"><Check size={18} /></span>
        </div>
      )}
    </div>
  );
});

OrderTypeCard.displayName = 'OrderTypeCard';

const OrderTypeModal = ({ isOpen, onClose, onSelectType, onBack }) => {
  const { t } = useTranslation();
  const embFlow = useEmbFlow();
  const [selectedType, setSelectedType] = useState(null);

  const EMBROIDERY_ORDER_TYPES = [
    {
      id: 'label_ship',
      title: t('createOrder.labelShip', 'Label Ship'),
      description: t('createOrder.labelShipDesc', 'Orders with design files and TikTok shipping labels. Lower shipping costs.'),
      icon: Tag,
      features: [
        t('createOrder.hasDesignFiles', 'Has design files'),
        t('createOrder.tiktokLabelRequired', 'TikTok label required'),
        t('createOrder.lowShipping', 'Low shipping (0.50-0.75 ₫)'),
        (embFlow ? t('createOrder.embStitchRead', 'Đọc số mũi từ EMB, tính tiền ngay') : t('createOrder.pesConversion', 'PES conversion'))
      ],
      available: true,
    },
    {
      id: 'seller_ship',
      title: t('createOrder.sellerShip', 'Seller Ship'),
      description: t('createOrder.sellerShipDesc', 'Orders with design files and shipping address. Higher shipping costs but no label needed.'),
      icon: Palette,
      features: [
        t('createOrder.hasDesignFiles', 'Has design files'),
        t('createOrder.shippingAddressRequired', 'Shipping address required'),
        t('createOrder.higherShipping', 'Higher shipping (4.50-8.00 ₫)'),
        (embFlow ? t('createOrder.embStitchRead', 'Đọc số mũi từ EMB, tính tiền ngay') : t('createOrder.pesConversion', 'PES conversion'))
      ],
      available: true,
    },
  ];

  // Bo hai lua chon Tumbler: chung chi la cach CU de noi "don nay la in"
  // (order_type Tumbler => kenh print). Nay moi item tu mang hinh thuc rieng,
  // nen hoi o day vua thua vua chan mot don co ca in lan theu.
  // Modal chi con hoi dung mot thu THUOC VE DON: ai lo van chuyen.
  const ORDER_TYPES = EMBROIDERY_ORDER_TYPES;

  const handleSelect = useCallback((typeId) => {
    setSelectedType(typeId);
  }, []);

  const handleContinue = useCallback(() => {
    if (selectedType) {
      onSelectType(selectedType);
      setSelectedType(null);
      onClose();
    }
  }, [selectedType, onSelectType, onClose]);

  const handleOverlayClick = useCallback((e) => {
    if (e.target === e.currentTarget) {
      setSelectedType(null);
      onClose();
    }
  }, [onClose]);

  const handleBack = useCallback(() => {
    setSelectedType(null);
    if (onBack) {
      onBack();
    }
  }, [onBack]);

  const handleClose = useCallback(() => {
    setSelectedType(null);
    onClose();
  }, [onClose]);

  if (!isOpen) return null;

  return createPortal(
    <div className="order-type-modal-overlay" onClick={handleOverlayClick}>
      <div className="order-type-modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="order-type-modal-header">
          <div className="order-type-header-content">
            {onBack && (
              <button className="order-type-back-btn" onClick={handleBack}>
                <ArrowLeft size={16} /> {t('common.back', 'Back')}
              </button>
            )}
            <h2>{t('createOrder.selectOrderType', 'Select Order Type')}</h2>
          </div>
          <button className="order-type-modal-close" onClick={handleClose} aria-label="Đóng"><X size={18} /></button>
        </div>

        <div className="order-type-modal-body">
          <div className="order-types-grid">
            {ORDER_TYPES.map((type) => (
              <OrderTypeCard
                key={type.id}
                type={type}
                isSelected={selectedType === type.id}
                onSelect={handleSelect}
                t={t}
              />
            ))}
          </div>
        </div>

        <div className="order-type-modal-footer">
          <button className="order-type-btn order-type-btn-secondary" onClick={handleClose}>
            {t('common.cancel')}
          </button>
          <button
            className={`order-type-btn order-type-btn-primary ${!selectedType ? 'disabled' : ''}`}
            onClick={handleContinue}
            disabled={!selectedType}
          >
            {t('common.continue', 'Continue')}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default memo(OrderTypeModal);
