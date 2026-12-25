import { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import orderService from '../../services/orderService';
import { formatDateTime } from '../../utils/datetime';
import './TimelineModal.css';

// Show URLs in a note (e.g. EMB "A => B") as clickable links.
const renderNote = (note) => {
  if (!note) return note;
  return String(note).split(/(https?:\/\/[^\s]+)/g).map((part, i) =>
    /^https?:\/\//.test(part)
      ? <a key={i} href={part} target="_blank" rel="noopener noreferrer">{part}</a>
      : part
  );
};


const TimelineModal = ({ orderId, orderStt, onClose }) => {
  const { t } = useTranslation();
  const [timeline, setTimeline] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    fetchTimeline();
  }, [orderId]);

  const fetchTimeline = async () => {
    try {
      setLoading(true);
      const response = await orderService.getOrderTimeline(orderId);
      setTimeline(response.data.timeline || []);
    } catch (err) {
      setError(err.message || t('timeline.loadError', 'Failed to load timeline'));
    } finally {
      setLoading(false);
    }
  };

  // Show the exact stored time (UTC), not the viewer's machine timezone. See utils/datetime.
  const formatDate = (dateString) => formatDateTime(dateString);

  // Render modal using Portal to escape parent DOM hierarchy
  return createPortal(
    <div className="timeline-modal-overlay" onClick={onClose}>
      <div className="timeline-modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="timeline-modal-header">
          <h2>{t('orders.modal.timeline', 'Order Timeline')}</h2>
          <p className="timeline-order-info">{t('orders.detail.orderStt', 'Order')} #{orderStt}</p>
          <button className="timeline-modal-close" onClick={onClose} aria-label="Đóng"><X size={18} /></button>
        </div>

        <div className="timeline-modal-body">
          {loading && (
            <div className="timeline-loading">
              <div className="spinner"></div>
              <p>{t('timeline.loading', 'Loading timeline...')}</p>
            </div>
          )}

          {error && (
            <div className="timeline-error">
              <p>{error}</p>
            </div>
          )}

          {!loading && !error && timeline.length === 0 && (
            <div className="timeline-empty">
              <p>{t('timeline.noEvents', 'No timeline events found')}</p>
            </div>
          )}

          {!loading && !error && timeline.length > 0 && (
            <div className="timeline-table">
              <table>
                <thead>
                  <tr>
                    <th>{t('timeline.action', 'Action')}</th>
                    <th>{t('timeline.description', 'Description')}</th>
                    <th>{t('orders.table.createdAt', 'Created At')}</th>
                    <th>{t('orders.table.updatedAt', 'Updated At')}</th>
                  </tr>
                </thead>
                <tbody>
                  {timeline.map((event) => (
                    <tr key={event.id}>
                      <td className="timeline-action">{event.action}</td>
                      <td className="timeline-note" style={{ wordBreak: 'break-all' }}>{renderNote(event.note)}</td>
                      <td className="timeline-date">{formatDate(event.created_at)}</td>
                      <td className="timeline-date">{formatDate(event.updated_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="timeline-modal-footer">
          <button className="timeline-modal-btn-close" onClick={onClose}>
            {t('common.close')}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default TimelineModal;
