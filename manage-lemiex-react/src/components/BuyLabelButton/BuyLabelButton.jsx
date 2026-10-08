import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Package, X } from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import orderService from '../../services/orderService';
import './BuyLabelButton.css';

const BuyLabelButton = ({ selectedOrders, onSuccess, onClearSelection }) => {
  const { t } = useTranslation();
  const toast = useToast();
  const [loading, setLoading] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const handleBuyLabel = async () => {
    if (selectedOrders.length === 0) {
      toast.error(t('buyLabel.selectAtLeast', 'Please select at least one order'));
      return;
    }

    setShowConfirm(true);
  };

  const confirmBuyLabel = async () => {
    setLoading(true);
    setShowConfirm(false);

    try {
      let response;

      if (selectedOrders.length === 1) {
        // Single order
        response = await orderService.buyLabelSingle(selectedOrders[0]);
      } else {
        // Batch orders
        response = await orderService.buyLabelBatch(selectedOrders);
      }

      if (response.status) {
        if (selectedOrders.length === 1) {
          toast.success(`Label created successfully! Tracking: ${response.data?.tracking_number || 'N/A'}`);
        } else {
          toast.success(`${response.data?.dispatched || selectedOrders.length} label jobs dispatched successfully!`);
        }

        if (onSuccess) onSuccess();
        if (onClearSelection) onClearSelection();
      } else {
        toast.error(response.message || t('buyLabel.failed', 'Failed to buy label'));
      }
    } catch (error) {
      console.error('Buy label error:', error);
      const errorMessage = error.response?.data?.message || error.message || t('buyLabel.failed', 'Failed to buy label');
      toast.error(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  if (selectedOrders.length === 0) {
    return null;
  }

  return (
    <>
      {createPortal(
        <div className="buy-label-button-container">
          <button
            className="buy-label-button"
            onClick={handleBuyLabel}
            disabled={loading}
          >
            {loading ? (
              <>
                <span className="spinner-small"></span>
                {t('buyLabel.processing', 'Processing...')}
              </>
            ) : (
              <>
                <Package size={16} />
                {t('orders.buyLabel.buyLabels', 'Buy Label')} ({selectedOrders.length})
              </>
            )}
          </button>
        </div>,
        document.body
      )}

      {showConfirm && createPortal(
        <div className="blb-modal-overlay" onClick={() => setShowConfirm(false)}>
          <div className="blb-modal-container" onClick={(e) => e.stopPropagation()}>
            <div className="blb-modal-header">
              <h3 className="blb-modal-title">{t('buyLabel.confirmTitle', 'Confirm Buy Label')}</h3>
              <button className="blb-modal-close" onClick={() => setShowConfirm(false)}>
                <X size={18} />
              </button>
            </div>
            <div className="blb-modal-body">
              <div className="blb-modal-icon"><Package size={24} /></div>
              <p className="blb-modal-text">
                {t('buyLabel.confirmMessage', 'Are you sure you want to buy shipping labels for')} <strong>{selectedOrders.length}</strong> {t('buyLabel.orders', 'order(s)')}?
              </p>
              {selectedOrders.length === 1 ? (
                <p className="blb-modal-note">{t('buyLabel.singleNote', 'The label will be created immediately.')}</p>
              ) : (
                <p className="blb-modal-note">
                  {t('buyLabel.batchNote', "Labels will be created in the background. You'll be notified when complete.")}
                </p>
              )}
            </div>
            <div className="blb-modal-footer">
              <button
                className="blb-btn-cancel"
                onClick={() => setShowConfirm(false)}
                disabled={loading}
              >
                {t('common.cancel')}
              </button>
              <button
                className="blb-btn-confirm"
                onClick={confirmBuyLabel}
                disabled={loading}
              >
                {loading ? t('buyLabel.processing', 'Processing...') : t('buyLabel.confirmPurchase', 'Confirm Purchase')}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
};

export default BuyLabelButton;
