import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { FileText, UploadCloud, X } from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import supportService from '../../services/supportService';
import './CreateTicketModal.css';

const CreateTicketModal = ({ isOpen, onClose, onSuccess, orderId }) => {
  const { t } = useTranslation();
  const toast = useToast();
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({});
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);

  const [formData, setFormData] = useState({
    order_id: orderId || '',
    subject: '',
    message: '',
  });

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    // Clear error for this field
    if (errors[name]) {
      setErrors(prev => ({ ...prev, [name]: '' }));
    }
  };

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      // Validate file size (max 10MB)
      if (file.size > 10 * 1024 * 1024) {
        toast.error(t('ticket.fileSizeError', 'File size must be less than 10MB'));
        return;
      }

      // Validate file type
      const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'application/pdf'];
      if (!allowedTypes.includes(file.type)) {
        toast.error(t('ticket.fileTypeError', 'Only JPG, PNG, GIF, and PDF files are allowed'));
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

      // Clear file error
      if (errors.file) {
        setErrors(prev => ({ ...prev, file: '' }));
      }
    }
  };

  const removeFile = () => {
    setSelectedFile(null);
    setPreviewUrl(null);
    // Reset file input
    const fileInput = document.getElementById('file-input');
    if (fileInput) {
      fileInput.value = '';
    }
  };

  const validateForm = () => {
    const newErrors = {};

    if (!formData.subject) {
      newErrors.subject = t('ticket.subjectRequired', 'Subject is required');
    }

    if (!formData.message) {
      newErrors.message = t('ticket.messageRequired', 'Message is required');
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!validateForm()) {
      return;
    }

    // Validate orderId
    if (!orderId) {
      toast.error(t('ticket.orderIdMissing', 'Order ID is missing. Please try again.'));
      return;
    }

    try {
      setLoading(true);

      // Create FormData for file upload
      const submitData = new FormData();
      submitData.append('order_id', orderId.toString());
      submitData.append('subject', formData.subject.trim());
      submitData.append('message', formData.message.trim());

      if (selectedFile) {
        submitData.append('file', selectedFile);
      }

      // Debug log
      console.log('Submitting ticket:', {
        order_id: orderId,
        subject: formData.subject,
        message: formData.message,
        has_file: !!selectedFile
      });

      const response = await supportService.createTicket(submitData);

      if (response.success) {
        // Don't show toast here, let parent component handle it
        onSuccess();
        handleClose();
      }
    } catch (error) {
      console.error('Failed to create ticket:', error);
      console.error('Error response:', error.response?.data);

      // Handle validation errors from backend
      if (error.response?.data?.errors) {
        setErrors(error.response.data.errors);
        const firstError = Object.values(error.response.data.errors)[0];
        toast.error(Array.isArray(firstError) ? firstError[0] : firstError);
      } else {
        const errorMessage = error.response?.data?.message || t('ticket.createFailed', 'Failed to create ticket. Please try again.');
        toast.error(errorMessage);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setFormData({
      order_id: orderId || '',
      subject: '',
      message: '',
    });
    setSelectedFile(null);
    setPreviewUrl(null);
    setErrors({});
    onClose();
  };

  if (!isOpen) return null;

  return createPortal(
    <div className="create-ticket-modal-overlay" onClick={handleClose}>
      <div className="create-ticket-modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="create-ticket-modal-header">
          <div>
            <h2>{t('ticket.createTitle', 'Create Support Ticket')}</h2>
            <p className="create-ticket-subtitle">{t('ticket.createSubtitle', 'Report an issue with this order')}</p>
          </div>
          <button className="create-ticket-modal-close" onClick={handleClose} aria-label="Close"><X size={18} /></button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="create-ticket-modal-body">
            {/* Subject */}
            <div className="form-group">
              <label htmlFor="subject" className="form-label">
                {t('ticket.subject', 'Subject')} <span className="required">*</span>
              </label>
              <input
                type="text"
                id="subject"
                name="subject"
                value={formData.subject}
                onChange={handleChange}
                placeholder={t('ticket.subjectPlaceholder', 'Brief description of the issue')}
                className={`form-input ${errors.subject ? 'error' : ''}`}
                disabled={loading}
              />
              {errors.subject && <span className="error-message">{errors.subject}</span>}
            </div>

            {/* Message */}
            <div className="form-group">
              <label htmlFor="message" className="form-label">
                {t('ticket.message', 'Message')} <span className="required">*</span>
              </label>
              <textarea
                id="message"
                name="message"
                value={formData.message}
                onChange={handleChange}
                placeholder={t('ticket.messagePlaceholder', 'Describe the issue in detail...')}
                className={`form-textarea ${errors.message ? 'error' : ''}`}
                disabled={loading}
                rows={5}
              />
              {errors.message && <span className="error-message">{errors.message}</span>}
            </div>

            {/* File Upload */}
            <div className="form-group">
              <label htmlFor="file-input" className="form-label">
                {t('ticket.attachFile', 'Attach File (Optional)')}
              </label>
              <div className="file-upload-container">
                {!selectedFile ? (
                  <label htmlFor="file-input" className="file-upload-label">
                    <UploadCloud size={24} />
                    <span>{t('ticket.clickToUpload', 'Click to upload or drag and drop')}</span>
                    <span className="file-hint">{t('ticket.fileHint', 'JPG, PNG, GIF, PDF (max 10MB)')}</span>
                  </label>
                ) : (
                  <div className="file-preview">
                    {previewUrl ? (
                      <img src={previewUrl} alt="Preview" className="preview-image" />
                    ) : (
                      <div className="file-icon">
                        <FileText size={24} />
                      </div>
                    )}
                    <div className="file-info">
                      <p className="file-name">{selectedFile.name}</p>
                      <p className="file-size">{(selectedFile.size / 1024).toFixed(2)} KB</p>
                    </div>
                    <button
                      type="button"
                      onClick={removeFile}
                      className="remove-file-btn"
                      disabled={loading}
                    >
                      ×
                    </button>
                  </div>
                )}
                <input
                  type="file"
                  id="file-input"
                  onChange={handleFileChange}
                  accept="image/jpeg,image/jpg,image/png,image/gif,application/pdf"
                  style={{ display: 'none' }}
                  disabled={loading}
                />
              </div>
              {errors.file && <span className="error-message">{errors.file}</span>}
            </div>
          </div>

          <div className="create-ticket-modal-footer">
            <button
              type="button"
              className="btn-cancel"
              onClick={handleClose}
              disabled={loading}
            >
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              className="btn-submit"
              disabled={loading}
            >
              {loading ? (
                <>
                  <span className="spinner-small"></span>
                  {t('ticket.creating', 'Creating...')}
                </>
              ) : (
                t('ticket.createNew', 'Create Ticket')
              )}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};

export default CreateTicketModal;
