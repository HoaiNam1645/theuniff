import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Ticket } from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import DataTable from '../../components/DataTable/DataTable';
import LoadingSpinner from '../../components/LoadingSpinner/LoadingSpinner';
import Pagination from '../../components/Pagination/Pagination';
import supportService from '../../services/supportService';
import authService from '../../services/authService';
import echo from '../../config/echo';
import { formatDateTime } from '../../utils/datetime';
import './Tickets.css';
import PageHeader from '../../components/PageHeader/PageHeader';

const Tickets = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [userRole, setUserRole] = useState(null);
  const [currentUser, setCurrentUser] = useState(null);
  const [sellers, setSellers] = useState([]);
  const [supports, setSupports] = useState([]);

  // Active tab
  const [activeTab, setActiveTab] = useState('all');

  // Pagination
  const [pagination, setPagination] = useState({
    current_page: 1,
    last_page: 1,
    per_page: 20,
    total: 0
  });

  // Filters
  const [filters, setFilters] = useState({
    ticket_id: '',
    order_id: '',
    subject: '',
    seller_id: '',
    support_id: '',
  });

  // Memoize fetchTickets to use in WebSocket callback
  const fetchTickets = useCallback(async () => {
    try {
      setLoading(true);

      const params = {
        page: pagination.current_page,
        per_page: pagination.per_page,
        ...filters
      };

      // Add status filter based on active tab
      if (activeTab === 'new') {
        params.status = 0;
      } else if (activeTab === 'solved') {
        params.status = 1;
      }

      const response = await supportService.getTickets(params);

      if (response.success && response.data) {
        setTickets(response.data.tickets || []);

        const paginationData = response.data.pagination || {};
        setPagination(prev => ({
          ...prev,
          current_page: paginationData.current_page || 1,
          last_page: paginationData.last_page || 1,
          per_page: paginationData.per_page || 20,
          total: paginationData.total || 0
        }));
      }
    } catch (err) {
      console.error('Failed to load tickets:', err);
      toast.error(t('tickets.messages.loadFailed', 'Failed to load tickets'));
    } finally {
      setLoading(false);
    }
  }, [pagination.current_page, pagination.per_page, filters, activeTab, toast]);

  useEffect(() => {
    // Get current user role
    const user = authService.getUser();
    if (user && user.role) {
      const roleName = user.role.name || user.role;
      setUserRole(roleName);
      setCurrentUser(user);

      // Load sellers and supports for Admin/Support
      if (roleName === 'Admin' || roleName === 'Support') {
        fetchSellers();
        fetchSupports();
      }
    }
  }, []);

  // Subscribe to WebSocket for real-time updates
  useEffect(() => {
    const channel = echo.private('tickets');

    channel
      .listen('.ticket.created', (data) => {
        console.log('New ticket created:', data);

        // Show toast notification
        toast.info(`New ticket #${data.ticket.id}: ${data.ticket.subject}`);

        // Refresh tickets list to include the new ticket
        fetchTickets();
      })
      .listen('.ticket.updated', (data) => {
        console.log('Ticket updated:', data);

        // Update the ticket in the current list without full reload
        setTickets(prevTickets => {
          return prevTickets.map(ticket => {
            if (ticket.id === data.ticket.id) {
              return {
                ...ticket,
                status: data.ticket.status,
                last_reply: data.ticket.last_reply,
                updated_at: data.ticket.updated_at,
                user_reply: data.ticket.user_reply
              };
            }
            return ticket;
          });
        });
      })
      .error((error) => {
        console.error('WebSocket tickets channel error:', error);
      });

    // Cleanup: leave channel when component unmounts
    return () => {
      channel.stopListening('.ticket.created');
      channel.stopListening('.ticket.updated');
      echo.leave('tickets');
    };
  }, [toast, fetchTickets]);

  useEffect(() => {
    fetchTickets();
  }, [fetchTickets]);

  const fetchSellers = async () => {
    try {
      const response = await supportService.getSellers();
      if (response.success && response.data) {
        setSellers(response.data);
      }
    } catch (error) {
      console.error('Failed to load sellers:', error);
    }
  };

  const fetchSupports = async () => {
    try {
      const response = await supportService.getSupports();
      if (response.success && response.data) {
        setSupports(response.data);
      }
    } catch (error) {
      console.error('Failed to load supports:', error);
    }
  };



  const handleFilterChange = (key, value) => {
    setFilters(prev => ({ ...prev, [key]: value }));
    setPagination(prev => ({ ...prev, current_page: 1 }));
  };

  const handlePageChange = (page) => {
    setPagination(prev => ({ ...prev, current_page: page }));
  };

  const handlePerPageChange = (value) => {
    setPagination(prev => ({ ...prev, per_page: parseInt(value), current_page: 1 }));
  };

  const handleTabChange = (tab) => {
    setActiveTab(tab);
    setPagination(prev => ({ ...prev, current_page: 1 }));
  };

  const handleUpdateStatus = async (ticketId, newStatus) => {
    try {
      const response = await supportService.updateTicketStatus(ticketId, newStatus);
      if (response.success) {
        toast.success(t('tickets.messages.statusUpdated', 'Ticket status updated successfully!'));
        fetchTickets();
      }
    } catch (error) {
      console.error('Failed to update status:', error);
      toast.error(t('tickets.messages.statusUpdateFailed', 'Failed to update ticket status'));
    }
  };

  const getStatusBadge = (status) => {
    const isNew = status === 0;
    return (
      <span style={{
        padding: '4px 12px',
        borderRadius: '12px',
        fontSize: '11px',
        fontWeight: '600',
        textTransform: 'uppercase',
        backgroundColor: isNew ? '#fef3c7' : '#d1fae5',
        color: isNew ? '#92400e' : '#065f46'
      }}>
        {isNew ? t('tickets.status.new', 'New') : t('tickets.status.solved', 'Solved')}
      </span>
    );
  };

  // Define table columns
  const columns = [
    {
      header: t('tickets.columns.id', 'ID'),
      field: 'id',
      minWidth: '80px',
      align: 'center',
      render: (ticket) => <strong>#{ticket.id}</strong>
    },
    {
      header: t('tickets.columns.orderId', 'Order ID'),
      field: 'order',
      minWidth: '120px',
      // Hien MA DON that (orders.id) thay cho order_stt — xem chu thich
      // cung loai o Transactions.jsx
      render: (ticket) => ticket.order ? (ticket.order.id ?? ticket.order.order_stt) : 'N/A'
    },
    {
      header: t('tickets.columns.subject', 'Subject'),
      field: 'subject',
      minWidth: '200px',
      render: (ticket) => (
        <div style={{
          maxWidth: '300px',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap'
        }}>
          {ticket.subject}
        </div>
      )
    },
    {
      header: t('tickets.columns.status', 'Status'),
      field: 'status',
      minWidth: '100px',
      align: 'center',
      render: (ticket) => getStatusBadge(ticket.status)
    },
    {
      header: t('tickets.columns.userReply', 'User Reply'),
      field: 'user_reply',
      minWidth: '120px',
      render: (ticket) => ticket.user_reply ? ticket.user_reply.username : 'N/A'
    },
    {
      header: t('tickets.columns.lastReply', 'Last Reply'),
      field: 'last_reply',
      minWidth: '200px',
      render: (ticket) => (
        <div style={{
          maxWidth: '250px',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap'
        }}>
          {ticket.last_reply || t('tickets.detail.noMessages', 'No messages')}
        </div>
      )
    },
    ...(userRole === 'Admin' || userRole === 'Support' ? [{
      header: t('tickets.columns.owner', 'Owner'),
      field: 'owner',
      minWidth: '120px',
      render: (ticket) => ticket.owner ? ticket.owner.username : 'N/A'
    }] : []),
    {
      header: t('tickets.columns.updated', 'Updated'),
      field: 'updated_at',
      minWidth: '150px',
      render: (ticket) => formatDateTime(ticket.updated_at)
    },
    {
      header: t('tickets.columns.actions', 'Actions'),
      field: 'actions',
      minWidth: '150px',
      align: 'center',
      render: (ticket) => (
        <div style={{ display: 'flex', gap: '8px', justifyContent: 'center' }}>
          <button
            onClick={() => navigate(`/tickets/${ticket.id}`)}
            style={{
              padding: '6px 12px',
              background: '#667eea',
              color: 'white',
              border: 'none',
              borderRadius: '6px',
              fontSize: '12px',
              fontWeight: '600',
              cursor: 'pointer'
            }}
          >
            {t('tickets.view', 'View')}
          </button>
          {ticket.status === 0 && (
            <button
              onClick={() => handleUpdateStatus(ticket.id, 1)}
              style={{
                padding: '6px 12px',
                background: '#10b981',
                color: 'white',
                border: 'none',
                borderRadius: '6px',
                fontSize: '12px',
                fontWeight: '600',
                cursor: 'pointer'
              }}
            >
              {t('tickets.solve', 'Solve')}
            </button>
          )}
        </div>
      )
    },
  ];

  return (
    <div className="tickets-page">
      {/* Header */}
      <PageHeader
        title={t('tickets.title', 'Support Tickets')}
        subtitle={pagination.total > 0
          ? t('tickets.subtitleCoords', { total: pagination.total, defaultValue: `${pagination.total} total tickets` })
          : t('tickets.subtitle', 'Manage support tickets')
        }
      />

      {/* Quick Tabs */}
      <div className="tickets-tabs">
        <button
          onClick={() => handleTabChange('all')}
          className={`tickets-tab-btn ${activeTab === 'all' ? 'active' : ''}`}
        >
          {t('tickets.tabs.all', 'All Tickets')}
        </button>
        <button
          onClick={() => handleTabChange('new')}
          className={`tickets-tab-btn ${activeTab === 'new' ? 'active' : ''}`}
        >
          {t('tickets.tabs.new', 'New')}
        </button>
        <button
          onClick={() => handleTabChange('solved')}
          className={`tickets-tab-btn ${activeTab === 'solved' ? 'active' : ''}`}
        >
          {t('tickets.tabs.solved', 'Solved')}
        </button>
      </div>

      {/* Advanced Filters */}
      <div className="tickets-filters">
        <input
          type="text"
          value={filters.ticket_id}
          onChange={(e) => handleFilterChange('ticket_id', e.target.value)}
          placeholder={t('tickets.filters.ticketId', 'Ticket ID')}
        />

        <input
          type="text"
          value={filters.order_id}
          onChange={(e) => handleFilterChange('order_id', e.target.value)}
          placeholder={t('tickets.filters.orderId', 'Order ID')}
        />

        <input
          type="text"
          value={filters.subject}
          onChange={(e) => handleFilterChange('subject', e.target.value)}
          placeholder={t('tickets.filters.subject', 'Subject')}
        />

        {(userRole === 'Admin' || userRole === 'Support') && (
          <select
            value={filters.seller_id}
            onChange={(e) => handleFilterChange('seller_id', e.target.value)}
          >
            <option value="">{t('tickets.filters.allSellers', 'All Sellers')}</option>
            {sellers.map(seller => (
              <option key={seller.id} value={seller.id}>
                {seller.username}
              </option>
            ))}
          </select>
        )}

        {userRole === 'Admin' && (
          <select
            value={filters.support_id}
            onChange={(e) => handleFilterChange('support_id', e.target.value)}
          >
            <option value="">{t('tickets.filters.allSupport', 'All Support')}</option>
            {supports.map(support => (
              <option key={support.id} value={support.id}>
                {support.username}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Content */}
      {loading ? (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '60px 20px' }}>
          <LoadingSpinner />
          <p style={{ marginTop: '16px', color: '#6b7280' }}>Đang tải yêu cầu hỗ trợ...</p>
        </div>
      ) : tickets.length === 0 ? (
        <div className="panel panel-pad" style={{ textAlign: 'center' }}>
          <div style={{ marginBottom: '16px', color: '#9ca3af' }}><Ticket size={24} /></div>
          <h2 style={{ fontSize: '20px', fontWeight: '600', color: '#1f2937', marginBottom: '8px' }}>
            {t('tickets.noTickets.title', 'No tickets found')}
          </h2>
          <p style={{ color: '#6b7280', fontSize: '14px' }}>
            {Object.values(filters).some(v => v) || activeTab !== 'all'
              ? t('tickets.noTickets.descriptionFiltered', 'Try adjusting your filters')
              : t('tickets.noTickets.descriptionEmpty', 'No tickets available')
            }
          </p>
        </div>
      ) : (
        <>
          <DataTable
            columns={columns}
            data={tickets}
            emptyMessage={t('tickets.noTickets.title', 'No tickets found')}
          />

          {/* Pagination */}
          <Pagination
            currentPage={pagination.current_page}
            lastPage={pagination.last_page}
            perPage={pagination.per_page}
            total={pagination.total}
            onPageChange={handlePageChange}
            onPerPageChange={(val) => handlePerPageChange(val)}
            itemName="tickets"
          />
        </>
      )}
    </div>
  );
};

export default Tickets;

