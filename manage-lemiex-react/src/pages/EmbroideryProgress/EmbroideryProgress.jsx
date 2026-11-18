import { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, ChevronUp, ChevronDown, ChevronRight, RefreshCw, Check } from 'lucide-react';
import Modal from '../../components/Modal/Modal';
import PageHeader from '../../components/PageHeader/PageHeader';
import LoadingSpinner from '../../components/LoadingSpinner/LoadingSpinner';
import './EmbroideryProgress.css';
import './IdsModal.css';

const EmbroideryProgress = () => {
    const { t } = useTranslation();
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [expandedDates, setExpandedDates] = useState({});
    const [expandedStations, setExpandedStations] = useState({});
    const [viewingIds, setViewingIds] = useState(null); // { title: string, ids: string[] }
    const [idSearchTerm, setIdSearchTerm] = useState('');


    const pageRef = useRef(null);
    const topRef = useRef(null);
    const bottomRef = useRef(null);

    useEffect(() => {
        fetchProgress();
    }, []);

    const fetchProgress = async () => {
        try {
            setLoading(true);
            setError(null);

            // Đường dẫn tương đối: nginx chuyển tiếp /pes-api/ sang bộ chuyển đổi,
            // nên màn này chạy đúng trên bất kỳ tên miền nào mà không cần sửa lại.
            const response = await fetch('/pes-api/progress');
            const result = await response.json();

            if (result.success) {
                setData(result.data);
                // Default: all collapsed
                setExpandedDates({});
                setExpandedStations({});
            } else {
                setError('Failed to load progress data');
            }
        } catch (err) {
            console.error('Fetch error:', err);
            setError('Failed to connect to PES API');
        } finally {
            setLoading(false);
        }
    };

    const toggleDate = (date) => {
        setExpandedDates(prev => ({
            ...prev,
            [date]: !prev[date]
        }));
    };

    const handleViewIds = (title, ids) => {
        if (!ids || ids.length === 0) return;
        setViewingIds({ title, ids });
        setIdSearchTerm(''); // Reset search when opening
    };

    const copyIdsToClipboard = () => {
        if (!viewingIds?.ids) return;
        const text = viewingIds.ids.join('\n');
        navigator.clipboard.writeText(text);
        // Basic feedback
        alert(`Copied ${viewingIds.ids.length} items to clipboard`);
    };

    const toggleStation = (dateKey, stationName) => {
        const key = `${dateKey}-${stationName}`;
        setExpandedStations(prev => ({
            ...prev,
            [key]: !prev[key]
        }));
    };

    const expandAll = () => {
        const expandedD = {};
        const expandedS = {};
        data?.dates?.forEach((date) => {
            expandedD[date.date] = true;
            date.stations?.forEach((station) => {
                expandedS[`${date.date}-${station.name}`] = true;
            });
        });
        setExpandedDates(expandedD);
        setExpandedStations(expandedS);
    };

    const collapseAll = () => {
        setExpandedDates({});
        setExpandedStations({});
    };

    const scrollToTop = () => {
        topRef.current?.scrollIntoView({ behavior: 'smooth' });
    };

    const scrollToBottom = () => {
        bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    };

    const getProgressBarColor = (percent) => {
        if (percent === 100) return 'var(--progress-complete, #10b981)';
        if (percent >= 75) return 'var(--progress-high, #3b82f6)';
        if (percent >= 50) return 'var(--progress-medium, #f59e0b)';
        return 'var(--progress-low, #ef4444)';
    };

    // Count pending stations for a date
    const getPendingStationsCount = (dateItem) => {
        return dateItem.stations?.filter(s => s.has_pending || s.pending_orders?.length > 0).length || 0;
    };

    if (loading) {
        return (
            <div className="page-container embroidery-progress-page">
                <PageHeader
                    title="Tiến độ thêu"
                    subtitle="Đang tải dữ liệu tiến độ..."
                />
                <div className="embroidery-loading">
                    <LoadingSpinner />
                </div>
            </div>
        );
    }

    if (error) {
        return (
            <div className="page-container embroidery-progress-page">
                <PageHeader
                    title="Tiến độ thêu"
                    subtitle="Không thể tải dữ liệu"
                />
                <div className="embroidery-error">
                    <div className="error-icon"><AlertTriangle size={24} /></div>
                    <h3>{error}</h3>
                    <button onClick={fetchProgress} className="btn-retry">
                        Thử lại
                    </button>
                </div>
            </div>
        );
    }

    const summary = data?.summary || {};
    const dates = data?.dates || [];

    return (
        <div className="page-container embroidery-progress-page" ref={pageRef}>
            {/* Top anchor */}
            <div ref={topRef} />

            {/* Scroll Navigator */}
            <div className="scroll-navigator">
                <button
                    className="scroll-btn scroll-to-top"
                    onClick={scrollToTop}
                    title="Cuộn lên đầu trang"
                >
                    <ChevronUp size={18} />
                </button>
                <button
                    className="scroll-btn scroll-to-bottom"
                    onClick={scrollToBottom}
                    title="Cuộn xuống cuối trang"
                >
                    <ChevronDown size={18} />
                </button>
            </div>

            {/* Header */}
            <PageHeader
                title="Tiến độ thêu"
                subtitle={`${summary.total_dates || 0} dates | ${summary.total_orders || 0} orders | ${summary.percent_complete || 0}% complete`}
            >
                <div className="ep-header-actions">
                    <button onClick={expandAll} className="ep-btn-action">
                        Mở rộng tất cả
                    </button>
                    <button onClick={collapseAll} className="ep-btn-action">
                        Thu gọn tất cả
                    </button>
                    <button onClick={fetchProgress} className="ep-btn-action btn-refresh">
                        <RefreshCw size={16} /> Làm mới
                    </button>
                </div>
            </PageHeader>

            {/* Summary Card */}
            <div className="summary-card">
                <div className="summary-item">
                    <span className="summary-label">Đã tạo</span>
                    <span className="summary-value">{summary.generated_at}</span>
                </div>
                <div className="summary-item">
                    <span className="summary-label">Nguồn</span>
                    <span className="summary-value">{summary.source}</span>
                </div>
                <div className="summary-item">
                    <span className="summary-label">Tổng sản phẩm</span>
                    <span className="summary-value">{summary.done_items}/{summary.total_items}</span>
                </div>
                <div className="summary-item">
                    <span className="summary-label">Tiến độ</span>
                    <div className="summary-progress">
                        <div
                            className="summary-progress-bar"
                            style={{
                                width: `${summary.percent_complete || 0}%`,
                                backgroundColor: getProgressBarColor(summary.percent_complete || 0)
                            }}
                        />
                        <span className="summary-progress-text">{summary.percent_complete || 0}%</span>
                    </div>
                </div>
            </div>

            {/* Flow Progress Card */}
            {data?.flow_summary && (
                <div className="flow-progress-card">
                    <h3 className="flow-progress-title">Quy trình sản xuất</h3>
                    <div className="flow-progress-grid">
                        <div className="flow-progress-item">
                            <span className="flow-label">Đã kiểm tra chất lượng</span>
                            <div className="flow-progress-bar-container">
                                <div
                                    className="flow-progress-bar quality-control"
                                    style={{ width: `${data.flow_summary.qc_pct || 0}%` }}
                                />
                            </div>
                            <span className="flow-value">{data.flow_summary.qc_done || 0} ({data.flow_summary.qc_pct || 0}%)</span>
                        </div>
                        {/* <div className="flow-progress-item">
                            <span className="flow-label">Đã đóng gói</span>
                            <div className="flow-progress-bar-container">
                                <div
                                    className="flow-progress-bar packed"
                                    style={{ width: `${data.flow_summary.packed_pct || 0}%` }}
                                />
                            </div>
                            <span className="flow-value">{data.flow_summary.packed || 0} ({data.flow_summary.packed_pct || 0}%)</span>
                        </div> */}
                        <div className="flow-progress-item">
                            <span className="flow-label">Đã gửi hàng</span>
                            <div className="flow-progress-bar-container">
                                <div
                                    className="flow-progress-bar shipped"
                                    style={{ width: `${data.flow_summary.shipped_pct || 0}%` }}
                                />
                            </div>
                            <span className="flow-value">{data.flow_summary.shipped || 0} ({data.flow_summary.shipped_pct || 0}%)</span>
                        </div>
                    </div>
                </div>
            )}

            {/* Tree View */}
            <div className="tree-container">
                {dates.length === 0 ? (
                    <div className="tree-empty">Không có dữ liệu</div>
                ) : (
                    dates.map((dateItem) => {
                        const pendingCount = getPendingStationsCount(dateItem);
                        const isDateExpanded = expandedDates[dateItem.date];

                        return (
                            <div key={dateItem.date} className="tree-date">
                                {/* Date Row (Level 1) */}
                                <div
                                    className={`tree-date-header ${isDateExpanded ? 'expanded' : ''}`}
                                    onClick={() => toggleDate(dateItem.date)}
                                >
                                    <span className={`tree-icon ${isDateExpanded ? 'expanded' : ''}`}>
                                        <ChevronRight size={16} />
                                    </span>
                                    <span className="tree-date-label">{dateItem.date}</span>

                                    {/* 5 Stacked Progress Bars - All aligned vertically */}
                                    <div className="stacked-progress-container">
                                        {/* Row 1: Done */}
                                        <div className="stacked-row">
                                            <div className="stacked-bar-bg">
                                                <div className="stacked-bar done" style={{ width: `${dateItem.stats?.percent || 0}%` }} />
                                            </div>
                                            <span className="stacked-label">
                                                {dateItem.stats?.percent || 0}% ({dateItem.stats?.done_items || 0}/{dateItem.stats?.total_items || 0})
                                            </span>
                                        </div>
                                        {/* Row 2: QC */}
                                        {dateItem.flow_stats && (
                                            <div
                                                className={`stacked-row ${dateItem.flow_stats.pending_qc?.length > 0 ? 'clickable' : ''}`}
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    handleViewIds(`Pending QC (${dateItem.date})`, dateItem.flow_stats.pending_qc);
                                                }}
                                            >
                                                <div className="stacked-bar-bg">
                                                    <div className="stacked-bar quality-control" style={{ width: `${dateItem.flow_stats.qc_pct || 0}%` }} />
                                                </div>
                                                <span className="stacked-label">
                                                    {dateItem.flow_stats.qc_pct || 0}% ({dateItem.flow_stats.qc_done || 0}/{dateItem.stats?.total_orders || 0})
                                                </span>
                                            </div>
                                        )}
                                        {/* Row 3: Packed (Hidden) */}
                                        {/* {dateItem.flow_stats && (
                                            <div
                                                className={`stacked-row ${dateItem.flow_stats.pending_packed?.length > 0 ? 'clickable' : ''}`}
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    handleViewIds(`Pending Packed (${dateItem.date})`, dateItem.flow_stats.pending_packed);
                                                }}
                                            >
                                                <div className="stacked-bar-bg">
                                                    <div className="stacked-bar packed" style={{ width: `${dateItem.flow_stats.packed_pct || 0}%` }} />
                                                </div>
                                                <span className="stacked-label">
                                                    {dateItem.flow_stats.packed_pct || 0}% ({dateItem.flow_stats.packed || 0}/{dateItem.stats?.total_orders || 0})
                                                </span>
                                            </div>
                                        )} */}
                                        {/* Row 4: Shipped */}
                                        {dateItem.flow_stats && (
                                            <div
                                                className={`stacked-row ${dateItem.flow_stats.pending_shipped?.length > 0 ? 'clickable' : ''}`}
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    handleViewIds(`Pending Shipped (${dateItem.date})`, dateItem.flow_stats.pending_shipped);
                                                }}
                                            >
                                                <div className="stacked-bar-bg">
                                                    <div className="stacked-bar shipped" style={{ width: `${dateItem.flow_stats.shipped_pct || 0}%` }} />
                                                </div>
                                                <span className="stacked-label">
                                                    {dateItem.flow_stats.shipped_pct || 0}% ({dateItem.flow_stats.shipped || 0}/{dateItem.stats?.total_orders || 0})
                                                </span>
                                            </div>
                                        )}
                                    </div>

                                    {pendingCount > 0 && (
                                        <span className="tree-pending-badge">{pendingCount} pending</span>
                                    )}
                                </div>

                                {/* Stations (Level 2) - Only render when date is expanded */}
                                {isDateExpanded && (
                                    <div className="tree-stations">
                                        {dateItem.stations
                                            ?.filter(station => station.has_pending || station.pending_orders?.length > 0)
                                            .map((station) => {
                                                const stationKey = `${dateItem.date}-${station.name}`;
                                                const isStationExpanded = expandedStations[stationKey];
                                                const ordersCount = station.pending_orders?.length || 0;

                                                return (
                                                    <div key={station.name} className="tree-station">
                                                        <div
                                                            className={`tree-station-header ${isStationExpanded ? 'expanded' : ''}`}
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                toggleStation(dateItem.date, station.name);
                                                            }}
                                                        >
                                                            <span className="tree-branch">└──</span>
                                                            <span className={`tree-station-icon ${isStationExpanded ? 'expanded' : ''}`}>
                                                                <ChevronRight size={16} />
                                                            </span>
                                                            <span className="tree-station-name">{station.name}</span>
                                                            <span className="tree-station-count">
                                                                ({ordersCount} pending)
                                                            </span>
                                                        </div>

                                                        {/* Pending Orders (Level 3) - Only render when station is expanded */}
                                                        {isStationExpanded && ordersCount > 0 && (
                                                            <div className="tree-orders">
                                                                {station.pending_orders.map((order) => (
                                                                    <div key={order.id} className="tree-order">
                                                                        <span className="tree-branch deep">    └──</span>
                                                                        <span className="tree-order-text">
                                                                            {order.status_text}
                                                                        </span>
                                                                    </div>
                                                                ))}
                                                            </div>
                                                        )}
                                                    </div>
                                                );
                                            })}

                                        {/* Show message if no pending stations */}
                                        {pendingCount === 0 && (
                                            <div className="tree-station tree-complete">
                                                <span className="tree-branch">└──</span>
                                                <span className="tree-complete-text"><Check size={16} /> Tất cả công đoạn đã hoàn tất</span>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        );
                    })
                )}
            </div>

            {/* Bottom anchor */}
            <div ref={bottomRef} />
            {/* IDs Viewer Modal */}
            {viewingIds && (
                <Modal
                    title={viewingIds.title}
                    onClose={() => setViewingIds(null)}
                    size="medium" // Changed to medium for better view
                >
                    <div className="ids-modal-content">
                        <div className="ids-actions">
                            <input
                                type="text"
                                className="ids-search"
                                placeholder="Tìm mã..."
                                value={idSearchTerm}
                                onChange={(e) => setIdSearchTerm(e.target.value)}
                                autoFocus
                            />
                            <div style={{ display: 'flex', alignItems: 'center' }}>
                                <span className="ids-count">
                                    {viewingIds.ids.filter(id => id.toString().includes(idSearchTerm)).length} / {viewingIds.ids.length}
                                </span>
                                <button className="btn-copy" onClick={copyIdsToClipboard}>Sao chép tất cả</button>
                            </div>
                        </div>
                        <div className="ids-list">
                            {viewingIds.ids
                                .filter(id => id.toString().includes(idSearchTerm))
                                .map((id, index) => (
                                    <span key={index} className="id-badge" title="Nhấp để sao chép" onClick={() => {
                                        navigator.clipboard.writeText(id);
                                        // Optional: toast feedback
                                    }}>
                                        {id}
                                    </span>
                                ))
                            }
                            {viewingIds.ids.filter(id => id.toString().includes(idSearchTerm)).length === 0 && (
                                <div style={{ padding: '20px', textAlign: 'center', color: 'var(--text-muted)', width: '100%' }}>
                                    No IDs found matching "{idSearchTerm}"
                                </div>
                            )}
                        </div>
                    </div>
                </Modal>
            )}
        </div>
    );
};

export default EmbroideryProgress;
