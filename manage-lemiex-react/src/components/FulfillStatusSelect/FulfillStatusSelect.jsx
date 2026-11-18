import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import orderService from '../../services/orderService';
import { useToast } from '../../contexts/ToastContext';
import { useFulfillStatuses } from '../../contexts/FulfillStatusContext';
import { getOrderStatusLabel } from '../../utils/orderStatus';
import './FulfillStatusSelect.css';

const FulfillStatusSelect = ({ orderId, currentStatus, onStatusChange, disabled = false }) => {
  const { t } = useTranslation();
  const { statuses, loading } = useFulfillStatuses();
  const [changing, setChanging] = useState(false);
  const toast = useToast();

  const allowedStatusValues = ['new_order', 'confirm', 'producing', 'shipped'];
  const filteredStatuses = statuses.filter((status) =>
    allowedStatusValues.includes(status.value)
  );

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
      {/* Keep legacy current statuses displayable without showing them in the menu. */}
      {!filteredStatuses.find(s => s.value === currentStatus) && (
        <option key={currentStatus} value={currentStatus} hidden>
          {getOrderStatusLabel(currentStatus, t)}
        </option>
      )}
      {filteredStatuses.map((status) => (
        <option key={status.value} value={status.value}>
          {getOrderStatusLabel(status.value, t)}
        </option>
      ))}
    </select>
  );
};

export default FulfillStatusSelect;
