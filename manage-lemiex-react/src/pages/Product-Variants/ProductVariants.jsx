import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ImageIcon, Package, Upload, Plus, AlertTriangle } from 'lucide-react';
import DataTable from '../../components/DataTable/DataTable';
import LoadingSpinner from '../../components/LoadingSpinner/LoadingSpinner';
import Pagination from '../../components/Pagination/Pagination';
import ColorSwatches from '../../components/ColorSwatches/ColorSwatches';
import Tooltip from '../../components/Tooltip/Tooltip';
import UpdateStockModal from '../../components/UpdateStockModal/UpdateStockModal';
import ImportProductModal from '../../components/ImportProductModal/ImportProductModal';
import productService from '../../services/productService';
import authService from '../../services/authService';
import { getUserRole } from '../../utils/permissions';
import './ProductVariants.css';
import PageHeader from '../../components/PageHeader/PageHeader';

const ProductVariants = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  // Data states
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // User role check
  const currentUser = authService.getUser();
  const userRole = getUserRole(currentUser);
  const isSeller = userRole === 'Seller';

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalProducts, setTotalProducts] = useState(0);
  const [perPage, setPerPage] = useState(20);

  // Filters
  const [filters, setFilters] = useState({
    search: '',
    style: '',
    brand: '',
    status: '',
    sort_by: 'created_at',
    sort_order: 'desc',
  });

  // Category Tab
  const [activeCategory, setActiveCategory] = useState('embroidery');

  // Update Stock Modal
  const [showUpdateStockModal, setShowUpdateStockModal] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState(null);

  // Import Modal
  const [showImportModal, setShowImportModal] = useState(false);

  useEffect(() => {
    loadProducts();
  }, [currentPage, perPage, filters, activeCategory]);

  const loadProducts = async () => {
    try {
      setLoading(true);
      setError(null);

      // Build params object, excluding empty values
      const params = {
        page: currentPage,
        per_page: perPage,
      };

      // Only add filter params if they have values
      Object.keys(filters).forEach(key => {
        if (filters[key] !== '' && filters[key] !== null && filters[key] !== undefined) {
          params[key] = filters[key];
        }
      });

      // Add category filter
      params.category = activeCategory;

      const response = await productService.getProductsWithVariants(params);

      if (response.code === 200 && response.data) {
        setProducts(response.data.data || []);
        setTotalPages(response.data.last_page || 1);
        setTotalProducts(response.data.total || 0);
        setCurrentPage(response.data.current_page || 1);
      }
    } catch (err) {
      console.error('Failed to load products:', err);
      setError(err.response?.data?.message || 'Failed to load product variants');
    } finally {
      setLoading(false);
    }
  };

  const handleFilterChange = (key, value) => {
    setFilters(prev => ({ ...prev, [key]: value }));
    setCurrentPage(1);
  };

  const handlePageChange = (page) => {
    if (page === currentPage) return;
    setCurrentPage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePerPageChange = (value) => {
    setPerPage(value);
    setCurrentPage(1);
  };

  const handleViewDetails = (product, e) => {
    e.stopPropagation();
    navigate(`/products/variants/${product.id}`);
  };

  const handleDelete = async (product, e) => {
    e.stopPropagation();
    if (window.confirm(t('productVariants.confirmDelete', `Are you sure you want to delete product "${product.name}"?`))) {
      console.log('Delete product:', product);
    }
  };

  const handleUpdateStock = (product, e) => {
    e.stopPropagation();
    setSelectedProduct(product);
    setShowUpdateStockModal(true);
  };

  const handleStockUpdate = async (data) => {
    try {
      await productService.updateStock(data);
      // Reload products to get updated stock
      await loadProducts();
    } catch (error) {
      throw error;
    }
  };

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
    }).format(amount || 0);
  };

  const getProductTableColumns = () => {
    return [
      {
        header: t('productVariants.columns.product', 'Product'),
        field: 'product',
        minWidth: '300px',
        render: (product) => (
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div className="product-mockup">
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
              <div className="mockup-placeholder" style={{ display: product.mockup ? 'none' : 'flex' }}>
                <ImageIcon size={20} />
              </div>
            </div>
            <div className="product-cell">
              <div className="product-cell-title">
                <strong>{product.name}</strong>
                {/* Only flagged when the product lives in BOTH tabs — that is the fact a
                    viewer cannot infer, and the reason its stock figure repeats. */}
                {product.decoration_methods?.length > 1 && (
                  <span className="dual-method-badge" title={t('productVariants.dualTitle', 'Sản phẩm này làm được cả in lẫn thêu — xuất hiện ở cả hai tab, dùng chung một tồn kho')}>
                    {t('productVariants.dual', 'In & Thêu')}
                  </span>
                )}
              </div>
              <span className="product-brand">{product.brand}</span>
              <span className="product-style">{product.style}</span>
            </div>
          </div>
        )
      },
      {
        header: t('productVariants.columns.colors', 'Colors'),
        field: 'colors',
        minWidth: '140px',
        align: 'center',
        render: (product) => <ColorSwatches colors={product.colors || []} />
      },
      {
        header: t('productVariants.columns.sizes', 'Sizes'),
        field: 'sizes',
        minWidth: '200px',
        align: 'center',
        render: (product) => (
          <div className="size-badges-container">
            {product.sizes && product.sizes.length > 0 ? (
              product.sizes.map((size, index) => (
                <span key={index} className="size-badge">
                  {size}
                </span>
              ))
            ) : (
              <span className="cell-empty">{t('productVariants.noSizes', 'No sizes')}</span>
            )}
          </div>
        )
      },
      {
        header: t('productVariants.columns.variants', 'Variants'),
        field: 'variants',
        minWidth: '100px',
        align: 'center',
        render: (product) => (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', alignItems: 'center' }}>
            <span style={{
              fontSize: '18px',
              fontWeight: '700',
              color: '#111827'
            }}>
              {product.total_variants || 0}
            </span>
            <span style={{
              fontSize: '11px',
              color: product.active_variants === product.total_variants ? '#10b981' : '#f59e0b',
              fontWeight: '600'
            }}>
              {product.active_variants || 0} {t('productVariants.active', 'active')}
            </span>
          </div>
        )
      },
      {
        header: t('productVariants.columns.totalStock', 'Total Stock'),
        field: 'total_stock',
        minWidth: '100px',
        align: 'center',
        render: (product) => (
          <span style={{
            padding: '6px 14px',
            borderRadius: '8px',
            fontSize: '14px',
            fontWeight: '700',
            color: product.total_stock > 100 ? '#10b981' : product.total_stock > 0 ? '#f59e0b' : '#ef4444',
            backgroundColor: product.total_stock > 100 ? '#ecfdf5' : product.total_stock > 0 ? '#fffbeb' : '#fef2f2',
          }}>
            {product.total_stock || 0}
          </span>
        )
      },
      {
        header: t('productVariants.columns.priceRange', 'Price Range'),
        field: 'price_range',
        minWidth: '140px',
        align: 'right',
        render: (product) => {
          if (!product.price_range || !product.price_range.min) {
            return <span style={{ color: '#9ca3af', fontSize: '13px' }}>N/A</span>;
          }

          if (product.price_range.min === product.price_range.max) {
            return (
              <span className="price-single">{formatCurrency(product.price_range.min)}</span>
            );
          }

          return (
            <div className="price-range">
              <span>{formatCurrency(product.price_range.min)}</span>
              <span className="price-range-sep">–</span>
              <span>{formatCurrency(product.price_range.max)}</span>
            </div>
          );
        }
      },
      {
        header: t('productVariants.columns.status', 'Status'),
        field: 'status',
        minWidth: '100px',
        align: 'center',
        render: (product) => (
          <span className={`pv-status ${product.status ? 'is-active' : 'is-inactive'}`}>
            {product.status ? t('productVariants.statusActive', 'Active') : t('productVariants.statusInactive', 'Inactive')}
          </span>
        )
      },
      {
        header: t('productVariants.columns.actions', 'Actions'),
        field: 'actions',
        minWidth: isSeller ? '100px' : '220px',
        align: 'center',
        render: (product) => (
          <div className="table-actions">
            {!isSeller && (
              <button
                className="table-btn table-btn-stock"
                onClick={(e) => handleUpdateStock(product, e)}
                title={t('productVariants.updateStock', 'Update Stock')}
              >
                <Package size={16} />
                {t('productVariants.stock', 'Stock')}
              </button>
            )}
            <button
              className="table-btn table-btn-view"
              onClick={(e) => handleViewDetails(product, e)}
              title={t('productVariants.viewDetails', 'View Details')}
            >
              {t('productVariants.view', 'View')}
            </button>
            {!isSeller && (
              <button
                className="table-btn table-btn-delete"
                onClick={(e) => handleDelete(product, e)}
                title={t('productVariants.deleteProduct', 'Delete Product')}
              >
                {t('productVariants.delete', 'Delete')}
              </button>
            )}
          </div>
        )
      }
    ];
  };

  const clearFilters = () => {
    setFilters({
      search: '',
      style: '',
      brand: '',
      status: '',
      sort_by: 'created_at',
      sort_order: 'desc',
    });
    setCurrentPage(1);
  };

  const hasActiveFilters = Object.entries(filters).some(([key, value]) => {
    if (key === 'sort_by' || key === 'sort_order') return false;
    return value !== '';
  });

  return (
    <div className="page-container product-variants-page">
      {/* Header: tiêu đề + tab Thêu/In + nút hành động, gộp chung một thanh */}
      <PageHeader
        title={t('productVariants.title', 'Product Variants')}
        subtitle={totalProducts > 0
          ? t('productVariants.countSubtitle', { count: totalProducts, defaultValue: `${totalProducts} sản phẩm` })
          : undefined}
        tabs={
          <div className="category-tabs">
            <button
              className={`category-tab ${activeCategory === 'embroidery' ? 'active' : ''}`}
              onClick={() => {
                setActiveCategory('embroidery');
                setCurrentPage(1);
              }}
            >
              {t('productVariants.tabs.embroidery', 'Embroidery')}
            </button>
            <button
              className={`category-tab ${activeCategory === 'print' ? 'active' : ''}`}
              onClick={() => {
                setActiveCategory('print');
                setCurrentPage(1);
              }}
            >
              {t('productVariants.tabs.print', 'Print')}
            </button>
          </div>
        }
      >
        {!isSeller && (
          <>
            <button
              className="btn btn-secondary"
              onClick={() => setShowImportModal(true)}
            >
              <Upload size={16} />
              {t('productVariants.importCsv', 'Import CSV')}
            </button>
            <button
              className="btn btn-primary"
              onClick={() => navigate('/products/create')}
            >
              <Plus size={16} />
              {t('productVariants.createProduct', 'Create Product')}
            </button>
          </>
        )}
      </PageHeader>

      {/* A product that can be both printed and embroidered shows in BOTH tabs with the
          same stock figure. Without this note the same garment looks like two lots. */}
      <p className="shared-stock-note">
        {t(
          'productVariants.sharedStockNote',
          'Sản phẩm làm được cả in lẫn thêu sẽ xuất hiện ở cả hai tab — tồn kho là một con số dùng chung, không cộng đôi.'
        )}
      </p>

      {/* Filters */}
      <div className="filters-section">
        <div className="filters-grid">
          {/* Search */}
          <div className="filter-group">
            <label className="filter-label">{t('productVariants.filters.search', 'Search')}</label>
            <input
              type="text"
              className="filter-input"
              placeholder={t('productVariants.filters.searchPlaceholder', 'Search by name, brand, style...')}
              value={filters.search}
              onChange={(e) => handleFilterChange('search', e.target.value)}
            />
          </div>

          {/* Style */}
          <div className="filter-group">
            <label className="filter-label">{t('productVariants.filters.style', 'Style')}</label>
            <input
              type="text"
              className="filter-input"
              placeholder={t('productVariants.filters.stylePlaceholder', 'Filter by style...')}
              value={filters.style}
              onChange={(e) => handleFilterChange('style', e.target.value)}
            />
          </div>

          {/* Brand */}
          <div className="filter-group">
            <label className="filter-label">{t('productVariants.filters.brand', 'Brand')}</label>
            <input
              type="text"
              className="filter-input"
              placeholder={t('productVariants.filters.brandPlaceholder', 'Filter by brand...')}
              value={filters.brand}
              onChange={(e) => handleFilterChange('brand', e.target.value)}
            />
          </div>

          {/* Status */}
          <div className="filter-group">
            <label className="filter-label">{t('productVariants.filters.status', 'Status')}</label>
            <select
              className="filter-select"
              value={filters.status}
              onChange={(e) => handleFilterChange('status', e.target.value)}
            >
              <option value="">{t('productVariants.filters.allStatus', 'All Status')}</option>
              <option value="1">{t('productVariants.statusActive', 'Active')}</option>
              <option value="0">{t('productVariants.statusInactive', 'Inactive')}</option>
            </select>
          </div>

          {/* Sort */}
          <div className="filter-group">
            <label className="filter-label">{t('productVariants.filters.sortBy', 'Sort By')}</label>
            <select
              className="filter-select"
              value={`${filters.sort_by}-${filters.sort_order}`}
              onChange={(e) => {
                const [sortBy, sortOrder] = e.target.value.split('-');
                setFilters(prev => ({ ...prev, sort_by: sortBy, sort_order: sortOrder }));
              }}
            >
              <option value="created_at-desc">{t('productVariants.filters.newestFirst', 'Newest First')}</option>
              <option value="created_at-asc">{t('productVariants.filters.oldestFirst', 'Oldest First')}</option>
              <option value="name-asc">{t('productVariants.filters.nameAz', 'Name (A-Z)')}</option>
              <option value="name-desc">{t('productVariants.filters.nameZa', 'Name (Z-A)')}</option>
              <option value="brand-asc">{t('productVariants.filters.brandAz', 'Brand (A-Z)')}</option>
              <option value="brand-desc">{t('productVariants.filters.brandZa', 'Brand (Z-A)')}</option>
            </select>
          </div>
        </div>

        {hasActiveFilters && (
          <div className="filters-actions">
            <button className="btn btn-secondary btn-sm" onClick={clearFilters}>
              {t('productVariants.clearFilters', 'Clear Filters')}
            </button>
          </div>
        )}
      </div>

      {/* Content */}
      <div className="page-content">
        {error && (
          <div className="alert alert-error">
            <span className="alert-icon"><AlertTriangle size={16} /></span>
            <div>
              <strong>{t('common.error', 'Error')}:</strong> {error}
            </div>
          </div>
        )}

        {loading ? (
          <div className="loading-container">
            <LoadingSpinner />
            <p>{t('productVariants.loading', 'Loading products...')}</p>
          </div>
        ) : products.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon"><Package size={24} /></div>
            <h2>{t('productVariants.noProductsFound', 'No products found')}</h2>
            {hasActiveFilters ? (
              <>
                <p>{t('productVariants.tryAdjusting', 'Try adjusting your filters')}</p>
                <button className="btn btn-secondary" onClick={clearFilters}>
                  {t('productVariants.clearFilters', 'Clear Filters')}
                </button>
              </>
            ) : (
              <p>{t('productVariants.noProductsAvailable', 'No products with variants available')}</p>
            )}
          </div>
        ) : (
          <>
            {/* Products Table */}
            <DataTable
              columns={getProductTableColumns()}
              data={products}
              emptyMessage={t('productVariants.noProductsFound', 'No products found')}
            />

            {/* Pagination */}
            <Pagination
              currentPage={currentPage}
              lastPage={totalPages}
              perPage={perPage}
              total={totalProducts}
              onPageChange={handlePageChange}
              onPerPageChange={handlePerPageChange}
              itemName="products"
            />
          </>
        )}
      </div>

      {/* Update Stock Modal */}
      <UpdateStockModal
        isOpen={showUpdateStockModal}
        onClose={() => setShowUpdateStockModal(false)}
        product={selectedProduct}
        onSuccess={handleStockUpdate}
      />

      {/* Import Product Modal */}
      <ImportProductModal
        isOpen={showImportModal}
        onClose={() => setShowImportModal(false)}
        onSuccess={loadProducts}
      />
    </div>
  );
};

export default ProductVariants;
