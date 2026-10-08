import { useState, useEffect, Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import {
    AlertTriangle, CheckCircle2, ChevronRight, FileDown, FileText, FolderOpen, HelpCircle,
    Hourglass, Tag, TrendingUp
} from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useToast } from '../../contexts/ToastContext';
import DataTable from '../../components/DataTable/DataTable';
import LoadingSpinner from '../../components/LoadingSpinner/LoadingSpinner';
import Pagination from '../../components/Pagination/Pagination';
import PageHeader from '../../components/PageHeader/PageHeader';
import shortageService from '../../services/shortageService';
import './ShortageReport.css';

const ShortageReport = () => {
    const { t } = useTranslation();
    const toast = useToast();
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();
    const [orders, setOrders] = useState([]);
    const [summary, setSummary] = useState({
        total_pending_orders: 0,
        orders_with_shortage: 0,
        total_variants_shortage: 0,
        total_quantity_shortage: 0,
    });
    const [loading, setLoading] = useState(true);
    const [expandedOrder, setExpandedOrder] = useState(null);

    // Pagination
    const [pagination, setPagination] = useState({
        current_page: parseInt(searchParams.get('page')) || 1,
        last_page: 1,
        per_page: parseInt(searchParams.get('per_page')) || 50,
        total: 0
    });

    // Filters initialized from URL
    const [filters, setFilters] = useState({
        pending_reason: searchParams.get('pending_reason') || '',
        order_id: searchParams.get('order_id') || '',
        variant_id: searchParams.get('variant_id') || '',
        date_from: searchParams.get('date_from') || '',
        date_to: searchParams.get('date_to') || '',
        sort_by: searchParams.get('sort_by') || 'seller_username',
        sort_order: searchParams.get('sort_order') || 'asc',
    });

    useEffect(() => {
        fetchShortageReport();
        // Sync URL when page changes but not when filters change (filters change syncs immediately)
        // Actually we sync URL on change, so this effect is for Fetching
    }, [pagination.current_page, pagination.per_page, filters]);

    const fetchShortageReport = async () => {
        try {
            setLoading(true);

            const params = {
                page: pagination.current_page,
                per_page: pagination.per_page,
                ...filters
            };

            const response = await shortageService.getShortageReport(params);

            if (response.status && response.data) {
                setOrders(response.data.orders || []);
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
            console.error('Failed to load shortage report:', err);
            toast.error(t('shortageReport.failedToLoadReport', 'Failed to load shortage report'));
        } finally {
            setLoading(false);
        }
    };

    const handleExpandOrder = (orderId) => {
        if (expandedOrder === orderId) {
            setExpandedOrder(null);
        } else {
            setExpandedOrder(orderId);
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
        // Update URL
        const params = { ...Object.fromEntries(searchParams), page: page };
        setSearchParams(params);
    };

    const handlePerPageChange = (value) => {
        const perPage = parseInt(value);
        setPagination(prev => ({ ...prev, per_page: perPage, current_page: 1 }));
        // Update URL
        const params = { ...Object.fromEntries(searchParams), per_page: perPage, page: 1 };
        setSearchParams(params);
    };

    const handleExport = async () => {
        try {
            toast.info(t('shortageReport.exporting', 'Exporting shortage report...'));

            const response = await shortageService.exportReport(filters);

            if (response.status && response.data) {
                const blob = new Blob([response.data.csv], { type: 'text/csv' });
                const url = window.URL.createObjectURL(blob);
                const link = document.createElement('a');
                link.href = url;
                link.download = response.data.filename;
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
                window.URL.revokeObjectURL(url);

                toast.success(t('shortageReport.exportSuccess', 'Report exported successfully!'));
            }
        } catch (error) {
            console.error('Failed to export:', error);
            toast.error(t('shortageReport.exportFailed', 'Failed to export report'));
        }
    };

    const clearFilters = () => {
        setFilters({ pending_reason: '', date_from: '', date_to: '', sort_by: 'days_pending', sort_order: 'desc' });
    };

    const handleViewOrder = (orderId) => {
        navigate(`/orders/${orderId}`);
    };

    // Get pending reason badge
    const getPendingReasonBadge = (reason) => {
        switch (reason) {
            case 'shortage':
                return <span className="reason-badge shortage">{t('shortageReport.status.shortage', 'Stock Shortage')}</span>;
            case 'missing_files':
                return <span className="reason-badge missing-files">{t('shortageReport.status.missing_files', 'Missing Files')}</span>;
            case 'awaiting_allocation':
                return <span className="reason-badge awaiting-allocation">{t('shortageReport.status.awaiting_allocation', 'Awaiting Allocation')}</span>;
            case 'no_items':
                return <span className="reason-badge no-items">{t('shortageReport.status.no_items', 'No Items')}</span>;
            default:
                return <span className="reason-badge unknown">{t('shortageReport.status.unknown', 'Unknown')}</span>;
        }
    };

    // Table columns - Using DataTable format
    const columns = [
        {
            header: '',
            field: 'expand',
            minWidth: '50px',
            align: 'center',
            render: (order) => (
                <button
                    className="expand-btn"
                    onClick={(e) => { e.stopPropagation(); handleExpandOrder(order.id); }}
                    title="View shortage details"
                >
                    <ChevronRight
                        size={16}
                        style={{
                            transform: expandedOrder === order.id ? 'rotate(90deg)' : 'rotate(0deg)',
                            transition: 'transform 0.2s'
                        }}
                    />
                </button>
            )
        },
        {
            header: t('shortageReport.orderId', 'Order ID'),
            field: 'id',
            minWidth: '100px',
            render: (order) => (
                <span
                    style={{ fontWeight: '600', cursor: 'pointer', color: '#3b82f6' }}
                    onClick={() => handleViewOrder(order.id)}
                >
                    #{order.id}
                </span>
            )
        },
        {
            header: t('shortageReport.refId', 'Ref ID'),
            field: 'ref_id',
            minWidth: '180px',
            render: (order) => (
                <code style={{ fontSize: '12px', backgroundColor: 'var(--color-bg-tertiary, #f3f4f6)', padding: '2px 6px', borderRadius: '4px' }}>
                    {order.ref_id}
                </code>
            )
        },
        {
            header: t('shortageReport.seller', 'Seller'),
            field: 'seller_username',
            minWidth: '120px',
        },
        {
            header: t('shortageReport.items', 'Items'),
            field: 'total_items',
            minWidth: '80px',
            align: 'center',
        },
        {
            header: t('shortageReport.pendingReason', 'Pending Reason'),
            field: 'pending_reason',
            minWidth: '150px',
            align: 'center',
            render: (order) => getPendingReasonBadge(order.pending_reason)
        },
        {
            header: t('shortageReport.shortage', 'Shortage'),
            field: 'total_shortage',
            minWidth: '100px',
            align: 'right',
            render: (order) => order.total_shortage > 0 ? (
                <span className="shortage-badge">-{order.total_shortage}</span>
            ) : (
                <span style={{ color: '#9ca3af' }}>-</span>
            )
        },
        {
            header: t('shortageReport.daysPending', 'Days Pending'),
            field: 'days_pending',
            minWidth: '120px',
            align: 'center',
            render: (order) => {
                const days = Math.round(order.days_pending || 0);
                let className = 'days-badge';
                if (days >= 14) className += ' critical';
                else if (days >= 7) className += ' warning';
                return (
                    <span className={className}>
                        {days} {days === 1 ? t('shortageReport.day', 'day') : t('shortageReport.days', 'days')}
                    </span>
                );
            }
        },
        {
            header: t('shortageReport.action', 'Action'),
            field: 'action',
            minWidth: '100px',
            align: 'center',
            render: (order) => (
                <button
                    className="btn-view-order"
                    onClick={() => handleViewOrder(order.id)}
                    title="View Order"
                >
                    View
                </button>
            )
        }
    ];

    // Render expanded order details (shortage variants)
    const renderExpandedDetails = (order) => {
        // Define columns for variants table
        const variantsColumns = [
            {
                header: t('shortageReport.variantTable.variantId', 'Variant ID'),
                field: 'variant_id',
                minWidth: '150px',
                render: (variant) => (
                    <code style={{ fontSize: '11px', backgroundColor: 'var(--color-bg-tertiary, #e2e8f0)', padding: '2px 6px', borderRadius: '4px' }}>
                        {variant.variant_id}
                    </code>
                )
            },
            {
                header: t('shortageReport.variantTable.style', 'Style'),
                field: 'style',
                minWidth: '150px',
            },
            {
                header: t('shortageReport.variantTable.color', 'Color'),
                field: 'color',
                minWidth: '100px',
                render: (variant) => (
                    <span className="color-badge">{variant.color}</span>
                )
            },
            {
                header: t('shortageReport.variantTable.size', 'Size'),
                field: 'size',
                minWidth: '80px',
                align: 'center',
                render: (variant) => (
                    <span className="size-badge">{variant.size}</span>
                )
            },
            {
                header: t('shortageReport.variantTable.stock', 'Stock'),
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
                header: t('shortageReport.variantTable.demand', 'Demand'),
                field: 'pending_demand',
                minWidth: '80px',
                align: 'right',
                render: (variant) => (
                    <span style={{ color: '#f59e0b', fontWeight: '600' }}>
                        {variant.pending_demand}
                    </span>
                )
            },
            {
                header: t('shortageReport.variantTable.shortage', 'Shortage'),
                field: 'shortage',
                minWidth: '100px',
                align: 'right',
                render: (variant) => (
                    <span className="shortage-badge">-{variant.shortage}</span>
                )
            },
        ];

        return (
            <div className="expanded-content">
                {order.pending_reason === 'shortage' && order.shortage_variants?.length > 0 && (
                    <div className="shortage-variants-section">
                        <h5>{t('shortageReport.variantTable.title', 'Shortage Variants')} ({order.shortage_variants.length})</h5>
                        <DataTable
                            columns={variantsColumns}
                            data={order.shortage_variants}
                            emptyMessage={t('shortageReport.variantTable.noVariants', 'No shortage variants')}
                            className="variants-datatable"
                        />
                    </div>
                )}

                {order.pending_reason === 'missing_files' && order.missing_files?.length > 0 && (
                    <div className="missing-files-section">
                        <h5><FolderOpen size={16} /> {t('shortageReport.missingFiles', 'Missing Files')}</h5>
                        <div className="missing-files-list">
                            {order.missing_files.map((file, idx) => (
                                <span key={idx} className="missing-file-badge">{file}</span>
                            ))}
                        </div>
                    </div>
                )}

                {order.pending_reason === 'awaiting_allocation' && (
                    <div className="awaiting-allocation-section">
                        <h5><Hourglass size={16} /> {t('shortageReport.awaitingProcessing', 'Awaiting Processing')}</h5>
                        <p style={{ color: '#2563eb', fontSize: '13px' }}>
                            {t('shortageReport.awaitingProcessingDesc', 'Stock is available for this order. The system is processing it and will allocate stock shortly.')}
                        </p>
                    </div>
                )}

                {order.pending_reason === 'no_items' && (
                    <div className="no-items-section">
                        <h5><AlertTriangle size={16} /> {t('shortageReport.noItems', 'No Items')}</h5>
                        <p style={{ color: '#dc2626', fontSize: '13px' }}>
                            {t('shortageReport.noItemsDesc', 'This order has no items. Please check the order details.')}
                        </p>
                    </div>
                )}

                {order.pending_reason === 'unknown' && (
                    <div className="unknown-reason-section">
                        <h5><HelpCircle size={16} /> {t('shortageReport.unknownReason', 'Unknown Reason')}</h5>
                        <p style={{ color: '#9ca3af', fontSize: '13px' }}>
                            {t('shortageReport.unknownReasonDesc', 'This order is pending for an unknown reason. It may be on manual hold or waiting for other business logic.')}
                        </p>
                    </div>
                )}
            </div>
        );
    };

    return (
        <div className="page-container shortage-report-page">
            {/* Header */}
            <PageHeader
                title={t('shortageReport.title', 'Pending Orders Report')}
                subtitle={summary.total_pending_orders > 0
                    ? t('shortageReport.subtitleWithCount', { count: summary.total_pending_orders, defaultValue: '{{count}} orders pending fulfillment' })
                    : t('shortageReport.subtitleAllGood', 'No pending orders')
                }
            >
                <button
                    onClick={() => navigate('/stock/shortage-by-variant')}
                    className="btn-secondary"
                    style={{ marginRight: '8px' }}
                >
                    <Tag size={16} />
                    {t('shortageReport.viewByVariant', 'View by Variant')}
                </button>
                <button onClick={handleExport} className="btn-export" disabled={orders.length === 0}>
                    <FileDown size={16} />
                    {t('shortageReport.exportCsv', 'Export CSV')}
                </button>
            </PageHeader>

            {/* Summary Cards */}
            <div className="shortage-summary-cards">
                <div className="summary-card orders-card">
                    <div className="summary-icon">
                        <FileText size={20} />
                    </div>
                    <div className="summary-content">
                        <span className="summary-value">{summary.total_pending_orders}</span>
                        <span className="summary-label">{t('shortageReport.totalPendingOrders', 'Total Pending Orders')}</span>
                    </div>
                </div>

                <div className="summary-card shortage-card">
                    <div className="summary-icon">
                        <AlertTriangle size={20} />
                    </div>
                    <div className="summary-content">
                        <span className="summary-value">{summary.orders_with_shortage}</span>
                        <span className="summary-label">{t('shortageReport.ordersWithShortage', 'Orders With Shortage')}</span>
                    </div>
                </div>

                <div className="summary-card variants-card">
                    <div className="summary-icon">
                        <Tag size={20} />
                    </div>
                    <div className="summary-content">
                        <span className="summary-value">{summary.total_variants_shortage}</span>
                        <span className="summary-label">{t('shortageReport.variantsAffected', 'Variants Affected')}</span>
                    </div>
                </div>

                <div className="summary-card demand-card">
                    <div className="summary-icon">
                        <TrendingUp size={20} />
                    </div>
                    <div className="summary-content">
                        <span className="summary-value">{summary.total_quantity_shortage}</span>
                        <span className="summary-label">{t('shortageReport.totalShortage', 'Total Shortage')}</span>
                    </div>
                </div>
            </div>

            {/* Filters */}
            <div className="shortage-filters">
                <div className="filter-group">
                    <label>{t('shortageReport.searchOrder', 'Search Order')}</label>
                    <input
                        type="text"
                        placeholder={t('shortageReport.orderIdRefIdPlaceholder', 'Order ID / Ref ID...')}
                        value={filters.order_id || ''}
                        onChange={(e) => handleFilterChange('order_id', e.target.value)}
                        className="filter-input"
                    />
                </div>
                <div className="filter-group">
                    <label>{t('shortageReport.searchVariant', 'Search Variant')}</label>
                    <input
                        type="text"
                        placeholder={t('shortageReport.variantIdPlaceholder', 'Variant ID...')}
                        value={filters.variant_id || ''}
                        onChange={(e) => handleFilterChange('variant_id', e.target.value)}
                        className="filter-input"
                    />
                </div>
                <div className="filter-group">
                    <label>{t('shortageReport.pendingReason', 'Pending Reason')}</label>
                    <select
                        value={filters.pending_reason}
                        onChange={(e) => handleFilterChange('pending_reason', e.target.value)}
                        className="filter-select"
                    >
                        <option value="">{t('common.all', 'All')}</option>
                        <option value="shortage">{t('shortageReport.status.shortage', 'Stock Shortage')}</option>
                        <option value="missing_files">{t('shortageReport.status.missing_files', 'Missing Files')}</option>
                        <option value="unknown">{t('shortageReport.status.unknown', 'Unknown')}</option>
                    </select>
                </div>
                <div className="filter-group">
                    <label>{t('shortageReport.fromDate', 'From Date')}</label>
                    <input
                        type="date"
                        value={filters.date_from}
                        onChange={(e) => handleFilterChange('date_from', e.target.value)}
                        className="filter-input"
                    />
                </div>
                <div className="filter-group">
                    <label>{t('shortageReport.toDate', 'To Date')}</label>
                    <input
                        type="date"
                        value={filters.date_to}
                        onChange={(e) => handleFilterChange('date_to', e.target.value)}
                        className="filter-input"
                    />
                </div>
                <div className="filter-group">
                    <label>{t('shortageReport.sortBy', 'Sort By')}</label>
                    <select
                        value={filters.sort_by}
                        onChange={(e) => handleFilterChange('sort_by', e.target.value)}
                        className="filter-select"
                    >
                        <option value="days_pending">Days Pending</option>
                        <option value="shortage">Shortage Amount</option>
                        <option value="created_at">Created Date</option>
                    </select>
                </div>
                {(filters.pending_reason || filters.date_from || filters.date_to) && (
                    <button onClick={clearFilters} className="btn-clear-filters">
                        {t('shortageReport.clearFilters', 'Clear Filters')}
                    </button>
                )}
            </div>

            {/* Content */}
            {loading ? (
                <div className="shortage-loading">
                    <LoadingSpinner />
                    <p style={{ marginTop: '16px', color: '#6b7280' }}>{t('shortageReport.loading', 'Loading pending orders...')}</p>
                </div>
            ) : orders.length === 0 ? (
                <div className="shortage-empty">
                    <div style={{ marginBottom: '16px' }}><CheckCircle2 size={24} /></div>
                    <h2 style={{ fontSize: '20px', fontWeight: '600', marginBottom: '8px' }}>
                        {t('shortageReport.noPendingOrders', 'No pending orders found')}
                    </h2>
                    <p style={{ fontSize: '14px' }}>
                        {t('shortageReport.noPendingOrdersDesc', 'All orders have been processed or have sufficient stock.')}
                    </p>
                </div>
            ) : (
                <>
                    <div className="shortage-table-container">
                        <DataTable
                            columns={columns}
                            data={orders}
                            emptyMessage={t('shortageReport.noPendingOrders', 'No pending orders found')}
                            expandedRowRender={(order) => {
                                if (expandedOrder !== order.id) return null;
                                return (
                                    <tr className="expanded-row">
                                        <td colSpan={columns.length}>
                                            {renderExpandedDetails(order)}
                                        </td>
                                    </tr>
                                );
                            }}
                            getRowClassName={(order) => expandedOrder === order.id ? 'expanded' : ''}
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
                        itemName="orders"
                    />
                </>
            )}
        </div>
    );
};

export default ShortageReport;
