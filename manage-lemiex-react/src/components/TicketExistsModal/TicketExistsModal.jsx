import { useNavigate } from 'react-router-dom';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, X, Eye, Plus } from 'lucide-react';
import './TicketExistsModal.css';

const TicketExistsModal = ({ isOpen, onClose, orderId, onContinueCreate }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();

  if (!isOpen) return null;

  const handleViewTickets = () => {
    navigate(`/tickets?order_id=${orderId}`);
    onClose();
  };

  const handleContinueCreate = () => {
    onContinueCreate();
    onClose();
  };

  return createPortal(
    <div className="ticket-exists-modal-overlay" onClick={onClose}>
      <div className="ticket-exists-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-icon warning">
            <AlertTriangle size={24} />
          </div>
          <h2>{t('ticket.alreadyExists', 'Ticket Already Exists')}</h2>
          <button className="btn-close-modal" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>

        <div className="modal-body">
          <p className="modal-message">
            {t('ticket.existsMessage', 'This order already has one or more support tickets. Would you like to view existing tickets or create a new one?')}
          </p>

          <div className="modal-actions">
            <button className="btn-action btn-primary" onClick={handleViewTickets}>
              <Eye size={16} />
              {t('ticket.viewExisting', 'View Existing Tickets')}
            </button>

            <button className="btn-action btn-secondary" onClick={handleContinueCreate}>
              <Plus size={16} />
              {t('ticket.createNew', 'Create New Ticket')}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default TicketExistsModal;
