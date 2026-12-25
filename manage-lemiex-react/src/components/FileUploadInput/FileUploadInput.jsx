import { useState, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, Upload } from 'lucide-react';
import uploadService from '../../services/uploadService';
import './FileUploadInput.css';
import { useEmbFlow } from '../../utils/features';

/**
 * FileUploadInput - Combined URL input with file upload button
 * 
 * @param {Object} props
 * @param {string} props.value - Current URL value
 * @param {function} props.onChange - Callback when URL changes
 * @param {string} props.type - 'mockup' for images, 'design' for PES/EMB files
 * @param {string} props.placeholder - Input placeholder text
 * @param {string} props.accept - File input accept attribute
 * @param {boolean} props.required - Whether field is required
 * @param {number} props.orderId - Optional order ID for file naming
 * @param {boolean} props.compact - Nut tai len chi con icon, khong co chu.
 *   Dung o form co nhieu o URL canh nhau: bon nut "Upload" xep ngang chiem
 *   gan nua be rong hang ma deu lam mot viec.
 */
const FileUploadInput = ({
    value = '',
    onChange,
    type = 'mockup',
    placeholder = 'https://example.com/file',
    accept,
    required = false,
    orderId = null,
    label,
    hint,
    showPreview = true,
    compact = false,
    embFlow: orderEmbFlow,
}) => {
    const { t } = useTranslation();
    const systemEmbFlow = useEmbFlow();
    const embFlow = typeof orderEmbFlow === 'boolean' ? orderEmbFlow : systemEmbFlow;
    const [uploading, setUploading] = useState(false);
    const [error, setError] = useState('');
    const fileInputRef = useRef(null);



    // Default accept based on type
    const defaultAccept = type === 'mockup'
        ? 'image/jpeg,image/png,image/gif,image/webp,.jpg,.jpeg,.png,.gif,.webp'
        : (embFlow
            ? '.emb,.png,.jpg,.jpeg,.webp'
            : '.pes,.emb,.dst,.png,.jpg,.jpeg,.pdf,image/png,image/jpeg,application/pdf');

    const handleFileSelect = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;

        setError('');
        setUploading(true);

        try {
            const response = await uploadService.uploadFile(file, type, orderId);

            if (response.success && response.data?.url) {
                onChange(response.data.url);
            } else {
                setError(response.message || 'Upload failed');
            }
        } catch (err) {
            console.error('Upload error:', err);
            setError(err.response?.data?.message || err.message || 'Upload failed');
        } finally {
            setUploading(false);
            // Reset file input
            if (fileInputRef.current) {
                fileInputRef.current.value = '';
            }
        }
    };

    const handleUrlChange = (e) => {
        onChange(e.target.value);
        setError('');
    };

    const triggerFileSelect = () => {
        fileInputRef.current?.click();
    };

    return (
        <div className="file-upload-input">
            {label && (
                <label className="file-upload-label">
                    {label}
                    {required && <span className="required">*</span>}
                </label>
            )}

            <div className="file-upload-row">
                <input
                    type="url"
                    value={value}
                    onChange={handleUrlChange}
                    placeholder={placeholder}
                    required={required}
                    className="file-upload-url-input"
                    disabled={uploading}
                />

                <button
                    type="button"
                    className={`file-upload-btn${compact ? ' compact' : ''}${uploading ? ' uploading' : ''}`}
                    onClick={triggerFileSelect}
                    disabled={uploading}
                    title={uploading
                        ? t('upload.uploading', 'Uploading...')
                        : t('upload.selectFile', 'Select file to upload')}
                    aria-label={t('upload.selectFile', 'Select file to upload')}
                >
                    {uploading ? (
                        <>
                            <span className="upload-spinner"></span>
                            {!compact && t('upload.uploading', 'Uploading...')}
                        </>
                    ) : compact ? (
                        <Upload size={16} />
                    ) : (
                        t('upload.upload', 'Upload')
                    )}
                </button>

                <input
                    ref={fileInputRef}
                    type="file"
                    accept={accept || defaultAccept}
                    onChange={handleFileSelect}
                    style={{ display: 'none' }}
                />
            </div>

            {error && (
                <small className="file-upload-error"><AlertTriangle size={16} /> {error}</small>
            )}

            {hint && !error && (
                <small className="file-upload-hint">{hint}</small>
            )}

            {showPreview && value && type === 'mockup' && (
                <div className="file-upload-preview">
                    <img src={value} alt="Preview" onError={(e) => e.target.style.display = 'none'} />
                </div>
            )}
        </div>
    );
};

export default FileUploadInput;
