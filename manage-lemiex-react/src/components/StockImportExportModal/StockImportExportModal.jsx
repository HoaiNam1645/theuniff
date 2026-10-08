import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { X, Upload, FileDown, Info, FileText, BarChart3, Clock } from 'lucide-react';
import stockService from '../../services/stockService';
import { useToast } from '../../contexts/ToastContext';
import './StockImportExportModal.css';

const StockImportExportModal = ({ isOpen, onClose, onImportSuccess }) => {
  const { t } = useTranslation();
  const toast = useToast();
  const [activeTab, setActiveTab] = useState('import'); // 'import' or 'export'
  const [file, setFile] = useState(null);
  const [stockType, setStockType] = useState('add_stock');
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState(null);

  if (!isOpen) return null;

  const handleFileChange = (e) => {
    const selectedFile = e.target.files[0];
    if (selectedFile) {
      // Validate file type
      const validTypes = ['text/csv', 'text/plain'];
      if (!validTypes.includes(selectedFile.type) && !selectedFile.name.endsWith('.csv')) {
        toast.error(t('stockImportExport.pleaseSelectCsv', 'Please select a CSV file'));
        return;
      }
      setFile(selectedFile);
      setImportResult(null);
    }
  };

  const handleImport = async () => {
    if (!file) {
      toast.error(t('stockImportExport.pleaseSelectFile', 'Please select a file'));
      return;
    }

    // Validate file type
    if (!file.name.endsWith('.csv')) {
      toast.error(t('stockImportExport.pleaseSelectCsv', 'Please select a CSV file'));
      return;
    }

    try {
      setImporting(true);
      setImportResult(null);

      console.log('Importing file:', file.name, 'Type:', stockType);

      const result = await stockService.importStock(file, stockType);

      console.log('Import result:', result);

      if (result.success) {
        setImportResult(result.data);
        toast.success(result.message || t('stockImportExport.importSuccess', 'Import completed successfully'));

        // Reset form after successful import
        setTimeout(() => {
          setFile(null);
          setStockType('set');
          if (onImportSuccess) {
            onImportSuccess();
          }
        }, 3000);
      } else {
        toast.error(result.message || t('stockImportExport.importFailed', 'Import failed'));
        setImportResult(result.data);
      }
    } catch (error) {
      console.error('Import error:', error);
      const errorMsg = error.response?.data?.message || error.message || t('stockImportExport.failedToImport', 'Failed to import stock');
      toast.error(errorMsg);

      // Show validation errors if any
      if (error.response?.data?.errors) {
        const errors = Object.values(error.response.data.errors).flat();
        setImportResult({
          success_count: 0,
          failed_count: 0,
          errors: errors
        });
      }
    } finally {
      setImporting(false);
    }
  };

  const handleExport = async () => {
    try {
      setImporting(true); // Reuse importing state for export
      const result = await stockService.exportStock();

      if (result.success) {
        toast.success(result.message || t('stockImportExport.exportSuccess', 'Export completed successfully'));
      } else {
        toast.error(result.message || t('stockImportExport.exportFailed', 'Export failed'));
      }
    } catch (error) {
      console.error('Export error:', error);
      toast.error(t('stockImportExport.failedToExport', 'Failed to export stock'));
    } finally {
      setImporting(false);
    }
  };

  const handleClose = () => {
    setFile(null);
    setStockType('set');
    setImportResult(null);
    setActiveTab('import');
    onClose();
  };

  const downloadTemplate = (templateType) => {
    let csvContent = '';
    let fileName = '';

    switch (templateType) {
      case 'sku':
        // Stock Import - Only SKU and Stock
        csvContent = 'SKU,Stock\nABC123,100\nDEF456,50\nGHI789,75';
        fileName = 'stock_import_sku_template.csv';
        break;

      case 'variant':
        // Variants Import - Only Variant ID and Stock
        csvContent = 'Variant ID,Stock\n12345,100\n67890,50\n11223,75';
        fileName = 'stock_import_variant_template.csv';
        break;

      case 'full':
      default:
        // Full Import - All fields
        csvContent = 'Variant ID,SKU,Stock,Product,Style,Color,Size\n12345,ABC123,100,Product Name,T-Shirt,Red,M\n67890,DEF456,50,Product Name 2,Hoodie,Blue,L\n11223,GHI789,75,Product Name 3,Polo,Green,XL';
        fileName = 'stock_import_full_template.csv';
        break;
    }

    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    window.URL.revokeObjectURL(url);
  };

  return createPortal(
    <div className="modal-overlay" onClick={handleClose}>
      <div className="modal-content stock-import-export-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>{t('stockImportExport.title', 'Stock Import/Export')}</h2>
          <button className="modal-close" onClick={handleClose} aria-label="Close"><X size={18} /></button>
        </div>

        <div className="modal-tabs">
          <button
            className={`tab-button ${activeTab === 'import' ? 'active' : ''}`}
            onClick={() => setActiveTab('import')}
          >
            <Upload size={16} /> {t('stockImportExport.import', 'Import')}
          </button>
          <button
            className={`tab-button ${activeTab === 'export' ? 'active' : ''}`}
            onClick={() => setActiveTab('export')}
          >
            <FileDown size={16} /> {t('stockImportExport.export', 'Export')}
          </button>
        </div>

        <div className="modal-body">
          {activeTab === 'import' ? (
            <div className="import-section">
              <div className="info-box">
                <span className="info-icon"><Info size={16} /></span>
                <div>
                  <strong>{t('stockImportExport.importInstructions', 'Import Instructions:')}</strong>
                  <ul>
                    <li>{t('stockImportExport.instructionFile', 'File must be CSV format')}</li>
                    <li>{t('stockImportExport.instructionId', 'Required: At least one identifier (Variant ID or SKU)')}</li>
                    <li>{t('stockImportExport.instructionFields', 'Optional fields: Stock, Style, Color, Size, Product')}</li>
                    <li>{t('stockImportExport.instructionUpdate', 'Only fields present in CSV will be updated')}</li>
                  </ul>
                </div>
              </div>

              <div className="form-group">
                <label>{t('stockImportExport.stockOperationType', 'Stock Operation Type')}</label>
                <select
                  value={stockType}
                  onChange={(e) => setStockType(e.target.value)}
                  className="form-select"
                  disabled={importing}
                >
                  {/* Che do "set" (ghi de toan bo) da bo 26/08/2026: mot file CSV
                      thieu dong / sai cot co the quet sach ton kho that. Chi con
                      cong don / tru bot — sai thi con lan ra va sua duoc. */}
                  <option value="add_stock">{t('stockImportExport.addStock', 'Add Stock (Increase)')}</option>
                  <option value="subtract_stock">{t('stockImportExport.subtractStock', 'Subtract Stock (Decrease)')}</option>
                </select>
                <small className="form-hint">
                  {stockType === 'add_stock' && t('stockImportExport.hintAdd', 'Add values from file to current stock')}
                  {stockType === 'subtract_stock' && t('stockImportExport.hintSubtract', 'Subtract values from file from current stock')}
                </small>
              </div>

              <div className="form-group">
                <label>{t('stockImportExport.selectCsvFile', 'Select CSV File')}</label>
                <div className="file-input-wrapper">
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    onChange={handleFileChange}
                    disabled={importing}
                    id="file-input"
                  />
                  <label htmlFor="file-input" className="file-input-label">
                    {file ? file.name : t('stockImportExport.chooseFile', 'Choose file...')}
                  </label>
                </div>
              </div>

              <div className="template-download-section">
                <label>{t('stockImportExport.downloadTemplate', 'Download Template')}</label>
                <div className="template-buttons">
                  <button
                    className="btn-template"
                    onClick={() => downloadTemplate('sku')}
                    disabled={importing}
                    title={t('stockImportExport.skuTemplateHint', 'Download SKU template (SKU, Stock)')}
                  >
                    <FileText size={16} /> {t('stockImportExport.skuImport', 'SKU Import')}
                  </button>
                  <button
                    className="btn-template"
                    onClick={() => downloadTemplate('variant')}
                    disabled={importing}
                    title={t('stockImportExport.variantTemplateHint', 'Download Variant template (Variant ID, Stock)')}
                  >
                    <FileText size={16} /> {t('stockImportExport.variantImport', 'Variant Import')}
                  </button>
                  <button
                    className="btn-template"
                    onClick={() => downloadTemplate('full')}
                    disabled={importing}
                    title={t('stockImportExport.fullTemplateHint', 'Download Full template (All fields)')}
                  >
                    <FileText size={16} /> {t('stockImportExport.fullImport', 'Full Import')}
                  </button>
                </div>
              </div>

              <div className="action-buttons">
                <button
                  className="btn-primary"
                  onClick={handleImport}
                  disabled={!file || importing}
                >
                  {importing ? t('stockImportExport.importing', 'Importing...') : (<><Upload size={16} /> {t('stockImportExport.importBtn', 'Import')}</>)}
                </button>
              </div>

              {importResult && (
                <div className="import-result">
                  <h4>{t('stockImportExport.importResults', 'Import Results')}</h4>
                  <div className="result-stats">
                    <div className="stat success">
                      <span className="stat-label">{t('stockImportExport.success', 'Success:')}</span>
                      <span className="stat-value">{importResult.success_count || 0}</span>
                    </div>
                    <div className="stat failed">
                      <span className="stat-label">{t('stockImportExport.failed', 'Failed:')}</span>
                      <span className="stat-value">{importResult.failed_count || 0}</span>
                    </div>
                  </div>

                  {importResult.errors && importResult.errors.length > 0 && (
                    <div className="error-list">
                      <strong>{t('stockImportExport.errors', 'Errors:')}</strong>
                      <ul>
                        {importResult.errors.slice(0, 10).map((error, index) => (
                          <li key={index}>{error}</li>
                        ))}
                        {importResult.errors.length > 10 && (
                          <li>{t('stockImportExport.moreErrors', { count: importResult.errors.length - 10, defaultValue: '... and {{count}} more errors' })}</li>
                        )}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="export-section">
              <div className="info-box">
                <span className="info-icon"><Info size={16} /></span>
                <div>
                  <strong>{t('stockImportExport.exportStockData', 'Export Stock Data:')}</strong>
                  <p>{t('stockImportExport.exportDesc', 'Export all stock data to CSV file including:')}</p>
                  <ul>
                    <li>{t('stockImportExport.exportFields1', 'Variant ID, SKU, Product Name')}</li>
                    <li>{t('stockImportExport.exportFields2', 'Style, Color, Size')}</li>
                    <li>{t('stockImportExport.exportFields3', 'Stock, Reserved, Available')}</li>
                    <li>{t('stockImportExport.exportFields4', 'Status (Active/Inactive)')}</li>
                  </ul>
                </div>
              </div>

              <div className="export-preview">
                <p><BarChart3 size={16} /> {t('stockImportExport.exportPreview1', 'The export will include all variants with current stock information.')}</p>
                <p><Clock size={16} /> {t('stockImportExport.exportPreview2', 'Export time depends on the number of variants in your inventory.')}</p>
              </div>

              <div className="action-buttons">
                <button
                  className="btn-primary"
                  onClick={handleExport}
                  disabled={importing}
                >
                  {importing ? t('stockImportExport.exporting', 'Exporting...') : (<><FileDown size={16} /> {t('stockImportExport.exportToCsv', 'Export to CSV')}</>)}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};

export default StockImportExportModal;

