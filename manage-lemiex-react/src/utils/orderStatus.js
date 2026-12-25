const ORDER_STATUS_DEFAULTS = {
  new_order: 'New Order',
  producing: 'Producing',
  qc_pass: 'QC Pass',
  packed: 'Packed',
  confirm: 'Confirm',
  pending_stock: 'Pending Stock',
  in_stock: 'In Stock',
  on_hold: 'On Hold',
  awaiting_shipped: 'Awaiting Shipped',
  shipped: 'Shipped',
  return_to_support: 'Return To Support',
  cancelled: 'Cancelled',
  cancelled_refund_shipping: 'Cancelled (Refund Shipping)',
  closed: 'Closed',
  test_order: 'Test Order',
};

export const getOrderStatusLabel = (status, t) => {
  if (!status) return 'N/A';

  const fallback = ORDER_STATUS_DEFAULTS[status]
    || status.split('_').map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');

  return typeof t === 'function' ? t(`orderStatus.${status}`, fallback) : fallback;
};

export const ORDER_STATUS_VALUES = Object.keys(ORDER_STATUS_DEFAULTS);

// Statuses hidden by the default Orders view ("Ẩn đơn đã xong").
export const DONE_STATUSES = ['shipped', 'cancelled', 'cancelled_refund_shipping', 'closed'];
