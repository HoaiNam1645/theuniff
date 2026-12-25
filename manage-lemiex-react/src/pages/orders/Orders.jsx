import { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, Copy, Download, LayoutGrid, List, Package, Plus, ReceiptText, Upload, X, Zap } from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import OrderFilters from '../../components/OrderFilters/OrderFilters';
import OrderCard from '../../components/OrderCard/OrderCard';
import LoadingSpinner from '../../components/LoadingSpinner/LoadingSpinner';
import DataTable from '../../components/DataTable/DataTable';
import OrderItemsModal from '../../components/OrderItemsModal/OrderItemsModal';
import FulfillStatusSelect from '../../components/FulfillStatusSelect/FulfillStatusSelect';
import CreateTicketModal from '../../components/CreateTicketModal/CreateTicketModal';
import TicketExistsModal from '../../components/TicketExistsModal/TicketExistsModal';
import BuyLabelButton from '../../components/BuyLabelButton/BuyLabelButton';
import TimelineModal from '../../components/TimelineModal/TimelineModal';
import Pagination from '../../components/Pagination/Pagination';
import authService from '../../services/authService';
import orderService from '../../services/orderService';
import TableOrderItems from '../../components/TableOrderItems/TableOrderItems';
import EditOrderModal from '../../components/EditOrderModal/EditOrderModal';
import PageHeader from '../../components/PageHeader/PageHeader';
import RetailSale from './RetailSale';
import retailSaleService from '../../services/retailSaleService';
import { formatDate } from '../../utils/datetime';
import { getOrderStatusLabel, DONE_STATUSES } from '../../utils/orderStatus';
import './Orders.css';

// Default view hides finished orders (DONE_STATUSES); '?exclude_status=none' shows everything.
const isDefaultExclude = (list) =>
  Array.isArray(list) && list.length === DONE_STATUSES.length && DONE_STATUSES.every((s) => list.includes(s));
import '../../components/BuyLabelButton/BuyLabelStyles.css';

const Orders = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const toast = useToast();
  const { t } = useTranslation();
  const [showStoreRequiredModal, setShowStoreRequiredModal] = useState(false);
  const [isSeller, setIsSeller] = useState(false);
  const [viewMode, setViewMode] = useState('table'); // 'card' or 'table' - default to table
  const currentUser = authService.getUser();
  const userRole = currentUser?.role?.name || currentUser?.role;

  // Read initial values from URL
  const getInitialTab = () => searchParams.get('tab') || 'all';
  const getInitialPage = () => parseInt(searchParams.get('page')) || 1;
  const getInitialPerPage = () => parseInt(searchParams.get('per_page')) || 20;
  const getInitialFilters = () => {
    const defaultFilters = {
      order_id: '',
      ref_id: '',
      tracking_number: '',
      product_name: '',
      variant_id: '', // Added variant_id
      style: '',
      color: '',
      size: '',
      fulfill_status: [],
      payment_status: [],
      date_from: '',
      date_to: '',
      time_from: '',
      time_to: '',
      sort_by: 'created_at',
      sort_order: 'asc',
      seller_id: '',
      exclude_status: [...DONE_STATUSES],
      missing_shipping_info: false,
    };

    // Read filters from URL
    const urlFilters = { ...defaultFilters };
    if (searchParams.get('order_id')) urlFilters.order_id = searchParams.get('order_id');
    if (searchParams.get('ref_id')) urlFilters.ref_id = searchParams.get('ref_id');
    if (searchParams.get('tracking_number')) urlFilters.tracking_number = searchParams.get('tracking_number');
    if (searchParams.get('product_name')) urlFilters.product_name = searchParams.get('product_name');
    if (searchParams.get('variant_id')) urlFilters.variant_id = searchParams.get('variant_id'); // Read from URL
    if (searchParams.get('style')) urlFilters.style = searchParams.get('style');
    if (searchParams.get('color')) urlFilters.color = searchParams.get('color');
    if (searchParams.get('size')) urlFilters.size = searchParams.get('size');
    if (searchParams.get('date_from')) urlFilters.date_from = searchParams.get('date_from');
    if (searchParams.get('date_to')) urlFilters.date_to = searchParams.get('date_to');
    if (searchParams.get('time_from')) urlFilters.time_from = searchParams.get('time_from');
    if (searchParams.get('time_to')) urlFilters.time_to = searchParams.get('time_to');
    if (searchParams.get('sort_by')) urlFilters.sort_by = searchParams.get('sort_by');
    if (searchParams.get('sort_order')) urlFilters.sort_order = searchParams.get('sort_order');
    if (searchParams.get('seller_id')) urlFilters.seller_id = searchParams.get('seller_id');
    if (searchParams.get('exclude_status')) {
      const raw = searchParams.get('exclude_status');
      urlFilters.exclude_status = raw === 'none' ? [] : raw.split(',');
    }
    if (searchParams.get('fulfill_status')) {
      urlFilters.fulfill_status = searchParams.get('fulfill_status').split(',');
    }
    if (searchParams.get('payment_status')) {
      urlFilters.payment_status = searchParams.get('payment_status').split(',');
    }
    if (searchParams.get('embroidery_type')) urlFilters.embroidery_type = searchParams.get('embroidery_type');
    if (searchParams.get('missing_shipping_info') === 'true') {
      urlFilters.missing_shipping_info = true;
    }

    return urlFilters;
  };

  const [activeTab, setActiveTab] = useState(getInitialTab);

  // Data states
  const [orders, setOrders] = useState([]);
  const [initialLoading, setInitialLoading] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Buy Label Selection
  const [selectedOrderIds, setSelectedOrderIds] = useState([]);
  const [isDuplicating, setIsDuplicating] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  // Ticket modal states
  const [showCreateTicketModal, setShowCreateTicketModal] = useState(false);
  const [showTicketExistsModal, setShowTicketExistsModal] = useState(false);
  const [selectedOrderId, setSelectedOrderId] = useState(null);
  const [selectedOrderHasTicket, setSelectedOrderHasTicket] = useState(false);
  const [editingOrder, setEditingOrder] = useState(null); // For Edit Order Modal
  const [payingOrderId, setPayingOrderId] = useState(null); // Order currently being paid (admin)
  const [showImportModal, setShowImportModal] = useState(false);
  const [showRetailSaleModal, setShowRetailSaleModal] = useState(false);
  const [importFile, setImportFile] = useState(null);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState(null);
  const [importProgress, setImportProgress] = useState(null); // { total, done }

  // Pagination
  const [currentPage, setCurrentPage] = useState(getInitialPage);
  const [totalPages, setTotalPages] = useState(1);
  const [totalOrders, setTotalOrders] = useState(0);
  const [perPage, setPerPage] = useState(getInitialPerPage);

  // Filters
  const [filters, setFilters] = useState(getInitialFilters);

  // Summary data (total amounts)
  const [summary, setSummary] = useState(null);

  // Sync state to URL
  const updateURL = useCallback((newFilters, newPage, newPerPage, newTab) => {
    const params = new URLSearchParams();

    // Tab
    if (newTab && newTab !== 'all') params.set('tab', newTab);

    // Pagination
    if (newPage && newPage > 1) params.set('page', newPage.toString());
    if (newPerPage && newPerPage !== 20) params.set('per_page', newPerPage.toString());

    // Filters - only add non-empty values
    if (newFilters) {
      if (newFilters.order_id) params.set('order_id', newFilters.order_id);
      if (newFilters.ref_id) params.set('ref_id', newFilters.ref_id);
      if (newFilters.tracking_number) params.set('tracking_number', newFilters.tracking_number);
      if (newFilters.product_name) params.set('product_name', newFilters.product_name);
      if (newFilters.variant_id) params.set('variant_id', newFilters.variant_id); // Added variant_id
      if (newFilters.style) params.set('style', newFilters.style);
      if (newFilters.color) params.set('color', newFilters.color);
      if (newFilters.size) params.set('size', newFilters.size);
      if (newFilters.seller_id) params.set('seller_id', newFilters.seller_id);
      if (!newFilters.exclude_status?.length) params.set('exclude_status', 'none');
      else if (!isDefaultExclude(newFilters.exclude_status)) params.set('exclude_status', newFilters.exclude_status.join(','));
      // Always add date range if set
      if (newFilters.date_from) params.set('date_from', newFilters.date_from);
      if (newFilters.date_to) params.set('date_to', newFilters.date_to);
    if (newFilters.time_from) params.set('time_from', newFilters.time_from);
    if (newFilters.time_to) params.set('time_to', newFilters.time_to);
      // Add sort options - compare with actual defaults (created_at, asc)
      if (newFilters.sort_by && newFilters.sort_by !== 'created_at') params.set('sort_by', newFilters.sort_by);
      if (newFilters.sort_order && newFilters.sort_order !== 'asc') params.set('sort_order', newFilters.sort_order);
      if (newFilters.fulfill_status?.length > 0) params.set('fulfill_status', newFilters.fulfill_status.join(','));
      if (newFilters.payment_status?.length > 0) params.set('payment_status', newFilters.payment_status.join(','));
      if (newFilters.embroidery_type) params.set('embroidery_type', newFilters.embroidery_type);
      if (newFilters.missing_shipping_info) params.set('missing_shipping_info', 'true');
    }

    setSearchParams(params, { replace: true });
  }, [setSearchParams]);

  const buildOrderQueryParams = (includePagination = true) => {
    const params = {
      ...filters,
    };

    if (activeTab !== 'all' && activeTab !== 'retail') {
      params.category = activeTab;
    }

    if (includePagination) {
      params.page = currentPage;
      params.per_page = perPage;
    }

    // An explicit status filter wins over the default "hide finished" view,
    // otherwise picking "Shipped" would return nothing.
    if (filters.exclude_status?.length > 0 && !(filters.fulfill_status?.length > 0)) {
      params.exclude_status = filters.exclude_status.join(',');
    } else {
      delete params.exclude_status;
    }

    return params;
  };

  useEffect(() => {
    // Get user from localStorage
    const currentUser = authService.getUser();

    // Check if user is Seller or Admin (both can create orders)
    if (currentUser && currentUser.role) {
      const roleName = currentUser.role.name || currentUser.role;
      const canCreateOrder = roleName === 'Seller' || roleName === 'SellerPartner' || roleName === 'Admin' || roleName === 'Support';
      setIsSeller(canCreateOrder);
      console.log('User role:', roleName, 'Can create order:', canCreateOrder);
    }
  }, []);

  useEffect(() => {
    loadOrders(initialLoading);
  }, [currentPage, perPage, filters, activeTab]);

  const loadOrders = async (isInitial = false) => {
    try {
      if (isInitial) {
        setInitialLoading(true);
      } else {
        setLoading(true);
      }
      setError(null);

      const params = buildOrderQueryParams(true);

      if (activeTab === 'retail') {
        const response = await retailSaleService.getAll(params);
        if (response.status && response.data) {
          setOrders(response.data.receipts || []);
          const pagination = response.data.pagination || {};
          setTotalPages(pagination.last_page || 1);
          setTotalOrders(pagination.total || 0);
          setCurrentPage(pagination.current_page || 1);
          setSummary(null);
        }
        return;
      }

      const response = await orderService.getOrders(params);

      if (response.success && response.data) {
        // Handle new response format
        setOrders(response.data.orders || []);

        const pagination = response.data.pagination || {};
        const total = pagination.total || response.data.orders?.length || 0;
        const calculatedPages = Math.ceil(total / perPage) || 1;

        setTotalPages(pagination.last_page || calculatedPages);
        setTotalOrders(total);
        setCurrentPage(pagination.current_page || 1);

        // Debug logging
        console.log('Pagination data:', {
          totalPages: pagination.last_page || calculatedPages,
          totalOrders: total,
          currentPage: pagination.current_page || 1,
          ordersLength: response.data.orders?.length,
          perPage: perPage
        });

        // Store summary data
        if (response.data.summary) {
          setSummary(response.data.summary);
        }
      }
    } catch (err) {
      console.error('Failed to load orders:', err);
      setError(err.response?.data?.message || 'Failed to load orders');
    } finally {
      setInitialLoading(false);
      setLoading(false);
    }
  };

  const handleFilterChange = (newFilters) => {
    setFilters(newFilters);
    setCurrentPage(1); // Reset to first page
    updateURL(newFilters, 1, perPage, activeTab);
  };

  const handlePageChange = (page) => {
    if (page === currentPage) return;
    setCurrentPage(page);
    updateURL(filters, page, perPage, activeTab);
    // Scroll to top of orders grid
    const ordersGrid = document.querySelector('.orders-grid');
    if (ordersGrid) {
      ordersGrid.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handlePerPageChange = (value) => {
    setPerPage(value);
    setCurrentPage(1);
  };

  const handleRefresh = () => {
    loadOrders();
  };

  const handleOrderClick = (orderId) => {
    if (activeTab === 'retail') return;
    navigate(`/orders/${orderId}`);
  };

  const getRetailTableColumns = () => [
    {
      header: 'Mã hóa đơn',
      field: 'receipt_number',
      minWidth: '170px',
      render: (receipt) => (
        <div className="retail-order-code">
          <strong>{receipt.receipt_number}</strong>
          <span>Bán lẻ</span>
        </div>
      ),
    },
    ...(userRole === 'Admin' || userRole === 'Staff' ? [{
      header: 'Người tạo',
      field: 'creator',
      minWidth: '140px',
      render: (receipt) => receipt.creator?.username || receipt.creator?.email || '-',
    }] : []),
    {
      header: 'Khách hàng',
      field: 'customer_name',
      minWidth: '180px',
      render: (receipt) => (
        <div className="retail-customer-cell">
          <strong>{receipt.customer_name || 'Khách lẻ'}</strong>
          <span>{receipt.customer_phone || '-'}</span>
        </div>
      ),
    },
    {
      header: 'Sản phẩm',
      field: 'items',
      minWidth: '320px',
      render: (receipt) => (
        <div className="retail-items-cell">
          {receipt.items?.map((item) => (
            <div key={item.id}>
              <span>{item.product_name} - {item.color || '-'} - {item.size || '-'}</span>
              <strong>x{item.quantity}</strong>
            </div>
          ))}
        </div>
      ),
    },
    {
      header: 'Ngày tạo',
      field: 'created_at',
      minWidth: '125px',
      render: (receipt) => formatDate(receipt.created_at, { day: 'numeric' }),
    },
    {
      header: 'Thanh toán',
      field: 'is_paid',
      minWidth: '120px',
      align: 'center',
      render: (receipt) => (
        <span className={`pay-chip ${receipt.is_paid ? 'is-paid' : 'is-unpaid'}`}>
          {receipt.is_paid ? 'Đã thanh toán' : 'Chưa thanh toán'}
        </span>
      ),
    },
    {
      header: 'Tổng tiền',
      field: 'total',
      minWidth: '130px',
      align: 'right',
      render: (receipt) => <strong>{formatCurrency(receipt.total)}</strong>,
    },
    {
      header: 'Thao tác',
      field: 'actions',
      minWidth: '110px',
      align: 'center',
      render: (receipt) => (
        <a className="table-btn table-btn-view" href={receipt.pdf_url} target="_blank" rel="noopener noreferrer">
          Hóa đơn PDF
        </a>
      ),
    },
  ];

  // Buy Label Selection Handlers
  const handleSelectOrder = (orderId, e) => {
    if (e) e.stopPropagation();

    setSelectedOrderIds(prev => {
      if (prev.includes(orderId)) {
        return prev.filter(id => id !== orderId);
      } else {
        return [...prev, orderId];
      }
    });
  };

  const handleSelectAll = (e) => {
    if (e.target.checked) {
      setSelectedOrderIds(orders.map(order => order.id));
    } else {
      setSelectedOrderIds([]);
    }
  };

  const handleClearSelection = () => {
    setSelectedOrderIds([]);
  };

  const handleBuyLabelSuccess = () => {
    loadOrders();
    setSelectedOrderIds([]);
  };

  // Copy Tracking Numbers of selected orders
  const handleCopyTracking = () => {
    const selectedOrders = orders.filter(order => selectedOrderIds.includes(order.id));
    const trackingNumbers = selectedOrders
      .map(order => order.shipping?.tracking_id)
      .filter(tracking => tracking); // Remove empty/null values

    if (trackingNumbers.length === 0) {
      toast.warning('Không tìm thấy mã vận đơn trong các đơn đã chọn');
      return;
    }

    const trackingText = trackingNumbers.join('\n');
    navigator.clipboard.writeText(trackingText)
      .then(() => {
        toast.success(`Copied ${trackingNumbers.length} tracking number(s) to clipboard`);
      })
      .catch(() => {
        toast.error('Không thể sao chép mã vận đơn');
      });
  };

  // Duplicate the single selected order into a brand-new order (new_order / pending) — Admin only
  const handleDuplicateOrder = async () => {
    if (selectedOrderIds.length !== 1 || isDuplicating || userRole !== 'Admin') return;
    const orderId = selectedOrderIds[0];
    if (!window.confirm(t('orders.confirmDuplicate', 'Nhân đôi đơn này thành 1 đơn mới (New Order, chưa thanh toán)?'))) return;

    setIsDuplicating(true);
    try {
      const res = await orderService.duplicateOrder(orderId);
      if (res?.status) {
        toast.success(res.message || t('orders.duplicateSuccess', 'Đã nhân đôi đơn'));
        setSelectedOrderIds([]);
        loadOrders();
      } else {
        toast.error(res?.message || t('orders.duplicateFailed', 'Nhân đôi đơn thất bại'));
      }
    } catch (err) {
      toast.error(err.response?.data?.message || t('orders.duplicateFailed', 'Nhân đôi đơn thất bại'));
    } finally {
      setIsDuplicating(false);
    }
  };

  const handleCreateOrderClick = async () => {
    // Fetch latest user data to ensure we have stores list
    const response = await authService.fetchUser();
    const currentUser = response.success ? response.user : authService.getUser();
    const currentRole = currentUser?.role?.name || currentUser?.role;

    // Admin assigns the order to a seller in the create flow, so the seller's
    // stores are used instead of requiring a store owned by the admin account.
    if (currentRole !== 'Admin' && (!currentUser?.stores || currentUser.stores.length === 0)) {
      setShowStoreRequiredModal(true);
    } else {
      // Vao thang buoc chon luong ship. Buoc "Theu / In coc giu nhiet" truoc
      // day chi la cach CU de noi don thuoc kenh nao — nay moi item tu mang
      // hinh thuc rieng nen hoi o day vua thua vua chan don tron ca hai.
      navigate('/orders/create/seller-ship');
    }
  };

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('vi-VN', {
      style: 'currency',
      currency: 'VND',
    }).format(amount || 0);
  };

  const getStatusColor = (status) => {
    const colors = {
      new_order: '#8b5cf6',
      producing: '#f59e0b',
      confirm: '#667eea',
      awaiting_shipped: '#f97316',
      shipped: '#10b981',
      on_hold: '#ef4444',
      cancelled: '#6b7280',
      cancelled_refund_shipping: '#f87171',
      closed: '#374151',
    };
    return colors[status] || '#6b7280';
  };

  const [showItemsModal, setShowItemsModal] = useState(false);
  const [selectedOrderItems, setSelectedOrderItems] = useState(null);
  const [selectedOrderForTimeline, setSelectedOrderForTimeline] = useState(null);

  const handleShowItems = (order, e) => {
    e.stopPropagation();
    setSelectedOrderItems(order);
    setShowItemsModal(true);
  };

  const handleCreateTicket = (orderId, e, hasTicket = false) => {
    if (e) e.stopPropagation();
    setSelectedOrderId(orderId);
    setSelectedOrderHasTicket(hasTicket);
    if (hasTicket) {
      setShowTicketExistsModal(true);
    } else {
      setShowCreateTicketModal(true);
    }
  };

  // Seller cancel order handler
  // Admin: pay a single order immediately (no need to wait for the 30-min autopay)
  const handlePayOrder = async (orderId, e) => {
    if (e) e.stopPropagation();
    if (!window.confirm(t('orders.confirmPay', 'Pay this order now?'))) return;

    setPayingOrderId(orderId);
    try {
      const res = await orderService.payNow(orderId);
      if (res?.status) {
        toast.success(res.message || t('orders.payNowSuccess', 'Order paid'));
      } else {
        toast.error(res?.message || t('orders.payNowFailed', 'Order was not paid'));
      }
      loadOrders();
    } catch (err) {
      toast.error(err.response?.data?.message || t('orders.payNowFailed', 'Failed to pay order'));
    } finally {
      setPayingOrderId(null);
    }
  };

  const handleDownloadTemplate = async () => {
    try {
      await orderService.downloadImportTemplate();
    } catch {
      toast.error(t('orders.import.templateFailed', 'Failed to download template'));
    }
  };

  const handleImportSubmit = async () => {
    if (!importFile) {
      toast.error(t('orders.import.noFile', 'Please choose a CSV file'));
      return;
    }
    setImporting(true);
    setImportResult(null);
    setImportProgress(null);
    try {
      // Step 1: parse the file into order payloads
      const parsed = await orderService.parseImportCsv(importFile);
      const orders = parsed?.data?.orders || [];
      if (!parsed.status || orders.length === 0) {
        toast.error(parsed.message || t('orders.import.empty', 'No orders found in file'));
        return;
      }

      // Step 2: create in batches of 5, advancing the progress bar after each
      const total = orders.length;
      const CHUNK = 5;
      const allResults = [];
      setImportProgress({ total, done: 0 });

      for (let i = 0; i < total; i += CHUNK) {
        const chunk = orders.slice(i, i + CHUNK);
        try {
          const res = await orderService.importBatch(chunk);
          allResults.push(...(res?.data?.results || []));
        } catch {
          chunk.forEach((o) => allResults.push({
            ref_id: o.ref_id, order_type: o.order_type, items: o.line_items?.length || 0,
            success: false, message: t('orders.import.requestFailed', 'Request failed'),
          }));
        }
        setImportProgress({ total, done: Math.min(i + CHUNK, total) });
        setImportResult({ results: [...allResults] });
      }

      const created = allResults.filter((r) => r.success).length;
      toast.success(t('orders.import.summaryToast', `Created ${created}/${total} orders`));
      loadOrders();
    } catch (err) {
      toast.error(err.response?.data?.message || t('orders.import.failed', 'Import failed'));
    } finally {
      setImporting(false);
    }
  };

  const handleSellerCancel = async (order, e) => {
    if (e) e.stopPropagation();

    const confirmMessage = `Are you sure you want to cancel order #${order.id}?\n\nNote: This action cannot be undone.`;
    if (!window.confirm(confirmMessage)) {
      return;
    }

    try {
      const response = await orderService.sellerCancel(order.id, 'Cancelled by seller');
      if (response.status) {
        toast.success('Hủy đơn hàng thành công');
        loadOrders();
      } else {
        toast.error(response.message || 'Failed to cancel order');
      }
    } catch (error) {
      console.error('Failed to cancel order:', error);
      const errorMessage = error.response?.data?.message || error.message || 'Failed to cancel order';
      toast.error(errorMessage);
    }
  };

  const getOrderTableColumns = () => {
    const currentUser = authService.getUser();
    const userRole = currentUser?.role?.name || currentUser?.role;

    return [
      {
        header: (
          <input
            type="checkbox"
            checked={selectedOrderIds.length === orders.length && orders.length > 0}
            onChange={handleSelectAll}
            style={{ width: '18px', height: '18px', cursor: 'pointer', accentColor: '#667eea' }}
          />
        ),
        field: 'checkbox',
        minWidth: '50px',
        align: 'center',
        render: (order) => (
          <input
            type="checkbox"
            checked={selectedOrderIds.includes(order.id)}
            onChange={(e) => handleSelectOrder(order.id, e)}
            onClick={(e) => e.stopPropagation()}
            style={{ width: '18px', height: '18px', cursor: 'pointer', accentColor: '#667eea' }}
          />
        )
      },
      {
        header: t('orders.table.orderId'),
        field: 'id',
        minWidth: '160px',
        render: (order) => (
          <div className="order-id-cell">
            <div className="order-id-top">
              <strong>#{order.id}</strong>
            </div>
            <span className="order-id-ref">{order.ref_id}</span>
            <span className="order-id-vars" title={order.items?.map(i => i.variant_id).join(', ')}>
              {order.items?.map(i => i.variant_id).join(', ')}
            </span>
          </div>
        )
      },
      {
        header: t('orders.table.ticket', 'Ticket'),
        field: 'ticket',
        minWidth: '90px',
        align: 'center',
        render: (order) => (
          order.support_ticket?.id ? (
            <button
              type="button"
              className="ticket-chip"
              onClick={(e) => {
                e.stopPropagation();
                navigate(`/tickets/${order.support_ticket.id}`);
              }}
              title={t('orders.actions.viewTicket', 'View ticket')}
            >
              #{order.support_ticket.id}
            </button>
          ) : (
            <span className="ticket-empty">-</span>
          )
        )
      },
      ...(userRole === 'Admin' || userRole === 'Staff' ? [{
        // Người bán + ngày tạo chung một cột: cả hai đều là "đơn này của ai, khi nào".
        header: t('orders.table.sellerDate', 'Người bán'),
        field: 'seller',
        minWidth: '130px',
        render: (order) => (
          <div className="seller-cell">
            <span className="seller-name">{order.seller?.username || 'N/A'}</span>
            <span className="seller-date">{formatDate(order.timestamps?.created_at || order.created_at, { day: 'numeric' })}</span>
          </div>
        )
      }] : []),
      {
        header: t('orders.table.note', 'Note'),
        field: 'note',
        minWidth: '180px',
        render: (order) => {
          const note = order.note?.trim();

          return note ? (
            <span className="order-note-cell" title={note}>{note}</span>
          ) : (
            <span className="order-note-empty">-</span>
          );
        }
      },
      // Ưu tiên + loại thêu gom một cột: cả hai gần như luôn là giá trị mặc định,
      // tách riêng chỉ tốn 200px chiều ngang để hiển thị "Normal / Standard".
      {
        header: t('orders.table.attributes', 'Thuộc tính'),
        field: 'fulfillment_priority',
        minWidth: '128px',
        render: (order) => {
          const priority = order.fulfillment_priority || 'normal';
          const isPriority = priority === 'priority';
          const embType = order.items?.[0]?.designs?.[0]?.embroidery_type || 'standard';
          const isSpecial = embType !== 'standard';
          return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', alignItems: 'flex-start' }}>
              <span className={`attr-chip ${isPriority ? 'attr-chip-alert' : ''}`}>
                {isPriority ? <><Zap size={16} /> Ưu tiên</> : 'Normal'}
              </span>
              <span className={`attr-chip ${isSpecial ? 'attr-chip-alert' : ''}`}>{embType}</span>
            </div>
          );
        }
      },
      {
        header: t('orders.table.fulfillStatus'),
        field: 'fulfill_status',
        minWidth: '110px',
        align: 'center',
        render: (order) => (
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', justifyContent: 'center' }} onClick={(e) => e.stopPropagation()}>
            {(userRole === 'Admin' || userRole === 'Staff' || (userRole === 'Seller' && order.fulfill_status === 'new_order')) ? (
              <FulfillStatusSelect
                orderId={order.id}
                currentStatus={order.fulfill_status}
                onStatusChange={() => loadOrders()}
              />
            ) : (
              <>
                <span style={{
                  padding: '4px 12px',
                  borderRadius: '12px',
                  fontSize: '12px',
                  fontWeight: '600',
                  color: 'white',
                  backgroundColor: getStatusColor(order.fulfill_status),
                  textTransform: 'uppercase',
                  whiteSpace: 'nowrap'
                }}>
                  {getOrderStatusLabel(order.fulfill_status, t)}
                </span>
                {/* Cancel button for Seller - only show when new_order and unpaid */}
                {userRole === 'Seller' &&
                  order.fulfill_status === 'new_order' &&
                  order.payment_status !== 'paid' && (
                    <button
                      onClick={(e) => handleSellerCancel(order, e)}
                      style={{
                        padding: '4px 8px',
                        borderRadius: '6px',
                        fontSize: '11px',
                        fontWeight: '600',
                        color: 'white',
                        backgroundColor: '#ef4444',
                        border: 'none',
                        cursor: 'pointer',
                        whiteSpace: 'nowrap'
                      }}
                      title={t('orders.actions.cancelOrder')}
                    >
                      {t('common.cancel')}
                    </button>
                  )}
              </>
            )}
          </div>
        )
      },
      {
        header: t('orders.table.items'),
        field: 'items_count',
        minWidth: '360px',
        align: 'center',
        render: (order) => (
          <TableOrderItems
            order={order}
            userRole={userRole}
            onOrderUpdate={() => loadOrders()}
          />
        )
      },
      {
        header: t('orders.table.trackingNumber'),
        field: 'label_info',
        minWidth: '132px',
        render: (order) => (
          <div className="ship-cell">
            {order.shipping?.tracking_id ? (
              <a
                href={`https://t.17track.net/en#nums=${order.shipping.tracking_id}`}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                title={t('orders.actions.track', { tracking: order.shipping.tracking_id })}
                className="ship-chip ship-chip-track"
              >
                {order.shipping.tracking_id}
              </a>
            ) : null}

            {(order.shipping?.label_url || order.convert_label) && (
              <div className="ship-links">
                {order.shipping?.label_url && (
                  <a
                    href={order.shipping.label_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="ship-chip ship-chip-link"
                  >
                    {t('orders.actions.label')}
                  </a>
                )}

                {order.convert_label && (
                  <a
                    href={order.convert_label}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="ship-chip ship-chip-link"
                  >
                    {t('orders.actions.convert')}
                  </a>
                )}
              </div>
            )}
          </div>
        )
      },
      ...(userRole !== 'Staff' ? [
      {
        // Gom cả cụm tiền vào một ô: tổng là số cần đọc, phần bóc tách và
        // trạng thái thanh toán xếp nhỏ bên dưới. Staff không thấy tiền nên
        // vẫn giữ cột trạng thái riêng ở nhánh dưới.
        header: t('orders.table.cost', 'Chi phí'),
        field: 'total_cost',
        minWidth: '128px',
        align: 'right',
        render: (order) => (
          <div className="cost-cell">
            <strong>{formatCurrency(order.pricing?.total_cost || order.total_cost)}</strong>
            <span>
              {formatCurrency(order.pricing?.print_cost || 0)} + {formatCurrency(order.pricing?.shipping_cost || 0)}
            </span>
            <span className={`pay-chip ${order.payment_status === 'paid' ? 'is-paid' : 'is-unpaid'}`}>
              {order.payment_status}
            </span>
          </div>
        )
      },
      ] : [
      {
        header: t('orders.table.paymentStatus'),
        field: 'payment_status',
        minWidth: '100px',
        align: 'center',
        render: (order) => (
          <span className={`pay-chip ${order.payment_status === 'paid' ? 'is-paid' : 'is-unpaid'}`}>
            {order.payment_status}
          </span>
        )
      },
      ]),
      {
        header: t('orders.table.actions'),
        field: 'actions',
        minWidth: '104px',
        align: 'center',
        render: (order) => (
          <div className="table-actions table-actions-stack">
            <button
              className="table-btn table-btn-view"
              onClick={(e) => {
                e.stopPropagation();
                navigate(`/orders/${order.id}`);
              }}
              title={t('orders.actions.viewDetails')}
            >
              {t('common.view')}
            </button>
            <button
              className="table-btn table-btn-timeline"
              onClick={(e) => {
                e.stopPropagation();
                setSelectedOrderForTimeline(order);
              }}
              title={t('orders.actions.viewTimeline')}
            >
              {t('orders.modal.timeline')}
            </button>
            {/* Edit button: Admin/Staff can edit any status, Seller only new_order/on_hold */}
            {(userRole === 'Admin' || userRole === 'Staff' ||
              (userRole === 'Seller' && ['new_order', 'on_hold'].includes(order.fulfill_status))
            ) && (
                <button
                  className="table-btn table-btn-edit"
                  onClick={(e) => {
                    e.stopPropagation();
                    setEditingOrder(order);
                  }}
                  title={t('orders.actions.editOrder')}
                >
                  {t('common.edit')}
                </button>
              )}
            {/* Support button - Only for Admin, Seller, Support */}
            {(userRole === 'Admin' || userRole === 'Seller' || userRole === 'Support') && (
              <button
                className={`table-btn table-btn-support ${order.has_ticket ? 'has-ticket' : ''}`}
                onClick={(e) => handleCreateTicket(order.id, e, order.has_ticket)}
                title={order.has_ticket ? t('orders.actions.viewTicket') : t('orders.actions.createTicket')}
              >
                {t('orders.actions.support')}
              </button>
            )}
            {/* Pay now button - Admin only, hidden once the order is paid */}
            {userRole === 'Admin' && order.payment_status !== 'paid' && (
              <button
                className="table-btn table-btn-pay"
                onClick={(e) => handlePayOrder(order.id, e)}
                disabled={payingOrderId === order.id}
                title={t('orders.actions.payNow')}
              >
                {payingOrderId === order.id ? '…' : t('orders.actions.pay')}
              </button>
            )}
          </div>
        )
      }
    ];
  };

  const handleGetIds = async () => {
    try {
      const response = await orderService.getOrderIds(buildOrderQueryParams(false));

      if (response.success && Array.isArray(response.data)) {
        const ids = response.data;
        const idsString = ids.join(', ');
        await navigator.clipboard.writeText(idsString);
        toast.success(t('orders.getIds.copied', { count: ids.length }));
      } else {
        toast.error(t('orders.getIds.empty'));
      }
    } catch (error) {
      console.error('Failed to get order IDs:', error);
      toast.error(t('orders.getIds.failed'));
    }
  };

  const handleExportOrders = async () => {
    if (isExporting) return;

    setIsExporting(true);
    try {
      await orderService.exportOrdersCsv(buildOrderQueryParams(false));
      toast.success(t('orders.export.success', 'Export orders started'));
    } catch (error) {
      console.error('Failed to export orders:', error);
      toast.error(t('orders.export.failed', 'Failed to export orders'));
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="page-container orders-page">
      {/* Header: tiêu đề + tab Thêu/In + nút hành động, gộp chung một thanh */}
      <PageHeader
        title={t('orders.title')}
        subtitle={totalOrders > 0 ? `${totalOrders} ${t('orders.title').toLowerCase()}` : t('orders.subtitle')}
        tabs={
          <div className="category-tabs">
            <button
              className={`category-tab ${activeTab === 'all' ? 'active' : ''}`}
              onClick={() => {
                setActiveTab('all');
                setCurrentPage(1);
                updateURL(filters, 1, perPage, 'all');
              }}
            >
              Tất cả
            </button>
            <button
              className={`category-tab ${activeTab === 'retail' ? 'active' : ''}`}
              onClick={() => {
                setActiveTab('retail');
                setCurrentPage(1);
                setViewMode('table');
                updateURL(filters, 1, perPage, 'retail');
              }}
            >
              Bán lẻ
            </button>
            {activeTab !== 'retail' && (
              <button
                className={`category-tab ${filters.exclude_status?.length > 0 ? 'active' : ''}`}
                title="Ẩn đơn Shipped / Cancelled / Closed"
                onClick={() => handleFilterChange({
                  ...filters,
                  exclude_status: filters.exclude_status?.length > 0 ? [] : [...DONE_STATUSES],
                })}
              >
                {filters.exclude_status?.length > 0 ? '✓ Ẩn đơn đã xong' : 'Ẩn đơn đã xong'}
              </button>
            )}
          </div>
        }
      >
        <div className="header-actions-order">
          {activeTab !== 'retail' && <div className="view-toggle">
            <button
              className={`view-toggle-btn ${viewMode === 'card' ? 'active' : ''}`}
              onClick={() => setViewMode('card')}
              title="Dạng thẻ"
            >
              <LayoutGrid size={18} />
            </button>
            <button
              className={`view-toggle-btn ${viewMode === 'table' ? 'active' : ''}`}
              onClick={() => setViewMode('table')}
              title="Dạng bảng"
            >
              <List size={18} />
            </button>
          </div>}
          {isSeller && (
            <button className="btn btn-secondary" onClick={() => { setImportResult(null); setImportFile(null); setImportProgress(null); setShowImportModal(true); }}>
              {t('orders.importCsv', 'Import CSV')}
            </button>
          )}
          {isSeller && (
            <button className="btn btn-secondary" onClick={() => setShowRetailSaleModal(true)}>
              <ReceiptText size={16} />
              {t('retailSale.button', 'Bán Lẻ')}
            </button>
          )}
          {isSeller && (
            <button className="btn btn-primary" onClick={handleCreateOrderClick}>
              <Plus size={16} />
              {t('orders.createOrder')}
            </button>
          )}
        </div>
      </PageHeader>

      {/* Filters */}
      <OrderFilters
        filters={filters}
        onFilterChange={handleFilterChange}
        totalOrders={totalOrders}
        onGetIds={handleGetIds}
        onExport={handleExportOrders}
        isExporting={isExporting}
        category={activeTab}
      />

      {/* Content */}
      <div className="page-content">
        {error && (
          <div className="alert alert-error">
            <span className="alert-icon"><AlertTriangle size={20} /></span>
            <div>
              <strong>Lỗi:</strong> {error}
            </div>
          </div>
        )}

        {initialLoading ? (
          <div className="loading-container">
            <LoadingSpinner />
            <p>Đang tải đơn hàng...</p>
          </div>
        ) : loading ? (
          <div className="filter-loading">
            <span className="spinner-small"></span>
            <span>Đang cập nhật...</span>
          </div>
        ) : orders.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon"><Package size={24} /></div>
            <h2>{t('orders.noOrders')}</h2>
            {Object.values(filters).some(v => v && (Array.isArray(v) ? v.length > 0 : true)) ? (
              <>
                <p>{t('orders.filters.tryAdjusting') || 'Try adjusting your filters'}</p>
                <button className="btn btn-secondary" onClick={() => handleFilterChange({
                  order_stt: '',
                  ref_id: '',
                  tracking_number: '',
                  product_name: '',
                  style: '',
                  color: '',
                  size: '',
                  fulfill_status: [],
                  payment_status: [],
                  date_from: '',
                  date_to: '',
                  time_from: '',
                  time_to: '',
                  sort_by: 'created_at',
                  sort_order: 'asc',
                  exclude_status: [...DONE_STATUSES],
                })}>
                  {t('orders.filters.clearAll')}
                </button>
              </>
            ) : isSeller ? (
              <>
                <p>{t('orders.noOrders')}</p>
                <button className="btn btn-primary" onClick={handleCreateOrderClick}>
                  {t('orders.createOrder')}
                </button>
              </>
            ) : (
              <p>{t('orders.noOrders')}</p>
            )}
          </div>
        ) : (
          <>
            {/* Orders View - Card or Table */}
            {activeTab === 'retail' ? (
              <DataTable
                columns={getRetailTableColumns()}
                data={orders}
                emptyMessage="Chưa có hóa đơn bán lẻ"
              />
            ) : viewMode === 'card' ? (
              <div className="orders-grid">
                {orders.map((order) => (
                  <OrderCard
                    key={order.id}
                    order={order}
                    onClick={() => handleOrderClick(order.id)}
                    onEdit={() => setEditingOrder(order)}
                    onOrderUpdate={() => loadOrders()}
                    onCreateTicket={(orderId, e) => handleCreateTicket(orderId, e, order.has_ticket)}
                    isSelected={selectedOrderIds.includes(order.id)}
                    onSelect={(e) => handleSelectOrder(order.id, e)}
                    showCheckbox={true}
                  />
                ))}
              </div>
            ) : (
              <DataTable
                columns={getOrderTableColumns()}
                data={orders}
                emptyMessage={t('orders.noOrders')}
                getRowClassName={(order) => {
                  const classes = [];
                  if (selectedOrderIds.includes(order.id)) {
                    classes.push('selected');
                  }
                  // Highlight orders older than 1 day that are not shipped
                  const shippedStatuses = ['shipped', 'cancelled', 'test_order', 'cancelled_refund_shipping', 'closed'];

                  // Get created_at from timestamps object or directly
                  const createdAtStr = order.timestamps?.created_at || order.created_at;
                  if (createdAtStr && !shippedStatuses.includes(order.fulfill_status)) {
                    const createdAt = new Date(createdAtStr);
                    const now = new Date();
                    const hoursSinceCreated = (now - createdAt) / (1000 * 60 * 60);
                    if (hoursSinceCreated > 24) {
                      classes.push('delayed-order');
                    }
                  }
                  return classes.join(' ');
                }}
              />
            )}

            {/* Pagination */}
            <Pagination
              currentPage={currentPage}
              lastPage={totalPages}
              perPage={perPage}
              total={totalOrders}
              onPageChange={handlePageChange}
              onPerPageChange={handlePerPageChange}
              itemName="orders"
            />

            {/* Order Summary - Total Amounts */}
            {activeTab !== 'retail' && summary && userRole !== 'Staff' && (
              <div className="order-summary-bar">
                <div className="summary-item summary-item-all">
                  <span className="summary-label">{t('orders.summary.total')}:</span>
                  <span className="summary-value">{formatCurrency(summary.total_amount_all)}</span>
                </div>
                <div className="summary-item summary-item-page">
                  <span className="summary-label">{t('orders.summary.thisPage')}:</span>
                  <span className="summary-value">{formatCurrency(summary.total_amount_page)}</span>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {showItemsModal && (
        <OrderItemsModal
          order={selectedOrderItems}
          onClose={() => {
            setShowItemsModal(false);
            setSelectedOrderItems(null);
          }}
          onOrderUpdate={() => loadOrders()}
        />
      )}

      {showRetailSaleModal && (
        <RetailSale onClose={() => setShowRetailSaleModal(false)} />
      )}

      {/* Create Ticket Modal */}
      <CreateTicketModal
        isOpen={showCreateTicketModal}
        onClose={() => {
          setShowCreateTicketModal(false);
          setSelectedOrderId(null);
        }}
        onSuccess={() => {
          toast.success('Tạo yêu cầu hỗ trợ thành công!');
          loadOrders(); // Refresh orders to update has_ticket status
        }}
        orderId={selectedOrderId}
      />

      {/* Ticket Exists Modal */}
      <TicketExistsModal
        isOpen={showTicketExistsModal}
        onClose={() => {
          setShowTicketExistsModal(false);
          setSelectedOrderId(null);
        }}
        orderId={selectedOrderId}
        onContinueCreate={() => {
          setShowTicketExistsModal(false);
          setShowCreateTicketModal(true);
        }}
      />

      {/* Buy Label Button */}
      <BuyLabelButton
        selectedOrders={selectedOrderIds}
        onSuccess={handleBuyLabelSuccess}
        onClearSelection={handleClearSelection}
      />

      {/* Copy Tracking Button - Shows when orders are selected */}
      {selectedOrderIds.length > 0 && createPortal(
        <div className="copy-tracking-floating">
          {/* Duplicate — Admin only, and only when exactly ONE order is selected */}
          {userRole === 'Admin' && selectedOrderIds.length === 1 && (
            <button
              className="copy-tracking-btn duplicate-order-btn"
              onClick={handleDuplicateOrder}
              disabled={isDuplicating}
              title={t('orders.actions.duplicateTitle', 'Nhân đôi đơn này thành đơn mới')}
            >
              <Copy size={16} />
              {isDuplicating ? t('common.processing', 'Đang xử lý...') : t('orders.actions.duplicate', 'Nhân đôi')}
            </button>
          )}
          <button
            className="copy-tracking-btn"
            onClick={handleCopyTracking}
            title="Sao chép mã vận đơn của các đơn đã chọn"
          >
            <Copy size={16} />
            Copy Tracking ({selectedOrderIds.length})
          </button>
        </div>,
        document.body
      )}

      {/* Timeline Modal for Table View */}
      {selectedOrderForTimeline && (
        <TimelineModal
          orderId={selectedOrderForTimeline.id}
          orderStt={selectedOrderForTimeline.order_stt}
          onClose={() => setSelectedOrderForTimeline(null)}
        />
      )}

      {/* Edit Order Modal */}
      {editingOrder && (
        <EditOrderModal
          order={editingOrder}
          onClose={() => setEditingOrder(null)}
          onSuccess={() => {
            loadOrders();
          }}
        />
      )}

      {/* Store Required Modal */}
      {showStoreRequiredModal && createPortal(
        <div className="modal-overlay orders-portal">
          <div className="modal-content" style={{ maxWidth: '400px' }}>
            <div className="modal-header">
              <h3>{t('orders.storeRequired.title', 'Store Required')}</h3>
              <button className="close-btn" onClick={() => setShowStoreRequiredModal(false)}><X size={18} /></button>
            </div>
            <div className="modal-body">
              <p style={{ marginBottom: '24px', color: '#4b5563' }}>
                {t('orders.storeRequired.message', 'You need to create a store before creating an order.')}
              </p>
              <div className="modal-actions" style={{ justifyContent: 'flex-end', gap: '12px', display: 'flex' }}>
                <button
                  className="btn btn-secondary"
                  onClick={() => setShowStoreRequiredModal(false)}
                >
                  {t('common.cancel')}
                </button>
                <button
                  className="btn btn-primary"
                  onClick={() => navigate('/stores')}
                >
                  {t('orders.storeRequired.createStore', 'Go to Stores')}
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {showImportModal && createPortal(
        <div
          className="orders-portal"
          onClick={() => !importing && setShowImportModal(false)}
          style={{ position: 'fixed', inset: 0, background: 'rgba(17,24,39,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 16 }}
        >
          <div onClick={(e) => e.stopPropagation()} style={{ background: '#fff', borderRadius: 14, width: '100%', maxWidth: 560, padding: 24, maxHeight: '85vh', overflowY: 'auto' }}>
            <h2 style={{ marginTop: 0, marginBottom: 16, fontSize: 18 }}>{t('orders.import.title', 'Import orders from CSV')}</h2>
            <div style={{ display: 'flex', gap: 10, alignItems: 'stretch', flexWrap: 'wrap', marginBottom: 16 }}>
              <button
                className="btn btn-secondary"
                type="button"
                onClick={handleDownloadTemplate}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <Download size={16} />
                {t('orders.import.downloadTemplate', 'Download template')}
              </button>
              <label
                style={{
                  flex: 1, minWidth: 220, display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer',
                  border: `1.5px dashed ${importFile ? '#6366f1' : '#cbd5e1'}`, borderRadius: 10, padding: '10px 14px',
                  background: importFile ? '#eef2ff' : '#f8fafc', color: importFile ? '#4338ca' : '#64748b',
                  fontSize: 14, transition: 'all 0.15s ease',
                }}
              >
                <Upload size={20} />
                <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: importFile ? 600 : 400 }}>
                  {importFile ? importFile.name : t('orders.import.chooseFile', 'Choose a CSV file…')}
                </span>
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={(e) => setImportFile(e.target.files?.[0] || null)}
                  style={{ display: 'none' }}
                />
              </label>
            </div>

            {importProgress && (
              <div style={{ marginBottom: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 4 }}>
                  <span>{importing ? t('orders.import.processing', 'Processing...') : t('orders.import.completed', 'Completed')}</span>
                  <span>{importProgress.done}/{importProgress.total}</span>
                </div>
                <div style={{ height: 8, background: 'var(--color-bg-tertiary)', borderRadius: 999, overflow: 'hidden' }}>
                  <div style={{
                    height: '100%',
                    width: `${importProgress.total ? Math.round((importProgress.done / importProgress.total) * 100) : 0}%`,
                    background: importing ? 'var(--color-accent-primary)' : 'var(--color-success, #10b981)',
                    transition: 'width 0.2s ease',
                  }} />
                </div>
              </div>
            )}

            {importResult?.results?.length > 0 && (
              <div style={{ border: '1px solid var(--color-border-primary)', borderRadius: 8, padding: 12, marginBottom: 14, fontSize: 13 }}>
                {(() => {
                  const created = importResult.results.filter((r) => r.success).length;
                  const failed = importResult.results.length - created;
                  return (
                    <div style={{ fontWeight: 600, marginBottom: 6 }}>
                      {t('orders.import.summary', 'Created')}: {created} · {failed} {t('orders.import.failedWord', 'failed')}
                    </div>
                  );
                })()}
                <div style={{ maxHeight: 220, overflowY: 'auto' }}>
                  {importResult.results.map((r, i) => (
                    <div key={i} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '3px 0', color: r.success ? '#166534' : '#b91c1c' }}>
                      <span>{r.ref_id} ({r.items})</span>
                      <span style={{ textAlign: 'right', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        {r.success ? `OK #${r.order_id ?? ''}` : <><X size={16} /> {r.message}</>}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button className="btn" type="button" onClick={() => !importing && setShowImportModal(false)} disabled={importing}>
                {t('common.close', 'Close')}
              </button>
              <button className="btn btn-primary" type="button" onClick={handleImportSubmit} disabled={importing || !importFile}>
                {importing ? t('orders.import.importing', 'Importing...') : t('orders.import.upload', 'Upload & Create')}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

export default Orders;
