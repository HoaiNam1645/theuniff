import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Plus, SquarePen, Store as StoreIcon } from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import DataTable from '../../components/DataTable/DataTable';
import LoadingSpinner from '../../components/LoadingSpinner/LoadingSpinner';
import CreateStoreModal from '../../components/CreateStoreModal/CreateStoreModal';
import EditStoreModal from '../../components/EditStoreModal/EditStoreModal';
import Pagination from '../../components/Pagination/Pagination';
import storeService from '../../services/storeService';
import authService from '../../services/authService';
import './Stores.css';
import PageHeader from '../../components/PageHeader/PageHeader';
import { formatDate } from '../../utils/datetime';

const Stores = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();
  const [stores, setStores] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [userRole, setUserRole] = useState(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [selectedStore, setSelectedStore] = useState(null);

  // Pagination
  const [pagination, setPagination] = useState({
    current_page: 1,
    last_page: 1,
    per_page: 10,
    total: 0
  });

  // Filters
  const [filters, setFilters] = useState({
    search: '',
    status: '',
  });

  useEffect(() => {
    // Get current user role
    const currentUser = authService.getUser();
    if (currentUser && currentUser.role) {
      const roleName = currentUser.role.name || currentUser.role;
      setUserRole(roleName);
    }
  }, []);

  useEffect(() => {
    fetchStores();
  }, [pagination.current_page, pagination.per_page, filters]);

  const fetchStores = async () => {
    try {
      setLoading(true);
      setError(null);

      const params = {
        page: pagination.current_page,
        per_page: pagination.per_page,
        ...filters
      };

      const response = await storeService.getStoresList(params);

      if (response.success && response.data) {
        setStores(response.data.stores || []);

        const paginationData = response.data.pagination || {};
        setPagination({
          current_page: paginationData.current_page || 1,
          last_page: paginationData.last_page || 1,
          per_page: paginationData.per_page || 10,
          total: paginationData.total || 0
        });
      }
    } catch (err) {
      console.error('Failed to load stores:', err);
      setError(err.response?.data?.message || t('stores.failedToLoad', 'Failed to load stores'));
    } finally {
      setLoading(false);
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

  const getStatusBadge = (status) => {
    const statusMap = {
      'Active': { className: 'active', label: t('stores.status.active', 'Active') },
      'Unconfirmed': { className: 'unconfirmed', label: t('stores.status.unconfirmed', 'Unconfirmed') },
      'Banned': { className: 'banned', label: t('stores.status.banned', 'Banned') }
    };

    const statusInfo = statusMap[status] || statusMap['Unconfirmed'];
    return (
      <span className={`status-badge ${statusInfo.className}`}>
        {statusInfo.label}
      </span>
    );
  };

  // Define table columns
  const columns = [
    {
      header: t('stores.columns.id', 'ID'),
      field: 'id',
      minWidth: '80px',
      align: 'center',
      render: (store) => <strong>#{store.id}</strong>
    },
    {
      header: t('stores.columns.user', 'User'),
      field: 'user',
      minWidth: '200px',
      render: (store) => (
        <div className="user-info">
          <span className="user-username">{store.user?.username || 'N/A'}</span>
          <span className="user-email">{store.user?.email || 'N/A'}</span>
        </div>
      )
    },
    {
      header: t('stores.columns.storeName', 'Store Name'),
      field: 'name',
      minWidth: '200px',
      render: (store) => <strong>{store.name}</strong>
    },
    {
      header: t('stores.columns.status', 'Status'),
      field: 'status',
      minWidth: '120px',
      align: 'center',
      render: (store) => getStatusBadge(store.status)
    },
    {
      header: t('stores.columns.createdAt', 'Created At'),
      field: 'created_at',
      minWidth: '150px',
      align: 'center',
      render: (store) => formatDate(store.created_at, { day: 'numeric' })
    },
    {
      header: t('stores.columns.actions', 'Actions'),
      field: 'actions',
      minWidth: '100px',
      align: 'center',
      render: (store) => (
        <div className="action-buttons">
          <button
            className="btn-action btn-edit"
            onClick={(e) => {
              e.stopPropagation();
              setSelectedStore(store);
              setShowEditModal(true);
            }}
            title={t('stores.editStore', 'Edit Store')}
          >
            <SquarePen size={18} />
          </button>
        </div>
      )
    }
  ];

  return (
    <div className="stores-container">
      {/* Header */}
      <PageHeader
        title={t('stores.title', 'Stores Management')}
        subtitle={pagination.total > 0 ? `${pagination.total} ${t('stores.totalStores', 'total stores')}` : t('stores.subtitle', 'Manage all stores')}
      >
        {(userRole === 'Admin' || userRole === 'Seller') && (
          <button
            className="btn-add-store"
            onClick={() => setShowCreateModal(true)}
          >
            <Plus size={16} />
            {t('stores.addStore', 'Add New Store')}
          </button>
        )}
      </PageHeader>

      {/* Filters */}
      <div className="stores-filters">
        <div className="filter-group">
          <input
            type="text"
            placeholder={t('stores.searchPlaceholder', 'Search by store name, username, or email...')}
            className="filter-input search-input"
            value={filters.search}
            onChange={(e) => handleFilterChange('search', e.target.value)}
          />
        </div>

        <div className="filter-group">
          <select
            className="filter-select"
            value={filters.status}
            onChange={(e) => handleFilterChange('status', e.target.value)}
          >
            <option value="">{t('stores.allStatus', 'All Status')}</option>
            <option value="Active">{t('stores.status.active', 'Active')}</option>
            <option value="Unconfirmed">{t('stores.status.unconfirmed', 'Unconfirmed')}</option>
            <option value="Banned">{t('stores.status.banned', 'Banned')}</option>
          </select>
        </div>
      </div>

      {/* Content */}
      {error && (
        <div className="alert alert-error" style={{
          padding: '12px 16px',
          backgroundColor: '#fee2e2',
          color: '#991b1b',
          borderRadius: '8px',
          marginBottom: '16px'
        }}>
          <strong>Error:</strong> {error}
        </div>
      )}

      {loading ? (
        <div className="loading-container">
          <LoadingSpinner />
          <p>{t('stores.loading', 'Loading stores...')}</p>
        </div>
      ) : stores.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon"><StoreIcon size={24} /></div>
          <h2>{t('stores.noStores', 'No stores found')}</h2>
          {filters.search || filters.status ? (
            <>
              <p>{t('manageStock.adjustFilters', 'Try adjusting your filters')}</p>
              <button
                className="btn btn-secondary"
                onClick={() => setFilters({ search: '', status: '' })}
                style={{
                  padding: '10px 20px',
                  backgroundColor: '#f3f4f6',
                  border: 'none',
                  borderRadius: '8px',
                  cursor: 'pointer',
                  fontWeight: '500'
                }}
              >
                {t('shortageReport.clearFilters', 'Clear Filters')}
              </button>
            </>
          ) : (
            <p>{t('stores.noStoresAvailable', 'No stores available')}</p>
          )}
        </div>
      ) : (
        <>
          {/* Table */}
          <DataTable
            columns={columns}
            data={stores}
            emptyMessage={t('stores.noStores', 'No stores found')}
          />

          {/* Pagination */}
          <Pagination
            currentPage={pagination.current_page}
            lastPage={pagination.last_page}
            perPage={pagination.per_page}
            total={pagination.total}
            onPageChange={handlePageChange}
            onPerPageChange={(val) => handlePerPageChange(val)}
            itemName="stores"
          />
        </>
      )}

      {/* Create Store Modal */}
      <CreateStoreModal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        onSuccess={() => {
          fetchStores(); // Refresh the list
        }}
        currentUser={authService.getUser()}
      />

      {/* Edit Store Modal */}
      <EditStoreModal
        isOpen={showEditModal}
        onClose={() => {
          setShowEditModal(false);
          setSelectedStore(null);
        }}
        onSuccess={() => {
          fetchStores(); // Refresh the list
        }}
        store={selectedStore}
        currentUser={authService.getUser()}
      />
    </div>
  );
};

export default Stores;
