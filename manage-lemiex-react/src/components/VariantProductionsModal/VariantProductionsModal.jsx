import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { FileText, Package, X } from 'lucide-react';
import './VariantProductionsModal.css';

const VariantProductionsModal = ({ isOpen, onClose, variantId, productions }) => {
  const { t } = useTranslation();

  if (!isOpen) return null;

  const getStatusColor = (status) => {
    const colors = {
      'pending': '#f59e0b',
      'pickup': '#3b82f6',
      'mapped': '#8b5cf6',
      'completed': '#10b981',
      'cancelled': '#ef4444',
    };
    return colors[status] || '#6b7280';
  };

  const getStatusLabel = (status) => {
    return t(`variantProductions.status.${status}`, status);
  };

  return createPortal(
    <div className="vpm-overlay" onClick={onClose}>
      <div className="vpm-modal" onClick={(e) => e.stopPropagation()}>
        <div className="vpm-header">
          <div>
            <h2 className="vpm-title">{t('variantProductions.title', 'Productions for Variant')}</h2>
            <p className="vpm-subtitle">{t('variantProductions.variantId', 'Variant ID')}: <strong>{variantId}</strong></p>
          </div>
          <button className="vpm-close" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>

        <div className="vpm-body">
          {productions.length === 0 ? (
            <div className="vpm-empty">
              <div className="vpm-empty-icon"><Package size={24} /></div>
              <p>{t('variantProductions.noProductions', 'No productions found for this variant')}</p>
            </div>
          ) : (
            <div className="vpm-list">
              {productions.map((production, index) => (
                <div key={index} className="vpm-card">
                  <div className="vpm-card-header">
                    <div className="vpm-card-id">
                      <FileText size={18} />
                      <span>{t('variantProductions.productionId', 'Production #')}{production.production_id}</span>
                    </div>
                    <span
                      className="vpm-status"
                      style={{
                        backgroundColor: `${getStatusColor(production.status)}20`,
                        color: getStatusColor(production.status),
                        border: `1px solid ${getStatusColor(production.status)}`
                      }}
                    >
                      {getStatusLabel(production.status)}
                    </span>
                  </div>

                  <div className="vpm-details">
                    <div className="vpm-detail-row">
                      <span className="vpm-label">{t('variantProductions.orderId', 'Order ID')}:</span>
                      <span className="vpm-value">#{production.order_id}</span>
                    </div>
                    <div className="vpm-detail-row">
                      <span className="vpm-label">{t('variantProductions.orderRef', 'Order Ref')}:</span>
                      <span className="vpm-value">{production.order_ref}</span>
                    </div>
                    <div className="vpm-detail-row">
                      <span className="vpm-label">{t('variantProductions.quantity', 'Quantity')}:</span>
                      <span className="vpm-value vpm-qty">{production.quantity} {t('variantProductions.units', 'units')}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="vpm-footer">
          <button className="vpm-btn" onClick={onClose}>
            {t('variantProductions.close', 'Close')}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default VariantProductionsModal;
