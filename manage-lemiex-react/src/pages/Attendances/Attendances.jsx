import { useState, useEffect, useRef, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowRight, ChevronRight } from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import attendanceService from '../../services/attendanceService';
import PageHeader from '../../components/PageHeader/PageHeader';
import DataTable from '../../components/DataTable/DataTable';
import LoadingSpinner from '../../components/LoadingSpinner/LoadingSpinner';
import Pagination from '../../components/Pagination/Pagination';
import Modal from '../../components/Modal/Modal';
import { formatTime } from '../../utils/datetime';

// Gio may cham cong phai hien NGUYEN BAN nhu trong DB (nhan vien doi chieu voi
// dong ho may cham) — ghim UTC rieng man nay, khong theo mui hien thi chung.
const gioMayChamCong = (v) => formatTime(v, { timeZone: 'UTC' });
import './Attendances.css';

const Attendances = () => {
    const { t } = useTranslation();
    const toast = useToast();
    const [searchParams, setSearchParams] = useSearchParams();
    const fileInputRef = useRef(null);

    // Main list states
    const [attendances, setAttendances] = useState([]);
    const [loading, setLoading] = useState(false);
    const [initialLoading, setInitialLoading] = useState(true);
    const [importing, setImporting] = useState(false);

    // Filter States
    const [filters, setFilters] = useState({
        user_name: searchParams.get('user_name') || '',
        date: searchParams.get('date') || '',
        month: searchParams.get('month') || '',
        date_from: searchParams.get('date_from') || '',
        date_to: searchParams.get('date_to') || '',
    });

    // Pagination for main employee list (server-side)
    const [currentPage, setCurrentPage] = useState(1);
    const [perPage, setPerPage] = useState(20);
    const [totalItems, setTotalItems] = useState(0);
    const [totalPages, setTotalPages] = useState(1);

    // Expanded rows state
    const [expandedRows, setExpandedRows] = useState({});
    // Logs data for each user: { user_id: { logs: [], loading: false, pagination: {...} } }
    const [userLogs, setUserLogs] = useState({});
    const [editLogModal, setEditLogModal] = useState({
        open: false,
        userId: '',
        userName: '',
        workDate: '',
        existingTime: '',
        missingType: 'check_out',
        time: '',
        submitting: false,
    });
    const [editLogMessage, setEditLogMessage] = useState({
        type: '',
        text: '',
    });

    const loadAttendances = useCallback(async () => {
        try {
            setLoading(true);
            const params = {
                page: currentPage,
                per_page: perPage,
            };
            if (filters.user_name) params.user_name = filters.user_name;
            if (filters.date) params.date = filters.date;
            if (filters.month) params.month = filters.month;
            if (filters.date_from) params.date_from = filters.date_from;
            if (filters.date_to) params.date_to = filters.date_to;

            const response = await attendanceService.getAttendances(params);

            if (response.status && response.data) {
                setAttendances(response.data);
                if (response.pagination) {
                    setTotalItems(response.pagination.total);
                    setTotalPages(response.pagination.last_page);
                }
            }
        } catch (error) {
            console.error(error);
            toast.error(t('attendances.messages.failedLoadData', 'Failed to load attendance data'));
        } finally {
            setLoading(false);
            setInitialLoading(false);
        }
    }, [currentPage, filters.date, filters.date_from, filters.date_to, filters.month, filters.user_name, perPage, t, toast]);

    useEffect(() => {
        loadAttendances();
    }, [loadAttendances]);

    const loadUserLogs = async (userId, page = 1, perPageLogs = 10) => {
        try {
            setUserLogs(prev => ({
                ...prev,
                [userId]: { ...prev[userId], loading: true }
            }));

            const params = {
                page,
                per_page: perPageLogs,
            };
            if (filters.date) params.date = filters.date;
            if (filters.month) params.month = filters.month;
            if (filters.date_from) params.date_from = filters.date_from;
            if (filters.date_to) params.date_to = filters.date_to;

            const response = await attendanceService.getUserLogs(userId, params);

            if (response.status && response.data) {
                setUserLogs(prev => ({
                    ...prev,
                    [userId]: {
                        logs: response.data,
                        loading: false,
                        pagination: response.pagination || { current_page: 1, per_page: perPageLogs, total: 0, last_page: 1 }
                    }
                }));
            }
        } catch (error) {
            console.error(error);
            toast.error(t('attendances.messages.failedLoadLogs', 'Failed to load user logs'));
            setUserLogs(prev => ({
                ...prev,
                [userId]: { ...prev[userId], loading: false }
            }));
        }
    };

    const handleImportClick = () => {
        fileInputRef.current.click();
    };

    const handleFileChange = async (event) => {
        const file = event.target.files[0];
        if (!file) return;

        try {
            setImporting(true);
            const response = await attendanceService.importAttendance(file);
            if (response.status) {
                toast.success(t('attendances.messages.importSuccess', 'Imported successfully'));
                loadAttendances();
            } else {
                toast.error(response.message || t('attendances.messages.importFailed', 'Import failed'));
            }
        } catch (error) {
            console.error(error);
            toast.error(error.response?.data?.message || t('attendances.messages.importFailed', 'Import failed'));
        } finally {
            setImporting(false);
            event.target.value = '';
        }
    };

    const handleFilterChange = (key, value) => {
        let newFilters = { ...filters, [key]: value };

        // Mutual exclusivity logic
        if (key === 'date' && value) {
            newFilters.month = '';
            newFilters.date_from = '';
            newFilters.date_to = '';
        }
        if (key === 'month' && value) {
            newFilters.date = '';
            newFilters.date_from = '';
            newFilters.date_to = '';
        }
        if ((key === 'date_from' || key === 'date_to') && value) {
            newFilters.date = '';
            newFilters.month = '';
        }

        setFilters(newFilters);

        // Update URL params
        const params = {};
        Object.keys(newFilters).forEach(k => {
            if (newFilters[k]) params[k] = newFilters[k];
        });
        setSearchParams(params);

        setCurrentPage(1);
        // Clear expanded rows when filters change
        setExpandedRows({});
        setUserLogs({});
    };

    const clearFilters = () => {
        setFilters({
            user_name: '',
            date: '',
            month: '',
            date_from: '',
            date_to: '',
        });
        setSearchParams({});
        setCurrentPage(1);
        setExpandedRows({});
        setUserLogs({});
    };

    const toggleRow = (userId) => {
        const isExpanding = !expandedRows[userId];
        setExpandedRows(prev => ({
            ...prev,
            [userId]: isExpanding
        }));

        // Fetch logs when expanding
        if (isExpanding && !userLogs[userId]) {
            loadUserLogs(userId, 1, 10);
        }
    };

    const handleLogsPageChange = (userId, newPage) => {
        const currentPagination = userLogs[userId]?.pagination || { per_page: 10 };
        loadUserLogs(userId, newPage, currentPagination.per_page);
    };

    const handleLogsPerPageChange = (userId, newPerPage) => {
        loadUserLogs(userId, 1, newPerPage);
    };

    const closeEditLogModal = (force = false) => {
        if (editLogModal.submitting && !force) return;

        setEditLogMessage({ type: '', text: '' });
        setEditLogModal({
            open: false,
            userId: '',
            userName: '',
            workDate: '',
            existingTime: '',
            missingType: 'check_out',
            time: '',
            submitting: false,
        });
    };

    const openEditLogModal = (employee, log) => {
        const existingTime = log.check_in
            ? gioMayChamCong(log.check_in)
            : '';

        setEditLogMessage({ type: '', text: '' });
        setEditLogModal({
            open: true,
            userId: employee.user_id,
            userName: employee.user_name,
            workDate: log.work_date,
            existingTime,
            missingType: 'check_out',
            time: '',
            submitting: false,
        });
    };

    const handleEditLogModalChange = (key, value) => {
        setEditLogMessage({ type: '', text: '' });
        setEditLogModal(prev => ({
            ...prev,
            [key]: value
        }));
    };

    const handleCompleteMissingLog = async () => {
        if (!editLogModal.time) {
            setEditLogMessage({
                type: 'error',
                text: t('attendances.editModal.validation.timeRequired', 'Please select a time')
            });
            toast.error(t('attendances.editModal.validation.timeRequired', 'Please select a time'));
            return;
        }

        try {
            setEditLogModal(prev => ({ ...prev, submitting: true }));

            const response = await attendanceService.completeMissingLog(editLogModal.userId, {
                work_date: editLogModal.workDate,
                missing_type: editLogModal.missingType,
                time: editLogModal.time,
            });

            if (response.status) {
                setEditLogMessage({
                    type: 'success',
                    text: t('attendances.messages.updateSuccess', 'Attendance updated successfully')
                });
                toast.success(t('attendances.messages.updateSuccess', 'Attendance updated successfully'));
                closeEditLogModal(true);
                await Promise.all([
                    loadAttendances(),
                    loadUserLogs(editLogModal.userId, userLogs[editLogModal.userId]?.pagination?.current_page || 1, userLogs[editLogModal.userId]?.pagination?.per_page || 10)
                ]);
                return;
            }

            setEditLogMessage({
                type: 'error',
                text: response.message || t('attendances.messages.updateFailed', 'Failed to update attendance')
            });
            toast.error(response.message || t('attendances.messages.updateFailed', 'Failed to update attendance'));
        } catch (error) {
            console.error(error);
            const errorMessage = error.response?.data?.message || t('attendances.messages.updateFailed', 'Failed to update attendance');
            setEditLogMessage({
                type: 'error',
                text: errorMessage
            });
            toast.error(errorMessage);
            setEditLogModal(prev => ({ ...prev, submitting: false }));
        }
    };

    const columns = [
        {
            header: '',
            field: 'expand',
            width: '60px',
            minWidth: '60px',
            align: 'center',
            render: (row) => (
                <button
                    onClick={() => toggleRow(row.user_id)}
                    style={{
                        background: 'none',
                        border: 'none',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        transform: expandedRows[row.user_id] ? 'rotate(90deg)' : 'rotate(0deg)',
                        transition: 'transform 0.2s'
                    }}
                >
                    <ChevronRight size={16} />
                </button>
            )
        },
        {
            header: t('attendances.columns.id', 'ID'),
            field: 'user_id',
            width: '100px',
            minWidth: '100px'
        },
        {
            header: t('attendances.columns.employeeName', 'Employee Name'),
            field: 'user_name',
            width: 'auto',
            minWidth: '150px',
            render: (row) => <strong>{row.user_name}</strong>
        },
        {
            header: t('attendances.columns.totalDays', 'Total Days'),
            field: 'total_days',
            width: '100px',
            minWidth: '100px',
            align: 'center',
            render: (row) => <span className="badge badge-info">{row.total_days || 0} {t('attendances.days', 'days')}</span>
        },
        {
            header: t('attendances.columns.week', 'Week'),
            field: 'total_hours_week',
            width: '100px',
            minWidth: '100px',
            align: 'center',
            render: (row) => <div className="time-badge secondary" title="Giờ trong tuần">{row.total_hours_week || '00:00:00'}</div>
        },
        {
            header: (filters.date_from && filters.date_to) ? 'Period' : t('attendances.columns.month', 'Month'),
            field: 'total_hours_month',
            width: '100px',
            minWidth: '100px',
            align: 'center',
            render: (row) => <div className="time-badge warning" title="Giờ trong tháng/kỳ">{row.total_hours_month || '00:00:00'}</div>
        },
        {
            header: t('attendances.columns.year', 'Year'),
            field: 'total_hours_year',
            width: '100px',
            minWidth: '100px',
            align: 'center',
            render: (row) => <div className="time-badge success" title="Giờ trong năm">{row.total_hours_year || '00:00:00'}</div>
        }
    ];

    // Custom row renderer for expanded content with server-side pagination
    const expandedRowRender = (row) => {
        if (!expandedRows[row.user_id]) return null;

        const userData = userLogs[row.user_id] || { logs: [], loading: true, pagination: {} };
        const { logs, loading: logsLoading, pagination: logsPagination } = userData;
        const { current_page = 1, per_page: logsPerPage = 10, total: totalLogs = 0, last_page: totalLogsPages = 1 } = logsPagination || {};

        return (
            <tr key={`expanded-${row.user_id}`} className="expanded-row-content">
                <td colSpan={columns.length} className="expanded-row-td">
                    <div className="logs-wrapper">
                        {/* Logs Pagination Controls - Top */}
                        <div className="logs-controls">
                            <div className="logs-controls-left">
                                <span>{t('attendances.logs.show', 'Show')}</span>
                                <select
                                    value={logsPerPage}
                                    onChange={(e) => handleLogsPerPageChange(row.user_id, parseInt(e.target.value))}
                                    className="logs-select"
                                >
                                    <option value={5}>5</option>
                                    <option value={10}>10</option>
                                    <option value={20}>20</option>
                                    <option value={50}>50</option>
                                </select>
                                <span>{t('attendances.logs.entries', 'entries')}</span>
                            </div>
                            <div className="logs-info">
                                {totalLogs > 0
                                    ? t('attendances.logs.showing') + ` ${(current_page - 1) * logsPerPage + 1} - ${Math.min(current_page * logsPerPage, totalLogs)} ` + t('attendances.logs.of') + ` ${totalLogs} ` + t('attendances.logs.records')
                                    : t('attendances.logs.noRecords', 'No records')
                                }
                            </div>
                        </div>

                        <table className="sub-table">
                            <thead>
                                <tr>
                                    <th>{t('attendances.logs.date', 'Date')}</th>
                                    <th>{t('attendances.logs.checkIn', 'Check In')}</th>
                                    <th>{t('attendances.logs.checkOut', 'Check Out')}</th>
                                    <th>{t('attendances.logs.totalWork', 'Total Work')}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {logsLoading ? (
                                    <tr>
                                        <td colSpan="4" className="logs-loading">{t('attendances.logs.loading', 'Loading...')}</td>
                                    </tr>
                                ) : logs.length === 0 ? (
                                    <tr>
                                        <td colSpan="4" className="logs-empty">{t('attendances.logs.noRecordsFound', 'No records found')}</td>
                                    </tr>
                                ) : (
                                    logs.map((log, index) => {
                                        // Detect forgot check-in or check-out (same time means only 1 scan)
                                        const isSameTime = log.check_in && log.check_out && log.check_in === log.check_out;
                                        const checkInTime = log.check_in ? gioMayChamCong(log.check_in) : null;
                                        const checkOutTime = log.check_out ? gioMayChamCong(log.check_out) : null;

                                        // If same time, we don't know if they forgot check-in or check-out
                                        // Show the time for check_in (first scan) and "-" for check_out (forgot)
                                        const forgotCheckOut = isSameTime;
                                        const isInvalidWork = log.total_work === '00:00:00';
                                        const canCompleteLog = (log.scan_count || 0) === 1;

                                        return (
                                            <tr key={index} className={isInvalidWork ? 'row-warning' : ''}>
                                                <td>{log.work_date}</td>
                                                <td>
                                                    {checkInTime || <span className="text-error">-</span>}
                                                </td>
                                                <td>
                                                    {forgotCheckOut ? (
                                                        <span className="text-error">-</span>
                                                    ) : (
                                                        checkOutTime || <span className="text-error">-</span>
                                                    )}
                                                </td>
                                                <td>
                                                    <span className={isInvalidWork ? 'badge-work-time badge-error' : 'badge-work-time'}>
                                                        {log.total_work}
                                                    </span>
                                                    {canCompleteLog && (
                                                        <button
                                                            type="button"
                                                            className="attendance-fix-btn"
                                                            onClick={() => openEditLogModal(row, log)}
                                                        >
                                                            {t('attendances.logs.completeMissing', 'Update')}
                                                        </button>
                                                    )}
                                                </td>
                                            </tr>
                                        );
                                    })
                                )}
                            </tbody>
                        </table>

                        {/* Logs Pagination Controls - Bottom */}
                        {totalLogsPages > 1 && (
                            <div className="logs-pagination">
                                <button
                                    className="logs-pagination-btn"
                                    onClick={() => handleLogsPageChange(row.user_id, current_page - 1)}
                                    disabled={current_page === 1 || logsLoading}
                                >
                                    Trước
                                </button>
                                <span className="logs-info">Page {current_page} of {totalLogsPages}</span>
                                <button
                                    className="logs-pagination-btn"
                                    onClick={() => handleLogsPageChange(row.user_id, current_page + 1)}
                                    disabled={current_page === totalLogsPages || logsLoading}
                                >
                                    Tiếp
                                </button>
                            </div>
                        )}
                    </div>
                </td>
            </tr>
        );
    };

    return (
        <div className="page-container attendances-page">
            <PageHeader
                title={t('attendances.title', 'Attendance Management')}
                subtitle={t('attendances.subtitle', 'Track employee work hours and logs')}
            >
                <div className="header-actions">
                    <input
                        type="file"
                        ref={fileInputRef}
                        onChange={handleFileChange}
                        style={{ display: 'none' }}
                        accept=".txt"
                    />
                    <button
                        className={`header-btn ${importing ? 'loading' : ''}`}
                        onClick={handleImportClick}
                        disabled={importing}
                    >
                        {importing ? t('attendances.importing', 'Importing...') : t('attendances.importBtn', 'Import .txt File')}
                    </button>
                </div>
            </PageHeader>

            <div className="attendances-filters">
                <div className="filter-group">
                    <label>{t('attendances.filters.employeeName', 'Employee Name')}</label>
                    <input
                        className="filter-input"
                        placeholder={t('attendances.filters.searchPlaceholder', 'Search by name...')}
                        value={filters.user_name}
                        onChange={(e) => handleFilterChange('user_name', e.target.value)}
                    />
                </div>

                <div className="filter-group filter-range-group">
                    <label>Khoảng tùy chọn</label>
                    <div className="range-inputs">
                        <div className="date-input-wrapper">
                            <span className="date-label-sub">Từ</span>
                            <input
                                type="date"
                                className="filter-input"
                                value={filters.date_from}
                                onChange={(e) => handleFilterChange('date_from', e.target.value)}
                            />
                        </div>
                        <span className="range-arrow"><ArrowRight size={16} /></span>
                        <div className="date-input-wrapper">
                            <span className="date-label-sub">To</span>
                            <input
                                type="date"
                                className="filter-input"
                                value={filters.date_to}
                                onChange={(e) => handleFilterChange('date_to', e.target.value)}
                            />
                        </div>
                    </div>
                </div>

                <div className="filter-group">
                    <label>{t('attendances.filters.date', 'Single Date')}</label>
                    <input
                        type="date"
                        className="filter-input"
                        value={filters.date}
                        onChange={(e) => handleFilterChange('date', e.target.value)}
                    />
                </div>

                <div className="filter-group">
                    <label>{t('attendances.filters.month', 'Month')}</label>
                    <input
                        type="month"
                        className="filter-input"
                        value={filters.month}
                        onChange={(e) => handleFilterChange('month', e.target.value)}
                    />
                </div>

                <div className="filter-group">
                    <label>&nbsp;</label>
                    <button className="filter-btn-reset" onClick={clearFilters}>
                        {t('attendances.filters.clear', 'Clear Filters')}
                    </button>
                </div>
            </div>

            <div className="page-content">
                {initialLoading ? (
                    <LoadingSpinner />
                ) : (
                    <>
                        <DataTable
                            columns={columns}
                            data={attendances}
                            loading={loading}
                            emptyMessage={t('attendances.messages.noRecords', 'No attendance records found.')}
                            expandedRowRender={expandedRowRender}
                            onRowClick={(row) => toggleRow(row.user_id)}
                        />
                        <div style={{ marginTop: '20px' }}>
                            <Pagination
                                currentPage={currentPage}
                                lastPage={totalPages}
                                perPage={perPage}
                                total={totalItems}
                                onPageChange={setCurrentPage}
                                onPerPageChange={(val) => {
                                    setPerPage(val);
                                    setCurrentPage(1);
                                }}
                                itemName="employees"
                            />
                        </div>
                    </>
                )}
            </div>

            {editLogModal.open && (
                <Modal
                    title={`${t('attendances.editModal.title', 'Complete Missing Attendance')} - ${editLogModal.userName}`}
                    onClose={closeEditLogModal}
                    size="small"
                    overlayClassName="attendance-modal-overlay"
                    containerClassName="attendance-modal-container"
                >
                    <div className="attendance-edit-form">
                        {editLogMessage.text && (
                            <div className={`attendance-edit-alert ${editLogMessage.type === 'error' ? 'error' : 'success'}`}>
                                {editLogMessage.text}
                            </div>
                        )}

                        <div className="attendance-edit-summary">
                            <div className="attendance-edit-summary-item">
                                <span className="attendance-edit-summary-label">
                                    {t('attendances.editModal.workDate', 'Work Date')}
                                </span>
                                <strong className="attendance-edit-summary-value">
                                    {editLogModal.workDate}
                                </strong>
                            </div>
                            <div className="attendance-edit-summary-item">
                                <span className="attendance-edit-summary-label">
                                    {t('attendances.editModal.existingScan', 'Existing Scan')}
                                </span>
                                <strong className="attendance-edit-summary-value accent">
                                    {editLogModal.existingTime}
                                </strong>
                            </div>
                        </div>

                        <div className="attendance-edit-note">
                            {t('attendances.editModal.existingScanHint', 'Choose whether this scan is check-in or check-out, then enter the missing time.')}
                        </div>

                        <div className="form-group">
                            <label className="attendance-edit-label">{t('attendances.editModal.missingType', 'Missing Type')}</label>
                            <div className="attendance-type-grid">
                                <button
                                    type="button"
                                    className={`attendance-type-card ${editLogModal.missingType === 'check_in' ? 'active' : ''}`}
                                    onClick={() => handleEditLogModalChange('missingType', 'check_in')}
                                    disabled={editLogModal.submitting}
                                >
                                    <span className="attendance-type-icon checkin">IN</span>
                                    <span className="attendance-type-content">
                                        <strong>{t('attendances.logs.checkIn', 'Check In')}</strong>
                                        <small>{t('attendances.editModal.checkInHint', 'Use when the current scan is the check-out time.')}</small>
                                    </span>
                                </button>
                                <button
                                    type="button"
                                    className={`attendance-type-card ${editLogModal.missingType === 'check_out' ? 'active' : ''}`}
                                    onClick={() => handleEditLogModalChange('missingType', 'check_out')}
                                    disabled={editLogModal.submitting}
                                >
                                    <span className="attendance-type-icon checkout">OUT</span>
                                    <span className="attendance-type-content">
                                        <strong>{t('attendances.logs.checkOut', 'Check Out')}</strong>
                                        <small>{t('attendances.editModal.checkOutHint', 'Use when the current scan is the check-in time.')}</small>
                                    </span>
                                </button>
                            </div>
                        </div>

                        <div className="form-group">
                            <label className="attendance-edit-label">{t('attendances.editModal.missingTime', 'Missing Time')}</label>
                            <input
                                type="time"
                                className="form-control attendance-time-input"
                                value={editLogModal.time}
                                onChange={(e) => handleEditLogModalChange('time', e.target.value)}
                                disabled={editLogModal.submitting}
                                step="1"
                            />
                        </div>

                        <div className="modal-actions">
                            <button className="btn btn-secondary" onClick={closeEditLogModal} disabled={editLogModal.submitting}>
                                {t('common.cancel', 'Cancel')}
                            </button>
                            <button className="btn btn-primary" onClick={handleCompleteMissingLog} disabled={editLogModal.submitting}>
                                {editLogModal.submitting
                                    ? t('attendances.editModal.saving', 'Saving...')
                                    : t('common.save', 'Save')}
                            </button>
                        </div>
                    </div>
                </Modal>
            )}
        </div>
    );
};

export default Attendances;
