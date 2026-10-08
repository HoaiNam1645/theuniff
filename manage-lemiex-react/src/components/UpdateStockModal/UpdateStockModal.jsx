import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { useToast } from '../../contexts/ToastContext';
import { X, ImageIcon, AlertTriangle, Plus, Minus } from 'lucide-react';
import './UpdateStockModal.css';

const UpdateStockModal = ({ isOpen, onClose, product, onSuccess }) => {
  const { t } = useTranslation();
  const toast = useToast();
  const [type, setType] = useState('add_stock');
  const [selectedColor, setSelectedColor] = useState('');
  const [selectedSize, setSelectedSize] = useState('');
  const [stock, setStock] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Reset form when modal opens
  useEffect(() => {
    if (isOpen && product) {
      setType('add_stock');
      setSelectedColor(product.colors?.[0] || '');
      setSelectedSize(product.sizes?.[0] || '');
      setStock('');
      setError('');
    }
  }, [isOpen, product]);

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!selectedColor || !selectedSize || !stock || stock <= 0) {
      setError(t('updateStock.fillAllFields', 'Please fill all fields with valid values'));
      return;
    }

    setLoading(true);
    setError('');

    try {
      await onSuccess({
        type,
        name: product.id,
        color: selectedColor,
        size: selectedSize,
        stock: parseInt(stock)
      });

      const actionText = type === 'add_stock' ? t('updateStock.addedTo', 'added to') : t('updateStock.subtractedFrom', 'subtracted from');
      toast.success(`${t('updateStock.successfully', 'Successfully')} ${actionText} ${t('productVariants.stock', 'stock')}: ${selectedColor} - ${selectedSize} (${stock} ${t('updateStock.units', 'units')})`);

      // Reset only the stock input, keep modal open
      setStock('');
      setError('');
    } catch (err) {
      const errorMsg = err.response?.data?.message || t('updateStock.failedToUpdate', 'Failed to update stock');
      setError(errorMsg);
      toast.error(errorMsg);
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen || !product) return null;

  return createPortal(
    <div className="modal-overlay update-stock-modal-overlay" onClick={onClose}>
      <div className="modal-content update-stock-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">{t('updateStock.title', 'Update Stock')}</h2>
          <button className="modal-close" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>

        <div className="modal-body">
          {/* Product Info */}
          <div className="product-info-section">
            <div className="product-mockup-small">
              {product.mockup ? (
                <img src={product.mockup} alt={product.name} />
              ) : (
                <div className="mockup-placeholder-small">
                  <ImageIcon size={24} />
                </div>
              )}
            </div>
            <div className="product-info-text">
              <h3>{product.name}</h3>
              <p>{product.brand} • {product.style}</p>
            </div>
          </div>

          {error && (
            <div className="alert alert-error">
              <span className="alert-icon"><AlertTriangle size={16} /></span>
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit}>
            {/* Action Type */}
            <div className="form-group">
              <label className="form-label">{t('updateStock.action', 'Action')}</label>
              <div className="radio-group">
                <label className={`radio-option ${type === 'add_stock' ? 'active' : ''}`}>
                  <input
                    type="radio"
                    value="add_stock"
                    checked={type === 'add_stock'}
                    onChange={(e) => setType(e.target.value)}
                  />
                  <span className="radio-icon add"><Plus size={16} /></span>
                  <span className="radio-label">{t('updateStock.addStock', 'Add Stock')}</span>
                </label>
                <label className={`radio-option ${type === 'sub_stock' ? 'active' : ''}`}>
                  <input
                    type="radio"
                    value="sub_stock"
                    checked={type === 'sub_stock'}
                    onChange={(e) => setType(e.target.value)}
                  />
                  <span className="radio-icon sub"><Minus size={16} /></span>
                  <span className="radio-label">{t('updateStock.subtractStock', 'Subtract Stock')}</span>
                </label>
              </div>
            </div>

            {/* Color Selection */}
            <div className="form-group">
              <label className="form-label">{t('updateStock.color', 'Color')} *</label>
              <select
                className="form-select"
                value={selectedColor}
                onChange={(e) => setSelectedColor(e.target.value)}
                required
              >
                <option value="">{t('updateStock.selectColor', 'Select color')}</option>
                {product.colors?.map((color, index) => (
                  <option key={index} value={color}>{color}</option>
                ))}
              </select>
            </div>

            {/* Size Selection */}
            <div className="form-group">
              <label className="form-label">{t('updateStock.size', 'Size')} *</label>
              <select
                className="form-select"
                value={selectedSize}
                onChange={(e) => setSelectedSize(e.target.value)}
                required
              >
                <option value="">{t('updateStock.selectSize', 'Select size')}</option>
                {product.sizes?.map((size, index) => (
                  <option key={index} value={size}>{size}</option>
                ))}
              </select>
            </div>

            {/* Stock Amount */}
            <div className="form-group">
              <label className="form-label">{t('updateStock.quantity', 'Quantity')} *</label>
              <input
                type="number"
                className="form-input"
                placeholder={t('updateStock.enterQuantity', 'Enter quantity')}
                value={stock}
                onChange={(e) => setStock(e.target.value)}
                min="1"
                required
              />
            </div>

            {/* Actions */}
            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={onClose}
                disabled={loading}
              >
                {t('common.cancel', 'Cancel')}
              </button>
              <button
                type="submit"
                className={`btn ${type === 'add_stock' ? 'btn-success' : 'btn-warning'}`}
                disabled={loading}
              >
                {loading ? t('updateStock.updating', 'Updating...') : type === 'add_stock' ? t('updateStock.addStock', 'Add Stock') : t('updateStock.subtractStock', 'Subtract Stock')}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default UpdateStockModal;
