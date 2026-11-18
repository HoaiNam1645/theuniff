import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, ShoppingBag, FileText, Paperclip, Send, X } from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import LoadingSpinner from '../../components/LoadingSpinner/LoadingSpinner';
import supportService from '../../services/supportService';
import authService from '../../services/authService';
import echo from '../../config/echo';
import { formatDateTime } from '../../utils/datetime';
import './TicketDetail.css';

const TicketDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const toast = useToast();
  const messagesEndRef = useRef(null);
  const fileInputRef = useRef(null);

  const [ticket, setTicket] = useState(null);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [currentUser, setCurrentUser] = useState(null);

  const [message, setMessage] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);

  useEffect(() => {
    const user = authService.getUser();
    setCurrentUser(user);
    fetchTicketDetail();

    // Subscribe to WebSocket channel for real-time messages
    const channel = echo.private(`ticket.${id}`);

    channel
      .listen('.message.sent', (data) => {
        console.log('data', data);
        // Add new message to the list (avoid duplicate if it's our own message)
        setTicket((prevTicket) => {
          if (!prevTicket) return prevTicket;
          console.log(data.message.user.username === "seller");

          // Check if message already exists (optimistic update)
          const messageExists = prevTicket.messages?.some(msg => msg.id === data.message.id);
          if (messageExists) return prevTicket;

          const updatedTicket = {
            ...prevTicket,
            messages: [...(prevTicket.messages || []), data.message]
          };

          // Only show notification and reload if:
          // 1. Message is from Seller (role_id = 3)
          // 2. Ticket status was Solved (status = 1)
          // 3. Message is not from current user
          const isFromSeller = data.message.user.username === "seller";
          const wasTicketSolved = prevTicket.status === 1;
          const isNotMyMessage = data.message.user.id !== user?.id;

          if (isFromSeller && wasTicketSolved && isNotMyMessage) {
            toast.info(t('tickets.detail.reopenedBy', { user: data.message.user.username, defaultValue: `Ticket reopened by ${data.message.user.username}` }));
            // Reload ticket to get updated status
            fetchTicketDetail();
          }

          return updatedTicket;
        });
      })
      .error((error) => {
        console.error('WebSocket channel error:', error);
      });

    // Cleanup: leave channel when component unmounts
    return () => {
      channel.stopListening('.message.sent');
      echo.leave(`ticket.${id}`);
    };
  }, [id, toast]);

  useEffect(() => {
    scrollToBottom();
  }, [ticket?.messages]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const fetchTicketDetail = async () => {
    try {
      setLoading(true);
      const response = await supportService.getTicketById(id);

      if (response.success && response.data) {
        setTicket(response.data);
      }
    } catch (error) {
      console.error('Failed to load ticket:', error);
      toast.error(t('tickets.messages.loadDetailFailed', 'Failed to load ticket details'));
      navigate('/tickets');
    } finally {
      setLoading(false);
    }
  };

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      // Validate file size (max 10MB)
      if (file.size > 10 * 1024 * 1024) {
        toast.error(t('tickets.detail.fileSizeError', 'File size must be less than 10MB'));
        return;
      }

      // Validate file type
      const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'application/pdf'];
      if (!allowedTypes.includes(file.type)) {
        toast.error(t('tickets.detail.fileTypeError', 'Only JPG, PNG, GIF, and PDF files are allowed'));
        return;
      }

      setSelectedFile(file);

      // Create preview for images
      if (file.type.startsWith('image/')) {
        const reader = new FileReader();
        reader.onloadend = () => {
          setPreviewUrl(reader.result);
        };
        reader.readAsDataURL(file);
      } else {
        setPreviewUrl(null);
      }
    }
  };

  const removeFile = () => {
    setSelectedFile(null);
    setPreviewUrl(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();

    // When image is selected, send image only (no text required)
    // When no image, text is required
    if (!selectedFile && !message.trim()) {
      toast.error(t('tickets.chat.enterMessage', 'Please enter a message or attach a file'));
      return;
    }

    try {
      setSending(true);

      // If image is selected, send empty message (image URL will be saved in message field by backend)
      const messageText = selectedFile ? '' : message.trim();
      const response = await supportService.sendMessage(id, messageText, selectedFile);

      if (response.success) {
        // Add message to local state immediately (optimistic update)
        setTicket((prevTicket) => {
          if (!prevTicket) return prevTicket;

          // Check if message already exists to avoid duplicate
          const messageExists = prevTicket.messages?.some(msg => msg.id === response.data.id);
          if (messageExists) return prevTicket;

          return {
            ...prevTicket,
            messages: [...(prevTicket.messages || []), response.data]
          };
        });

        setMessage('');
        removeFile();

        // Reset textarea height
        const textarea = document.querySelector('.chat-input');
        if (textarea) {
          textarea.style.height = 'auto';
          textarea.classList.remove('has-scroll');
        }
      }
    } catch (error) {
      console.error('Failed to send message:', error);
      toast.error(t('tickets.messages.sendFailed', 'Failed to send message'));
    } finally {
      setSending(false);
    }
  };

  const handleStatusChange = async (newStatus) => {
    try {
      const response = await supportService.updateTicketStatus(id, newStatus);

      if (response.success) {
        toast.success(t('tickets.messages.statusUpdated', 'Status updated successfully!'));
        fetchTicketDetail();
      }
    } catch (error) {
      console.error('Failed to update status:', error);
      toast.error(t('tickets.messages.statusUpdateFailed', 'Failed to update status'));
    }
  };

  const isMyMessage = (msg) => {
    return msg.user?.id === currentUser?.id;
  };

  if (loading) {
    return (
      <div className="ticket-detail-page ticket-detail-loading">
        <LoadingSpinner />
        <p>{t('tickets.detail.loading', 'Loading ticket...')}</p>
      </div>
    );
  }

  if (!ticket) {
    return (
      <div className="ticket-detail-error ticket-detail-page">
        <h2>{t('tickets.detail.notFound', 'Ticket not found')}</h2>
        <button onClick={() => navigate('/tickets')} className="btn-back">
          {t('tickets.detail.backToTickets', 'Back to Tickets')}
        </button>
      </div>
    );
  }

  return (
    <div className="ticket-detail-page">
      {/* Header */}
      <div className="ticket-detail-header">
        <div className="header-top-row">
          <button onClick={() => navigate('/tickets')} className="btn-back-icon">
            <ChevronLeft size={16} />
            {t('tickets.detail.back', 'Back')}
          </button>

          <div className="header-actions">
            <span className={`ticket-status-badge ${ticket.status === 0 ? 'status-new' : 'status-solved'}`}>
              {ticket.status === 0 ? t('tickets.status.new', 'New') : t('tickets.status.solved', 'Solved')}
            </span>

            {currentUser?.role?.name === 'Admin' && ticket.status === 0 && (
              <button
                onClick={() => handleStatusChange(1)}
                className="btn-solve"
              >
                {t('tickets.detail.markSolved', 'Mark as Solved')}
              </button>
            )}

            {currentUser?.role?.name === 'Admin' && ticket.status === 1 && (
              <button
                onClick={() => handleStatusChange(0)}
                className="btn-reopen"
              >
                {t('tickets.detail.reopen', 'Reopen')}
              </button>
            )}
          </div>
        </div>

        <div className="header-info-row">
          <div className="ticket-info-group">
            <h1 className="ticket-title">Ticket #{ticket.id}</h1>
            <span className="ticket-divider">•</span>
            <p className="ticket-subject">{ticket.subject}</p>
          </div>
          {ticket.order && (
            <span className="ticket-order-badge">
              <ShoppingBag size={16} />
              {ticket.order.order_stt}
            </span>
          )}
        </div>
      </div>

      {/* Chat Container */}
      <div className="ticket-chat-container">
        {/* Messages */}
        <div className="chat-messages">
          {ticket.messages && ticket.messages.length > 0 ? (
            <>
              {ticket.messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`chat-message ${isMyMessage(msg) ? 'message-mine' : 'message-other'}`}
                >
                  <div className="message-avatar">
                    {msg.user?.username?.charAt(0).toUpperCase() || '?'}
                  </div>

                  <div className="message-content">
                    <div className="message-header">
                      <span className="message-author">{msg.user?.username || t('tickets.chat.unknown', 'Unknown')}</span>
                      <span className="message-time">{formatDateTime(msg.created_at)}</span>
                    </div>

                    <div className="message-body">
                      {(() => {
                        // Check if message is a URL (image link)
                        const isImageUrl = msg.message && (
                          msg.message.startsWith('http') &&
                          (msg.message.includes('.jpg') ||
                            msg.message.includes('.jpeg') ||
                            msg.message.includes('.png') ||
                            msg.message.includes('.gif') ||
                            msg.message.includes('.webp'))
                        );

                        const isPdfUrl = msg.message && msg.message.startsWith('http') && msg.message.includes('.pdf');

                        if (isImageUrl) {
                          return (
                            <div className="message-image">
                              <a href={msg.message} target="_blank" rel="noopener noreferrer">
                                <img src={msg.message} alt="Image" className="message-img" style={{ cursor: 'pointer' }} />
                              </a>
                            </div>
                          );
                        } else if (isPdfUrl) {
                          return (
                            <div className="message-image">
                              <a href={msg.message} target="_blank" rel="noopener noreferrer" className="message-file-link">
                                <FileText size={16} /> {t('tickets.detail.viewPdf', 'View PDF')}
                              </a>
                            </div>
                          );
                        } else {
                          return msg.message;
                        }
                      })()}
                    </div>
                  </div>
                </div>
              ))}
              <div ref={messagesEndRef} />
            </>
          ) : (
            <div className="chat-empty">
              <p>{t('tickets.detail.noMessages', 'No messages yet. Start the conversation!')}</p>
            </div>
          )}
        </div>

        {/* Input Area */}
        <div className="chat-input-container">
          {/* File Preview */}
          {selectedFile && (
            <div className="file-preview-bar">
              <div className="file-preview-content">
                {previewUrl ? (
                  <img src={previewUrl} alt="Preview" className="file-preview-img" />
                ) : (
                  <div className="file-preview-icon"><FileText size={24} /></div>
                )}
                <div className="file-preview-info">
                  <span className="file-preview-name">{selectedFile.name}</span>
                  <span className="file-preview-size">
                    {(selectedFile.size / 1024).toFixed(2)} KB
                  </span>
                </div>
              </div>
              <button onClick={removeFile} className="file-preview-remove" aria-label="Đóng"><X size={18} /></button>
            </div>
          )}

          {/* Input Form */}
          <form onSubmit={handleSendMessage} className="chat-input-form">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="btn-attach"
              disabled={sending}
              title="Đính kèm tệp"
            >
              <Paperclip size={18} />
            </button>

            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileChange}
              accept="image/jpeg,image/jpg,image/png,image/gif,application/pdf"
              style={{ display: 'none' }}
            />

            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSendMessage(e);
                }
              }}
              placeholder={selectedFile ? t('tickets.chat.placeholderImage', "Image selected - ready to send") : t('tickets.chat.placeholder', "Type your message... (Shift+Enter for new line)")}
              className="chat-input"
              disabled={sending || selectedFile}
              rows={1}
              style={{
                height: 'auto',
                minHeight: '44px'
              }}
              onInput={(e) => {
                const target = e.target;
                target.style.height = 'auto';
                const newHeight = Math.min(target.scrollHeight, 120);
                target.style.height = newHeight + 'px';

                // Only show scrollbar when content exceeds max height
                if (target.scrollHeight > 120) {
                  target.classList.add('has-scroll');
                } else {
                  target.classList.remove('has-scroll');
                }
              }}
            />

            <button
              type="submit"
              className="btn-send"
              disabled={sending || (!message.trim() && !selectedFile)}
              title={selectedFile ? "Send image" : "Send message"}
            >
              {sending ? (
                <span className="spinner-small"></span>
              ) : (
                <Send size={18} />
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};

export default TicketDetail;
