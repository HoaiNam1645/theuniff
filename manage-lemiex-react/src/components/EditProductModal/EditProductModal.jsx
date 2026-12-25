import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next'; // Added import
import { DollarSign, X } from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import LoadingSpinner from '../LoadingSpinner/LoadingSpinner';
import FileUploadInput from '../FileUploadInput/FileUploadInput';
import productService from '../../services/productService';
import authService from '../../services/authService';
import ProductFeesModal from '../ProductFeesModal/ProductFeesModal';
import './EditProductModal.css';

const EditProductModal = ({ isOpen, onClose, product, onSuccess }) => {
  const { t } = useTranslation(); // Added hook
  const toast = useToast();
  const [loading, setLoading] = useState(false);
  const [feesOpen, setFeesOpen] = useState(false);
  const currentUser = authService.getUser();
  const isAdmin = (currentUser?.role?.name || currentUser?.role) === 'Admin';
  const [filterOptions, setFilterOptions] = useState({ brands: [], styles: [] });

  const [formData, setFormData] = useState({
    name: '',
    style: '',
    status: true,
    decoration_methods: ['embroidery'],
    mockup: '',
    brand: '',
    warehouse_name: '',
  });

  useEffect(() => {
    if (product) {
      setFormData({
        name: product.name || '',
        style: product.style || '',
        status: product.status ?? true,
        // Products saved before capability labels existed only carry category_type.
        decoration_methods: product.decoration_methods?.length
          ? product.decoration_methods
          : [product.category_type || 'embroidery'],
        mockup: product.mockup || '',
        brand: product.brand || '',
        warehouse_name: product.warehouse_name || '',
      });
    }
  }, [product]);

  const toggleMethod = (method) => {
    setFormData((prev) => {
      const has = prev.decoration_methods.includes(method);
      // A product with no capability at all would disappear from every catalog.
      if (has && prev.decoration_methods.length === 1) return prev;
      return {
        ...prev,
        decoration_methods: has
          ? prev.decoration_methods.filter((m) => m !== method)
          : [...prev.decoration_methods, method],
      };
    });
  };

  useEffect(() => {
    if (isOpen) {
      loadFilterOptions();
    }
  }, [isOpen]);

  const loadFilterOptions = async () => {
    try {
      const response = await productService.getFilterOptions();
      if (response.code === 200) {
        setFilterOptions(response.data);
      }
    } catch (error) {
      console.error('Failed to load filter options:', error);
    }
  };

  const handleChange = (field, value) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!formData.name.trim()) {
      toast.error(t('editProduct.productNameRequired', 'Product name is required'));
      return;
    }

    try {
      setLoading(true);
      const response = await productService.updateProduct(product.id, formData);

      if (response.code === 200) {
        toast.success(t('editProduct.successUpdate', 'Product updated successfully'));
        onSuccess && onSuccess(response.data);
        onClose();
      }
    } catch (error) {
      console.error('Failed to update product:', error);

      if (error.response?.data?.errors) {
        const errors = error.response.data.errors;
        const firstError = Object.values(errors)[0];
        toast.error(Array.isArray(firstError) ? firstError[0] : firstError);
      } else {
        const errorMessage = error.response?.data?.message || t('editProduct.failedUpdate', 'Failed to update product');
        toast.error(errorMessage);
      }
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return createPortal(
    <div className="edit-product-modal-overlay" onClick={onClose}>
      <div className="edit-product-modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">{t('editProduct.title', 'Edit Product')}</h2>
          <button className="modal-close" onClick={onClose} aria-label="Đóng"><X size={20} /></button>
        </div>

        <form onSubmit={handleSubmit} className="modal-body">
          <div className="form-grid">
            <div className="form-group">
              <label className="form-label required">{t('editProduct.productName', 'Product Name')}</label>
              <input
                type="text"
                className="form-input"
                value={formData.name}
                onChange={(e) => handleChange('name', e.target.value)}
                placeholder={t('editProduct.productNamePlaceholder', 'e.g., Unisex Heavy Cotton Tee')}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label">{t('editProduct.style', 'Style')}</label>
              <input
                type="text"
                className="form-input"
                value={formData.style}
                onChange={(e) => handleChange('style', e.target.value)}
                placeholder={t('editProduct.stylePlaceholder', 'e.g., G5000')}
                list="styles-list"
              />
              <datalist id="styles-list">
                {filterOptions.styles.map((style, index) => (
                  <option key={index} value={style} />
                ))}
              </datalist>
            </div>

            <div className="form-group">
              <label className="form-label">{t('editProduct.brand', 'Brand')}</label>
              <input
                type="text"
                className="form-input"
                value={formData.brand}
                onChange={(e) => handleChange('brand', e.target.value)}
                placeholder={t('editProduct.brandPlaceholder', 'e.g., Gildan')}
                list="brands-list"
              />
              <datalist id="brands-list">
                {filterOptions.brands.map((brand, index) => (
                  <option key={index} value={brand} />
                ))}
              </datalist>
            </div>

            <div className="form-group">
              <label className="form-label">{t('editProduct.warehouse', 'Warehouse')}</label>
              <input
                type="text"
                className="form-input"
                value={formData.warehouse_name}
                onChange={(e) => handleChange('warehouse_name', e.target.value)}
                placeholder={t('editProduct.warehousePlaceholder', 'e.g., Main Warehouse')}
              />
            </div>

            <div className="form-group">
              <label className="form-label">
                {t('editProduct.decorationMethods', 'Hình thức sản xuất')}
              </label>
              <div className="method-checkboxes">
                {[
                  { value: 'embroidery', label: t('editProduct.embroidery', 'Thêu được') },
                  { value: 'print', label: t('editProduct.print', 'In được') },
                ].map(({ value, label }) => (
                  <label key={value} className="method-checkbox">
                    <input
                      type="checkbox"
                      checked={formData.decoration_methods.includes(value)}
                      onChange={() => toggleMethod(value)}
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
              <small className="form-hint">
                {t(
                  'editProduct.decorationMethodsHint',
                  'Chọn cả hai nếu sản phẩm làm được cả in lẫn thêu — tồn kho vẫn dùng chung một con số.'
                )}
              </small>
            </div>

            <div className="form-group form-group-full">
              <label className="form-label">{t('editProduct.mockupUrl', 'Mockup URL')}</label>
              <FileUploadInput
                value={formData.mockup}
                onChange={(url) => handleChange('mockup', url)}
                type="mockup"
                placeholder={t('editProduct.mockupUrlPlaceholder', 'https://example.com/mockup.jpg')}
              />
            </div>

            <div className="form-group">
              <label className="form-label">{t('editProduct.status', 'Status')}</label>
              <select
                className="form-select"
                value={formData.status}
                onChange={(e) => handleChange('status', e.target.value === 'true')}
              >
                <option value="true">{t('editProduct.active', 'Active')}</option>
                <option value="false">{t('editProduct.inactive', 'Inactive')}</option>
              </select>
            </div>

            {isAdmin && (
              <div className="form-group form-group-full">
                <label className="form-label">{t('editProduct.productFees', 'Phí theo sản phẩm')}</label>
                <button
                  type="button"
                  className="product-fees-trigger"
                  onClick={() => setFeesOpen(true)}
                >
                  <DollarSign size={18} />
                  <span>{t('editProduct.manageFees', 'Cấu hình phí mũi, màu, thêu, refund và no design theo tier')}</span>
                </button>
              </div>
            )}
          </div>

          <div className="modal-footer">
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
              className="btn btn-primary"
              disabled={loading}
            >
              {loading ? (
                <>
                  <LoadingSpinner size="small" />
                  {t('editProduct.updating', 'Updating...')}
                </>
              ) : (
                t('editProduct.updateProduct', 'Update Product')
              )}
            </button>
          </div>
        </form>

        <ProductFeesModal
          isOpen={feesOpen}
          onClose={() => setFeesOpen(false)}
          product={product}
        />
      </div>
    </div>,
    document.body
  );
};

export default EditProductModal;
