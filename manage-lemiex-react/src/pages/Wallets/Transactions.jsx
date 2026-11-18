import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { ExternalLink, FileDown, Wallet } from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import DataTable from '../../components/DataTable/DataTable';
import LoadingSpinner from '../../components/LoadingSpinner/LoadingSpinner';
import AddFundModal from '../../components/AddFundModal/AddFundModal';
import Pagination from '../../components/Pagination/Pagination';
import transactionService from '../../services/transactionService';
import authService from '../../services/authService';
import PageHeader from '../../components/PageHeader/PageHeader';
import { formatDateTime } from '../../utils/datetime';
import './Transactions.css';

const Transactions = () => {
  const { t } = useTranslation();
  const toast = useToast();
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [userRole, setUserRole] = useState(null);
  const [showAddFundModal, setShowAddFundModal] = useState(false);
  const [sellers, setSellers] = useState([]);

  // Pagination
  const [pagination, setPagination] = useState({
    current_page: 1,
    last_page: 1,
    per_page: 50,
    total: 0
  });

  // Summary totals
  const [summary, setSummary] = useState({
    total_amount: 0,
    page_amount: 0
  });

  // Filters
  const [filters, setFilters] = useState({
    seller_id: '',
    date_from: '',
    date_to: '',
    type: '',
    source: '',
    status: '',
    search: '',
  });

  useEffect(() => {
    // Get current user role
    const currentUser = authService.getUser();
    if (currentUser && currentUser.role) {
      const roleName = currentUser.role.name || currentUser.role;
      setUserRole(roleName);

      // Load sellers for Admin/Finance
      if (roleName === 'Admin' || roleName === 'Finance') {
        fetchSellers();
      }
    }
  }, []);

  useEffect(() => {
    fetchTransactions();
  }, [pagination.current_page, pagination.per_page, filters]);

  const fetchSellers = async () => {
    try {
      const response = await transactionService.getSellers();
      if (response.success && response.data) {
        setSellers(response.data);
      }
    } catch (error) {
      console.error('Failed to load sellers:', error);
      toast.error(t('transactions.messages.loadSellersFailed', 'Failed to load sellers'));
    }
  };

  const fetchTransactions = async () => {
    try {
      setLoading(true);

      const params = {
        page: pagination.current_page,
        per_page: pagination.per_page,
        ...filters
      };

      const response = await transactionService.getTransactions(params);

      if (response.success && response.data) {
        setTransactions(response.data.transactions || []);

        const paginationData = response.data.pagination || {};
        setPagination({
          current_page: paginationData.current_page || 1,
          last_page: paginationData.last_page || 1,
          per_page: paginationData.per_page || 50,
          total: paginationData.total || 0
        });

        // Set summary totals
        const summaryData = response.data.summary || {};
        setSummary({
          total_amount: summaryData.total_amount || 0,
          page_amount: summaryData.page_amount || 0
        });
      }
    } catch (err) {
      console.error('Failed to load transactions:', err);
      toast.error(t('transactions.messages.loadFailed', 'Failed to load transactions'));
    } finally {
      setLoading(false);
    }
  };

  const handleFilterChange = (key, value) => {
    setFilters(prev => ({ ...prev, [key]: value }));
    setPagination(prev => ({ ...prev, current_page: 1 }));
  };

  const handleTabChange = (type = '', source = '') => {
    setFilters((prev) => ({ ...prev, type, source }));
    setPagination((prev) => ({ ...prev, current_page: 1 }));
  };

  const handlePageChange = (page) => {
    setPagination(prev => ({ ...prev, current_page: page }));
  };

  const handlePerPageChange = (value) => {
    setPagination(prev => ({ ...prev, per_page: parseInt(value), current_page: 1 }));
  };

  const handleExport = async () => {
    try {
      toast.info(t('transactions.messages.exporting', 'Exporting transactions...'));

      const response = await transactionService.exportTransactions(filters);

      if (response.success && response.data) {
        // Create blob and download
        const blob = new Blob([response.data.csv], { type: 'text/csv' });
        const url = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = response.data.filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        window.URL.revokeObjectURL(url);

        toast.success(t('transactions.messages.exportSuccess', 'Transactions exported successfully!'));
      }
    } catch (error) {
      console.error('Failed to export:', error);
      toast.error(t('transactions.messages.exportFailed', 'Failed to export transactions'));
    }
  };

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('vi-VN', {
      style: 'currency',
      currency: 'VND',
    }).format(amount || 0);
  };

  const getStatusBadge = (status) => {
    const statusColors = {
      'completed': { bg: '#d1fae5', color: '#065f46' },
      'paid': { bg: '#d1fae5', color: '#065f46' },
      'approved': { bg: '#d1fae5', color: '#065f46' },
      'pending': { bg: '#fef3c7', color: '#92400e' },
      'failed': { bg: '#fee2e2', color: '#991b1b' },
    };

    const style = statusColors[status?.toLowerCase()] || statusColors['pending'];
    // Try to translate status, otherwise fallback to original status string
    const statusKey = status?.toLowerCase();
    const translatedStatus = t(`transactions.status.${statusKey}`, status);

    return (
      <span className="status-badge" style={{ backgroundColor: style.bg, color: style.color }}>
        {translatedStatus}
      </span>
    );
  };

  const getTypeBadge = (type) => {
    const typeColors = {
      'add_fund': { bg: '#dbeafe', color: '#1e40af' },
      'order_payment': { bg: '#fce7f3', color: '#9f1239' },
      'refund': { bg: '#d1fae5', color: '#065f46' },
    };

    const style = typeColors[type] || { bg: '#f3f4f6', color: '#374151' };

    // Try to translate type
    const translatedType = t(`transactions.type.${type}`, type?.replace('_', ' '));

    return (
      <span className="type-badge" style={{ backgroundColor: style.bg, color: style.color }}>
        {translatedType}
      </span>
    );
  };

  const standardColumns = [
    {
      header: t('transactions.columns.id', 'ID'),
      field: 'id',
      minWidth: '80px',
      align: 'center',
      render: (tx) => <strong>#{tx.id}</strong>
    },
    {
      header: t('transactions.columns.transactionId', 'Transaction ID'),
      field: 'transaction_id',
      minWidth: '200px',
      render: (tx) => (
        <span style={{ fontFamily: 'monospace', fontSize: '12px' }}>
          {tx.transaction_id}
        </span>
      )
    },
    ...(userRole === 'Admin' || userRole === 'Finance' || userRole === 'SellerPartner' ? [{
      header: t('transactions.columns.seller', 'Seller'),
      field: 'seller',
      minWidth: '150px',
      render: (tx) => tx.seller?.username || 'N/A'
    }] : []),
    {
      header: t('transactions.columns.orderId', 'Order ID'),
      field: 'order',
      minWidth: '120px',
      // Hien MA DON that (orders.id), khong dung order_stt.
      // order_stt co dang "08_05 8546" — tien to ngay lam nhin vao
      // khong biet ma don thuc su la gi.
      render: (tx) => tx.order ? (tx.order.id ?? tx.order.order_stt) : '-'
    },
    {
      header: t('transactions.columns.store', 'Store'),
      field: 'store',
      minWidth: '120px',
      render: (tx) => tx.order?.store?.name || '-'
    },
    {
      header: t('transactions.columns.type', 'Type'),
      field: 'type',
      minWidth: '120px',
      align: 'center',
      render: (tx) => getTypeBadge(tx.type)
    },
    {
      // Always the BASE amount — this is what the wallet was actually charged, what the
      // order list shows and what the CSV export contains. Showing the panel amount here
      // made the same order look like two different prices depending on the screen.
      // The panel flow is surfaced in its own column below.
      header: t('transactions.columns.amount', 'Amount'),
      field: 'amount',
      minWidth: '100px',
      align: 'right',
      render: (tx) => (
        <strong style={{ color: (tx.amount ?? 0) >= 0 ? '#10b981' : '#ef4444' }}>
          {formatCurrency(tx.amount)}
        </strong>
      )
    },
    // Admin/Finance: show the panel flow amount + margin alongside the base amount
    ...((userRole === 'Admin' || userRole === 'Finance' || userRole === 'SellerPartner') ? [
      {
        header: t('transactions.columns.panelAmount', 'Panel Amount'),
        field: 'panel_amount',
        minWidth: '110px',
        align: 'right',
        render: (tx) => (tx.panel_amount === null || tx.panel_amount === undefined)
          ? <span style={{ color: '#9ca3af' }}>-</span>
          : <strong style={{ color: tx.panel_amount >= 0 ? '#10b981' : '#ef4444' }}>{formatCurrency(tx.panel_amount)}</strong>
      },
      {
        header: t('transactions.columns.margin', 'Margin'),
        field: 'margin_amount',
        minWidth: '100px',
        align: 'right',
        render: (tx) => (tx.margin_amount === null || tx.margin_amount === undefined)
          ? <span style={{ color: '#9ca3af' }}>-</span>
          : <strong style={{ color: '#0ea5e9' }}>{formatCurrency(tx.margin_amount)}</strong>
      },
    ] : []),
    {
      // The real wallet balance (base flow), matching the Amount column and the export.
      // Charge rows carry no balance and show "-".
      header: t('transactions.columns.balance', 'Balance'),
      field: 'remaining_balance',
      minWidth: '120px',
      align: 'right',
      render: (tx) => {
        if (tx.remaining_balance === null || tx.remaining_balance === undefined) {
          return <span style={{ color: '#9ca3af' }}>-</span>;
        }
        return <strong style={{ color: '#8b5cf6' }}>{formatCurrency(tx.remaining_balance)}</strong>;
      }
    },
    {
      header: t('transactions.columns.note', 'Note'),
      field: 'note',
      minWidth: '200px',
      render: (tx) => (
        <span style={{ fontSize: '12px', color: '#6b7280' }} title={tx.note || ''}>
          {tx.note ? (tx.note.length > 40 ? tx.note.substring(0, 40) + '...' : tx.note) : '-'}
        </span>
      )
    },
    {
      header: t('transactions.columns.status', 'Status'),
      field: 'status',
      minWidth: '100px',
      align: 'center',
      render: (tx) => getStatusBadge(tx.status)
    },
    {
      header: t('transactions.columns.date', 'Date'),
      field: 'created_at',
      minWidth: '150px',
      render: (tx) => formatDateTime(tx.created_at)
    },
  ];

  const retailColumns = [
    {
      header: t('transactions.columns.id', 'ID'),
      field: 'id',
      minWidth: '80px',
      align: 'center',
      render: (tx) => <strong>#{tx.id}</strong>
    },
    {
      header: t('transactions.columns.transactionId', 'Transaction ID'),
      field: 'transaction_id',
      minWidth: '210px',
      render: (tx) => <span style={{ fontFamily: 'monospace', fontSize: '12px' }}>{tx.transaction_id}</span>
    },
    ...(userRole === 'Admin' || userRole === 'Finance' ? [{
      header: t('transactions.columns.seller', 'Seller'),
      field: 'seller',
      minWidth: '130px',
      render: (tx) => tx.seller?.username || '-'
    }] : []),
    {
      header: t('transactions.columns.customer', 'Customer'),
      field: 'retail_receipt.customer_name',
      minWidth: '190px',
      render: (tx) => (
        <div className="retail-customer-cell">
          <strong>{tx.retail_receipt?.customer_name || t('retailSale.walkInCustomerLabel', 'Khách lẻ')}</strong>
          {tx.retail_receipt?.customer_phone && <span>{tx.retail_receipt.customer_phone}</span>}
        </div>
      )
    },
    {
      header: t('transactions.columns.invoice', 'Invoice'),
      field: 'retail_receipt.receipt_number',
      minWidth: '190px',
      render: (tx) => tx.retail_receipt?.pdf_url ? (
        <a className="retail-invoice-link" href={tx.retail_receipt.pdf_url} target="_blank" rel="noreferrer">
          {tx.retail_receipt.receipt_number} <ExternalLink size={14} />
        </a>
      ) : '-'
    },
    {
      header: t('transactions.columns.amount', 'Amount'),
      field: 'amount',
      minWidth: '130px',
      align: 'right',
      render: (tx) => <strong style={{ color: 'var(--color-success)' }}>{formatCurrency(tx.amount)}</strong>
    },
    {
      header: t('transactions.columns.status', 'Status'),
      field: 'status',
      minWidth: '110px',
      align: 'center',
      render: (tx) => getStatusBadge(tx.status)
    },
    {
      header: t('transactions.columns.date', 'Date'),
      field: 'created_at',
      minWidth: '160px',
      render: (tx) => formatDateTime(tx.created_at)
    },
  ];

  const columns = filters.source === 'retail_sale' ? retailColumns : standardColumns;

  const getExportButtonLabel = () => {
    if (filters.type === 'payment') return t('transactions.export.payments', 'Export Payments');
    if (filters.type === 'deposit') return t('transactions.export.deposits', 'Export Deposits');
    if (filters.type === 'refund') return t('transactions.export.refunds', 'Export Refunds');
    if (filters.source === 'retail_sale') return t('transactions.export.retailSales', 'Export Retail Sales');
    return t('transactions.export.all', 'Export All');
  };

  return (
    <div className="page-container transactions-page">
      {/* Header */}
      <PageHeader
        title={t('transactions.title', 'Wallet Transactions')}
        subtitle={pagination.total > 0
          ? t('transactions.subtitleCoords', { total: pagination.total, defaultValue: `${pagination.total} total transactions` })
          : t('transactions.subtitle', 'Transaction history')
        }
      >
        <div className="transactions-header-content">
          <button
            onClick={handleExport}
            className="btn-export"
          >
            <FileDown size={16} />
            {getExportButtonLabel()}
          </button>
        </div>
      </PageHeader>

      {/* Filters */}
      <div className="transactions-tabs">
        <button
          className={`tab-btn ${filters.type === '' && filters.source === '' ? 'active' : ''}`}
          onClick={() => handleTabChange()}
        >
          {t('transactions.tabs.all', 'All Transactions')}
        </button>
        <button
          className={`tab-btn ${filters.type === 'payment' ? 'active' : ''}`}
          onClick={() => handleTabChange('payment')}
        >
          {t('transactions.tabs.payments', 'Payments (Debit)')}
        </button>
        <button
          className={`tab-btn ${filters.type === 'deposit' ? 'active' : ''}`}
          onClick={() => handleTabChange('deposit')}
        >
          {t('transactions.tabs.deposits', 'Deposits (Credit)')}
        </button>
        <button
          className={`tab-btn ${filters.type === 'refund' ? 'active' : ''}`}
          onClick={() => handleTabChange('refund')}
        >
          {t('transactions.tabs.refunds', 'Refunds')}
        </button>
        {(userRole === 'Admin' || userRole === 'Finance') && (
          <button
            className={`tab-btn ${filters.source === 'retail_sale' ? 'active' : ''}`}
            onClick={() => handleTabChange('', 'retail_sale')}
          >
            {t('transactions.tabs.retailSales', 'Retail Sales')}
          </button>
        )}
      </div>

      <div className={`transactions-filters ${(userRole === 'Admin' || userRole === 'Finance') ? 'admin-view' : ''}`}>
        {(userRole === 'Admin' || userRole === 'Finance') && (
          <select
            value={filters.seller_id}
            onChange={(e) => handleFilterChange('seller_id', e.target.value)}
            className="filter-select"
          >
            <option value="">{t('transactions.filters.allSellers', 'All Sellers')}</option>
            {sellers.map(seller => (
              <option key={seller.id} value={seller.id}>
                {seller.username}
              </option>
            ))}
          </select>
        )}

        <input
          type="date"
          value={filters.date_from}
          onChange={(e) => handleFilterChange('date_from', e.target.value)}
          placeholder={t('transactions.filters.fromDate', 'From Date')}
          className="filter-input"
        />

        <input
          type="date"
          value={filters.date_to}
          onChange={(e) => handleFilterChange('date_to', e.target.value)}
          placeholder={t('transactions.filters.toDate', 'To Date')}
          className="filter-input"
        />

        <input
          type="text"
          value={filters.search}
          onChange={(e) => handleFilterChange('search', e.target.value)}
          placeholder={t('transactions.filters.search', 'Search...')}
          className="filter-input filter-search"
        />
      </div>

      {/* Content */}
      {loading ? (
        <div className="transactions-loading">
          <LoadingSpinner />
          <p style={{ marginTop: '16px', color: '#6b7280' }}>{t('transactions.loading', 'Loading transactions...')}</p>
        </div>
      ) : transactions.length === 0 ? (
        <div className="transactions-empty">
          <div style={{ marginBottom: '16px' }}><Wallet size={24} /></div>
          <h2 style={{ fontSize: '20px', fontWeight: '600', marginBottom: '8px' }}>
            {t('transactions.empty.title', 'No transactions found')}
          </h2>
          <p style={{ fontSize: '14px' }}>
            {Object.values(filters).some(v => v)
              ? t('transactions.empty.descriptionFiltered', 'Try adjusting your filters')
              : t('transactions.empty.descriptionEmpty', 'No transactions available')
            }
          </p>
        </div>
      ) : (
        <>
          <DataTable
            columns={columns}
            data={transactions}
            emptyMessage={t('transactions.empty.title', 'No transactions found')}
          />

          {/* Pagination */}
          <Pagination
            currentPage={pagination.current_page}
            lastPage={pagination.last_page}
            perPage={pagination.per_page}
            total={pagination.total}
            onPageChange={handlePageChange}
            onPerPageChange={(val) => handlePerPageChange(val)}
            itemName="transactions"
          />

          {/* Summary Bar */}
          <div className="transactions-summary-bar">
            <div className="summary-item">
              <span className="summary-label">{t('transactions.summary.total', 'Total')}:</span>
              <span className={`summary-value ${summary.total_amount >= 0 ? 'positive' : 'negative'}`}>
                {formatCurrency(summary.total_amount)}
              </span>
            </div>
            <div className="summary-divider"></div>
            <div className="summary-item">
              <span className="summary-label">{t('transactions.summary.page', 'This page')}:</span>
              <span className={`summary-value ${summary.page_amount >= 0 ? 'positive' : 'negative'}`}>
                {formatCurrency(summary.page_amount)}
              </span>
            </div>
          </div>
        </>
      )}

      {/* Add Fund Modal */}
      <AddFundModal
        isOpen={showAddFundModal}
        onClose={() => setShowAddFundModal(false)}
        onSuccess={() => {
          fetchTransactions();
        }}
      />
    </div>
  );
};

export default Transactions;
