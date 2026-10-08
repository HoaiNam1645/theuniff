import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Eye, SquarePen, Trash2, PlusCircle, Plus, X } from 'lucide-react';
import api from '../../config/api';
import DataTable from '../../components/DataTable/DataTable';
import Pagination from '../../components/Pagination/Pagination';
import './Users.css';
import PageHeader from '../../components/PageHeader/PageHeader';
import { formatDate } from '../../utils/datetime';

const Users = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [users, setUsers] = useState([]);
  const [pagination, setPagination] = useState({
    current_page: 1,
    last_page: 1,
    per_page: 10,
    total: 0
  });

  const [filters, setFilters] = useState({
    search: '',
    status: '',
    role_id: '',
    tier: ''
  });

  const [roles, setRoles] = useState([
    { id: 1, name: t('users.roles.admin', 'Admin') }
  ]);

  const tiers = [
    { id: 0, name: t('users.tiers.silver', 'Silver') },
    { id: 1, name: t('users.tiers.gold', 'Gold') },
    { id: 2, name: t('users.tiers.platinum', 'Platinum') },
    { id: 3, name: t('users.tiers.diamond', 'Diamond') }
  ];

  // Add Fund Modal State
  const [showAddFundModal, setShowAddFundModal] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);
  const [sellers, setSellers] = useState([]);
  const [loadingSellers, setLoadingSellers] = useState(false);
  const [addFundData, setAddFundData] = useState({
    amount: '',
    type: 'Deposit',
    note: ''
  });
  const [isAddingFund, setIsAddingFund] = useState(false);

  useEffect(() => {
    fetchUsers();
  }, [pagination.current_page, filters]);

  useEffect(() => {
    const fetchRoles = async () => {
      try {
        const response = await api.get('/users/roles');
        if (response.data.status && response.data.data) {
          setRoles(response.data.data);
        }
      } catch (error) {
        console.error('Failed to fetch roles:', error);
      }
    };

    fetchRoles();
  }, []);

  const fetchUsers = async () => {
    try {
      const params = {
        page: pagination.current_page,
        per_page: pagination.per_page,
        ...filters
      };

      const response = await api.get('/users', { params });

      if (response.data.status) {
        setUsers(response.data.data.data);
        setPagination({
          current_page: response.data.data.current_page,
          last_page: response.data.data.last_page,
          per_page: response.data.data.per_page,
          total: response.data.data.total
        });
      }
    } catch (error) {
      alert(t('users.messages.loadFailed', 'Failed to load user information'));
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
    setPagination(prev => ({ ...prev, per_page: value, current_page: 1 }));
  };

  const handleDelete = async (id) => {
    if (!window.confirm(t('users.messages.deleteConfirm', 'Are you sure you want to delete this user?'))) {
      return;
    }

    try {
      const response = await api.delete(`/users/${id}`);
      if (response.data.status) {
        alert(t('users.messages.deleteSuccess', 'User deleted successfully'));
        fetchUsers();
      } else {
        alert(response.data.message || t('users.messages.deleteFailed', 'Failed to delete user'));
      }
    } catch (error) {
      alert(t('users.messages.error', 'An error occurred'));
    }
  };

  // Add Fund Functions
  const handleOpenAddFund = async () => {
    setSelectedUser(null);
    setAddFundData({ amount: '', type: 'Deposit', note: '' });
    setShowAddFundModal(true);

    // Fetch sellers list
    setLoadingSellers(true);
    try {
      // Role ID 2 = Seller. Fetch 100 sellers for dropdown
      const response = await api.get('/users', { params: { role_id: 2, per_page: 100 } });
      if (response.data.status) {
        setSellers(response.data.data.data);
      }
    } catch (error) {
      console.error('Failed to fetch sellers', error);
    } finally {
      setLoadingSellers(false);
    }
  };

  const handleCloseAddFund = () => {
    setShowAddFundModal(false);
    setSelectedUser(null);
    setAddFundData({ amount: '', type: 'Deposit', note: '' });
    setSellers([]);
  };

  const handleAddFund = async () => {
    if (!selectedUser) {
      alert(t('users.messages.selectSellerRequired', 'Please select a seller'));
      return;
    }
    if (!addFundData.amount || parseFloat(addFundData.amount) <= 0) {
      alert(t('users.messages.invalidAmount', 'Please enter a valid amount'));
      return;
    }

    setIsAddingFund(true);
    try {
      const response = await api.post(`/users/${selectedUser.id}/add-fund`, {
        type: addFundData.type,
        amount: parseFloat(addFundData.amount),
        note: addFundData.note || `Admin deposit to ${selectedUser.username}`
      });

      if (response.data.status) {
        const isDeduction = addFundData.type === 'Withdraw';
        const actionText = isDeduction ? 'deducted' : 'added';
        // Simple alert translation with parameter replacement
        alert(t('users.messages.fundSuccess', {
          action: actionText,
          amount: addFundData.amount,
          direction: isDeduction ? 'from' : 'to',
          user: selectedUser.username,
          balance: response.data.data.new_balance,
          defaultValue: `Successfully ${actionText} $${addFundData.amount} ${isDeduction ? 'from' : 'to'} ${selectedUser.username}'s wallet!\nNew balance: $${response.data.data.new_balance}`
        }));

        handleCloseAddFund();
        fetchUsers(); // Refresh list
      } else {
        alert(response.data.message || t('users.messages.fundFailed', 'Failed to add fund'));
      }
    } catch (error) {
      alert(error.response?.data?.message || t('users.messages.error', 'An error occurred'));
    } finally {
      setIsAddingFund(false);
    }
  };

  const getStatusBadge = (status) => {
    const statusMap = {
      'Active': { className: 'active', label: t('users.status.active', 'Active') },
      'Unconfirmed': { className: 'unconfirmed', label: t('users.status.unconfirmed', 'Unconfirmed') },
      'Banned': { className: 'banned', label: t('users.status.banned', 'Banned') }
    };

    const statusInfo = statusMap[status] || statusMap['Unconfirmed'];
    return (
      <span className={`status-badge ${statusInfo.className}`}>
        {statusInfo.label}
      </span>
    );
  };

  const getTierBadge = (tier) => {
    const tierColors = {
      0: 'silver',
      1: 'gold',
      2: 'platinum',
      3: 'diamond'
    };
    const tierNames = {
      0: t('users.tiers.silver', 'Silver'),
      1: t('users.tiers.gold', 'Gold'),
      2: t('users.tiers.platinum', 'Platinum'),
      3: t('users.tiers.diamond', 'Diamond')
    };
    return (
      <span className={`tier-badge ${tierColors[tier] || 'silver'}`}>
        {tierNames[tier] || 'Silver'}
      </span>
    );
  };

  const formatCurrency = (value) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD'
    }).format(value || 0);
  };

  // Define table columns
  const columns = [
    {
      header: t('users.columns.username', 'Username'),
      field: 'username',
      minWidth: '150px',
      render: (user) => (
        <div className="user-avatar-wrapper">
          {user.profile?.avatar ? (
            <img
              src={user.profile.avatar}
              alt={user.username}
              className="user-avatar-small"
            />
          ) : (
            <div className="user-avatar-placeholder">
              {user.username?.charAt(0).toUpperCase()}
            </div>
          )}
          <span>{user.username}</span>
        </div>
      )
    },
    {
      header: t('users.columns.fullName', 'Full Name'),
      field: 'full_name',
      minWidth: '150px',
      render: (user) => (
        user.profile?.first_name || user.profile?.last_name
          ? `${user.profile.first_name || ''} ${user.profile.last_name || ''}`.trim()
          : 'N/A'
      )
    },
    {
      header: t('users.columns.role', 'Role'),
      field: 'role',
      minWidth: '100px',
      align: 'center',
      render: (user) => (
        <span className="role-badge">
          {user.role?.display_name || user.role?.name || 'N/A'}
        </span>
      )
    },
    {
      header: t('users.columns.email', 'Email'),
      field: 'email',
      minWidth: '200px'
    },
    {
      header: t('users.columns.balance', 'Balance'),
      field: 'balance',
      minWidth: '120px',
      align: 'right',
      render: (user) => (
        <span className={`balance-value ${(user.profile?.wallet_balance || 0) < 0 ? 'negative' : ''}`}>
          {formatCurrency(user.profile?.wallet_balance)}
        </span>
      )
    },
    {
      header: t('users.columns.tier', 'Tier'),
      field: 'tier',
      minWidth: '100px',
      align: 'center',
      render: (user) => getTierBadge(user.profile?.private_seller || 0)
    },
    {
      header: t('users.columns.registrationDate', 'Registration Date'),
      field: 'created_at',
      minWidth: '150px',
      align: 'center',
      render: (user) => formatDate(user.created_at, { day: 'numeric' })
    },
    {
      header: t('users.columns.status', 'Status'),
      field: 'status',
      minWidth: '120px',
      align: 'center',
      render: (user) => getStatusBadge(user.status)
    },
    {
      header: t('users.columns.actions', 'Actions'),
      field: 'actions',
      minWidth: '150px', // Reduced width as button removed
      align: 'center',
      render: (user) => (
        <div className="action-buttons">
          <button
            className="btn-action btn-view"
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/systems/users/${user.id}`);
            }}
            title={t('users.viewTitle', 'View Details')}
          >
            <Eye size={18} />
          </button>
          <button
            className="btn-action btn-edit"
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/systems/users/${user.id}/edit`);
            }}
            title={t('users.editTitle', 'Edit')}
          >
            <SquarePen size={18} />
          </button>
          <button
            className="btn-action btn-delete"
            onClick={(e) => {
              e.stopPropagation();
              handleDelete(user.id);
            }}
            title="Delete"
          >
            <Trash2 size={18} />
          </button>
        </div>
      )
    }
  ];

  return (
    <div className="users-container">
      <PageHeader title={t('users.title', 'User Management')}>
        <div className="header-actions" style={{ display: 'flex', gap: '12px' }}>
          <button
            className="btn-add-fund"
            onClick={handleOpenAddFund}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '12px 24px',
              border: 'none',
              borderRadius: '8px',
              fontSize: '14px',
              fontWeight: '600',
              cursor: 'pointer'
            }}
          >
            <PlusCircle size={18} />
            {t('users.addFund', 'Add Fund')}
          </button>
          <button
            className="btn-add-user"
            onClick={() => navigate('/systems/users/create')}
          >
            <Plus size={18} />
            {t('users.addNew', 'Add New User')}
          </button>
        </div>
      </PageHeader>

      {/* Filters */}
      <div className="users-filters">
        <div className="filter-group">
          <input
            type="text"
            placeholder={t('users.filters.search', 'Search by name, email, username...')}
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
            <option value="">{t('users.filters.allStatus', 'All Status')}</option>
            <option value="Active">{t('users.status.active', 'Active')}</option>
            <option value="Unconfirmed">{t('users.status.unconfirmed', 'Unconfirmed')}</option>
            <option value="Banned">{t('users.status.banned', 'Banned')}</option>
          </select>
        </div>

        <div className="filter-group">
          <select
            className="filter-select"
            value={filters.role_id}
            onChange={(e) => handleFilterChange('role_id', e.target.value)}
          >
            <option value="">{t('users.filters.allRoles', 'All Roles')}</option>
            {roles.map(role => (
              <option key={role.id} value={role.id}>{role.name}</option>
            ))}
          </select>
        </div>

        <div className="filter-group">
          <select
            className="filter-select"
            value={filters.tier}
            onChange={(e) => handleFilterChange('tier', e.target.value)}
          >
            <option value="">{t('users.filters.allTiers', 'All Tiers')}</option>
            {tiers.map(tier => (
              <option key={tier.id} value={tier.id}>{tier.name}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Table */}
      <DataTable
        columns={columns}
        data={users}
        emptyMessage={t('users.messages.notFound', 'No users found')}
      />

      {/* Pagination */}
      <Pagination
        currentPage={pagination.current_page}
        lastPage={pagination.last_page}
        perPage={pagination.per_page}
        total={pagination.total}
        onPageChange={handlePageChange}
        onPerPageChange={handlePerPageChange}
        itemName="users"
      />

      {/* Add Fund Modal */}
      {showAddFundModal && (
        <div className="modal-overlay" onClick={handleCloseAddFund}>
          <div className="modal-content add-fund-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{t('users.addFundModal.title', 'Add Fund to Seller')}</h3>
              <button className="modal-close" onClick={handleCloseAddFund} aria-label="Close"><X size={18} /></button>
            </div>
            <div className="modal-body">
              {/* Select User Dropdown */}
              <div className="form-group">
                <label>{t('users.addFundModal.selectSeller', 'Select Seller')}</label>
                {loadingSellers ? (
                  <div style={{ color: '#666', fontSize: '14px', padding: '8px' }}>{t('users.addFundModal.loadingSellers', 'Loading sellers...')}</div>
                ) : (
                  <select
                    value={selectedUser?.id || ''}
                    onChange={(e) => {
                      const user = sellers.find(s => s.id === parseInt(e.target.value));
                      setSelectedUser(user || null);
                    }}
                  >
                    <option value="">{t('users.addFundModal.selectPlaceholder', '-- Select a seller --')}</option>
                    {sellers.map(seller => (
                      <option key={seller.id} value={seller.id}>
                        {seller.username} ({formatCurrency(seller.profile?.wallet_balance)})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {selectedUser && (
                <div className="current-balance">
                  <span>{t('users.addFundModal.currentBalance', 'Current Balance')} ({selectedUser.username}):</span>
                  <strong className={selectedUser.profile?.wallet_balance < 0 ? 'negative' : ''}>
                    {formatCurrency(selectedUser.profile?.wallet_balance)}
                  </strong>
                </div>
              )}

              <div className="form-group">
                <label>{t('users.addFundModal.type', 'Type')}</label>
                <select
                  value={addFundData.type}
                  onChange={(e) => setAddFundData(prev => ({ ...prev, type: e.target.value }))}
                >
                  <option value="Deposit">{t('users.addFundModal.deposit', 'Deposit (+)')}</option>
                  <option value="Withdraw">{t('users.addFundModal.withdraw', 'Withdraw (-)')}</option>
                </select>
              </div>

              <div className="form-group">
                <label>{t('users.addFundModal.amount', 'Amount')} ($)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  placeholder={t('users.addFundModal.enterAmount', 'Enter amount')}
                  value={addFundData.amount}
                  onChange={(e) => setAddFundData(prev => ({ ...prev, amount: e.target.value }))}
                />
              </div>

              <div className="form-group">
                <label>{t('users.addFundModal.note', 'Note')} ({t('users.form.optional', 'optional')})</label>
                <input
                  type="text"
                  placeholder={t('users.addFundModal.notePlaceholder', 'e.g. Monthly deposit')}
                  value={addFundData.note}
                  onChange={(e) => setAddFundData(prev => ({ ...prev, note: e.target.value }))}
                />
              </div>

              {addFundData.amount && selectedUser && (
                <div className="new-balance-preview">
                  <span>{t('users.addFundModal.newBalance', 'New Balance')}:</span>
                  <strong>
                    {(() => {
                      const current = parseFloat(selectedUser.profile?.wallet_balance || 0);
                      const amount = parseFloat(addFundData.amount || 0);
                      const isDeduction = addFundData.type === 'Withdraw';
                      const newBal = isDeduction ? current - amount : current + amount;
                      return formatCurrency(newBal);
                    })()}
                  </strong>
                </div>
              )}
            </div>
            <div className="modal-footer">
              <button className="btn-cancel" onClick={handleCloseAddFund}>{t('users.form.cancel', 'Cancel')}</button>
              <button
                className="btn-confirm"
                onClick={handleAddFund}
                disabled={isAddingFund || !addFundData.amount || !selectedUser}
              >
                {isAddingFund ? t('users.addFundModal.processing', 'Processing...') : t('users.addFundModal.confirm', 'Add Fund')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Users;
