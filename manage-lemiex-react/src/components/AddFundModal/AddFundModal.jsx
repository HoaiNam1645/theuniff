import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { RefreshCw, X } from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import transactionService from '../../services/transactionService';
import './AddFundModal.css';

const AddFundModal = ({ isOpen, onClose, onSuccess }) => {
  const { t } = useTranslation();
  const toast = useToast();
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({});

  const [formData, setFormData] = useState({
    type: 'Deposit',
    amount: '',
    note: '',
    transaction_id: '',
  });

  useEffect(() => {
    if (isOpen) {
      // Generate transaction ID when modal opens
      generateTransactionId();
    }
  }, [isOpen]);

  const generateTransactionId = () => {
    const timestamp = Date.now();
    const random = Math.random().toString(36).substring(2, 8).toUpperCase();
    const txnId = `TXN${timestamp}${random}`;
    setFormData(prev => ({ ...prev, transaction_id: txnId }));
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    // Clear error for this field
    if (errors[name]) {
      setErrors(prev => ({ ...prev, [name]: '' }));
    }
  };

  const validateForm = () => {
    const newErrors = {};

    if (!formData.type) {
      newErrors.type = t('addFundModal.validation.selectType', 'Please select a transaction type');
    }

    if (!formData.amount || parseFloat(formData.amount) <= 0) {
      newErrors.amount = t('addFundModal.validation.amountGreater', 'Amount must be greater than 0');
    }

    if (!formData.transaction_id) {
      newErrors.transaction_id = t('addFundModal.validation.transactionIdRequired', 'Transaction ID is required');
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!validateForm()) {
      return;
    }

    try {
      setLoading(true);
      const response = await transactionService.addFund({
        type: formData.type,
        amount: parseFloat(formData.amount),
        note: formData.note,
        transaction_id: formData.transaction_id
      });

      if (response.success) {
        toast.success(t('addFundModal.messages.pendingApproval', 'Your fund request has been submitted and is pending admin approval.'));
        onSuccess();
        handleClose();
      }
    } catch (error) {
      console.error('Failed to create transaction:', error);

      // Handle validation errors from backend
      if (error.response?.data?.errors) {
        setErrors(error.response.data.errors);
        const firstError = Object.values(error.response.data.errors)[0];
        toast.error(Array.isArray(firstError) ? firstError[0] : firstError);
      } else {
        const errorMessage = error.response?.data?.message || t('addFundModal.messages.failed', 'Failed to create transaction. Please try again.');
        toast.error(errorMessage);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setFormData({
      type: 'Deposit',
      amount: '',
      note: '',
      transaction_id: '',
    });
    setErrors({});
    onClose();
  };

  if (!isOpen) return null;

  return createPortal(
    <div className="add-fund-modal-overlay" onClick={handleClose}>
      <div className="add-fund-modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="add-fund-modal-header">
          <div>
            <h2>{t('addFundModal.title', 'Add Transaction')}</h2>
            <p className="add-fund-subtitle">{t('addFundModal.subtitle', 'Create a new wallet transaction')}</p>
          </div>
          <button className="add-fund-modal-close" onClick={handleClose} aria-label="Close"><X size={18} /></button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="add-fund-modal-body">
            {/* Transaction Type */}
            <div className="form-group">
              <label htmlFor="type" className="form-label">
                {t('addFundModal.transactionType', 'Transaction Type')} <span className="required">*</span>
              </label>
              <select
                id="type"
                name="type"
                value={formData.type}
                onChange={handleChange}
                className={`form-select ${errors.type ? 'error' : ''}`}
                disabled={loading}
              >
                <option value="Deposit">{t('addFundModal.deposit', 'Deposit (+)')}</option>
                <option value="Withdraw">{t('addFundModal.withdraw', 'Withdraw (-)')}</option>
              </select>
              {errors.type && <span className="error-message">{errors.type}</span>}
            </div>

            {/* Amount */}
            <div className="form-group">
              <label htmlFor="amount" className="form-label">
                {t('addFundModal.amount', 'Amount ($)')} <span className="required">*</span>
              </label>
              <input
                type="number"
                id="amount"
                name="amount"
                value={formData.amount}
                onChange={handleChange}
                placeholder="0.00"
                step="0.01"
                min="0.01"
                className={`form-input ${errors.amount ? 'error' : ''}`}
                disabled={loading}
              />
              {errors.amount && <span className="error-message">{errors.amount}</span>}
            </div>

            {/* Transaction ID */}
            <div className="form-group">
              <label htmlFor="transaction_id" className="form-label">
                {t('addFundModal.transactionId', 'Transaction ID')} <span className="required">*</span>
              </label>
              <div style={{ display: 'flex', gap: '8px' }}>
                <input
                  type="text"
                  id="transaction_id"
                  name="transaction_id"
                  value={formData.transaction_id}
                  onChange={handleChange}
                  placeholder="TXN123456"
                  className={`form-input ${errors.transaction_id ? 'error' : ''}`}
                  disabled={loading}
                  style={{ flex: 1 }}
                />
                <button
                  type="button"
                  onClick={generateTransactionId}
                  disabled={loading}
                  style={{
                    padding: '12px 16px',
                    background: '#f3f4f6',
                    border: '2px solid #e2e8f0',
                    borderRadius: '8px',
                    cursor: 'pointer',
                    transition: 'all 0.2s'
                  }}
                  title={t('addFundModal.generateId', 'Generate new Transaction ID')}
                >
                  <RefreshCw size={20} />
                </button>
              </div>
              {errors.transaction_id && <span className="error-message">{errors.transaction_id}</span>}
            </div>

            {/* Note */}
            <div className="form-group">
              <label htmlFor="note" className="form-label">
                {t('addFundModal.note', 'Note')}
              </label>
              <textarea
                id="note"
                name="note"
                value={formData.note}
                onChange={handleChange}
                placeholder={t('addFundModal.notePlaceholder', 'Enter note (optional)')}
                className="form-textarea"
                disabled={loading}
                maxLength={500}
              />
              <p className="form-hint">{t('addFundModal.noteHint', 'Optional note about this transaction')}</p>
            </div>
          </div>

          <div className="add-fund-modal-footer">
            <button
              type="button"
              className="btn-cancel"
              onClick={handleClose}
              disabled={loading}
            >
              {t('common.cancel', 'Cancel')}
            </button>
            <button
              type="submit"
              className="btn-submit"
              disabled={loading}
            >
              {loading ? (
                <>
                  <span className="spinner-small"></span>
                  {t('addFundModal.processing', 'Processing...')}
                </>
              ) : (
                t('addFundModal.submit', 'Submit Transaction')
              )}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};

export default AddFundModal;
