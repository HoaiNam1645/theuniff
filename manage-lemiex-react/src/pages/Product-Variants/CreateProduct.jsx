import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useToast } from '../../contexts/ToastContext';
import { Plus, X } from 'lucide-react';
import LoadingSpinner from '../../components/LoadingSpinner/LoadingSpinner';
import FileUploadInput from '../../components/FileUploadInput/FileUploadInput';
import productService from '../../services/productService';
import './CreateProduct.css';

const CreateProduct = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();

  const [loading, setLoading] = useState(false);
  const [metadata, setMetadata] = useState({ tiers: [], price_types: [] });
  const [filterOptions, setFilterOptions] = useState({ brands: [], styles: [], colors: [], sizes: [] });

  // Product form data
  const [productData, setProductData] = useState({
    name: '',
    style: '',
    status: true,
    decoration_methods: ['embroidery'],
    mockup: '',
    brand: '',
    warehouse_name: '',
  });

  const toggleMethod = (method) => {
    setProductData((prev) => {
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

  // Variants
  const [variants, setVariants] = useState([]);

  useEffect(() => {
    loadMetadata();
    loadFilterOptions();
  }, []);

  const loadMetadata = async () => {
    try {
      const response = await productService.getMetadata();
      if (response.code === 200) {
        setMetadata(response.data);
      }
    } catch (error) {
      console.error('Failed to load metadata:', error);
    }
  };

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

  const handleProductChange = (field, value) => {
    setProductData(prev => ({ ...prev, [field]: value }));
  };

  const addVariant = () => {
    const newVariant = {
      id: Date.now(),
      variant_id: '',
      sku: '',
      style: productData.style || '',
      color: '',
      size: '',
      stock: 0,
      active: true,
      weight: null,
      length: null,
      width: null,
      height: null,
      supplier_price: null,
      url_mockup: '',
      prices: [],
    };
    setVariants(prev => [...prev, newVariant]);
  };

  const removeVariant = (id) => {
    setVariants(prev => prev.filter(v => v.id !== id));
  };

  const updateVariant = (id, field, value) => {
    setVariants(prev => prev.map(v =>
      v.id === id ? { ...v, [field]: value } : v
    ));
  };

  const addPrice = (variantId) => {
    setVariants(prev => prev.map(v => {
      if (v.id === variantId) {
        return {
          ...v,
          prices: [...v.prices, { id: Date.now(), tier_id: 0, type: 'base_cost', price: 0 }]
        };
      }
      return v;
    }));
  };

  const removePrice = (variantId, priceId) => {
    setVariants(prev => prev.map(v => {
      if (v.id === variantId) {
        return {
          ...v,
          prices: v.prices.filter(p => p.id !== priceId)
        };
      }
      return v;
    }));
  };

  const updatePrice = (variantId, priceId, field, value) => {
    setVariants(prev => prev.map(v => {
      if (v.id === variantId) {
        return {
          ...v,
          prices: v.prices.map(p =>
            p.id === priceId ? { ...p, [field]: value } : p
          )
        };
      }
      return v;
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    // Validation
    if (!productData.name.trim()) {
      toast.error(t('createProduct.productNameRequired', 'Product name is required'));
      return;
    }

    // Prepare data
    const submitData = {
      ...productData,
      variants: variants.map(v => {
        const { id, ...variantData } = v;
        return {
          ...variantData,
          prices: variantData.prices.map(p => {
            const { id: priceId, ...priceData } = p;
            return priceData;
          })
        };
      })
    };

    try {
      setLoading(true);
      const response = await productService.createProduct(submitData);

      if (response.code === 200) {
        toast.success(t('createProduct.createdSuccessfully', 'Product created successfully'));
        navigate('/products/variants');
      }
    } catch (error) {
      console.error('Failed to create product:', error);

      // Handle validation errors
      if (error.response?.data?.errors) {
        const errors = error.response.data.errors;
        const firstError = Object.values(errors)[0];
        toast.error(Array.isArray(firstError) ? firstError[0] : firstError);
      } else {
        const errorMessage = error.response?.data?.message || t('createProduct.failedToCreate', 'Failed to create product');
        toast.error(errorMessage);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="page-container creatroduct-page">
      <div className="page-header">
        <div>
          <h1 className="page-title">{t('createProduct.title', 'Create Product')}</h1>
        </div>
        <button
          className="btn btn-secondary"
          onClick={() => navigate('/products/variants')}
        >
          {t('common.cancel', 'Cancel')}
        </button>
      </div>

      <form onSubmit={handleSubmit} className="create-product-form">
        {/* Product Information */}
        <div className="form-section">
          <h2 className="form-section-title">{t('createProduct.productInfo', 'Product Information')}</h2>

          <div className="form-grid">
            <div className="form-group">
              <label className="form-label required">{t('createProduct.productName', 'Product Name')}</label>
              <input
                type="text"
                className="form-input"
                value={productData.name}
                onChange={(e) => handleProductChange('name', e.target.value)}
                placeholder={t('createProduct.productNamePlaceholder', 'e.g., Unisex Heavy Cotton Tee')}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label">{t('productVariants.style', 'Style')}</label>
              <input
                type="text"
                className="form-input"
                value={productData.style}
                onChange={(e) => handleProductChange('style', e.target.value)}
                placeholder={t('createProduct.stylePlaceholder', 'e.g., G5000')}
                list="styles-list"
              />
              <datalist id="styles-list">
                {filterOptions.styles.map((style, index) => (
                  <option key={index} value={style} />
                ))}
              </datalist>
            </div>

            <div className="form-group">
              <label className="form-label">{t('productVariants.brand', 'Brand')}</label>
              <input
                type="text"
                className="form-input"
                value={productData.brand}
                onChange={(e) => handleProductChange('brand', e.target.value)}
                placeholder={t('createProduct.brandPlaceholder', 'e.g., Gildan')}
                list="brands-list"
              />
              <datalist id="brands-list">
                {filterOptions.brands.map((brand, index) => (
                  <option key={index} value={brand} />
                ))}
              </datalist>
            </div>

            <div className="form-group">
              <label className="form-label">{t('productVariants.warehouse', 'Warehouse')}</label>
              <input
                type="text"
                className="form-input"
                value={productData.warehouse_name}
                onChange={(e) => handleProductChange('warehouse_name', e.target.value)}
                placeholder={t('createProduct.warehousePlaceholder', 'e.g., Main Warehouse')}
              />
            </div>

            <div className="form-group">
              <label className="form-label">
                {t('createProduct.decorationMethods', 'Hình thức sản xuất')}
              </label>
              <div className="method-checkboxes">
                {[
                  { value: 'embroidery', label: t('productVariants.tabs.embroidery', 'Thêu được') },
                  { value: 'print', label: t('productVariants.tabs.print', 'In được') },
                ].map(({ value, label }) => (
                  <label key={value} className="method-checkbox">
                    <input
                      type="checkbox"
                      checked={productData.decoration_methods.includes(value)}
                      onChange={() => toggleMethod(value)}
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
              <small className="form-hint">
                {t(
                  'createProduct.decorationMethodsHint',
                  'Chọn cả hai nếu sản phẩm làm được cả in lẫn thêu — tồn kho vẫn dùng chung một con số.'
                )}
              </small>
            </div>

            <div className="form-group">
              <label className="form-label">{t('createProduct.mockupUrl', 'Mockup URL')}</label>
              <FileUploadInput
                value={productData.mockup}
                onChange={(url) => handleProductChange('mockup', url)}
                type="mockup"
                placeholder="https://example.com/mockup.jpg"
              />
            </div>

            <div className="form-group">
              <label className="form-label">{t('productVariants.columns.status', 'Status')}</label>
              <select
                className="form-select"
                value={productData.status}
                onChange={(e) => handleProductChange('status', e.target.value === 'true')}
              >
                <option value="true">{t('productVariants.statusActive', 'Active')}</option>
                <option value="false">{t('productVariants.statusInactive', 'Inactive')}</option>
              </select>
            </div>
          </div>
        </div>

        {/* Variants Section */}
        <div className="form-section">
          <div className="form-section-header">
            <h2 className="form-section-title">{t('productVariants.columns.variants', 'Variants')}</h2>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={addVariant}
            >
              <Plus size={16} />
              {t('createProduct.addVariant', 'Add Variant')}
            </button>
          </div>

          {variants.length === 0 ? (
            <div className="empty-variants">
              <p>{t('createProduct.noVariantsYet', 'No variants added yet. Click "Add Variant" to create one.')}</p>
            </div>
          ) : (
            <div className="variants-list">
              {variants.map((variant, index) => (
                <div key={variant.id} className="variant-card">
                  <div className="variant-header">
                    <h3 className="variant-title">{t('createProduct.variant', 'Variant')} #{index + 1}</h3>
                    <button
                      type="button"
                      className="btn-icon btn-danger"
                      onClick={() => removeVariant(variant.id)}
                      title={t('createProduct.removeVariant', 'Remove variant')}
                    >
                      <X size={18} />
                    </button>
                  </div>

                  <div className="form-grid">
                    <div className="form-group">
                      <label className="form-label required">{t('productVariants.columns.variantId', 'Variant ID')}</label>
                      <input
                        type="text"
                        className="form-input"
                        value={variant.variant_id}
                        onChange={(e) => updateVariant(variant.id, 'variant_id', e.target.value)}
                        placeholder={t('createProduct.variantIdPlaceholder', 'e.g., G5000-BLK-S')}
                        required
                      />
                    </div>

                    <div className="form-group">
                      <label className="form-label">{t('createProduct.sku', 'SKU')}</label>
                      <input
                        type="text"
                        className="form-input"
                        value={variant.sku}
                        onChange={(e) => updateVariant(variant.id, 'sku', e.target.value)}
                        placeholder={t('createProduct.skuPlaceholder', 'e.g., SKU-G5000-BLK-S')}
                      />
                    </div>

                    <div className="form-group">
                      <label className="form-label">{t('productVariants.columns.color', 'Color')}</label>
                      <input
                        type="text"
                        className="form-input"
                        value={variant.color}
                        onChange={(e) => updateVariant(variant.id, 'color', e.target.value)}
                        placeholder={t('createProduct.colorPlaceholder', 'e.g., Black')}
                        list="colors-list"
                      />
                      <datalist id="colors-list">
                        {filterOptions.colors.map((color, idx) => (
                          <option key={idx} value={color} />
                        ))}
                      </datalist>
                    </div>

                    <div className="form-group">
                      <label className="form-label">{t('productVariants.columns.size', 'Size')}</label>
                      <input
                        type="text"
                        className="form-input"
                        value={variant.size}
                        onChange={(e) => updateVariant(variant.id, 'size', e.target.value)}
                        placeholder={t('createProduct.sizePlaceholder', 'e.g., S')}
                        list="sizes-list"
                      />
                      <datalist id="sizes-list">
                        {filterOptions.sizes.map((size, idx) => (
                          <option key={idx} value={size} />
                        ))}
                      </datalist>
                    </div>

                    <div className="form-group">
                      <label className="form-label">{t('productVariants.columns.mockup', 'Mockup')}</label>
                      <FileUploadInput
                        value={variant.url_mockup || ''}
                        onChange={(url) => updateVariant(variant.id, 'url_mockup', url)}
                        type="mockup"
                        placeholder={t('productVariants.mockupPlaceholder', 'https://…/anh.jpg')}
                      />
                    </div>

                    <div className="form-group">
                      <label className="form-label">{t('productVariants.columns.stock', 'Stock')}</label>
                      <input
                        type="number"
                        className="form-input"
                        value={variant.stock}
                        onChange={(e) => {
                          const val = e.target.value === '' ? 0 : parseInt(e.target.value);
                          updateVariant(variant.id, 'stock', isNaN(val) ? 0 : val);
                        }}
                        min="0"
                      />
                    </div>

                    <div className="form-group">
                      <label className="form-label">{t('productVariants.columns.supplierPrice', 'Supplier Price')}</label>
                      <input
                        type="number"
                        className="form-input"
                        value={variant.supplier_price || ''}
                        onChange={(e) => {
                          const val = e.target.value === '' ? null : parseFloat(e.target.value);
                          updateVariant(variant.id, 'supplier_price', isNaN(val) ? null : val);
                        }}
                        step="0.01"
                        min="0"
                        placeholder="0.00"
                      />
                    </div>

                    <div className="form-group">
                      <label className="form-label">{t('productVariants.columns.weight', 'Weight (g)')}</label>
                      <input
                        type="number"
                        className="form-input"
                        value={variant.weight || ''}
                        onChange={(e) => {
                          const val = e.target.value === '' ? null : parseInt(e.target.value);
                          updateVariant(variant.id, 'weight', isNaN(val) ? null : val);
                        }}
                        min="0"
                      />
                    </div>

                    <div className="form-group">
                      <label className="form-label">{t('createProduct.active', 'Active')}</label>
                      <select
                        className="form-select"
                        value={variant.active}
                        onChange={(e) => updateVariant(variant.id, 'active', e.target.value === 'true')}
                      >
                        <option value="true">{t('createProduct.yes', 'Yes')}</option>
                        <option value="false">{t('createProduct.no', 'No')}</option>
                      </select>
                    </div>
                  </div>

                  {/* Prices */}
                  <div className="variant-prices">
                    <div className="prices-header">
                      <h4 className="prices-title">{t('createProduct.pricing', 'Pricing')}</h4>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => addPrice(variant.id)}
                      >
                        {t('createProduct.addPrice', 'Add Price')}
                      </button>
                    </div>

                    {variant.prices.length === 0 ? (
                      <p className="empty-prices">{t('createProduct.noPricesAdded', 'No prices added')}</p>
                    ) : (
                      <div className="prices-list">
                        {variant.prices.map((price) => (
                          <div key={price.id} className="price-row">
                            <select
                              className="form-select"
                              value={price.tier_id}
                              onChange={(e) => updatePrice(variant.id, price.id, 'tier_id', parseInt(e.target.value))}
                            >
                              {metadata.tiers.map(tier => (
                                <option key={tier.id} value={tier.id}>{tier.name}</option>
                              ))}
                            </select>

                            <select
                              className="form-select"
                              value={price.type}
                              onChange={(e) => updatePrice(variant.id, price.id, 'type', e.target.value)}
                            >
                              {metadata.price_types.map(type => (
                                <option key={type} value={type}>{type.replace(/_/g, ' ')}</option>
                              ))}
                            </select>

                            <input
                              type="number"
                              className="form-input"
                              value={price.price}
                              onChange={(e) => {
                                const val = e.target.value === '' ? 0 : parseFloat(e.target.value);
                                updatePrice(variant.id, price.id, 'price', isNaN(val) ? 0 : val);
                              }}
                              step="0.01"
                              min="0"
                              placeholder="0.00"
                            />

                            <button
                              type="button"
                              className="btn-icon btn-danger"
                              onClick={() => removePrice(variant.id, price.id)}
                            >
                              <X size={16} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Submit Button */}
        <div className="form-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => navigate('/products/variants')}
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
                {t('createProduct.creating', 'Creating...')}
              </>
            ) : (
              t('createProduct.createProduct', 'Create Product')
            )}
          </button>
        </div>
      </form>
    </div>
  );
};

export default CreateProduct;

