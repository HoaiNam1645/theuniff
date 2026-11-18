import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, X } from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import DataTable from '../../components/DataTable/DataTable';
import LoadingSpinner from '../../components/LoadingSpinner/LoadingSpinner';
import Pagination from '../../components/Pagination/Pagination';
import PageHeader from '../../components/PageHeader/PageHeader';
import transactionService from '../../services/transactionService';
import { formatDateTime } from '../../utils/datetime';
import './PendingFund.css';

const PendingFund = () => {
  const { t } = useTranslation();
  const toast = useToast();

  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(null);
  const [pagination, setPagination] = useState({
    current_page: 1,
    per_page: 20,
    total: 0,
    last_page: 1
  });

  // Reject modal state
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectingId, setRejectingId] = useState(null);

  useEffect(() => {
    fetchPendingRequests();
  }, [pagination.current_page, pagination.per_page]);

  const fetchPendingRequests = async () => {
    try {
      setLoading(true);
      const response = await transactionService.getPendingRequests({
        page: pagination.current_page,
        per_page: pagination.per_page
      });

      if (response.success) {
        setRequests(response.data.transactions || []);
        const paginationData = response.data.pagination || {};
        setPagination(prev => ({
          ...prev,
          current_page: paginationData.current_page || 1,
          last_page: paginationData.last_page || 1,
          per_page: paginationData.per_page || 20,
          total: paginationData.total || 0
        }));
      }
    } catch (error) {
      console.error('Failed to fetch pending requests:', error);
      toast.error(t('fundRequests.fetchError', 'Failed to load pending requests'));
    } finally {
      setLoading(false);
    }
  };

  const handleApprove = async (transactionId) => {
    if (processing) return;

    if (!window.confirm(t('fundRequests.confirmApprove', 'Are you sure you want to approve this fund request?'))) {
      return;
    }

    try {
      setProcessing(transactionId);
      const response = await transactionService.approveRequest(transactionId);

      if (response.success) {
        toast.success(t('fundRequests.approveSuccess', 'Fund request approved successfully!'));
        fetchPendingRequests();
      } else {
        toast.error(response.message || t('fundRequests.approveFailed', 'Failed to approve request'));
      }
    } catch (error) {
      console.error('Failed to approve:', error);
      toast.error(error.response?.data?.message || t('fundRequests.approveFailed', 'Failed to approve request'));
    } finally {
      setProcessing(null);
    }
  };

  const openRejectModal = (transactionId) => {
    setRejectingId(transactionId);
    setRejectReason('');
    setShowRejectModal(true);
  };

  const handleReject = async () => {
    if (processing || !rejectingId) return;

    try {
      setProcessing(rejectingId);
      setShowRejectModal(false);

      const response = await transactionService.rejectRequest(rejectingId, rejectReason);

      if (response.success) {
        toast.success(t('fundRequests.rejectSuccess', 'Fund request rejected'));
        fetchPendingRequests();
      } else {
        toast.error(response.message || t('fundRequests.rejectFailed', 'Failed to reject request'));
      }
    } catch (error) {
      console.error('Failed to reject:', error);
      toast.error(error.response?.data?.message || t('fundRequests.rejectFailed', 'Failed to reject request'));
    } finally {
      setProcessing(null);
      setRejectingId(null);
      setRejectReason('');
    }
  };

  const handlePageChange = (page) => {
    setPagination(prev => ({ ...prev, current_page: page }));
  };

  const handlePerPageChange = (value) => {
    setPagination(prev => ({ ...prev, per_page: parseInt(value), current_page: 1 }));
  };

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('vi-VN', {
      style: 'currency',
      currency: 'VND'
    }).format(amount || 0);
  };

  const getTypeBadge = (type) => {
    const typeColors = {
      'deposit': { bg: '#dbeafe', color: '#1e40af' },
      'refund': { bg: '#d1fae5', color: '#065f46' },
    };
    const style = typeColors[type?.toLowerCase()] || { bg: '#f3f4f6', color: '#374151' };

    return (
      <span className="type-badge" style={{ backgroundColor: style.bg, color: style.color }}>
        {type}
      </span>
    );
  };

  // Define table columns
  const columns = [
    {
      header: t('fundRequests.table.id', 'ID'),
      field: 'id',
      minWidth: '80px',
      align: 'center',
      render: (row) => <strong>#{row.id}</strong>
    },
    {
      header: t('fundRequests.table.seller', 'Seller'),
      field: 'seller',
      minWidth: '150px',
      render: (row) => (
        <div className="seller-info">
          <span className="seller-username">{row.seller?.username || 'N/A'}</span>
          <span className="seller-email">{row.seller?.email || ''}</span>
        </div>
      )
    },
    {
      header: t('fundRequests.table.type', 'Type'),
      field: 'type',
      minWidth: '100px',
      align: 'center',
      render: (row) => getTypeBadge(row.type)
    },
    {
      header: t('fundRequests.table.amount', 'Amount'),
      field: 'amount',
      minWidth: '120px',
      align: 'right',
      render: (row) => (
        <strong style={{ color: '#10b981', fontSize: '15px' }}>
          {formatCurrency(row.amount)}
        </strong>
      )
    },
    {
      header: t('fundRequests.table.transactionId', 'Transaction ID'),
      field: 'transaction_id',
      minWidth: '180px',
      render: (row) => (
        <span style={{ fontFamily: 'monospace', fontSize: '12px', color: '#64748b' }}>
          {row.transaction_id || '-'}
        </span>
      )
    },
    {
      header: t('fundRequests.table.note', 'Note'),
      field: 'note',
      minWidth: '180px',
      render: (row) => (
        <span style={{ fontSize: '12px', color: '#6b7280' }} title={row.note || ''}>
          {row.note ? (row.note.length > 30 ? row.note.substring(0, 30) + '...' : row.note) : '-'}
        </span>
      )
    },
    {
      header: t('fundRequests.table.date', 'Date'),
      field: 'created_at',
      minWidth: '150px',
      render: (row) => formatDateTime(row.created_at)
    },
    {
      header: t('fundRequests.table.actions', 'Actions'),
      field: 'actions',
      minWidth: '200px',
      align: 'center',
      render: (row) => (
        <div className="action-buttons">
          <button
            className="btn-approve"
            onClick={() => handleApprove(row.id)}
            disabled={processing === row.id}
          >
            {processing === row.id ? '...' : <Check size={16} />} {t('fundRequests.approve', 'Approve')}
          </button>
          <button
            className="btn-reject"
            onClick={() => openRejectModal(row.id)}
            disabled={processing === row.id}
          >
            <X size={16} /> {t('fundRequests.reject', 'Reject')}
          </button>
        </div>
      )
    },
  ];

  return (
    <div className="page-container pending-fund-page">
      {/* Header */}
      <PageHeader
        title={t('fundRequests.title', 'Pending Fund Requests')}
        subtitle={pagination.total > 0
          ? t('fundRequests.showing', 'Showing {{count}} pending request(s)', { count: pagination.total })
          : t('fundRequests.subtitle', 'Review and approve fund deposit requests from sellers')
        }
      />

      {/* Content */}
      {loading ? (
        <div className="pending-fund-loading">
          <LoadingSpinner />
          <p style={{ marginTop: '16px', color: '#6b7280' }}>
            {t('common.loading', 'Loading...')}
          </p>
        </div>
      ) : requests.length === 0 ? (
        <div className="pending-fund-empty">
          <h2>{t('fundRequests.noRequests', 'No pending requests')}</h2>
          <p>{t('fundRequests.allCaught', 'All fund requests have been processed.')}</p>
        </div>
      ) : (
        <>
          <DataTable
            columns={columns}
            data={requests}
            emptyMessage={t('fundRequests.noRequests', 'No pending requests')}
          />

          {/* Pagination */}
          <Pagination
            currentPage={pagination.current_page}
            lastPage={pagination.last_page}
            perPage={pagination.per_page}
            total={pagination.total}
            onPageChange={handlePageChange}
            onPerPageChange={(val) => handlePerPageChange(val)}
            itemName="requests"
          />
        </>
      )}

      {/* Reject Modal */}
      {showRejectModal && (
        <div className="reject-modal-overlay" onClick={() => setShowRejectModal(false)}>
          <div className="reject-modal" onClick={(e) => e.stopPropagation()}>
            <h3>{t('fundRequests.rejectModal.title', 'Reject Fund Request')}</h3>
            <p>{t('fundRequests.rejectModal.subtitle', 'Please provide a reason for rejection (optional)')}</p>
            <textarea
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder={t('fundRequests.rejectModal.placeholder', 'Enter rejection reason...')}
              rows={3}
            />
            <div className="reject-modal-actions">
              <button className="btn-cancel" onClick={() => setShowRejectModal(false)}>
                {t('common.cancel', 'Cancel')}
              </button>
              <button className="btn-confirm-reject" onClick={handleReject}>
                {t('fundRequests.rejectModal.confirm', 'Confirm Reject')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PendingFund;
