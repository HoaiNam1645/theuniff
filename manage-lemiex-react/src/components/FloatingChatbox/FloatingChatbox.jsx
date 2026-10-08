import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { MessageSquareMore, ChevronLeft, X, FileText, Send } from 'lucide-react';
import supportService from '../../services/supportService';
import authService from '../../services/authService';
import { getUserRole } from '../../utils/permissions';
import { formatDate as formatDateUtc } from '../../utils/datetime';
import echo from '../../config/echo';
import './FloatingChatbox.css';

const FloatingChatbox = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);
  const [tickets, setTickets] = useState([]);
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(false);
  const [newTicketsCount, setNewTicketsCount] = useState(0);
  const [currentUser, setCurrentUser] = useState(null);
  const messagesEndRef = useRef(null);
  const textareaRef = useRef(null);

  // Check if user role is allowed to see chatbox
  const allowedRoles = ['Admin', 'Support', 'Seller'];
  const userRole = getUserRole(currentUser);
  const canSeeChatbox = allowedRoles.includes(userRole);

  useEffect(() => {
    const user = authService.getUser();
    setCurrentUser(user);

    if (user) {
      const role = getUserRole(user);
      // Only fetch tickets if user has allowed role
      if (allowedRoles.includes(role)) {
        fetchNewTickets();
        // Poll for new tickets every 30 seconds
        const interval = setInterval(fetchNewTickets, 30000);
        return () => clearInterval(interval);
      }
    }
  }, []);

  useEffect(() => {
    if (selectedTicket) {
      scrollToBottom();
      subscribeToTicket(selectedTicket.id);
    }
    return () => {
      if (selectedTicket) {
        echo.leave(`ticket.${selectedTicket.id}`);
      }
    };
  }, [selectedTicket]);

  const fetchNewTickets = async () => {
    try {
      const response = await supportService.getTickets({ status: 0, per_page: 50 });

      if (response.success && response.data) {
        // Response structure: { data: { tickets: [...], pagination: {...} } }
        const ticketsData = response.data.tickets || [];
        const totalCount = response.data.pagination?.total || 0;
        setTickets(ticketsData);
        setNewTicketsCount(totalCount);
      }
    } catch (error) {
      console.error('Failed to fetch tickets:', error);
    }
  };

  const subscribeToTicket = (ticketId) => {
    const channel = echo.private(`ticket.${ticketId}`);
    channel.listen('.message.sent', (data) => {
      setSelectedTicket((prev) => {
        if (!prev || prev.id !== ticketId) return prev;
        const messageExists = prev.messages?.some(msg => msg.id === data.message.id);
        if (messageExists) return prev;
        return {
          ...prev,
          messages: [...(prev.messages || []), data.message]
        };
      });
    });
  };

  const handleTicketClick = async (ticket) => {
    setLoading(true);
    try {
      const response = await supportService.getTicketById(ticket.id);
      if (response.success && response.data) {
        setSelectedTicket(response.data);
      }
    } catch (error) {
      console.error('Failed to load ticket:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!message.trim() || !selectedTicket) return;

    try {
      setSending(true);
      const response = await supportService.sendMessage(selectedTicket.id, message.trim(), null);
      if (response.success) {
        setSelectedTicket((prev) => {
          // Check if message already exists to avoid duplicate
          const messageExists = prev.messages?.some(msg => msg.id === response.data.id);
          if (messageExists) return prev;

          return {
            ...prev,
            messages: [...(prev.messages || []), response.data]
          };
        });
        setMessage('');
        if (textareaRef.current) {
          textareaRef.current.style.height = 'auto';
        }
      }
    } catch (error) {
      console.error('Failed to send message:', error);
    } finally {
      setSending(false);
    }
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const formatDate = (dateString) => {
    if (!dateString) return '';
    const date = new Date(dateString);
    const now = new Date();
    const diff = now - date;
    const minutes = Math.floor(diff / 60000);
    if (minutes < 1) return t('chat.justNow', 'Just now');
    if (minutes < 60) return t('chat.minutesAgo', '{{count}}m ago', { count: minutes });
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return t('chat.hoursAgo', '{{count}}h ago', { count: hours });
    return formatDateUtc(dateString); // >24h: show the stored date in UTC (not machine TZ)
  };

  const isMyMessage = (msg) => msg.user?.id === currentUser?.id;

  // Don't render if user is not logged in or doesn't have allowed role
  if (!currentUser || !canSeeChatbox) return null;

  return (
    // Bọc thêm một lớp để CSS của widget có phạm vi riêng: trước đây component
    // trả về Fragment với hai gốc song song nên không có chỗ nào để bọc, và
    // các class chung chung (.empty-state, .spinner...) rò rỉ ra toàn app.
    // Lớp này không có style nên không đổi bố cục — hai con đều position:fixed.
    <div className="floating-chat-widget">
      {/* Floating Button */}
      <button className="floating-chat-button" onClick={() => setIsOpen(!isOpen)}>
        <MessageSquareMore size={18} />
        {newTicketsCount > 0 && (
          <span className="chat-badge">{newTicketsCount > 99 ? '99+' : newTicketsCount}</span>
        )}
      </button>

      {/* Chatbox Container */}
      {isOpen && (
        <div className="floating-chatbox">
          <div className="chatbox-header">
            <div className="header-left">
              {selectedTicket && (
                <button className="btn-back-chat" onClick={() => setSelectedTicket(null)}>
                  <ChevronLeft size={18} />
                </button>
              )}
              <h3>{selectedTicket ? t('chat.ticketNumber', 'Ticket #{{id}}', { id: selectedTicket.id }) : t('chat.supportTickets', 'Support Tickets')}</h3>
            </div>
            <button className="btn-close-chat" onClick={() => setIsOpen(false)}>
              <X size={18} />
            </button>
          </div>

          <div className="chatbox-body">
            {!selectedTicket ? (
              // Ticket List
              <div className="ticket-list">
                {tickets.length === 0 ? (
                  <div className="empty-state">
                    <FileText size={20} />
                    <p>{t('chat.noNewTickets', 'No new tickets')}</p>
                  </div>
                ) : (
                  tickets.map((ticket) => (
                    <div key={ticket.id} className="ticket-item" onClick={() => handleTicketClick(ticket)}>
                      <div className="ticket-item-header">
                        <span className="ticket-item-id">#{ticket.id}</span>
                        <span className="ticket-item-time">{formatDate(ticket.created_at)}</span>
                      </div>
                      <p className="ticket-item-subject">{ticket.subject}</p>
                      {ticket.order && (
                        <span className="ticket-item-order">{t('chat.order', 'Order')}: {ticket.order.order_stt}</span>
                      )}
                    </div>
                  ))
                )}
              </div>
            ) : (
              // Chat View
              <>
                {loading ? (
                  <div className="chat-loading">
                    <div className="spinner"></div>
                  </div>
                ) : (
                  <>
                    <div className="chat-messages-mini">
                      {selectedTicket.messages?.map((msg) => (
                        <div key={msg.id} className={`chat-msg ${isMyMessage(msg) ? 'msg-mine' : 'msg-other'}`}>
                          <div className="msg-avatar">{msg.user?.username?.charAt(0).toUpperCase()}</div>
                          <div className="msg-content">
                            <div className="msg-header">
                              <span className="msg-author">{msg.user?.username}</span>
                              <span className="msg-time">{formatDate(msg.created_at)}</span>
                            </div>
                            <div className="msg-body">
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
                                    <a href={msg.message} target="_blank" rel="noopener noreferrer">
                                      <img src={msg.message} alt="Image" style={{ maxWidth: '200px', borderRadius: '8px', cursor: 'pointer', marginTop: '4px' }} />
                                    </a>
                                  );
                                } else if (isPdfUrl) {
                                  return (
                                    <a href={msg.message} target="_blank" rel="noopener noreferrer" style={{ color: '#667eea', textDecoration: 'underline', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                      <FileText size={16} /> {t('chat.viewPdf', 'View PDF')}
                                    </a>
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
                    </div>

                    <form className="chat-input-mini" onSubmit={handleSendMessage}>
                      <textarea
                        ref={textareaRef}
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault();
                            handleSendMessage(e);
                          }
                        }}
                        placeholder={t('chat.typeMessage', 'Type a message...')}
                        disabled={sending}
                        rows={1}
                        onInput={(e) => {
                          e.target.style.height = 'auto';
                          e.target.style.height = Math.min(e.target.scrollHeight, 80) + 'px';
                        }}
                      />
                      <button type="submit" disabled={sending || !message.trim()} aria-label="Send"><Send size={18} /></button>
                    </form>
                  </>
                )}
              </>
            )}
          </div>

          {selectedTicket && (
            <div className="chatbox-footer">
              <button className="btn-view-full" onClick={() => navigate(`/tickets/${selectedTicket.id}`)}>
                {t('chat.viewFullDetails', 'View Full Details')}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default FloatingChatbox;
