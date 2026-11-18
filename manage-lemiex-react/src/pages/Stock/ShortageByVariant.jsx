import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ChevronRight, FileText, Tag, TrendingUp, CheckCircle2 } from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import DataTable from '../../components/DataTable/DataTable';
import LoadingSpinner from '../../components/LoadingSpinner/LoadingSpinner';
import Pagination from '../../components/Pagination/Pagination';
import PageHeader from '../../components/PageHeader/PageHeader';
import shortageService from '../../services/shortageService';
import './ShortageReport.css';

const ShortageByVariant = () => {
    const { t } = useTranslation();
    const toast = useToast();
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();
    const [variants, setVariants] = useState([]);
    const [summary, setSummary] = useState({
        total_variants: 0,
        total_shortage: 0,
        total_orders_affected: 0,
    });
    const [loading, setLoading] = useState(true);
    const [expandedVariant, setExpandedVariant] = useState(null);

    // Pagination
    const [pagination, setPagination] = useState({
        current_page: parseInt(searchParams.get('page')) || 1,
        last_page: 1,
        per_page: parseInt(searchParams.get('per_page')) || 50,
        total: 0
    });

    // Filters initialized from URL
    const [filters, setFilters] = useState({
        variant_id: searchParams.get('variant_id') || '',
        style: searchParams.get('style') || '',
        date_from: searchParams.get('date_from') || '',
        date_to: searchParams.get('date_to') || '',
        sort_by: searchParams.get('sort_by') || 'shortage',
        sort_order: searchParams.get('sort_order') || 'desc',
    });

    useEffect(() => {
        fetchShortageByVariant();
    }, [pagination.current_page, pagination.per_page, filters]);

    const fetchShortageByVariant = async () => {
        try {
            setLoading(true);

            const params = {
                page: pagination.current_page,
                per_page: pagination.per_page,
                ...filters
            };

            const response = await shortageService.getShortageByVariant(params);

            if (response.status && response.data) {
                setVariants(response.data.variants || []);
                setSummary(response.data.summary || {});

                const paginationData = response.data.pagination || {};
                setPagination({
                    current_page: paginationData.current_page || 1,
                    last_page: paginationData.last_page || 1,
                    per_page: paginationData.per_page || 50,
                    total: paginationData.total || 0
                });
            }
        } catch (err) {
            console.error('Failed to load shortage by variant:', err);
            toast.error(t('shortageByVariant.failedToLoad', 'Failed to load shortage report'));
        } finally {
            setLoading(false);
        }
    };

    const handleExpandVariant = (variantId) => {
        if (expandedVariant === variantId) {
            setExpandedVariant(null);
        } else {
            setExpandedVariant(variantId);
        }
    };

    const handleFilterChange = (key, value) => {
        const newFilters = { ...filters, [key]: value };
        setFilters(newFilters);
        setPagination(prev => ({ ...prev, current_page: 1 }));

        // Update URL
        const params = { page: 1, per_page: pagination.per_page };
        Object.keys(newFilters).forEach(k => {
            if (newFilters[k]) params[k] = newFilters[k];
        });
        setSearchParams(params);
    };

    const handlePageChange = (page) => {
        setPagination(prev => ({ ...prev, current_page: page }));
        const params = { ...Object.fromEntries(searchParams), page: page };
        setSearchParams(params);
    };

    const handlePerPageChange = (value) => {
        const perPage = parseInt(value);
        setPagination(prev => ({ ...prev, per_page: perPage, current_page: 1 }));
        const params = { ...Object.fromEntries(searchParams), per_page: perPage, page: 1 };
        setSearchParams(params);
    };

    const clearFilters = () => {
        setFilters({ variant_id: '', style: '', date_from: '', date_to: '', sort_by: 'shortage', sort_order: 'desc' });
        setSearchParams({});
    };

    const handleViewOrder = (orderId) => {
        navigate(`/orders/${orderId}`);
    };

    // Table columns for variants
    const columns = [
        {
            header: '',
            field: 'expand',
            minWidth: '50px',
            align: 'center',
            render: (variant) => (
                <button
                    className="expand-btn"
                    onClick={(e) => { e.stopPropagation(); handleExpandVariant(variant.variant_id); }}
                    title="Xem các đơn bị ảnh hưởng"
                >
                    <ChevronRight
                        size={16}
                        style={{
                            transform: expandedVariant === variant.variant_id ? 'rotate(90deg)' : 'rotate(0deg)',
                            transition: 'transform 0.2s'
                        }}
                    />
                </button>
            )
        },
        {
            header: t('shortageByVariant.variantId', 'Variant ID'),
            field: 'variant_id',
            minWidth: '200px',
            render: (variant) => (
                <code style={{ fontSize: '12px', backgroundColor: 'var(--color-bg-tertiary, #f3f4f6)', padding: '2px 8px', borderRadius: '4px' }}>
                    {variant.variant_id}
                </code>
            )
        },
        {
            header: t('shortageByVariant.style', 'Style'),
            field: 'style',
            minWidth: '150px',
        },
        {
            header: t('shortageByVariant.color', 'Color'),
            field: 'color',
            minWidth: '100px',
            render: (variant) => (
                <span className="color-badge">{variant.color}</span>
            )
        },
        {
            header: t('shortageByVariant.size', 'Size'),
            field: 'size',
            minWidth: '80px',
            align: 'center',
            render: (variant) => (
                <span className="size-badge">{variant.size}</span>
            )
        },
        {
            header: t('shortageByVariant.stock', 'Stock'),
            field: 'stock',
            minWidth: '80px',
            align: 'right',
            render: (variant) => (
                <span style={{ color: variant.stock === 0 ? '#ef4444' : '#64748b', fontWeight: '600' }}>
                    {variant.stock}
                </span>
            )
        },
        {
            header: t('shortageByVariant.demand', 'Demand'),
            field: 'total_demand',
            minWidth: '80px',
            align: 'right',
            render: (variant) => (
                <span style={{ color: '#f59e0b', fontWeight: '600' }}>
                    {variant.total_demand}
                </span>
            )
        },
        {
            header: t('shortageByVariant.shortage', 'Shortage'),
            field: 'total_shortage',
            minWidth: '100px',
            align: 'right',
            render: (variant) => (
                <span className="shortage-badge">-{variant.total_shortage}</span>
            )
        },
        {
            header: t('shortageByVariant.orders', 'Orders'),
            field: 'orders_count',
            minWidth: '100px',
            align: 'center',
            render: (variant) => (
                <span style={{
                    backgroundColor: 'var(--color-bg-secondary, #e2e8f0)',
                    padding: '4px 12px',
                    borderRadius: '12px',
                    fontSize: '13px',
                    fontWeight: '600'
                }}>
                    {variant.orders_count}
                </span>
            )
        }
    ];

    // Render expanded variant details (affected orders)
    const renderExpandedDetails = (variant) => {
        const ordersColumns = [
            {
                header: t('shortageByVariant.ordersTable.orderId', 'Order ID'),
                field: 'order_id',
                minWidth: '100px',
                render: (order) => (
                    <span
                        style={{ fontWeight: '600', cursor: 'pointer', color: '#3b82f6' }}
                        onClick={() => handleViewOrder(order.order_id)}
                    >
                        #{order.order_id}
                    </span>
                )
            },
            {
                header: t('shortageByVariant.ordersTable.refId', 'Ref ID'),
                field: 'ref_id',
                minWidth: '180px',
                render: (order) => (
                    <code style={{ fontSize: '11px', backgroundColor: 'var(--color-bg-tertiary, #e2e8f0)', padding: '2px 6px', borderRadius: '4px' }}>
                        {order.ref_id}
                    </code>
                )
            },
            {
                header: t('shortageByVariant.ordersTable.seller', 'Seller'),
                field: 'seller',
                minWidth: '120px',
            },
            {
                header: t('shortageByVariant.ordersTable.quantity', 'Qty'),
                field: 'quantity',
                minWidth: '80px',
                align: 'center',
            },
            {
                header: t('shortageByVariant.ordersTable.shortage', 'Shortage'),
                field: 'shortage',
                minWidth: '100px',
                align: 'right',
                render: (order) => (
                    <span className="shortage-badge">-{order.shortage}</span>
                )
            },
            {
                header: t('shortageByVariant.ordersTable.daysPending', 'Days'),
                field: 'days_pending',
                minWidth: '80px',
                align: 'center',
                render: (order) => {
                    const days = order.days_pending || 0;
                    let className = 'days-badge';
                    if (days >= 14) className += ' critical';
                    else if (days >= 7) className += ' warning';
                    return <span className={className}>{days}</span>;
                }
            },
            {
                header: t('shortageByVariant.ordersTable.action', 'Action'),
                field: 'action',
                minWidth: '80px',
                align: 'center',
                render: (order) => (
                    <button
                        className="btn-view-order"
                        onClick={() => handleViewOrder(order.order_id)}
                        title="Xem đơn hàng"
                    >
                        Xem
                    </button>
                )
            }
        ];

        return (
            <div className="expanded-content">
                <div className="shortage-variants-section">
                    <h5>{t('shortageByVariant.ordersTable.title', 'Affected Orders')} ({variant.orders?.length || 0})</h5>
                    <DataTable
                        columns={ordersColumns}
                        data={variant.orders || []}
                        emptyMessage={t('shortageByVariant.ordersTable.noOrders', 'No affected orders')}
                        className="variants-datatable"
                    />
                </div>
            </div>
        );
    };

    return (
        <div className="page-container shortage-report-page">
            {/* Header */}
            <PageHeader
                title={t('shortageByVariant.title', 'Shortage by Variant')}
                subtitle={summary.total_variants > 0
                    ? t('shortageByVariant.subtitleWithCount', { count: summary.total_variants, defaultValue: '{{count}} variants with shortage' })
                    : t('shortageByVariant.subtitleAllGood', 'No shortage variants')
                }
            >
                <button
                    onClick={() => navigate('/stock/shortage')}
                    className="btn-secondary"
                    style={{ marginRight: '8px' }}
                >
                    <FileText size={18} />
                    {t('shortageByVariant.viewByOrder', 'View by Order')}
                </button>
            </PageHeader>

            {/* Summary Cards */}
            <div className="shortage-summary-cards">
                <div className="summary-card variants-card">
                    <div className="summary-icon">
                        <Tag size={24} />
                    </div>
                    <div className="summary-content">
                        <span className="summary-value">{summary.total_variants}</span>
                        <span className="summary-label">{t('shortageByVariant.totalVariants', 'Variants with Shortage')}</span>
                    </div>
                </div>

                <div className="summary-card demand-card">
                    <div className="summary-icon">
                        <TrendingUp size={24} />
                    </div>
                    <div className="summary-content">
                        <span className="summary-value">{summary.total_shortage}</span>
                        <span className="summary-label">{t('shortageByVariant.totalShortage', 'Total Shortage')}</span>
                    </div>
                </div>

                <div className="summary-card orders-card">
                    <div className="summary-icon">
                        <FileText size={24} />
                    </div>
                    <div className="summary-content">
                        <span className="summary-value">{summary.total_orders_affected}</span>
                        <span className="summary-label">{t('shortageByVariant.ordersAffected', 'Orders Affected')}</span>
                    </div>
                </div>
            </div>

            {/* Filters */}
            <div className="shortage-filters">
                <div className="filter-group">
                    <label>{t('shortageByVariant.searchVariant', 'Search Variant')}</label>
                    <input
                        type="text"
                        placeholder={t('shortageByVariant.variantIdPlaceholder', 'Variant ID...')}
                        value={filters.variant_id || ''}
                        onChange={(e) => handleFilterChange('variant_id', e.target.value)}
                        className="filter-input"
                    />
                </div>
                <div className="filter-group">
                    <label>{t('shortageByVariant.style', 'Style')}</label>
                    <input
                        type="text"
                        placeholder={t('shortageByVariant.stylePlaceholder', 'Style...')}
                        value={filters.style || ''}
                        onChange={(e) => handleFilterChange('style', e.target.value)}
                        className="filter-input"
                    />
                </div>
                <div className="filter-group">
                    <label>{t('shortageByVariant.fromDate', 'From Date')}</label>
                    <input
                        type="date"
                        value={filters.date_from}
                        onChange={(e) => handleFilterChange('date_from', e.target.value)}
                        className="filter-input"
                    />
                </div>
                <div className="filter-group">
                    <label>{t('shortageByVariant.toDate', 'To Date')}</label>
                    <input
                        type="date"
                        value={filters.date_to}
                        onChange={(e) => handleFilterChange('date_to', e.target.value)}
                        className="filter-input"
                    />
                </div>
                <div className="filter-group">
                    <label>{t('shortageByVariant.sortBy', 'Sort By')}</label>
                    <select
                        value={filters.sort_by}
                        onChange={(e) => handleFilterChange('sort_by', e.target.value)}
                        className="filter-select"
                    >
                        <option value="shortage">Số lượng thiếu</option>
                        <option value="orders_count">Số đơn</option>
                        <option value="demand">Nhu cầu</option>
                        <option value="variant_id">Mã biến thể</option>
                    </select>
                </div>
                {(filters.variant_id || filters.style || filters.date_from || filters.date_to) && (
                    <button onClick={clearFilters} className="btn-clear-filters">
                        {t('shortageByVariant.clearFilters', 'Clear Filters')}
                    </button>
                )}
            </div>

            {/* Content */}
            {loading ? (
                <div className="shortage-loading">
                    <LoadingSpinner />
                    <p style={{ marginTop: '16px', color: '#6b7280' }}>{t('shortageByVariant.loading', 'Loading shortage variants...')}</p>
                </div>
            ) : variants.length === 0 ? (
                <div className="shortage-empty">
                    <div style={{ marginBottom: '16px' }}><CheckCircle2 size={24} /></div>
                    <h2 style={{ fontSize: '20px', fontWeight: '600', marginBottom: '8px' }}>
                        {t('shortageByVariant.noShortage', 'No shortage variants found')}
                    </h2>
                    <p style={{ fontSize: '14px' }}>
                        {t('shortageByVariant.noShortageDesc', 'All variants have sufficient stock.')}
                    </p>
                </div>
            ) : (
                <>
                    <div className="shortage-table-container">
                        <DataTable
                            columns={columns}
                            data={variants}
                            emptyMessage={t('shortageByVariant.noShortage', 'No shortage variants found')}
                            expandedRowRender={(variant) => {
                                if (expandedVariant !== variant.variant_id) return null;
                                return (
                                    <tr className="expanded-row">
                                        <td colSpan={columns.length}>
                                            {renderExpandedDetails(variant)}
                                        </td>
                                    </tr>
                                );
                            }}
                            getRowClassName={(variant) => expandedVariant === variant.variant_id ? 'expanded' : ''}
                        />
                    </div>

                    {/* Pagination */}
                    <Pagination
                        currentPage={pagination.current_page}
                        lastPage={pagination.last_page}
                        perPage={pagination.per_page}
                        total={pagination.total}
                        onPageChange={handlePageChange}
                        onPerPageChange={handlePerPageChange}
                        itemName="variants"
                    />
                </>
            )}
        </div>
    );
};

export default ShortageByVariant;
