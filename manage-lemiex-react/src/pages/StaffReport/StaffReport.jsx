import { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Award, ChevronDown, FileText, Filter, Medal, RefreshCw, Trophy } from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import DataTable from '../../components/DataTable/DataTable';
import Pagination from '../../components/Pagination/Pagination';
import LoadingSpinner from '../../components/LoadingSpinner/LoadingSpinner';
import PageHeader from '../../components/PageHeader/PageHeader';
import reportService from '../../services/reportService';
import { formatDateTime } from '../../utils/datetime';
import './StaffReport.css';

const StaffReport = () => {
    const { t } = useTranslation();
    const toast = useToast();
    const [loading, setLoading] = useState(false);
    const [staffList, setStaffList] = useState([]);

    // Data states
    const [summaryData, setSummaryData] = useState([]);
    const [detailsData, setDetailsData] = useState([]);
    const [totalProcessed, setTotalProcessed] = useState(0);

    // Date helper — local date string yyyy-mm-dd (avoid UTC shift from toISOString)
    const toLocalDate = (date) => {
        const y = date.getFullYear();
        const m = String(date.getMonth() + 1).padStart(2, '0');
        const d = String(date.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    };

    // Hydrate initial filter state from URL so F5 preserves what the user picked
    const urlInit = (() => {
        const sp = new URLSearchParams(window.location.search);
        const today = toLocalDate(new Date());
        const range = sp.get('range') || 'today';
        const role = sp.get('role') || 'Staff';
        const staffIdsParam = sp.get('staff_ids');
        const staff_ids = staffIdsParam ? staffIdsParam.split(',').filter(Boolean) : [];

        // Resolve dates: explicit `from`/`to` only honored when range=custom; otherwise computed from range
        let from = sp.get('from') || today;
        let to = sp.get('to') || today;
        if (range !== 'custom') {
            const t = new Date();
            const computeFrom = new Date();
            if (range === 'yesterday') { computeFrom.setDate(t.getDate() - 1); t.setDate(t.getDate() - 1); }
            else if (range === '7d') { computeFrom.setDate(t.getDate() - 6); }
            else if (range === '30d') { computeFrom.setDate(t.getDate() - 29); }
            from = toLocalDate(computeFrom);
            to = toLocalDate(t);
        }

        return { range, role, staff_ids, date_from: from, date_to: to, order_search: sp.get('order') || '' };
    })();

    // Filters
    const [filters, setFilters] = useState({
        date_from: urlInit.date_from,
        date_to: urlInit.date_to,
        staff_ids: urlInit.staff_ids,
        order_search: urlInit.order_search,
    });

    // Quick range: 'today' | 'yesterday' | '7d' | '30d' | 'custom'
    const [quickRange, setQuickRange] = useState(urlInit.range);

    // Role filter for staff list: 'Staff' (default) | any role name returned from backend | 'all'
    const [selectedRole, setSelectedRole] = useState(urlInit.role);
    const [workflowRoles, setWorkflowRoles] = useState([]);

    // Staff multi-select dropdown open state
    const [staffDropdownOpen, setStaffDropdownOpen] = useState(false);
    const [staffSearch, setStaffSearch] = useState('');
    const staffDropdownRef = useRef(null);

    // After role changes (or first mount), once the new staff list arrives, auto-select-all
    // unless the URL pre-seeded an explicit staff_ids list.
    const selectAllAfterLoadRef = useRef(urlInit.staff_ids.length === 0);

    // Close staff dropdown when clicking outside
    useEffect(() => {
        const onDocClick = (e) => {
            if (staffDropdownRef.current && !staffDropdownRef.current.contains(e.target)) {
                setStaffDropdownOpen(false);
            }
        };
        document.addEventListener('mousedown', onDocClick);
        return () => document.removeEventListener('mousedown', onDocClick);
    }, []);

    // Pagination for Details Table
    const [pagination, setPagination] = useState({
        current_page: 1,
        last_page: 1,
        per_page: 20,
        total: 0
    });

    useEffect(() => {
        fetchStaffList(selectedRole);
    }, [selectedRole]);

    useEffect(() => {
        (async () => {
            try {
                const response = await reportService.getWorkflowRoles();
                if (response.success) {
                    setWorkflowRoles(response.data);
                }
            } catch (e) {
                console.error('Failed to load workflow roles', e);
            }
        })();
    }, []);

    useEffect(() => {
        fetchReportData();
    }, [pagination.current_page, pagination.per_page]); // Refetch when pagination changes, manual refresh for filters

    // Loc ma don: khac cac filter khac (bam Refresh moi ap), o nay tu chay sau
    // khi ngung go 450ms — dung de tra cuu nhanh mot don cu the.
    const lanDauOrderSearch = useRef(true);
    useEffect(() => {
        if (lanDauOrderSearch.current) { lanDauOrderSearch.current = false; return undefined; }
        const ch = setTimeout(() => {
            if (pagination.current_page !== 1) {
                setPagination((prev) => ({ ...prev, current_page: 1 }));
            } else {
                fetchReportData({ page: 1 });
            }
        }, 450);
        return () => clearTimeout(ch);
    }, [filters.order_search]);

    // Sync filter state → URL so refresh preserves user's selection
    useEffect(() => {
        const sp = new URLSearchParams();
        if (quickRange !== 'today') sp.set('range', quickRange);
        if (quickRange === 'custom') {
            sp.set('from', filters.date_from);
            sp.set('to', filters.date_to);
        }
        if (selectedRole !== 'Staff') sp.set('role', selectedRole);
        // Encode staff_ids only when it's a proper subset (user narrowed) — skip "all selected" to keep URL clean
        const isAllSelected = staffList.length > 0 && filters.staff_ids.length === staffList.length;
        if (filters.staff_ids.length > 0 && !isAllSelected) {
            sp.set('staff_ids', filters.staff_ids.join(','));
        }
        if (filters.order_search) sp.set('order', filters.order_search);
        const qs = sp.toString();
        const newUrl = `${window.location.pathname}${qs ? '?' + qs : ''}${window.location.hash}`;
        window.history.replaceState(null, '', newUrl);
    }, [quickRange, filters, selectedRole, staffList.length]);

    const fetchStaffList = async (role) => {
        try {
            const response = await reportService.getStaffList(role);
            if (response.success) {
                setStaffList(response.data);
                // Auto-select-all when a fresh staff list arrives (initial mount / role switch).
                // If the URL pre-seeded staff_ids, the ref is false → keep user's seeded selection.
                if (selectAllAfterLoadRef.current) {
                    setFilters(prev => ({
                        ...prev,
                        staff_ids: response.data.map(s => String(s.id)),
                    }));
                    selectAllAfterLoadRef.current = false;
                }
            }
        } catch (error) {
            console.error('Failed to load staff list', error);
            toast.error(t('staffReport.failedLoadList', 'Failed to load staff list'));
        }
    };

    const fetchReportData = async (overrides = {}) => {
        try {
            setLoading(true);
            const merged = {
                ...filters,
                page: pagination.current_page,
                per_page: pagination.per_page,
                ...overrides,
            };

            // Serialize staff_ids array to csv for the URLSearchParams-based api client.
            // Always include the param (even empty) once the staff list has loaded, so the backend
            // can tell "user cleared everyone" (empty string → no rows) apart from "no filter yet" (param absent → all).
            const { staff_ids, ...rest } = merged;
            const params = { ...rest };
            if (staffList.length > 0) {
                params.staff_ids = Array.isArray(staff_ids) ? staff_ids.join(',') : '';
            } else if (Array.isArray(staff_ids) && staff_ids.length > 0) {
                params.staff_ids = staff_ids.join(',');
            }

            const response = await reportService.getStaffReport(params);

            if (response.success) {
                setSummaryData(response.data.summary);
                setTotalProcessed(response.data.total_processed_in_period);

                // Handle details pagination
                const details = response.data.details;
                setDetailsData(details.data);
                setPagination({
                    current_page: details.current_page,
                    last_page: details.last_page,
                    per_page: details.per_page,
                    total: details.total
                });
            }
        } catch (error) {
            console.error('Failed to load report data', error);
            toast.error(t('staffReport.failedLoadReport', 'Failed to load report data'));
        } finally {
            setLoading(false);
        }
    };

    const handleFilterChange = (key, value) => {
        setFilters(prev => ({ ...prev, [key]: value }));
        if (key === 'date_from' || key === 'date_to') {
            setQuickRange('custom');
        }
    };

    const applyQuickRange = (range) => {
        const today = new Date();
        let from = today;
        let to = today;

        if (range === 'today') {
            from = today;
            to = today;
        } else if (range === 'yesterday') {
            const y = new Date();
            y.setDate(today.getDate() - 1);
            from = y;
            to = y;
        } else if (range === '7d') {
            from = new Date();
            from.setDate(today.getDate() - 6);
            to = today;
        } else if (range === '30d') {
            from = new Date();
            from.setDate(today.getDate() - 29);
            to = today;
        }

        const newFrom = toLocalDate(from);
        const newTo = toLocalDate(to);
        setQuickRange(range);
        setFilters(prev => ({ ...prev, date_from: newFrom, date_to: newTo }));
        setPagination(prev => ({ ...prev, current_page: 1 }));
        fetchReportData({ date_from: newFrom, date_to: newTo, page: 1 });
    };

    const handleApplyFilters = () => {
        setPagination(prev => ({ ...prev, current_page: 1 }));
        fetchReportData();
    };

    const toggleStaffSelection = (staffId) => {
        setFilters(prev => {
            const id = String(staffId);
            const current = prev.staff_ids.map(String);
            const exists = current.includes(id);
            return {
                ...prev,
                staff_ids: exists ? current.filter(x => x !== id) : [...current, id],
            };
        });
    };

    const clearStaffSelection = () => {
        setFilters(prev => ({ ...prev, staff_ids: [] }));
    };

    const selectAllVisibleStaff = (visibleIds) => {
        setFilters(prev => ({ ...prev, staff_ids: visibleIds.map(String) }));
    };

    const handleRoleChange = (role) => {
        selectAllAfterLoadRef.current = true; // re-select-all once the new role's staff list arrives
        setSelectedRole(role);
        setFilters(prev => ({ ...prev, staff_ids: [] }));
    };

    const handlePageChange = (page) => {
        setPagination(prev => ({ ...prev, current_page: page }));
    };

    const handlePerPageChange = (value) => {
        setPagination(prev => ({ ...prev, per_page: parseInt(value), current_page: 1 }));
    };

    // Position display config
    const POSITION_LABELS = {
        front: t('staffReport.positions.front', 'Front'),
        back: t('staffReport.positions.back', 'Back'),
        sleeve_left: t('staffReport.positions.sleeveLeft', 'Sleeve L'),
        sleeve_right: t('staffReport.positions.sleeveRight', 'Sleeve R'),
        neck: t('staffReport.positions.neck', 'Neck'),
    };
    const POSITION_ORDER = ['front', 'back', 'sleeve_left', 'sleeve_right', 'neck'];

    const renderRankBadge = (rank) => {
        if (rank === 1) return <span className="rank-badge rank-badge--gold" title="Top 1"><Trophy size={20} /></span>;
        if (rank === 2) return <span className="rank-badge rank-badge--silver" title="Top 2"><Medal size={20} /></span>;
        if (rank === 3) return <span className="rank-badge rank-badge--bronze" title="Top 3"><Award size={20} /></span>;
        return <span className="rank-badge rank-badge--plain">#{rank}</span>;
    };

    // Columns Definition
    const summaryColumns = [
        {
            header: t('staffReport.summary.rank', 'Rank'),
            field: 'rank',
            align: 'center',
            minWidth: '70px',
            render: (row) => renderRankBadge(row.rank)
        },
        {
            header: t('staffReport.summary.staffName', 'Staff Name'),
            field: 'staff_name',
            minWidth: '180px',
            render: (row) => (
                <span className={`staff-name${row.rank <= 3 ? ` staff-name--top${row.rank}` : ''}`}>
                    {row.staff_name}
                </span>
            )
        },
        {
            header: t('staffReport.summary.itemsProcessed', 'Total Processed'),
            field: 'items_processed',
            align: 'center',
            minWidth: '150px',
            render: (row) => (
                <div className="total-count">
                    <strong className={`total-count__value${row.rank <= 3 ? ` total-count__value--top${row.rank}` : ''}`}>
                        {row.items_processed}
                    </strong>
                    <span className="total-count__share">
                        {row.percentage}% {t('staffReport.summary.ofTeam', 'of team')}
                    </span>
                    {/* Diem quy doi: nhe 1, vua 2, nang 3 — day moi la thu quyet
                        dinh thu hang, con so dau viec chi de tham khao. */}
                    {row.score != null && (
                        <span
                            className="total-count__score"
                            title={t('staffReport.summary.scoreHint', 'Điểm quy đổi: Easy 1, Medium 2, Hard 3')}
                        >
                            {t('staffReport.summary.score', 'Điểm')}: <strong>{row.score}</strong>
                        </span>
                    )}
                </div>
            )
        },
        {
            header: t('staffReport.summary.performance', 'Performance vs Top'),
            field: 'top_percentage',
            minWidth: '240px',
            render: (row) => {
                // Do theo DIEM chu khong theo so dau viec — bang da xep hang
                // theo diem, thanh do theo dau viec se dai ngan lon xon.
                const barPct = Math.max(0, Math.min(100,
                    row.top_score_percentage ?? row.top_percentage ?? 0));
                return (
                    <div className="perf-bar">
                        <div className="perf-bar__track">
                            <div
                                className={`perf-bar__fill${row.rank <= 3 ? ` perf-bar__fill--top${row.rank}` : ''}`}
                                style={{ width: `${barPct}%` }}
                            />
                        </div>
                        <span className="perf-bar__label">
                            {Math.round(barPct)}% {t('staffReport.summary.ofTop', 'of Top 1')}
                        </span>
                    </div>
                );
            }
        },
        {
            // Do nang theo SO MUI. Dem dau viec khong noi len cong suc: mot des
            // tay ao ~1.7k mui va mot des mat truoc >40k mui deu tinh la 1.
            header: t('staffReport.summary.difficulty', 'Độ khó'),
            headerTitle: t('staffReport.hints.stitchCol', 'Phân loại theo SỐ MŨI THÊU của des ở đúng vị trí thợ đã làm.\nEasy: dưới 10.000 mũi · Medium: 10.000 – 20.000 · Hard: trên 20.000.\nĐiểm xếp hạng tính theo cột này: nhẹ 1đ · vừa 2đ · nặng 3đ.'),
            field: 'stitch_levels',
            minWidth: '210px',
            render: (row) => {
                const lv = row.stitch_levels || {};
                const bac = [
                    { key: 'nhe',  nhan: t('staffReport.levels.light',  'Easy'),   goiY: '< 10.000 mũi' },
                    { key: 'vua',  nhan: t('staffReport.levels.medium', 'Medium'), goiY: '10.000 – 20.000 mũi' },
                    { key: 'nang', nhan: t('staffReport.levels.heavy',  'Hard'),   goiY: '> 20.000 mũi' },
                ];
                if (!bac.some(b => (lv[b.key] || 0) > 0)) {
                    return <span style={{ color: 'var(--color-text-secondary)', fontSize: '12px' }}>—</span>;
                }
                return (
                    <div className="stitch-levels">
                        {bac.map(b => (
                            <span key={b.key} className={`stitch-pill stitch-pill--${b.key}`} title={b.goiY}>
                                <span className="stitch-pill__label">{b.nhan}</span>
                                <span className="stitch-pill__count">{lv[b.key] || 0}</span>
                            </span>
                        ))}
                    </div>
                );
            }
        },
        {
            header: t('staffReport.summary.colorLevels', 'Màu chỉ'),
            headerTitle: t('staffReport.hints.colorCol', 'Phân loại theo SỐ MÀU CHỈ của des ở đúng vị trí thợ đã làm.\nEasy: dưới 3 màu · Medium: 4 – 6 màu · Hard: từ 7 màu.\nDes chưa đọc được số màu được xếp vào Easy.'),
            field: 'color_levels',
            minWidth: '210px',
            render: (row) => {
                const lv = row.color_levels || {};
                const bac = [
                    { key: 'nhe',  nhan: t('staffReport.levels.light',  'Easy'),   goiY: t('staffReport.hints.colorLight',  'Dưới 3 màu chỉ') },
                    { key: 'vua',  nhan: t('staffReport.levels.medium', 'Medium'), goiY: t('staffReport.hints.colorMedium', '4 – 6 màu chỉ') },
                    { key: 'nang', nhan: t('staffReport.levels.heavy',  'Hard'),   goiY: t('staffReport.hints.colorHeavy',  'Từ 7 màu chỉ trở lên') },
                ];
                if (!bac.some(b => (lv[b.key] || 0) > 0)) {
                    return <span style={{ color: 'var(--color-text-secondary)', fontSize: '12px' }}>—</span>;
                }
                return (
                    <div className="stitch-levels">
                        {bac.map(b => (
                            <span key={b.key} className={`stitch-pill stitch-pill--${b.key}`} title={b.goiY}>
                                <span className="stitch-pill__label">{b.nhan}</span>
                                <span className="stitch-pill__count">{lv[b.key] || 0}</span>
                            </span>
                        ))}
                    </div>
                );
            }
        },
        {
            header: t('staffReport.summary.positions', 'Position Breakdown'),
            field: 'positions',
            minWidth: '320px',
            render: (row) => {
                const positions = row.positions || {};
                const hasAny = POSITION_ORDER.some(k => (positions[k] || 0) > 0);
                if (!hasAny) {
                    return <span style={{ color: 'var(--color-text-secondary)', fontSize: '12px' }}>—</span>;
                }
                return (
                    <div className="position-pills">
                        {POSITION_ORDER.map(key => {
                            const count = positions[key] || 0;
                            if (count === 0) return null;
                            return (
                                <span key={key} className={`position-pill position-pill--${key}`}>
                                    <span className="position-pill__label">{POSITION_LABELS[key]}</span>
                                    <span className="position-pill__count">{count}</span>
                                </span>
                            );
                        })}
                    </div>
                );
            }
        }
    ];

    const detailsColumns = [
        {
            header: t('staffReport.details.staffName', 'Staff Name'),
            field: 'staff_name',
            minWidth: '150px',
            render: (row) => <strong>{row.staff_name}</strong>
        },
        {
            header: t('staffReport.details.username', 'Username'),
            field: 'username',
            minWidth: '120px'
        },
        {
            header: t('staffReport.details.orderItem', 'Order / Item'),
            field: 'order_id',
            minWidth: '140px',
            render: (row) => (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span style={{ fontSize: '11px', color: 'var(--color-text-secondary)', width: '40px' }}>{t('staffReport.details.order', 'Order')}:</span>
                        <span style={{ fontFamily: 'monospace', fontWeight: 600 }}>#{row.order_id}</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span style={{ fontSize: '11px', color: 'var(--color-text-secondary)', width: '40px' }}>{t('staffReport.details.item', 'Item')}:</span>
                        <span style={{ fontFamily: 'monospace', color: 'var(--color-text-secondary)' }}>#{row.item_id}</span>
                    </div>
                    {row.sku && (
                        <div style={{ fontSize: '11px', color: 'var(--color-text-tertiary)' }}>
                            SKU: <strong>{row.sku}</strong>{row.variant_id ? ` · VarID: ${row.variant_id}` : ''}
                        </div>
                    )}
                    {(row.size || row.color) && (
                        <div style={{ fontSize: '11px', color: 'var(--color-text-tertiary)' }}>
                            {row.size ? `Size: ${row.size}` : ''}{row.size && row.color ? ' · ' : ''}{row.color ? `Color: ${row.color}` : ''}
                        </div>
                    )}
                </div>
            )
        },
        {
            header: t('staffReport.details.metaKey', 'Meta Key'),
            field: 'meta_key',
            minWidth: '150px',
            render: (row) => (
                <span style={{
                    padding: '4px 8px',
                    background: 'var(--color-bg-tertiary)',
                    borderRadius: '4px',
                    fontSize: '12px',
                    color: 'var(--color-text-primary)',
                    textTransform: 'uppercase',
                    fontWeight: 600,
                    border: '1px solid var(--color-border-primary)'
                }}>
                    {row.meta_key}
                </span>
            )
        },
        {
            header: t('staffReport.details.design', 'Design'),
            field: 'color_count',
            minWidth: '130px',
            render: (row) => (
                (row.color_count === null && row.stitch_count === null)
                    ? <span style={{ color: 'var(--color-text-secondary)' }}>—</span>
                    : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', fontSize: '12px' }}>
                            {row.color_count !== null && (
                                <span>{t('staffReport.details.colors', '{{so}} màu chỉ', { so: row.color_count })}</span>
                            )}
                            {row.stitch_count !== null && row.stitch_count > 0 && (
                                <span style={{ color: 'var(--color-text-tertiary)' }}>
                                    {t('staffReport.details.stitches', '{{so}} mũi', { so: Number(row.stitch_count).toLocaleString('vi-VN') })}
                                </span>
                            )}
                        </div>
                    )
            )
        },
        {
            header: t('staffReport.details.processedAt', 'Processed At'),
            field: 'processed_at',
            minWidth: '180px',
            render: (row) => formatDateTime(row.processed_at)
        }
    ];

    return (
        <div className="page-container staff-report-page">
            <PageHeader
                title={t('staffReport.title', 'Staff Performance Report')}
                subtitle={t('staffReport.subtitle', 'Track staff workflow performance and efficiency')}
            />

            {/* Quick range chips */}
            <div className="quick-range-chips">
                <span className="quick-range-label">{t('staffReport.quickRange.label', 'Range')}:</span>
                {[
                    { key: 'today', label: t('staffReport.quickRange.today', 'Today') },
                    { key: 'yesterday', label: t('staffReport.quickRange.yesterday', 'Yesterday') },
                    { key: '7d', label: t('staffReport.quickRange.last7', 'Last 7 days') },
                    { key: '30d', label: t('staffReport.quickRange.last30', 'Last 30 days') },
                    { key: 'custom', label: t('staffReport.quickRange.custom', 'Custom') },
                ].map(opt => (
                    <button
                        key={opt.key}
                        type="button"
                        className={`chip${quickRange === opt.key ? ' chip--active' : ''}`}
                        onClick={() => opt.key === 'custom' ? setQuickRange('custom') : applyQuickRange(opt.key)}
                    >
                        {opt.label}
                    </button>
                ))}
                {quickRange !== 'custom' && filters.date_from && (
                    <span className="quick-range-current">
                        {filters.date_from === filters.date_to
                            ? filters.date_from
                            : `${filters.date_from} → ${filters.date_to}`}
                    </span>
                )}
            </div>

            {/* Role chips — dynamically loaded so new roles appear automatically */}
            {workflowRoles.length > 0 && (
                <div className="quick-range-chips">
                    <span className="quick-range-label">{t('staffReport.roleFilter.label', 'Role')}:</span>
                    <button
                        type="button"
                        className={`chip${selectedRole === 'all' ? ' chip--active' : ''}`}
                        onClick={() => handleRoleChange('all')}
                    >
                        {t('staffReport.roleFilter.all', 'All roles')}
                    </button>
                    {workflowRoles.map(role => (
                        <button
                            key={role.id}
                            type="button"
                            className={`chip${selectedRole === role.name ? ' chip--active' : ''}`}
                            onClick={() => handleRoleChange(role.name)}
                        >
                            {role.display_name || role.name}
                        </button>
                    ))}
                </div>
            )}

            {/* Filters */}
            <div className="report-filters">
                {quickRange === 'custom' && (
                    <>
                        <div className="filter-group">
                            <label>{t('staffReport.filters.dateFrom', 'Date From')}</label>
                            <input
                                type="date"
                                className="filter-input"
                                value={filters.date_from}
                                onChange={(e) => handleFilterChange('date_from', e.target.value)}
                            />
                        </div>
                        <div className="filter-group">
                            <label>{t('staffReport.filters.dateTo', 'Date To')}</label>
                            <input
                                type="date"
                                className="filter-input"
                                value={filters.date_to}
                                onChange={(e) => handleFilterChange('date_to', e.target.value)}
                            />
                        </div>
                    </>
                )}
                <div className="filter-group filter-group--staff">
                    <label>{t('staffReport.filters.staffMember', 'Staff Member')}</label>
                    {(() => {
                        const selectedIds = filters.staff_ids.map(String);
                        const filteredStaff = staffList.filter(s => {
                            if (!staffSearch) return true;
                            const q = staffSearch.toLowerCase();
                            return (s.username || '').toLowerCase().includes(q);
                        });
                        const allStaffSelected = staffList.length > 0
                            && selectedIds.length === staffList.length;

                        let buttonLabel;
                        if (allStaffSelected) {
                            buttonLabel = `${t('staffReport.filters.allStaff', 'All Staff')} (${staffList.length})`;
                        } else if (selectedIds.length === 0) {
                            buttonLabel = t('staffReport.filters.noneSelected', 'No staff selected');
                        } else if (selectedIds.length === 1) {
                            const one = staffList.find(s => String(s.id) === selectedIds[0]);
                            buttonLabel = one ? one.username : `1 ${t('staffReport.filters.selected', 'selected')}`;
                        } else {
                            buttonLabel = `${selectedIds.length}/${staffList.length} ${t('staffReport.filters.selected', 'selected')}`;
                        }

                        return (
                            <div className="staff-multiselect" ref={staffDropdownRef}>
                                <button
                                    type="button"
                                    className="staff-multiselect__trigger filter-input"
                                    onClick={() => setStaffDropdownOpen(o => !o)}
                                >
                                    <span className="staff-multiselect__label">{buttonLabel}</span>
                                    <ChevronDown size={16} />
                                </button>

                                {staffDropdownOpen && (
                                    <div className="staff-multiselect__panel">
                                        <input
                                            type="text"
                                            className="staff-multiselect__search"
                                            placeholder={t('staffReport.filters.searchStaff', 'Search staff...')}
                                            value={staffSearch}
                                            onChange={(e) => setStaffSearch(e.target.value)}
                                            autoFocus
                                        />
                                        <div className="staff-multiselect__actions">
                                            <button
                                                type="button"
                                                className="staff-multiselect__action"
                                                onClick={() => selectAllVisibleStaff(staffList.map(s => s.id))}
                                                disabled={staffList.length === 0 || allStaffSelected}
                                            >
                                                {t('staffReport.filters.selectAll', 'Select all')}
                                            </button>
                                            <button
                                                type="button"
                                                className="staff-multiselect__action"
                                                onClick={clearStaffSelection}
                                                disabled={selectedIds.length === 0}
                                            >
                                                {t('staffReport.filters.clear', 'Clear')}
                                            </button>
                                            <span className="staff-multiselect__count">
                                                {selectedIds.length}/{staffList.length}
                                            </span>
                                        </div>
                                        <div className="staff-multiselect__list">
                                            {filteredStaff.length === 0 ? (
                                                <div className="staff-multiselect__empty">
                                                    {t('staffReport.filters.noStaffFound', 'No staff found')}
                                                </div>
                                            ) : filteredStaff.map(staff => {
                                                const checked = selectedIds.includes(String(staff.id));
                                                return (
                                                    <label key={staff.id} className="staff-multiselect__item">
                                                        <input
                                                            type="checkbox"
                                                            checked={checked}
                                                            onChange={() => toggleStaffSelection(staff.id)}
                                                        />
                                                        <span className="staff-multiselect__name">{staff.username}</span>
                                                        {selectedRole === 'all' && staff.role_display && (
                                                            <span className="staff-multiselect__role">{staff.role_display}</span>
                                                        )}
                                                    </label>
                                                );
                                            })}
                                        </div>
                                    </div>
                                )}
                            </div>
                        );
                    })()}
                </div>
                <button className="btn-filter" onClick={handleApplyFilters}>
                    <Filter size={16} />
                    {t('staffReport.filters.apply', 'Apply Filters')}
                </button>
                <button className="btn-refresh" onClick={() => fetchReportData()} title={t('staffReport.filters.refresh', 'Refresh Data')}>
                    <RefreshCw size={18} />
                </button>
            </div>

            {loading && !summaryData.length ? (
                <div style={{ display: 'flex', justifyContent: 'center', padding: '40px' }}>
                    <LoadingSpinner />
                </div>
            ) : (
                <>
                    {/* Summary Section */}
                    <div className="summary-section">
                        <h2 className="section-title">
                            <Trophy size={20} />
                            {t('staffReport.summary.title', 'Staff Performance Leaderboard')}
                            {totalProcessed > 0 && (
                                <span className="total-badge">
                                    Total: <strong>{totalProcessed}</strong> items
                                </span>
                            )}
                        </h2>
                        <DataTable
                            columns={summaryColumns}
                            data={summaryData}
                            emptyMessage={t('staffReport.summary.noData', 'No performance data found for selected period.')}
                        />
                    </div>

                    {/* Details Section */}
                    <div className="details-section">
                        <h2 className="section-title">
                            <FileText size={20} />
                            {t('staffReport.details.title', 'Processing Activity Details')}
                        </h2>
                        <div style={{ margin: '0 0 12px', maxWidth: '320px' }}>
                            <input
                                type="text"
                                value={filters.order_search}
                                onChange={(e) => handleFilterChange('order_search', e.target.value.trim())}
                                placeholder={t('staffReport.details.searchOrder', 'Filter by order ID…')}
                                className="filter-control"
                                style={{
                                    width: '100%', height: '36px', padding: '0 12px',
                                    border: '1px solid var(--color-border-primary)',
                                    borderRadius: 'var(--radius-md)',
                                    background: 'var(--color-bg-secondary)',
                                    color: 'var(--color-text-primary)', font: 'inherit', fontSize: '13px',
                                }}
                            />
                        </div>
                        <DataTable
                            columns={detailsColumns}
                            data={detailsData}
                            emptyMessage={t('staffReport.details.noData', 'No activity details found.')}
                        />
                        <Pagination
                            currentPage={pagination.current_page}
                            lastPage={pagination.last_page}
                            perPage={pagination.per_page}
                            total={pagination.total}
                            onPageChange={handlePageChange}
                            onPerPageChange={handlePerPageChange}
                            itemName={t('staffReport.details.activities', 'activities')}
                        />
                    </div>
                </>
            )}
        </div>
    );
};

export default StaffReport;
