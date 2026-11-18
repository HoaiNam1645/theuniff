import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle, ArrowLeft, Check, CheckCircle2, ChevronLeft, ChevronRight,
  CircleDollarSign, ImageIcon, Package, Palette, Pencil, Plus
} from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import DataTable from '../../components/DataTable/DataTable';
import LoadingSpinner from '../../components/LoadingSpinner/LoadingSpinner';
import FileUploadInput from '../../components/FileUploadInput/FileUploadInput';
import Tooltip from '../../components/Tooltip/Tooltip';
import EditProductModal from '../../components/EditProductModal/EditProductModal';
import TierPricingModal from '../../components/TierPricingModal/TierPricingModal';
import Modal from '../../components/Modal/Modal';
import productService from '../../services/productService';
import authService from '../../services/authService';
import { getUserRole } from '../../utils/permissions';
import { formatDateTime } from '../../utils/datetime';
import './ProductVariantDetail.css';

const ProductVariantDetail = () => {
  const { t } = useTranslation();
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();

  // User role check
  const currentUser = authService.getUser();
  const userRole = getUserRole(currentUser);
  const isSeller = userRole === 'Seller';

  const [product, setProduct] = useState(null);
  const [summary, setSummary] = useState(null);
  const [variants, setVariants] = useState([]);
  const [tiers, setTiers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Edit states
  const [showEditProductModal, setShowEditProductModal] = useState(false);
  const [editingVariantId, setEditingVariantId] = useState(null);
  const [editingVariantData, setEditingVariantData] = useState({});
  const [showAddVariantModal, setShowAddVariantModal] = useState(false);
  const [addingVariant, setAddingVariant] = useState(false);
  const [newVariant, setNewVariant] = useState({
    variant_id: '', sku: '', color: '', size: '', stock: 0,
    supplier_price: '', url_mockup: '', active: true,
  });

  // Tier Pricing Modal
  const [showTierPricingModal, setShowTierPricingModal] = useState(false);
  const [selectedVariantForPricing, setSelectedVariantForPricing] = useState(null);

  useEffect(() => {
    loadProductDetail();
  }, [id]);

  const loadProductDetail = async () => {
    try {
      setLoading(true);
      setError(null);

      const [detailResponse, metadataResponse] = await Promise.all([
        productService.getProductDetail(id),
        productService.getMetadata(),
      ]);

      if (detailResponse.code === 200 && detailResponse.data) {
        setProduct(detailResponse.data.product);
        setSummary(detailResponse.data.summary);
        setVariants(detailResponse.data.variants || []);
      }

      if (metadataResponse.code === 200 && metadataResponse.data) {
        setTiers(metadataResponse.data.tiers || []);
      }
    } catch (err) {
      console.error('Failed to load product detail:', err);
      setError(err.response?.data?.message || 'Failed to load product detail');
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('vi-VN', {
      style: 'currency',
      currency: 'VND',
    }).format(amount || 0);
  };

  const getColorName = (color) => {
    const colorMap = {
      'Black': '#000000',
      'White': '#FFFFFF',
      'Red': '#EF4444',
      'Blue': '#3B82F6',
      'Green': '#10B981',
      'Yellow': '#F59E0B',
      'Purple': '#8B5CF6',
      'Pink': '#EC4899',
      'Gray': '#6B7280',
      'Navy': '#1E3A8A',
      'Brown': '#92400E',
      'Orange': '#F97316',
    };
    return colorMap[color] || '#9CA3AF';
  };

  const handleEditVariant = (variant, e) => {
    e.stopPropagation();
    setEditingVariantId(variant.id);
    setEditingVariantData({ ...variant });
  };

  const handleCancelEdit = () => {
    setEditingVariantId(null);
    setEditingVariantData({});
  };

  const handleSaveVariant = async (variantId) => {
    try {
      const response = await productService.updateVariant(variantId, editingVariantData);

      if (response.code === 200) {
        toast.success('Cập nhật biến thể thành công');

        // Update variant in state without reloading entire page
        setVariants(prevVariants =>
          prevVariants.map(v =>
            v.id === variantId ? { ...v, ...response.data } : v
          )
        );

        // Update summary if stock changed
        if (editingVariantData.stock !== undefined) {
          setSummary(prevSummary => {
            if (!prevSummary) return prevSummary;

            const oldVariant = variants.find(v => v.id === variantId);
            const stockDiff = (response.data.stock || 0) - (oldVariant?.stock || 0);

            return {
              ...prevSummary,
              total_stock: (prevSummary.total_stock || 0) + stockDiff
            };
          });
        }

        setEditingVariantId(null);
        setEditingVariantData({});
      }
    } catch (error) {
      console.error('Failed to update variant:', error);

      if (error.response?.data?.errors) {
        const errors = error.response.data.errors;
        const firstError = Object.values(errors)[0];
        toast.error(Array.isArray(firstError) ? firstError[0] : firstError);
      } else {
        const errorMessage = error.response?.data?.message || 'Failed to update variant';
        toast.error(errorMessage);
      }
    }
  };

  const handleVariantFieldChange = (field, value) => {
    setEditingVariantData(prev => ({ ...prev, [field]: value }));
  };

  const closeAddVariantModal = () => {
    if (addingVariant) return;
    setShowAddVariantModal(false);
    setNewVariant({
      variant_id: '', sku: '', color: '', size: '', stock: 0,
      supplier_price: '', url_mockup: '', active: true,
    });
  };

  const handleCreateVariant = async (event) => {
    event.preventDefault();
    const variantId = newVariant.variant_id.trim();

    if (!variantId) {
      toast.error('Vui lòng nhập mã biến thể');
      return;
    }

    try {
      setAddingVariant(true);
      const response = await productService.createVariant(id, {
        ...newVariant,
        variant_id: variantId,
        sku: newVariant.sku.trim() || null,
        style: product?.style || null,
        color: newVariant.color.trim() || null,
        size: newVariant.size.trim() || null,
        stock: Number(newVariant.stock) || 0,
        supplier_price: newVariant.supplier_price === '' ? null : Number(newVariant.supplier_price),
        url_mockup: newVariant.url_mockup || null,
      });

      if (response.code === 200) {
        toast.success('Thêm biến thể thành công');
        setShowAddVariantModal(false);
        setNewVariant({
          variant_id: '', sku: '', color: '', size: '', stock: 0,
          supplier_price: '', url_mockup: '', active: true,
        });
        await loadProductDetail();
      }
    } catch (error) {
      const errors = error.response?.data?.errors;
      const firstError = errors ? Object.values(errors)[0] : null;
      toast.error(
        (Array.isArray(firstError) ? firstError[0] : firstError)
        || error.response?.data?.message
        || 'Không thể thêm biến thể'
      );
    } finally {
      setAddingVariant(false);
    }
  };

  const handleDeleteVariant = async (variant, e) => {
    e.stopPropagation();
    if (window.confirm(t('productVariants.confirmDeleteVariant', `Are you sure you want to delete variant ${variant.variant_id}?`))) {
      console.log('Delete variant:', variant);
    }
  };

  const handleProductUpdated = async (updatedProduct) => {
    setProduct(updatedProduct);
    await loadProductDetail();
  };

  // Tier Pricing handlers
  const handleOpenTierPricing = (variant, e) => {
    e.stopPropagation();
    setSelectedVariantForPricing(variant);
    setShowTierPricingModal(true);
  };

  const handleSaveTierPricing = async (variantId, priceData) => {
    try {
      const response = await productService.updateVariantPricing(variantId, priceData);

      if (response.code === 200) {
        toast.success('Cập nhật giá theo hạng thành công');

        // Rebuild local tier_pricing in the same shape the API returns:
        // { [method]: { [tierName]: { [type]: price } } }
        const newTierPricing = {};
        const tierNames = Object.fromEntries(tiers.map((tier) => [tier.id, tier.name]));

        priceData.forEach(({ tier_id, type, price, method = 'embroidery' }) => {
          const tierName = tierNames[tier_id] || `Tier ${tier_id}`;
          if (!newTierPricing[method]) newTierPricing[method] = {};
          if (!newTierPricing[method][tierName]) newTierPricing[method][tierName] = {};
          newTierPricing[method][tierName][type] = price;
        });

        // Update variants list in place (for table display)
        setVariants(prevVariants =>
          prevVariants.map(v =>
            v.variant_id === variantId
              ? { ...v, tier_pricing: newTierPricing }
              : v
          )
        );

        // Update selected variant for modal (keep modal data in sync)
        setSelectedVariantForPricing(prev => ({
          ...prev,
          tier_pricing: newTierPricing
        }));
      }
    } catch (error) {
      console.error('Failed to update tier pricing:', error);
      toast.error(error.response?.data?.message || 'Failed to update tier pricing');
      throw error;
    }
  };

  const getVariantTableColumns = () => {
    return [
      {
        header: t('productVariants.columns.variantId', 'Variant ID'),
        field: 'variant_id',
        minWidth: '180px',
        render: (variant) => {
          const isEditing = editingVariantId === variant.id;

          if (isEditing) {
            return (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <input
                  type="text"
                  className="inline-edit-input"
                  value={editingVariantData.variant_id || ''}
                  onChange={(e) => handleVariantFieldChange('variant_id', e.target.value)}
                  placeholder="Mã biến thể"
                />
                <input
                  type="text"
                  className="inline-edit-input"
                  value={editingVariantData.sku || ''}
                  onChange={(e) => handleVariantFieldChange('sku', e.target.value)}
                  placeholder="SKU"
                />
              </div>
            );
          }

          return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <strong style={{ fontSize: '13px', color: '#111827' }}>{variant.variant_id}</strong>
              <span style={{ fontSize: '11px', color: '#6b7280' }}>{variant.sku}</span>
            </div>
          );
        }
      },
      {
        header: t('productVariants.columns.color', 'Color'),
        field: 'color',
        minWidth: '140px',
        align: 'center',
        render: (variant) => {
          const isEditing = editingVariantId === variant.id;

          if (isEditing) {
            return (
              <input
                type="text"
                className="inline-edit-input"
                value={editingVariantData.color || ''}
                onChange={(e) => handleVariantFieldChange('color', e.target.value)}
                placeholder="Color"
              />
            );
          }

          return (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', justifyContent: 'center' }}>
              <Tooltip content={variant.color}>
                <div
                  className="color-dot"
                  style={{
                    backgroundColor: getColorName(variant.color),
                    border: variant.color === 'White' ? '2px solid #e5e7eb' : 'none'
                  }}
                />
              </Tooltip>
              <span style={{ fontSize: '13px', color: '#374151' }}>{variant.color}</span>
            </div>
          );
        }
      },
      {
        // Ảnh riêng của biến thể. Đứng cạnh Color vì mockup thường đổi theo màu.
        // Biến thể chưa có ảnh thì lùi về ảnh chung của sản phẩm và ghi rõ là
        // ảnh mượn, để không ai tưởng đã đặt ảnh riêng rồi.
        header: t('productVariants.columns.mockup', 'Mockup'),
        field: 'url_mockup',
        minWidth: '120px',
        align: 'center',
        render: (variant) => {
          const isEditing = editingVariantId === variant.id;

          if (isEditing) {
            return (
              <FileUploadInput
                value={editingVariantData.url_mockup || ''}
                onChange={(url) => handleVariantFieldChange('url_mockup', url)}
                type="mockup"
                placeholder={t('productVariants.mockupPlaceholder', 'https://…/anh.jpg')}
                showPreview={false}
                compact
              />
            );
          }

          const anhRieng = variant.url_mockup || '';
          const anhHienThi = anhRieng || product?.mockup || '';

          if (!anhHienThi) {
            return (
              <div className="variant-mockup-cell empty" title={t('productVariants.mockupEmpty', 'Chưa có ảnh')}>
                <ImageIcon size={16} />
              </div>
            );
          }

          return (
            <a
              href={anhHienThi}
              target="_blank"
              rel="noreferrer"
              className={`variant-mockup-cell${anhRieng ? '' : ' inherited'}`}
              title={anhRieng
                ? anhRieng
                : t('productVariants.mockupInherited', 'Đang dùng ảnh chung của sản phẩm')}
              onClick={(e) => e.stopPropagation()}
            >
              <img
                src={anhHienThi}
                alt={variant.variant_id}
                loading="lazy"
                onError={(e) => {
                  e.target.style.display = 'none';
                  e.target.nextSibling.style.display = 'flex';
                }}
              />
              <span className="variant-mockup-broken" style={{ display: 'none' }}>
                <ImageIcon size={16} />
              </span>
            </a>
          );
        }
      },
      {
        header: t('productVariants.columns.size', 'Size'),
        field: 'size',
        minWidth: '100px',
        align: 'center',
        render: (variant) => {
          const isEditing = editingVariantId === variant.id;

          if (isEditing) {
            return (
              <input
                type="text"
                className="inline-edit-input"
                value={editingVariantData.size || ''}
                onChange={(e) => handleVariantFieldChange('size', e.target.value)}
                placeholder="Size"
              />
            );
          }

          return (
            <span className="size-badge">
              {variant.size}
            </span>
          );
        }
      },
      {
        header: t('productVariants.columns.stock', 'Stock'),
        field: 'stock',
        minWidth: '100px',
        align: 'center',
        render: (variant) => {
          const isEditing = editingVariantId === variant.id;

          if (isEditing) {
            return (
              <input
                type="number"
                className="inline-edit-input"
                value={editingVariantData.stock || 0}
                onChange={(e) => {
                  const val = e.target.value === '' ? 0 : parseInt(e.target.value);
                  handleVariantFieldChange('stock', isNaN(val) ? 0 : val);
                }}
                min="0"
              />
            );
          }

          return (
            <span style={{
              padding: '6px 14px',
              borderRadius: '8px',
              fontSize: '14px',
              fontWeight: '700',
              color: variant.stock > 50 ? '#10b981' : variant.stock > 0 ? '#f59e0b' : '#ef4444',
              backgroundColor: variant.stock > 50 ? '#ecfdf5' : variant.stock > 0 ? '#fffbeb' : '#fef2f2',
            }}>
              {variant.stock}
            </span>
          );
        }
      },
      {
        header: t('productVariants.columns.supplierPrice', 'Supplier Price'),
        field: 'supplier_price',
        minWidth: '140px',
        align: 'right',
        render: (variant) => {
          const isEditing = editingVariantId === variant.id;

          if (isEditing) {
            return (
              <input
                type="number"
                className="inline-edit-input"
                value={editingVariantData.supplier_price || ''}
                onChange={(e) => {
                  const val = e.target.value === '' ? null : parseFloat(e.target.value);
                  handleVariantFieldChange('supplier_price', isNaN(val) ? null : val);
                }}
                step="0.01"
                min="0"
                placeholder="0.00"
              />
            );
          }

          return (
            <span style={{ fontWeight: '600', color: '#111827' }}>
              {formatCurrency(variant.supplier_price)}
            </span>
          );
        }
      },
      {
        header: t('productVariants.columns.tierPricing', 'Tier Pricing'),
        field: 'tier_pricing',
        minWidth: '140px',
        align: 'center',
        render: (variant) => {
          // tier_pricing is nested by channel, then tier, then price type.
          const tierPricing = variant.tier_pricing || {};
          const priceCount = Object.values(tierPricing).reduce(
            (total, byTier) =>
              total + Object.values(byTier).reduce((n, types) => n + Object.keys(types).length, 0),
            0
          );
          const hasPricing = priceCount > 0;

          return (
            <button
              className="tier-pricing-btn-view"
              onClick={(e) => handleOpenTierPricing(variant, e)}
              title={t('productVariants.viewDetails', 'View/Edit Tier Pricing')}
            >
              <span className="tier-pricing-btn-text">
                {hasPricing ? `${priceCount} ${t('productVariants.prices', 'prices')}` : t('productVariants.setPrices', 'Set Prices')}
              </span>
              <ChevronRight size={16} className="tier-pricing-btn-arrow" />
            </button>
          );
        }
      },
      {
        header: t('productVariants.columns.weight', 'Weight (g)'),
        field: 'weight',
        minWidth: '110px',
        align: 'center',
        render: (variant) => {
          const isEditing = editingVariantId === variant.id;

          if (isEditing) {
            return (
              <input
                type="number"
                className="inline-edit-input"
                value={editingVariantData.weight || ''}
                onChange={(e) => {
                  const val = e.target.value === '' ? null : parseInt(e.target.value);
                  handleVariantFieldChange('weight', isNaN(val) ? null : val);
                }}
                min="0"
                placeholder="Weight"
              />
            );
          }

          return (
            <span style={{ fontSize: '13px', color: '#374151' }}>
              {variant.weight ? `${variant.weight}g` : 'N/A'}
            </span>
          );
        }
      },
      {
        header: t('productVariants.columns.dimensions', 'Dimensions (L×W×H)'),
        field: 'dimensions',
        minWidth: '160px',
        align: 'center',
        render: (variant) => {
          if (variant.length && variant.width && variant.height) {
            return (
              <span style={{ fontSize: '13px', color: '#374151' }}>
                {variant.length} × {variant.width} × {variant.height} cm
              </span>
            );
          }
          return <span style={{ fontSize: '13px', color: '#9ca3af' }}>N/A</span>;
        }
      },
      {
        header: t('productVariants.columns.status', 'Status'),
        field: 'active',
        minWidth: '120px',
        align: 'center',
        render: (variant) => {
          const isEditing = editingVariantId === variant.id;

          if (isEditing) {
            return (
              <select
                className="inline-edit-select"
                value={editingVariantData.active}
                onChange={(e) => handleVariantFieldChange('active', e.target.value === 'true')}
              >
                <option value="true">{t('productVariants.statusActive', 'Active')}</option>
                <option value="false">{t('productVariants.statusInactive', 'Inactive')}</option>
              </select>
            );
          }

          return (
            <span style={{
              padding: '4px 12px',
              borderRadius: '12px',
              fontSize: '11px',
              fontWeight: '600',
              color: variant.active ? '#10b981' : '#ef4444',
              backgroundColor: variant.active ? '#ecfdf5' : '#fef2f2',
              textTransform: 'uppercase'
            }}>
              {variant.active ? t('productVariants.statusActive', 'Active') : t('productVariants.statusInactive', 'Inactive')}
            </span>
          );
        }
      },
      {
        header: t('productVariants.columns.actions', 'Actions'),
        field: 'actions',
        minWidth: '200px',
        align: 'center',
        render: (variant) => {
          const isEditing = editingVariantId === variant.id;

          if (isEditing) {
            return (
              <div className="table-actions">
                <button
                  className="table-btn table-btn-save"
                  onClick={() => handleSaveVariant(variant.id)}
                  title={t('productVariants.save', 'Save Changes')}
                >
                  <Check size={16} style={{ marginRight: '4px' }} />
                  {t('productVariants.save', 'Save')}
                </button>
                <button
                  className="table-btn table-btn-cancel"
                  onClick={handleCancelEdit}
                  title={t('common.cancel', 'Cancel')}
                >
                  {t('common.cancel', 'Cancel')}
                </button>
              </div>
            );
          }

          return (
            <div className="table-actions">
              {!isSeller && (
                <>
                  <button
                    className="table-btn table-btn-edit"
                    onClick={(e) => handleEditVariant(variant, e)}
                    title={t('productVariants.editVariant', 'Edit Variant')}
                  >
                    <Pencil size={16} style={{ marginRight: '4px' }} />
                    {t('productVariants.edit', 'Edit')}
                  </button>
                  <button
                    className="table-btn table-btn-delete"
                    onClick={(e) => handleDeleteVariant(variant, e)}
                    title={t('productVariants.deleteVariant', 'Delete Variant')}
                  >
                    {t('productVariants.delete', 'Delete')}
                  </button>
                </>
              )}
            </div>
          );
        }
      }
    ];
  };

  if (loading) {
    return (
      <div className="page-container">
        <div className="loading-container">
          <LoadingSpinner />
          <p>{t('productVariants.loadingDetail', 'Loading product detail...')}</p>
        </div>
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="page-container">
        <div className="alert alert-error">
          <span className="alert-icon"><AlertTriangle size={20} /></span>
          <div>
            <strong>{t('common.error', 'Error')}:</strong> {error || t('productVariants.productNotFound', 'Product not found')}
          </div>
        </div>
        <button className="btn btn-secondary" onClick={() => navigate('/products/variants')}>
          <ArrowLeft size={16} /> {t('productVariants.backToProducts', 'Back to Products')}
        </button>
      </div>
    );
  }

  return (
    <div className="page-container product-variant-detail-page">
      {/* Header with Back Button */}
      <div className="page-header">
        <button className="btn-back" onClick={() => navigate('/products/variants')}>
          <ChevronLeft size={16} />
          {t('productVariants.backToProducts', 'Back to Products')}
        </button>
      </div>

      {/* Product Info Card */}
      <div className="product-info-card">
        <div className="product-info-header">
          <div className="product-mockup-large">
            {product.mockup ? (
              <img
                src={product.mockup}
                alt={product.name}
                onError={(e) => {
                  e.target.style.display = 'none';
                  e.target.nextSibling.style.display = 'flex';
                }}
              />
            ) : null}
            <div className="mockup-placeholder-large" style={{ display: product.mockup ? 'none' : 'flex' }}>
              <ImageIcon size={24} />
            </div>
          </div>

          <div className="product-info-content">
            <div className="product-title-section">
              <div>
                <h1 className="product-name">{product.name}</h1>
                <span className={`product-status-badge ${product.status ? 'active' : 'inactive'}`}>
                  {product.status ? t('productVariants.statusActive', 'Active') : t('productVariants.statusInactive', 'Inactive')}
                </span>
              </div>
              {!isSeller && (
                <button
                  className="edit-product-btn"
                  onClick={() => setShowEditProductModal(true)}
                >
                  <Pencil size={16} style={{ marginRight: '6px' }} />
                  {t('productVariants.editProduct', 'Edit Product')}
                </button>
              )}
            </div>

            <div className="product-meta">
              <div className="meta-item">
                <span className="meta-label">{t('productVariants.brand', 'Brand')}:</span>
                <span className="meta-value">{product.brand}</span>
              </div>
              <div className="meta-item">
                <span className="meta-label">{t('productVariants.style', 'Style')}:</span>
                <span className="meta-value style-badge">{product.style}</span>
              </div>
              <div className="meta-item">
                <span className="meta-label">{t('productVariants.warehouse', 'Warehouse')}:</span>
                <span className="meta-value">{product.warehouse_name || 'N/A'}</span>
              </div>
              <div className="meta-item">
                <span className="meta-label">
                  {t('productVariants.decorationMethods', 'Hình thức')}:
                </span>
                <span className="meta-value">
                  {(product.decoration_methods?.length
                    ? product.decoration_methods
                    : [product.category_type || 'embroidery']
                  ).map((m) => (
                    <span key={m} className={`category-badge ${m}`}>
                      {m === 'print'
                        ? t('productVariants.tabs.print', 'In')
                        : t('productVariants.tabs.embroidery', 'Thêu')}
                    </span>
                  ))}
                </span>
              </div>
            </div>

            <div className="product-dates">
              <div className="date-item">
                <span className="date-label">{t('productVariants.created', 'Created')}:</span>
                <span className="date-value">{formatDateTime(product.created_at)}</span>
              </div>
              <div className="date-item">
                <span className="date-label">{t('productVariants.updated', 'Updated')}:</span>
                <span className="date-value">{formatDateTime(product.updated_at)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Summary Stats */}
        {summary && (
          <div className="product-summary-stats">
            <div className="stat-card">
              <div className="stat-icon" style={{ background: '#eff6ff', color: '#3b82f6' }}>
                <CheckCircle2 size={20} />
              </div>
              <div className="stat-content">
                <div className="stat-value">{summary.total_variants}</div>
                <div className="stat-label">{t('productVariants.totalVariants', 'Total Variants')}</div>
                <div className="stat-sublabel">{summary.active_variants} {t('productVariants.active', 'active')}</div>
              </div>
            </div>

            <div className="stat-card">
              <div className="stat-icon" style={{ background: '#ecfdf5', color: '#10b981' }}>
                <Package size={20} />
              </div>
              <div className="stat-content">
                <div className="stat-value">{summary.total_stock}</div>
                <div className="stat-label">{t('productVariants.totalStock', 'Total Stock')}</div>
              </div>
            </div>

            <div className="stat-card">
              <div className="stat-icon" style={{ background: '#fef3c7', color: '#f59e0b' }}>
                <CircleDollarSign size={20} />
              </div>
              <div className="stat-content">
                <div className="stat-value">
                  {summary.price_range.min === summary.price_range.max
                    ? formatCurrency(summary.price_range.min)
                    : `${formatCurrency(summary.price_range.min)} - ${formatCurrency(summary.price_range.max)}`
                  }
                </div>
                <div className="stat-label">{t('productVariants.priceRange', 'Price Range')}</div>
              </div>
            </div>

            <div className="stat-card">
              <div className="stat-icon" style={{ background: '#f5f3ff', color: '#8b5cf6' }}>
                <Palette size={20} />
              </div>
              <div className="stat-content">
                <div className="stat-value">{summary.colors.length}</div>
                <div className="stat-label">{t('productVariants.colors', 'Colors')}</div>
                <div className="stat-sublabel">{summary.sizes.length} {t('productVariants.sizes', 'sizes')}</div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Variants Table */}
      <div className="variants-section">
        <div className="section-header">
          <h2 className="section-title">{t('productVariants.productVariantsTitle', 'Product Variants')}</h2>
          <div className="variants-header-actions">
            <span className="section-subtitle">{variants.length} {t('productVariants.columns.variants', 'variants')}</span>
            {!isSeller && (
              <button className="btn btn-primary add-variant-button" onClick={() => setShowAddVariantModal(true)}>
                <Plus size={17} /> Thêm biến thể
              </button>
            )}
          </div>
        </div>

        <DataTable
          columns={getVariantTableColumns()}
          data={variants}
          emptyMessage={t('productVariants.noVariantsFound', 'No variants found for this product')}
        />
      </div>

      {showAddVariantModal && (
        <Modal title="Thêm biến thể" onClose={closeAddVariantModal} size="large" containerClassName="add-variant-modal">
          <form className="add-variant-form" onSubmit={handleCreateVariant}>
            <div className="add-variant-grid">
              <label className="add-variant-field">
                <span>Mã biến thể *</span>
                <input autoFocus required value={newVariant.variant_id} onChange={(e) => setNewVariant((v) => ({ ...v, variant_id: e.target.value }))} placeholder="VD: BOXY-DEN-M" />
              </label>
              <label className="add-variant-field">
                <span>SKU</span>
                <input value={newVariant.sku} onChange={(e) => setNewVariant((v) => ({ ...v, sku: e.target.value }))} placeholder="VD: SKU-BOXY-DEN-M" />
              </label>
              <label className="add-variant-field">
                <span>Màu sắc</span>
                <input value={newVariant.color} onChange={(e) => setNewVariant((v) => ({ ...v, color: e.target.value }))} placeholder="Đen" />
              </label>
              <label className="add-variant-field">
                <span>Kích cỡ</span>
                <input value={newVariant.size} onChange={(e) => setNewVariant((v) => ({ ...v, size: e.target.value }))} placeholder="M" />
              </label>
              <label className="add-variant-field">
                <span>Tồn kho</span>
                <input type="number" min="0" step="1" value={newVariant.stock} onChange={(e) => setNewVariant((v) => ({ ...v, stock: e.target.value }))} />
              </label>
              <label className="add-variant-field">
                <span>Giá nhập (đ)</span>
                <input type="number" min="0" value={newVariant.supplier_price} onChange={(e) => setNewVariant((v) => ({ ...v, supplier_price: e.target.value }))} placeholder="0" />
              </label>
              <div className="add-variant-field add-variant-image-field">
                <span>Ảnh mockup</span>
                <FileUploadInput value={newVariant.url_mockup} onChange={(url) => setNewVariant((v) => ({ ...v, url_mockup: url }))} type="mockup" placeholder="https://.../anh.jpg" />
              </div>
            </div>
            <div className="add-variant-actions">
              <button type="button" className="btn btn-secondary" onClick={closeAddVariantModal} disabled={addingVariant}>Hủy</button>
              <button type="submit" className="btn btn-primary" disabled={addingVariant}>
                {addingVariant ? 'Đang thêm...' : 'Thêm biến thể'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Edit Product Modal */}
      <EditProductModal
        isOpen={showEditProductModal}
        onClose={() => setShowEditProductModal(false)}
        product={product}
        onSuccess={handleProductUpdated}
      />

      {/* Tier Pricing Modal */}
      <TierPricingModal
        isOpen={showTierPricingModal}
        onClose={() => {
          setShowTierPricingModal(false);
          setSelectedVariantForPricing(null);
        }}
        variant={selectedVariantForPricing}
        tiers={tiers}
        methods={product?.decoration_methods}
        onSave={handleSaveTierPricing}
        readOnly={isSeller}
      />
    </div>
  );
};

export default ProductVariantDetail;
