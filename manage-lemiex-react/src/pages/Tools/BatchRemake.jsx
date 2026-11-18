import { useState } from 'react';
import { Check, CheckCircle2, DollarSign, Minus, Palette, QrCode, Tag, X, XCircle } from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import orderService from '../../services/orderService';
import PageHeader from '../../components/PageHeader/PageHeader';
import './BatchRemake.css';

const BatchRemake = () => {
    const toast = useToast();
    const [orderIdsInput, setOrderIdsInput] = useState('');
    const [isProcessingQr, setIsProcessingQr] = useState(false);
    const [isProcessingDes, setIsProcessingDes] = useState(false);
    const [isProcessingPricing, setIsProcessingPricing] = useState(false);
    const [isProcessingLabel, setIsProcessingLabel] = useState(false);
    const [results, setResults] = useState(null);

    // Parse order IDs from input (comma, newline, or space separated)
    const parseOrderIds = () => {
        const ids = orderIdsInput
            .split(/[\s,\n]+/)
            .map(id => id.trim())
            .filter(id => id && !isNaN(parseInt(id)))
            .map(id => parseInt(id));
        return [...new Set(ids)]; // Remove duplicates
    };

    const isProcessing = isProcessingQr || isProcessingDes || isProcessingPricing || isProcessingLabel;

    const handleBatchRemakeQr = async () => {
        const orderIds = parseOrderIds();

        if (orderIds.length === 0) {
            toast.error('Vui lòng nhập ít nhất một mã đơn hàng');
            return;
        }

        if (!window.confirm(`Batch Remake QR for ${orderIds.length} order(s)?`)) {
            return;
        }

        setIsProcessingQr(true);
        setResults(null);

        try {
            const response = await orderService.batchRemakeQr(orderIds);
            if (response.status) {
                toast.success(response.message || 'Batch Remake QR completed');
                setResults({
                    type: 'QR',
                    ...response.data
                });
            } else {
                toast.error(response.message || 'Batch Remake QR failed');
            }
        } catch (error) {
            toast.error(error.response?.data?.message || 'An error occurred');
        } finally {
            setIsProcessingQr(false);
        }
    };

    const handleBatchRemakeDes = async () => {
        const orderIds = parseOrderIds();

        if (orderIds.length === 0) {
            toast.error('Vui lòng nhập ít nhất một mã đơn hàng');
            return;
        }

        if (!window.confirm(`Batch Remake Des for ${orderIds.length} order(s)?`)) {
            return;
        }

        setIsProcessingDes(true);
        setResults(null);

        try {
            const response = await orderService.batchRemakeDes(orderIds);
            if (response.status) {
                toast.success(response.message || 'Batch Remake Des completed');
                setResults({
                    type: 'Des',
                    ...response.data
                });
            } else {
                toast.error(response.message || 'Batch Remake Des failed');
            }
        } catch (error) {
            toast.error(error.response?.data?.message || 'An error occurred');
        } finally {
            setIsProcessingDes(false);
        }
    };

    const handleBatchRecalculatePricing = async () => {
        const orderIds = parseOrderIds();

        if (orderIds.length === 0) {
            toast.error('Vui lòng nhập ít nhất một mã đơn hàng');
            return;
        }

        if (!window.confirm(`Recalculate Pricing for ${orderIds.length} order(s)? This will reset print_cost, shipping_cost, total_cost based on current variant prices.`)) {
            return;
        }

        setIsProcessingPricing(true);
        setResults(null);

        try {
            const response = await orderService.batchRecalculatePricing(orderIds);
            if (response.status) {
                toast.success(response.message || 'Batch Recalculate Pricing completed');
                setResults({
                    type: 'Pricing',
                    ...response.data
                });
            } else {
                toast.error(response.message || 'Batch Recalculate Pricing failed');
            }
        } catch (error) {
            toast.error(error.response?.data?.message || 'An error occurred');
        } finally {
            setIsProcessingPricing(false);
        }
    };

    const handleBatchConvertLabel = async () => {
        const orderIds = parseOrderIds();

        if (orderIds.length === 0) {
            toast.error('Vui lòng nhập ít nhất một mã đơn hàng');
            return;
        }

        if (!window.confirm(`Batch Convert Label for ${orderIds.length} order(s)? This will re-convert labels and update tracking IDs from barcode.`)) {
            return;
        }

        setIsProcessingLabel(true);
        setResults(null);

        try {
            const response = await orderService.batchConvertLabel(orderIds);
            if (response.status) {
                toast.success(response.message || 'Batch Convert Label completed');
                setResults({
                    type: 'Label',
                    ...response.data
                });
            } else {
                toast.error(response.message || 'Batch Convert Label failed');
            }
        } catch (error) {
            toast.error(error.response?.data?.message || 'An error occurred');
        } finally {
            setIsProcessingLabel(false);
        }
    };

    const handleClear = () => {
        setOrderIdsInput('');
        setResults(null);
    };

    const formatCurrency = (value) => {
        return new Intl.NumberFormat('vi-VN', {
            style: 'currency',
            currency: 'VND'
        }).format(value || 0);
    };

    return (
        <div className="page-container batch-remake-page">
            <PageHeader
                title="Công cụ tạo lại hàng loạt"
                subtitle="Tạo lại mã QR, tệp thiết kế, chuyển đổi nhãn hoặc tính lại giá cho nhiều đơn"
            />

            <div className="batch-remake-content">
                {/* Input Section */}
                <div className="batch-remake-input-section">
                    <div className="input-header">
                        <h3>Mã đơn hàng</h3>
                        <span className="input-hint">Nhập mã đơn, phân tách bằng dấu phẩy, khoảng trắng hoặc xuống dòng</span>
                    </div>
                    <textarea
                        className="order-ids-textarea"
                        value={orderIdsInput}
                        onChange={(e) => setOrderIdsInput(e.target.value)}
                        placeholder="123, 124, 125&#10;or&#10;123&#10;124&#10;125"
                        rows={8}
                        disabled={isProcessing}
                    />
                    <div className="parsed-count">
                        <span>Đã nhận diện: <strong>{parseOrderIds().length}</strong> order(s)</span>
                    </div>
                </div>

                {/* Actions */}
                <div className="batch-remake-actions">
                    <button
                        className="btn-batch-qr"
                        onClick={handleBatchRemakeQr}
                        disabled={isProcessing || parseOrderIds().length === 0}
                    >
                        {isProcessingQr ? (
                            <>
                                <span className="spinner"></span>
                                Đang xử lý QR...
                            </>
                        ) : (
                            <><QrCode size={16} /> Tạo lại QR hàng loạt</>
                        )}
                    </button>

                    <button
                        className="btn-batch-des"
                        onClick={handleBatchRemakeDes}
                        disabled={isProcessing || parseOrderIds().length === 0}
                    >
                        {isProcessingDes ? (
                            <>
                                <span className="spinner"></span>
                                Đang xử lý tệp thiết kế...
                            </>
                        ) : (
                            <><Palette size={16} /> Tạo lại thiết kế hàng loạt</>
                        )}
                    </button>

                    <button
                        className="btn-batch-pricing"
                        onClick={handleBatchRecalculatePricing}
                        disabled={isProcessing || parseOrderIds().length === 0}
                    >
                        {isProcessingPricing ? (
                            <>
                                <span className="spinner"></span>
                                Đang tính lại...
                            </>
                        ) : (
                            <><DollarSign size={16} /> Tính lại giá</>
                        )}
                    </button>

                    <button
                        className="btn-batch-label"
                        onClick={handleBatchConvertLabel}
                        disabled={isProcessing || parseOrderIds().length === 0}
                    >
                        {isProcessingLabel ? (
                            <>
                                <span className="spinner"></span>
                                Đang chuyển đổi nhãn...
                            </>
                        ) : (
                            <><Tag size={16} /> Chuyển đổi nhãn hàng loạt</>
                        )}
                    </button>

                    <button
                        className="btn-clear"
                        onClick={handleClear}
                        disabled={isProcessing}
                    >
                        Xóa
                    </button>
                </div>

                {/* Results */}
                {results && (
                    <div className="batch-remake-results">
                        <h3>Results - {results.type === 'Pricing' ? 'Recalculate Pricing' : results.type === 'Label' ? 'Batch Convert Label' : `Batch Remake ${results.type}`}</h3>

                        <div className="results-summary">
                            <div className="summary-item">
                                <span className="summary-label">Tổng đơn hàng</span>
                                <span className="summary-value">{results.total_orders}</span>
                            </div>
                            <div className="summary-item success">
                                <span className="summary-label">Thành công</span>
                                <span className="summary-value">{results.success_orders}</span>
                            </div>
                            {results.type !== 'Pricing' && (
                                <div className="summary-item">
                                    <span className="summary-label">{results.type === 'QR' ? 'Items' : 'Metas'} Processed</span>
                                    <span className="summary-value">{results.type === 'QR' ? results.total_items : results.total_metas}</span>
                                </div>
                            )}
                            {results.failed_orders?.length > 0 && (
                                <div className="summary-item error">
                                    <span className="summary-label">Thất bại</span>
                                    <span className="summary-value">{results.failed_orders.length}</span>
                                </div>
                            )}
                        </div>

                        {/* Pricing Results - Show old/new values */}
                        {results.type === 'Pricing' && results.results?.length > 0 && (
                            <div className="results-details pricing-details">
                                <h4><DollarSign size={20} /> Thay đổi giá</h4>
                                <div className="pricing-results-table">
                                    <table>
                                        <thead>
                                            <tr>
                                                <th>Đơn hàng</th>
                                                <th>Chi phí in cũ</th>
                                                <th>Chi phí in mới</th>
                                                <th>Tổng cũ</th>
                                                <th>Tổng mới</th>
                                                <th>Thay đổi</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {results.results.map((r, idx) => (
                                                <tr key={idx} className={r.changes?.total_cost > 0 ? 'increased' : r.changes?.total_cost < 0 ? 'decreased' : ''}>
                                                    <td className="order-id">#{r.order_id}</td>
                                                    <td>{formatCurrency(r.old_values?.print_cost)}</td>
                                                    <td>{formatCurrency(r.new_values?.print_cost)}</td>
                                                    <td>{formatCurrency(r.old_values?.total_cost)}</td>
                                                    <td><strong>{formatCurrency(r.new_values?.total_cost)}</strong></td>
                                                    <td className={`change ${r.changes?.total_cost > 0 ? 'positive' : r.changes?.total_cost < 0 ? 'negative' : ''}`}>
                                                        {r.changes?.total_cost > 0 ? '+' : ''}{formatCurrency(r.changes?.total_cost)}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        )}

                        {/* Label Convert Results - Show old/new tracking */}
                        {results.type === 'Label' && results.results?.length > 0 && (
                            <div className="results-details label-details">
                                <h4><Tag size={20} /> Kết quả chuyển đổi nhãn</h4>
                                <div className="pricing-results-table">
                                    <table>
                                        <thead>
                                            <tr>
                                                <th>Đơn hàng</th>
                                                <th>Mã vận đơn cũ</th>
                                                <th>Mã vận đơn mới</th>
                                                <th>Đã cập nhật</th>
                                                <th>Chuyển đổi nhãn</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {results.results.map((r, idx) => (
                                                <tr key={idx} className={r.tracking_updated ? 'increased' : ''}>
                                                    <td className="order-id">#{r.order_id}</td>
                                                    <td style={{fontSize: '12px', fontFamily: 'monospace'}}>{r.old_tracking || '-'}</td>
                                                    <td style={{fontSize: '12px', fontFamily: 'monospace'}}><strong>{r.new_tracking || '-'}</strong></td>
                                                    <td>{r.tracking_updated ? <><Check size={16} /> Yes</> : <><Minus size={16} /> Không thay đổi</>}</td>
                                                    <td>{r.convert_label ? <Check size={16} /> : <X size={16} />}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        )}

                        {/* Success Details - QR/Des */}
                        {results.type !== 'Pricing' && results.results?.length > 0 && (
                            <div className="results-details">
                                <h4><CheckCircle2 size={20} /> Đơn đã xử lý</h4>
                                <div className="results-list">
                                    {results.results.map((r, idx) => (
                                        <div key={idx} className={`result-item ${r.success ? 'success' : 'warning'}`}>
                                            <span className="order-id">#{r.order_id}</span>
                                            <span className="count">
                                                {results.type === 'QR' ? r.items_count : r.metas_count} {results.type === 'QR' ? 'items' : 'metas'}
                                            </span>
                                            {r.message && <span className="message">{r.message}</span>}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* Failed Orders */}
                        {results.failed_orders?.length > 0 && (
                            <div className="results-details failed">
                                <h4><XCircle size={20} /> Đơn thất bại</h4>
                                <div className="results-list">
                                    {results.failed_orders.map((f, idx) => (
                                        <div key={idx} className="result-item error">
                                            <span className="order-id">#{f.order_id}</span>
                                            <span className="error-msg">{f.error}</span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
};

export default BatchRemake;
