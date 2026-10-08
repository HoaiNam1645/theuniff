import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import orderService from '../../services/orderService';
import { useToast } from '../../contexts/ToastContext';
import { useFulfillStatuses } from '../../contexts/FulfillStatusContext';
import './FulfillStatusSelect.css';

const FulfillStatusSelect = ({ orderId, currentStatus, onStatusChange, disabled = false }) => {
  const { t } = useTranslation();
  const { statuses, loading } = useFulfillStatuses();
  const [changing, setChanging] = useState(false);
  const toast = useToast();

  // Get user role from localStorage
  const getUserRole = () => {
    try {
      const userStr = localStorage.getItem('user');
      if (userStr) {
        const user = JSON.parse(userStr);
        return user?.role?.name || user?.role_name || null;
      }
    } catch (e) {
      console.error('Error parsing user from localStorage:', e);
    }
    return null;
  };

  // Filter statuses based on role and current status
  const getFilteredStatuses = () => {
    const userRole = getUserRole();
    const isSeller = userRole === 'Seller' || userRole === 'seller';

    // For Sellers with new_order status, only allow on_hold and cancelled
    if (isSeller && currentStatus === 'new_order') {
      return statuses.filter(s =>
        s.value === 'on_hold' || s.value === 'cancelled'
      );
    }

    return statuses;
  };

  const filteredStatuses = getFilteredStatuses();

  const handleChange = async (e) => {
    const newStatus = e.target.value;

    if (newStatus === currentStatus || !newStatus) {
      return;
    }

    // Special handling for cancelled_refund_shipping
    if (newStatus === 'cancelled_refund_shipping') {
      const confirmMessage = t('fulfillStatus.confirmCancel', 'Are you sure you want to cancel this order?\n\nThis will:\n- Cancel the order\n- Refund shipping cost to seller\'s wallet');

      if (!window.confirm(confirmMessage)) {
        e.target.value = currentStatus;
        return;
      }

      try {
        setChanging(true);
        const response = await orderService.cancelWithShippingRefund(orderId);

        if (response.status) {
          toast.success(response.message || t('fulfillStatus.cancelSuccess', 'Order cancelled with shipping refund'));
          if (onStatusChange) {
            onStatusChange(response.data);
          }
        } else {
          toast.error(response.message || t('fulfillStatus.cancelFailed', 'Failed to cancel order'));
          e.target.value = currentStatus;
        }
      } catch (error) {
        console.error('Failed to cancel order:', error);
        const errorMessage = error.response?.data?.message || error.message || t('fulfillStatus.cancelFailed', 'Failed to cancel order');
        toast.error(errorMessage);
        e.target.value = currentStatus;
      } finally {
        setChanging(false);
      }
      return;
    }

    // Normal status change
    try {
      setChanging(true);
      const response = await orderService.changeFulfillStatus(orderId, newStatus);

      if (response.status) {
        toast.success(response.message || t('fulfillStatus.changeSuccess', 'Status changed successfully'));
        if (onStatusChange) {
          onStatusChange(response.data);
        }
      } else {
        toast.error(response.message || t('fulfillStatus.changeFailed', 'Failed to change status'));
        e.target.value = currentStatus;
      }
    } catch (error) {
      console.error('Failed to change status:', error);
      const errorMessage = error.response?.data?.message || error.message || t('fulfillStatus.changeFailed', 'Failed to change status');
      toast.error(errorMessage);
      e.target.value = currentStatus;
    } finally {
      setChanging(false);
    }
  };

  /**
   * Nhóm trạng thái theo Ý NGHĨA, không phải theo màu riêng cho từng cái.
   * Màu thật nằm trong CSS (token) nên đổi bảng màu hay bật dark mode đều đúng.
   */
  const getStatusTone = (status) => {
    const tones = {
      new_order: 'neutral',      // chưa có gì xảy ra
      test_order: 'neutral',
      cancelled: 'neutral',
      closed: 'neutral',
      confirm: 'info',           // đã xác nhận, đang chờ tới lượt
      in_stock: 'info',
      producing: 'progress',     // đang chạy
      pending_stock: 'warning',  // cần người xử lý
      return_to_support: 'warning',
      awaiting_shipped: 'warning',
      on_hold: 'danger',
      cancelled_refund_shipping: 'danger',
      shipped: 'success',        // xong
    };
    return tones[status] || 'neutral';
  };

  if (loading) {
    return <span className="fulfill-status-loading">{t('common.loading', 'Loading...')}</span>;
  }

  return (
    <select
      className={`fulfill-status-select tone-${getStatusTone(currentStatus)}`}
      value={currentStatus}
      onChange={handleChange}
      disabled={disabled || changing}
      style={{ cursor: changing ? 'wait' : 'pointer' }}
    >
      {/* Always include current status option so it displays correctly */}
      {!filteredStatuses.find(s => s.value === currentStatus) && (
        <option key={currentStatus} value={currentStatus}>
          {currentStatus.replace('_', ' ').toUpperCase()}
        </option>
      )}
      {filteredStatuses.map((status) => (
        <option key={status.value} value={status.value}>
          {status.label}
        </option>
      ))}
    </select>
  );
};

export default FulfillStatusSelect;
