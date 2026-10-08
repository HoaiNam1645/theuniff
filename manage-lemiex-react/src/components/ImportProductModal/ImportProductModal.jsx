import { useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { X, Download, FileDown, FileText, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import LoadingSpinner from '../LoadingSpinner/LoadingSpinner';
import productService from '../../services/productService';
import './ImportProductModal.css';

const ImportProductModal = ({ isOpen, onClose, onSuccess }) => {
  const { t } = useTranslation();
  const toast = useToast();
  const fileInputRef = useRef(null);

  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState('upload'); // upload, preview, importing, done
  const [preview, setPreview] = useState(null);
  const [errors, setErrors] = useState([]);
  const [importResult, setImportResult] = useState(null);

  const handleFileChange = (e) => {
    const selectedFile = e.target.files[0];
    if (selectedFile) {
      if (!selectedFile.name.endsWith('.csv')) {
        toast.error(t('importProduct.selectCsvFile', 'Please select a CSV file'));
        return;
      }
      setFile(selectedFile);
      setErrors([]);
      setPreview(null);
    }
  };

  const handleDownloadTemplate = async () => {
    try {
      setLoading(true);
      const response = await productService.downloadImportTemplate();

      // Handle both blob and text response
      let blob;
      if (response instanceof Blob) {
        blob = response;
      } else if (typeof response === 'string') {
        blob = new Blob([response], { type: 'text/csv' });
      } else {
        // If response is axios response object
        blob = new Blob([response.data || response], { type: 'text/csv' });
      }

      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'product_import_template.csv';
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      toast.success(t('importProduct.templateDownloaded', 'Template downloaded'));
    } catch (error) {
      console.error('Download error:', error);
      toast.error(t('importProduct.downloadFailed', 'Failed to download template'));
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadCurrentData = async () => {
    try {
      setLoading(true);
      const response = await productService.downloadCurrentImportData();

      let blob;
      if (response instanceof Blob) {
        blob = response;
      } else if (typeof response === 'string') {
        blob = new Blob([response], { type: 'text/csv' });
      } else {
        blob = new Blob([response.data || response], { type: 'text/csv' });
      }

      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'product_import_export.csv';
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      toast.success(t('importProduct.currentDataDownloaded', 'Current product data downloaded'));
    } catch (error) {
      console.error('Download current data error:', error);
      toast.error(t('importProduct.currentDataDownloadFailed', 'Failed to download current product data'));
    } finally {
      setLoading(false);
    }
  };

  const handlePreview = async () => {
    if (!file) {
      toast.error(t('importProduct.selectFileFirst', 'Please select a file first'));
      return;
    }

    try {
      setLoading(true);
      setErrors([]);
      const response = await productService.previewImport(file);

      if (response.code === 200) {
        setPreview(response.data);
        setStep('preview');
      }
    } catch (error) {
      const errorData = error.response?.data;
      if (errorData?.errors) {
        setErrors(errorData.errors);
      } else {
        toast.error(errorData?.message || t('importProduct.previewFailed', 'Failed to preview CSV'));
      }
    } finally {
      setLoading(false);
    }
  };

  const handleImport = async () => {
    if (!file) return;

    try {
      setLoading(true);
      setStep('importing');
      const response = await productService.importCSV(file);

      if (response.code === 200) {
        setImportResult(response.data);
        setStep('done');
        const msg = response.data?.queued
          ? t('importProduct.importQueued', 'Import queued! Products are being processed in the background.')
          : t('importProduct.importSuccess', 'Products imported successfully!');
        toast.success(msg);
      }
    } catch (error) {
      const errorData = error.response?.data;
      if (errorData?.errors) {
        setErrors(errorData.errors);
        setStep('preview');
      } else {
        toast.error(errorData?.message || t('importProduct.importFailed', 'Failed to import products'));
        setStep('preview');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setFile(null);
    setStep('upload');
    setPreview(null);
    setErrors([]);
    setImportResult(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    onClose();
    if (step === 'done' && onSuccess) {
      onSuccess();
    }
  };

  const handleReset = () => {
    setFile(null);
    setStep('upload');
    setPreview(null);
    setErrors([]);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  if (!isOpen) return null;

  return createPortal(
    <div className="import-modal modal-overlay" onClick={handleClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>{t('importProduct.title', 'Import Products from CSV')}</h2>
          <button className="modal-close" onClick={handleClose} aria-label="Close"><X size={18} /></button>
        </div>

        <div className="modal-body">
          {/* Step: Upload */}
          {step === 'upload' && (
            <div className="import-step upload-step">
              <div className="template-section">
                <p>{t('importProduct.downloadTemplateDesc', 'Download the CSV template to see the required format:')}</p>
                <div className="template-actions">
                  <button
                    className="btn btn-secondary"
                    onClick={handleDownloadTemplate}
                    disabled={loading}
                  >
                    {loading ? <LoadingSpinner size="small" /> : <><Download size={16} /> {t('importProduct.downloadTemplate', 'Download Template')}</>}
                  </button>
                  <button
                    className="btn btn-secondary"
                    onClick={handleDownloadCurrentData}
                    disabled={loading}
                  >
                    {loading ? <LoadingSpinner size="small" /> : <><FileDown size={16} /> {t('importProduct.downloadCurrentData', 'Download Current Data')}</>}
                  </button>
                </div>
              </div>

              <div className="upload-section">
                <div className="file-drop-zone">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".csv"
                    onChange={handleFileChange}
                    className="file-input"
                    id="csv-file-input"
                  />
                  <label htmlFor="csv-file-input" className="file-label">
                    <div className="file-icon"><FileText size={24} /></div>
                    <p>{file ? file.name : t('importProduct.clickToSelect', 'Click to select CSV file')}</p>
                    <span className="file-hint">{t('importProduct.orDragDrop', 'or drag and drop')}</span>
                  </label>
                </div>

                {file && (
                  <div className="file-info">
                    <span className="file-name">{file.name}</span>
                    <span className="file-size">({(file.size / 1024).toFixed(1)} KB)</span>
                  </div>
                )}
              </div>

              {errors.length > 0 && (
                <div className="errors-section">
                  <h4><AlertTriangle size={20} /> {t('importProduct.validationErrors', 'Validation Errors')}:</h4>
                  <ul className="error-list">
                    {errors.slice(0, 10).map((error, index) => (
                      <li key={index}>{error}</li>
                    ))}
                    {errors.length > 10 && (
                      <li className="more-errors">...{t('importProduct.andMoreErrors', 'and {{count}} more errors', { count: errors.length - 10 })}</li>
                    )}
                  </ul>
                </div>
              )}

              <div className="format-info">
                <h4>{t('importProduct.csvFormatReq', 'CSV Format Requirements')}:</h4>
                <ul>
                  <li><strong>product_name</strong> ({t('common.required', 'required')}) - {t('createProduct.productName', 'Product name')}</li>
                  <li><strong>variant_id</strong> ({t('common.required', 'required')}) - {t('importProduct.uniqueVariantId', 'Unique variant identifier')}</li>
                  <li><strong>product_style, product_brand</strong> - {t('importProduct.productAttrs', 'Product attributes')}</li>
                  <li><strong>color, size, stock</strong> - {t('importProduct.variantAttrs', 'Variant attributes')}</li>
                  <li>
                    <strong>decoration_methods</strong> - {t('importProduct.decorationMethods', 'Hình thức sản phẩm làm được: embroidery, print, hoặc cả hai — ngăn bằng dấu phẩy')}
                  </li>
                  <li>
                    <strong>method</strong> - {t('importProduct.priceMethod', 'Kênh của bộ giá trên dòng đó. Sản phẩm hai nhãn thì làm HAI dòng cùng variant_id: một dòng embroidery, một dòng print')}
                  </li>
                  <li><strong>tier_X_type</strong> - {t('createProduct.pricing', 'Pricing')} (e.g., tier_0_base_cost)</li>
                  <li>{t('importProduct.reimportHint', 'You can download current data, edit prices, then import the same file back to update existing variants.')}</li>
                </ul>
              </div>
            </div>
          )}

          {/* Step: Preview */}
          {step === 'preview' && preview && (
            <div className="import-step preview-step">
              <div className="preview-summary">
                <div className="summary-card">
                  <span className="summary-value">{preview.total_products}</span>
                  <span className="summary-label">{t('importProduct.products', 'Products')}</span>
                </div>
                <div className="summary-card">
                  <span className="summary-value">{preview.total_variants}</span>
                  <span className="summary-label">{t('productVariants.columns.variants', 'Variants')}</span>
                </div>
                <div className="summary-card new">
                  <span className="summary-value">{preview.new_products}</span>
                  <span className="summary-label">{t('importProduct.newProducts', 'New Products')}</span>
                </div>
                <div className="summary-card existing">
                  <span className="summary-value">{preview.existing_products}</span>
                  <span className="summary-label">{t('importProduct.existingUpdate', 'Existing (Update)')}</span>
                </div>
              </div>

              <div className="preview-products">
                <h4>{t('importProduct.productsToImport', 'Products to Import')}:</h4>
                <div className="products-list">
                  {preview.products.map((product, index) => (
                    <div key={index} className={`product-preview-item ${product.is_new ? 'new' : 'existing'}`}>
                      <div className="product-info">
                        <span className="product-name">{product.name}</span>
                        <span className="product-meta">
                          {product.style && <span className="style">{product.style}</span>}
                          {product.brand && <span className="brand">{product.brand}</span>}
                        </span>
                      </div>
                      <div className="product-status">
                        <span className={`status-badge ${product.is_new ? 'new' : 'update'}`}>
                          {product.is_new ? t('importProduct.new', 'NEW') : t('importProduct.update', 'UPDATE')}
                        </span>
                        <span className="variants-count">{product.variants_count} {t('productVariants.columns.variants', 'variants')}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {errors.length > 0 && (
                <div className="errors-section">
                  <h4><AlertTriangle size={20} /> {t('importProduct.errorsFound', 'Errors Found')}:</h4>
                  <ul className="error-list">
                    {errors.map((error, index) => (
                      <li key={index}>{error}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* Step: Importing */}
          {step === 'importing' && (
            <div className="import-step importing-step">
              <LoadingSpinner />
              <p>{t('importProduct.importing', 'Importing products... Please wait.')}</p>
            </div>
          )}

          {/* Step: Done */}
          {step === 'done' && importResult && (
            <div className="import-step done-step">
              <div className="success-icon"><CheckCircle2 size={24} /></div>
              {importResult.queued ? (
                <>
                  <h3>{t('importProduct.importQueued', 'Import Queued!')}</h3>
                  <p className="queued-message">
                    {t('importProduct.importQueuedDesc', 'Your file ({{count}} rows) is being processed in the background. Products will be updated shortly.', { count: importResult.total_rows })}
                  </p>
                </>
              ) : (
                <>
                  <h3>{t('importProduct.importCompleted', 'Import Completed!')}</h3>
                  <div className="result-summary">
                    <div className="result-item">
                      <span className="result-value">{importResult.products_created}</span>
                      <span className="result-label">{t('importProduct.productsCreated', 'Products Created')}</span>
                    </div>
                    <div className="result-item">
                      <span className="result-value">{importResult.products_updated}</span>
                      <span className="result-label">{t('importProduct.productsUpdated', 'Products Updated')}</span>
                    </div>
                    <div className="result-item">
                      <span className="result-value">{importResult.variants_created}</span>
                      <span className="result-label">{t('importProduct.variantsCreated', 'Variants Created')}</span>
                    </div>
                    <div className="result-item">
                      <span className="result-value">{importResult.prices_created}</span>
                      <span className="result-label">{t('importProduct.pricesCreated', 'Prices Created')}</span>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        <div className="modal-footer">
          {step === 'upload' && (
            <>
              <button className="btn btn-secondary" onClick={handleClose}>{t('common.cancel', 'Cancel')}</button>
              <button
                className="btn btn-primary"
                onClick={handlePreview}
                disabled={!file || loading}
              >
                {loading ? <LoadingSpinner size="small" /> : t('importProduct.previewImport', 'Preview Import')}
              </button>
            </>
          )}

          {step === 'preview' && (
            <>
              <button className="btn btn-secondary" onClick={handleReset}>{t('importProduct.back', 'Back')}</button>
              <button
                className="btn btn-primary"
                onClick={handleImport}
                disabled={loading || errors.length > 0}
              >
                {loading ? <LoadingSpinner size="small" /> : t('importProduct.confirmImport', 'Confirm Import')}
              </button>
            </>
          )}

          {step === 'done' && (
            <button className="btn btn-primary" onClick={handleClose}>{t('importProduct.done', 'Done')}</button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};

export default ImportProductModal;
