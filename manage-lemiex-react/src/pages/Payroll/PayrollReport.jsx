import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
    AlertTriangle, ArrowRight, Check, Clock, CreditCard, DollarSign, HelpCircle, Pencil
} from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import payrollService from '../../services/payrollService';
import PageHeader from '../../components/PageHeader/PageHeader';
import DataTable from '../../components/DataTable/DataTable';
import LoadingSpinner from '../../components/LoadingSpinner/LoadingSpinner';
import Modal from '../../components/Modal/Modal';
import PayrollHelpModal from './PayrollHelpModal';
import './Payroll.css';

const getBaseSalaryValue = (row) => {
    const baseSalary = Number(row?.base_salary);
    return Number.isNaN(baseSalary) ? 0 : baseSalary;
};

const getAdjustmentsTotal = (row) => {
    if (!Array.isArray(row?.adjustments_detail)) return 0;

    return row.adjustments_detail.reduce((sum, item) => {
        const amount = Number.parseFloat(item?.amount);
        return sum + (Number.isNaN(amount) ? 0 : amount);
    }, 0);
};

const getCompanyTaxValue = (row) => {
    const companyTax = Number(row?.company_tax);
    return Number.isNaN(companyTax) ? 0 : companyTax;
};

const getAdjustedGrossSalaryValue = (row) => {
    const grossSalary = Number(row?.gross_salary);
    if (!Number.isNaN(grossSalary)) return grossSalary;

    // Backward compatibility: old field mirrors gross_salary in backend
    const finalSalary = Number(row?.final_salary);
    if (!Number.isNaN(finalSalary)) return finalSalary;

    return getBaseSalaryValue(row) + getAdjustmentsTotal(row);
};

const getPayrollTotalValue = (row) =>
    getAdjustedGrossSalaryValue(row) + getCompanyTaxValue(row);

const PayrollReport = () => {
    const { t } = useTranslation();
    const toast = useToast();
    const [searchParams, setSearchParams] = useSearchParams();

    const [loading, setLoading] = useState(false);
    const [payrollData, setPayrollData] = useState([]);
    const [tiers, setTiers] = useState([]);

    // Filters from URL
    const defaultMonth = new Date().toISOString().slice(0, 7);
    const [filters, setFilters] = useState({
        month: searchParams.get('month') || (!searchParams.get('date_from') ? defaultMonth : ''),
        date_from: searchParams.get('date_from') || '',
        date_to: searchParams.get('date_to') || ''
    });

    // Modals
    const [showSetRateModal, setShowSetRateModal] = useState(false);
    const [showEditRateModal, setShowEditRateModal] = useState(false);
    const [showLogModal, setShowLogModal] = useState(false);
    const [showAdjustmentModal, setShowAdjustmentModal] = useState(false);
    const [showAdjustmentDetailModal, setShowAdjustmentDetailModal] = useState(false);
    const [showEditAdjustmentModal, setShowEditAdjustmentModal] = useState(false);
    const [showHelpModal, setShowHelpModal] = useState(false);
    const [selectedEmployee, setSelectedEmployee] = useState(null);
    const [salaryLog, setSalaryLog] = useState([]);
    const [selectedAdjustments, setSelectedAdjustments] = useState([]);
    const [selectedAdjustment, setSelectedAdjustment] = useState(null);

    // Form data - employee_ids is now an array for multi-select
    const [rateForm, setRateForm] = useState({
        employee_ids: [],
        salary_tier_id: '',
        custom_hourly_rate: '',
        effective_date: filters.month ? `${filters.month}-01` : new Date().toISOString().slice(0, 10),
        note: ''
    });

    const [adjustmentForm, setAdjustmentForm] = useState({
        employee_ids: [],
        name: '',
        category: 'add',
        amount: '',
        date: filters.month ? `${filters.month}-01` : new Date().toISOString().slice(0, 10),
        reason: ''
    });
    const [editAdjustmentForm, setEditAdjustmentForm] = useState({
        type: '',
        category: 'add',
        amount: '',
        date: filters.month ? `${filters.month}-01` : new Date().toISOString().slice(0, 10),
        reason: ''
    });

    const [saving, setSaving] = useState(false);
    const [savingNet, setSavingNet] = useState(false);

    useEffect(() => {
        loadTiers();
    }, []);

    useEffect(() => {
        loadPayroll();
    }, [filters]);

    // Generic inline edit state: { employee_id, field, value }
    const [editingCell, setEditingCell] = useState(null);

    // Handle save inline editable field (net_salary or company_tax)
    const handleSaveInlineField = async (row) => {
        if (!editingCell || editingCell.value === '') {
            setEditingCell(null);
            return;
        }

        const fieldName = editingCell.field;
        const fieldValue = parseFloat(editingCell.value);

        try {
            setSavingNet(true);
            await payrollService.updateNetSalary({
                employee_id: row.employee_id,
                period: row.month,
                [fieldName]: fieldValue,
            });

            // Update local state immediately
            setPayrollData(prev => prev.map(emp =>
                emp.employee_id === row.employee_id
                    ? { ...emp, [fieldName]: fieldValue }
                    : emp
            ));
            setEditingCell(null);
            toast.success(t('payroll.messages.fieldUpdated', 'Updated successfully'));
        } catch (error) {
            console.error(`Failed to save ${fieldName}:`, error);
            toast.error(t('payroll.messages.failedUpdate', 'Failed to update'));
        } finally {
            setSavingNet(false);
        }
    };

    // Chế độ kỳ lương suy ra từ filters, không giữ state riêng — hai nguồn
    // sự thật cho cùng một thứ là chỗ sinh lỗi lệch trạng thái.
    const periodMode = (filters.date_from || filters.date_to) ? 'range' : 'month';

    // Update filters and URL
    const handleFilterChange = (key, value) => {
        let newFilters = { ...filters, [key]: value };

        // Mutual exclusivity logic
        if (key === 'month' && value) {
            newFilters.date_from = '';
            newFilters.date_to = '';
        }
        if ((key === 'date_from' || key === 'date_to') && value) {
            newFilters.month = '';
        }

        setFilters(newFilters);

        // Update URL
        const params = {};
        Object.keys(newFilters).forEach(k => {
            if (newFilters[k]) params[k] = newFilters[k];
        });
        setSearchParams(params);
    };

    const loadTiers = async () => {
        try {
            const response = await payrollService.getTiers();
            if (response.status) {
                setTiers(response.data || []);
            }
        } catch (error) {
            console.error('Failed to load tiers:', error);
        }
    };

    const loadPayroll = async () => {
        try {
            setLoading(true);

            const params = {};
            if (filters.date_from && filters.date_to) {
                params.date_from = filters.date_from;
                params.date_to = filters.date_to;
            } else if (filters.month) {
                params.month = filters.month;
            } else {
                // Default fallback if nothing selected
                params.month = defaultMonth;
            }

            const response = await payrollService.getPayrollReport(params);
            if (response.status) {
                const loadedData = response.data || [];
                setPayrollData(loadedData);
                return loadedData;
            }
        } catch (error) {
            console.error('Failed to load payroll:', error);
            toast.error(t('payroll.messages.failedLoadPayroll'));
        } finally {
            setLoading(false);
        }

        return [];
    };

    // Toggle employee selection for Set Rate
    const toggleEmployeeForRate = (employeeId) => {
        setRateForm(prev => ({
            ...prev,
            employee_ids: prev.employee_ids.includes(employeeId)
                ? prev.employee_ids.filter(id => id !== employeeId)
                : [...prev.employee_ids, employeeId]
        }));
    };

    // Toggle employee selection for Adjustment
    const toggleEmployeeForAdjustment = (employeeId) => {
        setAdjustmentForm(prev => ({
            ...prev,
            employee_ids: prev.employee_ids.includes(employeeId)
                ? prev.employee_ids.filter(id => id !== employeeId)
                : [...prev.employee_ids, employeeId]
        }));
    };

    // Select/Deselect all for Rate
    const toggleAllForRate = () => {
        const allIds = payrollData.map(emp => emp.employee_id);
        setRateForm(prev => ({
            ...prev,
            employee_ids: prev.employee_ids.length === allIds.length ? [] : allIds
        }));
    };

    // Select/Deselect all for Adjustment
    const toggleAllForAdjustment = () => {
        const allIds = payrollData.map(emp => emp.employee_id);
        setAdjustmentForm(prev => ({
            ...prev,
            employee_ids: prev.employee_ids.length === allIds.length ? [] : allIds
        }));
    };

    // Set Rate for multiple employees
    const handleSetRate = async () => {
        if (rateForm.employee_ids.length === 0) {
            toast.error(t('payroll.messages.selectEmployee'));
            return;
        }

        if (!rateForm.salary_tier_id && !rateForm.custom_hourly_rate) {
            toast.error(t('payroll.messages.selectTierOrRate'));
            return;
        }

        try {
            setSaving(true);
            const data = {
                effective_date: rateForm.effective_date,
                note: rateForm.note
            };

            if (rateForm.salary_tier_id) {
                data.salary_tier_id = rateForm.salary_tier_id;
            } else if (rateForm.custom_hourly_rate) {
                data.custom_hourly_rate = parseFloat(rateForm.custom_hourly_rate);
            }

            // Process all selected employees
            let successCount = 0;
            for (const employeeId of rateForm.employee_ids) {
                try {
                    await payrollService.createSalary(employeeId, data);
                    successCount++;
                } catch (err) {
                    console.error(`Failed for employee ${employeeId}:`, err);
                }
            }

            toast.success(t('payroll.messages.rateSetSuccess', { success: successCount, total: rateForm.employee_ids.length }));
            setShowSetRateModal(false);
            loadPayroll();
        } catch (error) {
            toast.error(t('payroll.messages.failedSetRate'));
        } finally {
            setSaving(false);
        }
    };

    // Edit Rate (Update existing from table - single employee)
    const handleEditRate = async () => {
        if (!selectedEmployee) return;

        try {
            setSaving(true);
            const data = {
                effective_date: rateForm.effective_date,
                note: rateForm.note
            };

            if (rateForm.salary_tier_id) {
                data.salary_tier_id = rateForm.salary_tier_id;
            } else if (rateForm.custom_hourly_rate) {
                data.custom_hourly_rate = parseFloat(rateForm.custom_hourly_rate);
            } else {
                toast.error(t('payroll.messages.selectTierOrRate'));
                return;
            }

            const response = await payrollService.updateSalary(selectedEmployee.employee_id, data);
            if (response.status) {
                toast.success(t('payroll.messages.rateUpdated'));
                setShowEditRateModal(false);
                loadPayroll();
            }
        } catch (error) {
            toast.error(t('payroll.messages.failedUpdateRate'));
        } finally {
            setSaving(false);
        }
    };

    // Create Adjustment for multiple employees
    const handleCreateAdjustment = async () => {
        if (adjustmentForm.employee_ids.length === 0) {
            toast.error(t('payroll.messages.selectEmployee'));
            return;
        }
        if (!adjustmentForm.name || !adjustmentForm.amount) {
            toast.error(t('payroll.messages.fillTypeAmount'));
            return;
        }

        try {
            setSaving(true);
            const amountValue = Math.abs(parseFloat(adjustmentForm.amount));
            const finalAmount = adjustmentForm.category === 'deduct' ? -amountValue : amountValue;

            let successCount = 0;
            for (const employeeId of adjustmentForm.employee_ids) {
                try {
                    await payrollService.createAdjustment({
                        employee_id: employeeId,
                        type: adjustmentForm.name,
                        amount: finalAmount,
                        date: adjustmentForm.date,
                        reason: adjustmentForm.reason
                    });
                    successCount++;
                } catch (err) {
                    console.error(`Failed for employee ${employeeId}:`, err);
                }
            }

            toast.success(t('payroll.messages.adjustmentSuccess', { success: successCount, total: adjustmentForm.employee_ids.length }));
            setShowAdjustmentModal(false);
            loadPayroll();
        } catch (error) {
            toast.error(t('payroll.messages.failedAdjustment'));
        } finally {
            setSaving(false);
        }
    };

    // Open Set Rate modal (from header)
    const openSetRateModal = () => {
        setRateForm({
            employee_ids: [],
            salary_tier_id: '',
            custom_hourly_rate: '',
            effective_date: `${filters.month}-01`,
            note: ''
        });
        setShowSetRateModal(true);
    };

    // Open Adjustment modal (from header)
    const openAdjustmentModal = () => {
        setAdjustmentForm({
            employee_ids: [],
            name: '',
            category: 'add',
            amount: '',
            date: `${filters.month}-01`,
            reason: ''
        });
        setShowAdjustmentModal(true);
    };

    // Open Adjustment Detail Modal
    const openAdjustmentDetailModal = (adjustments, employee) => {
        setSelectedAdjustments(adjustments);
        setSelectedEmployee(employee);
        setShowAdjustmentDetailModal(true);
    };

    const openEditAdjustmentModal = (adjustment) => {
        const amountValue = Math.abs(Number.parseFloat(adjustment?.amount || 0));

        setSelectedAdjustment(adjustment);
        setEditAdjustmentForm({
            type: adjustment?.type || '',
            category: Number.parseFloat(adjustment?.amount) < 0 ? 'deduct' : 'add',
            amount: Number.isNaN(amountValue) ? '' : String(amountValue),
            date: adjustment?.date ? String(adjustment.date).split('T')[0] : (filters.month ? `${filters.month}-01` : new Date().toISOString().slice(0, 10)),
            reason: adjustment?.reason || ''
        });
        setShowEditAdjustmentModal(true);
    };

    const handleUpdateAdjustment = async () => {
        if (!selectedAdjustment) return;

        if (!editAdjustmentForm.type || !editAdjustmentForm.amount) {
            toast.error(t('payroll.messages.fillTypeAmount'));
            return;
        }

        try {
            setSaving(true);

            const amountValue = Math.abs(parseFloat(editAdjustmentForm.amount));
            const finalAmount = editAdjustmentForm.category === 'deduct' ? -amountValue : amountValue;

            const response = await payrollService.updateAdjustment(selectedAdjustment.id, {
                type: editAdjustmentForm.type,
                amount: finalAmount,
                date: editAdjustmentForm.date,
                reason: editAdjustmentForm.reason
            });

            const refreshedPayroll = await loadPayroll();
            const refreshedEmployee = refreshedPayroll.find(
                (employee) => employee.employee_id === selectedEmployee?.employee_id
            );

            if (refreshedEmployee) {
                setSelectedEmployee(refreshedEmployee);
                setSelectedAdjustments(refreshedEmployee.adjustments_detail || []);
            }

            setShowEditAdjustmentModal(false);
            setSelectedAdjustment(null);
            toast.success(t('payroll.messages.adjustmentUpdated', 'Adjustment updated successfully'));
        } catch (error) {
            console.error('Failed to update adjustment:', error);
            toast.error(t('payroll.messages.failedUpdateAdjustment', 'Failed to update adjustment'));
        } finally {
            setSaving(false);
        }
    };

    // Open Edit Rate modal (from table row)
    const openEditRateModal = async (employee) => {
        setSelectedEmployee(employee);

        let formValues = {
            salary_tier_id: '',
            custom_hourly_rate: '',
            effective_date: `${filters.month}-01`,
            note: ''
        };

        try {
            const response = await payrollService.getCurrentSalary(employee.employee_id);
            if (response.status && response.data) {
                const current = response.data;
                formValues = {
                    salary_tier_id: current.salary_tier_id ? String(current.salary_tier_id) : '',
                    custom_hourly_rate: current.custom_hourly_rate ? String(current.custom_hourly_rate) : '',
                    effective_date: current.effective_date ? current.effective_date.split('T')[0] : `${filters.month}-01`,
                    note: current.note || ''
                };
            }
        } catch (error) {
            console.error('Failed to load current salary:', error);
        }

        setRateForm(formValues);
        setShowEditRateModal(true);
    };

    // Open Log modal (from table row)
    const openLogModal = async (employee) => {
        setSelectedEmployee(employee);
        setSalaryLog([]);

        try {
            const response = await payrollService.getSalaryLog(employee.employee_id);
            if (response.status) {
                setSalaryLog(response.data || []);
            }
        } catch (error) {
            console.error('Failed to load salary log:', error);
        }

        setShowLogModal(true);
    };

    const columns = [
        {
            header: t('payroll.employee'),
            field: 'user_name',
            width: '200px',
            render: (row) => <strong>{row.user_name}</strong>
        },
        {
            header: t('payroll.rateHr'),
            field: 'current_rate',
            width: '120px',
            align: 'center',
            render: (row) => (
                row.current_rate > 0 ? (
                    <span className="rate-badge">${row.current_rate}/hr</span>
                ) : (
                    <span className="text-muted">-</span>
                )
            )
        },
        {
            header: t('payroll.hours'),
            field: 'total_hours',
            width: '100px',
            align: 'center',
            render: (row) => <span>{row.total_hours?.toFixed(2)}h</span>
        },
        {
            header: t('payroll.adjustments'),
            field: 'adjustments_detail',
            width: '120px',
            align: 'center',
            render: (row) => {
                const count = row.adjustments_detail?.length || 0;
                if (count === 0) return <span className="text-muted">-</span>;

                const totalAdj = row.adjustments_detail.reduce((sum, item) => sum + parseFloat(item.amount), 0);
                const isPositive = totalAdj >= 0;

                return (
                    <button
                        className={`btn-limit-view ${isPositive ? 'positive' : 'negative'}`}
                        onClick={() => openAdjustmentDetailModal(row.adjustments_detail, row)}
                        title={t('payroll.view')}
                    >
                        {t('payroll.view')} ({count})
                    </button>
                );
            }
        },
        {
            header: t('payroll.grossSalary', 'Gross'),
            field: 'gross_salary',
            width: '130px',
            align: 'right',
            render: (row) => (
                <strong className="money">${getBaseSalaryValue(row).toFixed(2)}</strong>
            )
        },
        {
            header: t('payroll.netSalary', 'Net'),
            field: 'net_salary',
            width: '150px',
            align: 'right',
            render: (row) => {
                const isEditing = editingCell?.employee_id === row.employee_id && editingCell?.field === 'net_salary';

                if (isEditing) {
                    return (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <span style={{ color: 'var(--color-text-tertiary)', fontSize: '13px' }}>$</span>
                            <input
                                type="number"
                                className="form-control"
                                style={{ width: '85px', padding: '4px 6px', fontSize: '13px', textAlign: 'right' }}
                                value={editingCell.value}
                                onChange={(e) => setEditingCell({ ...editingCell, value: e.target.value })}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') handleSaveInlineField(row);
                                    if (e.key === 'Escape') setEditingCell(null);
                                }}
                                autoFocus
                            />
                            <button
                                className="btn-action btn-edit"
                                style={{ padding: '2px 6px', fontSize: '11px' }}
                                onClick={() => handleSaveInlineField(row)}
                                disabled={savingNet}
                            >
                                <Check size={16} />
                            </button>
                        </div>
                    );
                }

                return (
                    <span
                        className="money editable-cell"
                        style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                        onClick={() => setEditingCell({
                            employee_id: row.employee_id,
                            field: 'net_salary',
                            value: row.net_salary || 0
                        })}
                        title={t('payroll.clickToEdit', 'Click to edit')}
                    >
                        ${(row.net_salary || 0).toFixed(2)}
                        <Pencil size={13} className="edit-hint" />
                    </span>
                );
            }
        },
        {
            header: t('payroll.companyTax', 'Co. Tax'),
            field: 'company_tax',
            width: '150px',
            align: 'right',
            render: (row) => {
                const isEditing = editingCell?.employee_id === row.employee_id && editingCell?.field === 'company_tax';

                if (isEditing) {
                    return (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <span style={{ color: 'var(--color-text-tertiary)', fontSize: '13px' }}>$</span>
                            <input
                                type="number"
                                className="form-control"
                                style={{ width: '85px', padding: '4px 6px', fontSize: '13px', textAlign: 'right' }}
                                value={editingCell.value}
                                onChange={(e) => setEditingCell({ ...editingCell, value: e.target.value })}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') handleSaveInlineField(row);
                                    if (e.key === 'Escape') setEditingCell(null);
                                }}
                                autoFocus
                            />
                            <button
                                className="btn-action btn-edit"
                                style={{ padding: '2px 6px', fontSize: '11px' }}
                                onClick={() => handleSaveInlineField(row)}
                                disabled={savingNet}
                            >
                                <Check size={16} />
                            </button>
                        </div>
                    );
                }

                return (
                    <span
                        className="money editable-cell"
                        style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                        onClick={() => setEditingCell({
                            employee_id: row.employee_id,
                            field: 'company_tax',
                            value: row.company_tax || 0
                        })}
                        title={t('payroll.clickToEdit', 'Click to edit')}
                    >
                        ${(row.company_tax || 0).toFixed(2)}
                        <Pencil size={13} className="edit-hint" />
                    </span>
                );
            }
        },
        {
            header: t('payroll.totalSalaryCol', 'Total'),
            field: 'total_salary',
            width: '130px',
            align: 'right',
            render: (row) => {
                const total = getPayrollTotalValue(row);
                return <strong className="money" style={{ color: 'var(--color-accent-primary)' }}>${total.toFixed(2)}</strong>;
            }
        },
        {
            header: t('payroll.actions'),
            field: 'actions',
            width: '150px',
            align: 'center',
            render: (row) => (
                <div className="action-buttons">
                    <button
                        className="btn-action btn-edit"
                        onClick={() => openEditRateModal(row)}
                    >
                        {t('payroll.edit')}
                    </button>
                    <button
                        className="btn-action btn-log"
                        onClick={() => openLogModal(row)}
                    >
                        {t('payroll.log')}
                    </button>
                </div>
            )
        }
    ];

    // Calculate totals
    const totals = payrollData.reduce((acc, row) => ({
        hours: acc.hours + (row.total_hours || 0),
        grossSalary: acc.grossSalary + getBaseSalaryValue(row),
        adjustments: acc.adjustments + getAdjustmentsTotal(row),
        netSalary: acc.netSalary + (row.net_salary || 0),
        companyTax: acc.companyTax + getCompanyTaxValue(row),
        noRate: acc.noRate + (row.current_rate > 0 ? 0 : 1)
    }), { hours: 0, grossSalary: 0, adjustments: 0, netSalary: 0, companyTax: 0, noRate: 0 });

    return (
        <div className="page-container payroll-page">
            <PageHeader
                title={t('payroll.title')}
                subtitle={t('payroll.subtitle', { month: filters.month || `${filters.date_from} -> ${filters.date_to}`, count: payrollData.length })}
            >
                <div className="header-actions">
                    {/* Kỳ lương: THÁNG và KHOẢNG NGÀY vốn loại trừ nhau trong
                        handleFilterChange — chọn cái này thì cái kia bị xoá.
                        Bày cả hai cùng lúc như trước khiến không ai biết cái
                        nào đang có hiệu lực, nên gộp thành một bộ chọn chế độ. */}
                    <div className="period-picker">
                        <div className="period-modes">
                            <button
                                type="button"
                                className={`period-mode ${periodMode === 'month' ? 'active' : ''}`}
                                onClick={() => handleFilterChange('month', filters.month || new Date().toISOString().slice(0, 7))}
                            >
                                {t('payroll.periodMonth', 'Tháng')}
                            </button>
                            <button
                                type="button"
                                className={`period-mode ${periodMode === 'range' ? 'active' : ''}`}
                                onClick={() => handleFilterChange('date_from', filters.date_from || `${filters.month || new Date().toISOString().slice(0, 7)}-01`)}
                            >
                                {t('payroll.periodRange', 'Khoảng ngày')}
                            </button>
                        </div>

                        {periodMode === 'month' ? (
                            <input
                                type="month"
                                className="period-input"
                                value={filters.month}
                                onChange={(e) => handleFilterChange('month', e.target.value)}
                            />
                        ) : (
                            <div className="period-range">
                                <input
                                    type="date"
                                    className="period-input"
                                    value={filters.date_from}
                                    onChange={(e) => handleFilterChange('date_from', e.target.value)}
                                />
                                <ArrowRight size={14} className="period-arrow" />
                                <input
                                    type="date"
                                    className="period-input"
                                    value={filters.date_to}
                                    onChange={(e) => handleFilterChange('date_to', e.target.value)}
                                />
                            </div>
                        )}
                    </div>

                    <button className="btn btn-primary" onClick={openSetRateModal}>
                        {t('payroll.setRate')}
                    </button>
                    <button className="btn btn-secondary" onClick={openAdjustmentModal}>
                        {t('payroll.rewardsPenalties')}
                    </button>
                    <button
                        className="btn-help"
                        onClick={() => setShowHelpModal(true)}
                        title={t('payroll.guide.title') || 'Help Guide'}
                        aria-label={t('payroll.guide.title') || 'Help Guide'}
                    >
                        <HelpCircle size={18} />
                    </button>
                </div>
            </PageHeader>

            {/* Summary - Stats Style */}
            <div className="payroll-summary">
                <div className="summary-card">
                    <div className="summary-icon icon-hours">
                        <Clock size={20} />
                    </div>
                    <div className="summary-content">
                        <div className="summary-label">{t('payroll.totalHours')}</div>
                        <div className="summary-value">{totals.hours.toFixed(2)}<small>h</small></div>
                    </div>
                </div>

                <div className="summary-card">
                    <div className="summary-icon icon-salary">
                        <DollarSign size={20} />
                    </div>
                    <div className="summary-content">
                        <div className="summary-label">{t('payroll.totalSalary', 'Total Salary')}</div>
                        <div className="summary-value">${(totals.grossSalary + totals.adjustments + totals.companyTax).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                        <div style={{ fontSize: '11px', color: 'var(--color-text-muted)', marginTop: '2px' }}>Base + Adjustments + Co. Tax</div>
                    </div>
                </div>

                <div className="summary-card">
                    <div className="summary-icon icon-net">
                        <DollarSign size={20} />
                    </div>
                    <div className="summary-content">
                        <div className="summary-label">{t('payroll.netTotal', 'Net Salary')}</div>
                        <div className="summary-value" style={{ color: 'var(--status-success-ink)' }}>${totals.netSalary.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                    </div>
                </div>

                <div className="summary-card">
                    <div className="summary-icon" style={{ background: 'var(--status-warning-bg)', color: 'var(--status-warning-ink)' }}>
                        <CreditCard size={20} />
                    </div>
                    <div className="summary-content">
                        <div className="summary-label">{t('payroll.companyTaxTotal', 'Co. Tax')}</div>
                        <div className="summary-value" style={{ color: 'var(--status-warning-ink)' }}>${totals.companyTax.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
                    </div>
                </div>

                {totals.noRate > 0 && (
                    <div className="summary-card warning">
                        <div className="summary-icon icon-warning">
                            <AlertTriangle size={20} />
                        </div>
                        <div className="summary-content">
                            <div className="summary-label">{t('payroll.missingRate')}</div>
                            <div className="summary-value warning">{totals.noRate} <small>{t('payroll.staffs')}</small></div>
                        </div>
                    </div>
                )}
            </div>

            <div className="page-content">
                {loading ? (
                    <LoadingSpinner />
                ) : (
                    <DataTable
                        columns={columns}
                        data={payrollData}
                        loading={loading}
                        emptyMessage={t('payroll.noEmployees')}
                    />
                )}
            </div>

            {/* Set Rate Modal - Multi Select */}
            {showSetRateModal && (
                <Modal
                    title={t('payroll.setRateModal.title')}
                    onClose={() => setShowSetRateModal(false)}
                    size="large"
                >
                    <div className="form-group">
                        <label>{t('payroll.setRateModal.selectEmployees')} *</label>
                        <div className="checkbox-list">
                            <label className="checkbox-item select-all">
                                <input
                                    type="checkbox"
                                    checked={rateForm.employee_ids.length === payrollData.length && payrollData.length > 0}
                                    onChange={toggleAllForRate}
                                />
                                <span>{t('payroll.setRateModal.selectAll')} ({payrollData.length})</span>
                            </label>
                            <div className="checkbox-grid">
                                {payrollData.map(emp => (
                                    <label key={emp.employee_id} className="checkbox-item">
                                        <input
                                            type="checkbox"
                                            checked={rateForm.employee_ids.includes(emp.employee_id)}
                                            onChange={() => toggleEmployeeForRate(emp.employee_id)}
                                        />
                                        <span>
                                            {emp.user_name}
                                            {emp.current_rate > 0 && <small className="text-muted"> (${emp.current_rate}/hr)</small>}
                                        </span>
                                    </label>
                                ))}
                            </div>
                        </div>
                        {rateForm.employee_ids.length > 0 && (
                            <small className="text-muted">{rateForm.employee_ids.length} {t('payroll.setRateModal.selected')}</small>
                        )}
                    </div>

                    <div className="form-group">
                        <label>{t('payroll.setRateModal.selectTier')}</label>
                        <select
                            className="form-control"
                            value={rateForm.salary_tier_id}
                            onChange={(e) => setRateForm({
                                ...rateForm,
                                salary_tier_id: e.target.value,
                                custom_hourly_rate: ''
                            })}
                        >
                            <option value="">-- {t('common.select') || 'Select'} --</option>
                            {tiers.map(tier => (
                                <option key={tier.id} value={tier.id}>
                                    {tier.name} - ${tier.hourly_rate}/hr
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="form-divider">{t('payroll.setRateModal.or')}</div>

                    <div className="form-group">
                        <label>{t('payroll.setRateModal.customRate')}</label>
                        <input
                            type="number"
                            className="form-control"
                            placeholder="15.00"
                            value={rateForm.custom_hourly_rate}
                            onChange={(e) => setRateForm({
                                ...rateForm,
                                custom_hourly_rate: e.target.value,
                                salary_tier_id: ''
                            })}
                        />
                    </div>

                    <div className="form-group">
                        <label>{t('payroll.setRateModal.effectiveFrom')}</label>
                        <input
                            type="date"
                            className="form-control"
                            value={rateForm.effective_date}
                            onChange={(e) => setRateForm({ ...rateForm, effective_date: e.target.value })}
                        />
                    </div>

                    <div className="modal-actions">
                        <button className="btn btn-secondary" onClick={() => setShowSetRateModal(false)}>
                            {t('common.cancel')}
                        </button>
                        <button className="btn btn-primary" onClick={handleSetRate} disabled={saving}>
                            {saving ? t('payroll.setRateModal.setting') : `${t('payroll.setRateModal.setRateBtn')} (${rateForm.employee_ids.length})`}
                        </button>
                    </div>
                </Modal>
            )}

            {/* Edit Rate Modal (from table row) */}
            {showEditRateModal && (
                <Modal
                    title={`${t('payroll.editRateModal.title')} - ${selectedEmployee?.user_name}`}
                    onClose={() => setShowEditRateModal(false)}
                    size="small"
                >
                    <div className="form-group">
                        <label>{t('payroll.editRateModal.hourlyRate')}</label>
                        <input
                            type="number"
                            className="form-control"
                            placeholder="15.00"
                            value={rateForm.custom_hourly_rate}
                            onChange={(e) => setRateForm({
                                ...rateForm,
                                custom_hourly_rate: e.target.value,
                                salary_tier_id: ''
                            })}
                            autoFocus
                        />
                        {rateForm.salary_tier_id && (
                            <small className="text-muted" style={{ display: 'block', marginTop: '4px' }}>
                                {t('payroll.editRateModal.detachNote')}
                            </small>
                        )}
                    </div>

                    <div className="form-group">
                        <label>{t('payroll.setRateModal.effectiveFrom')}</label>
                        <input
                            type="date"
                            className="form-control"
                            value={rateForm.effective_date}
                            onChange={(e) => setRateForm({ ...rateForm, effective_date: e.target.value })}
                        />
                    </div>

                    <div className="form-group">
                        <label>{t('payroll.editRateModal.note')}</label>
                        <textarea
                            className="form-control"
                            rows="2"
                            placeholder={t('payroll.editRateModal.reasonPlaceholder')}
                            value={rateForm.note}
                            onChange={(e) => setRateForm({ ...rateForm, note: e.target.value })}
                        />
                    </div>

                    <div className="modal-actions">
                        <button className="btn btn-secondary" onClick={() => setShowEditRateModal(false)}>
                            {t('common.cancel')}
                        </button>
                        <button className="btn btn-primary" onClick={handleEditRate} disabled={saving}>
                            {saving ? t('payroll.editRateModal.saving') : t('common.save')}
                        </button>
                    </div>
                </Modal>
            )}

            {/* Salary Log Modal */}
            {showLogModal && (
                <Modal
                    title={`${t('payroll.salaryLog.title')} - ${selectedEmployee?.user_name}`}
                    onClose={() => setShowLogModal(false)}
                    size="medium"
                >
                    {salaryLog.length === 0 ? (
                        <div className="empty-log">{t('payroll.salaryLog.noHistory')}</div>
                    ) : (
                        <div className="salary-log-list">
                            {salaryLog.map((item) => (
                                <div key={item.id} className={`log-item ${item.deleted_at ? 'deleted' : 'active'}`}>
                                    <div className="log-rate">
                                        {item.tier ? (
                                            <span>{item.tier.name} - ${item.tier.hourly_rate}/hr</span>
                                        ) : (
                                            <span>{t('payroll.salaryLog.custom')}: ${item.custom_hourly_rate}/hr</span>
                                        )}
                                    </div>
                                    <div className="log-meta">
                                        <span>{t('payroll.salaryLog.from')}: {item.effective_date?.split('T')[0]}</span>
                                        {item.deleted_at && (
                                            <span className="log-deleted">{t('payroll.salaryLog.ended')}: {item.deleted_at.split('T')[0]}</span>
                                        )}
                                    </div>
                                    {!item.deleted_at && <span className="log-badge active">{t('payroll.salaryLog.current')}</span>}
                                </div>
                            ))}
                        </div>
                    )}
                </Modal>
            )}

            {/* Adjustment Modal - Multi Select */}
            {showAdjustmentModal && (
                <Modal
                    title={t('payroll.adjustmentModal.title')}
                    onClose={() => setShowAdjustmentModal(false)}
                    size="large"
                >
                    <div className="form-group">
                        <label>{t('payroll.setRateModal.selectEmployees')} *</label>
                        <div className="checkbox-list">
                            <label className="checkbox-item select-all">
                                <input
                                    type="checkbox"
                                    checked={adjustmentForm.employee_ids.length === payrollData.length && payrollData.length > 0}
                                    onChange={toggleAllForAdjustment}
                                />
                                <span>{t('payroll.setRateModal.selectAll')} ({payrollData.length})</span>
                            </label>
                            <div className="checkbox-grid">
                                {payrollData.map(emp => (
                                    <label key={emp.employee_id} className="checkbox-item">
                                        <input
                                            type="checkbox"
                                            checked={adjustmentForm.employee_ids.includes(emp.employee_id)}
                                            onChange={() => toggleEmployeeForAdjustment(emp.employee_id)}
                                        />
                                        <span>{emp.user_name}</span>
                                    </label>
                                ))}
                            </div>
                        </div>
                        {adjustmentForm.employee_ids.length > 0 && (
                            <small className="text-muted">{adjustmentForm.employee_ids.length} {t('payroll.setRateModal.selected')}</small>
                        )}
                    </div>

                    <div className="form-group">
                        <label>{t('payroll.adjustmentModal.type')}</label>
                        <input
                            type="text"
                            className="form-control"
                            placeholder={t('payroll.adjustmentModal.typePlaceholder')}
                            value={adjustmentForm.name}
                            onChange={(e) => setAdjustmentForm({ ...adjustmentForm, name: e.target.value })}
                        />
                    </div>

                    <div className="form-row">
                        <div className="form-group" style={{ flex: 1 }}>
                            <label>{t('payroll.adjustmentModal.amount')}</label>
                            <input
                                type="number"
                                className="form-control"
                                placeholder="100"
                                value={adjustmentForm.amount}
                                onChange={(e) => setAdjustmentForm({ ...adjustmentForm, amount: e.target.value })}
                            />
                        </div>
                        <div className="form-group" style={{ flex: 1 }}>
                            <label>{t('payroll.adjustmentModal.action')}</label>
                            <select
                                className="form-control"
                                value={adjustmentForm.category}
                                onChange={(e) => setAdjustmentForm({ ...adjustmentForm, category: e.target.value })}
                            >
                                <option value="add">{t('payroll.adjustmentModal.addReward')}</option>
                                <option value="deduct">{t('payroll.adjustmentModal.deductPenalty')}</option>
                            </select>
                        </div>
                    </div>

                    <div className="form-group">
                        <label>{t('payroll.adjustmentModal.date')}</label>
                        <input
                            type="date"
                            className="form-control"
                            value={adjustmentForm.date}
                            onChange={(e) => setAdjustmentForm({ ...adjustmentForm, date: e.target.value })}
                        />
                    </div>

                    <div className="modal-actions">
                        <button className="btn btn-secondary" onClick={() => setShowAdjustmentModal(false)}>
                            {t('common.cancel')}
                        </button>
                        <button
                            className={`btn ${adjustmentForm.category === 'deduct' ? 'btn-danger' : 'btn-primary'}`}
                            onClick={handleCreateAdjustment}
                            disabled={saving}
                        >
                            {saving ? t('payroll.adjustmentModal.processing') : `${adjustmentForm.category === 'deduct' ? t('payroll.adjustmentModal.deduct') : t('payroll.adjustmentModal.add')} (${adjustmentForm.employee_ids.length})`}
                        </button>
                    </div>
                </Modal>
            )}

            {/* Adjustment Detail Modal */}
            {showAdjustmentDetailModal && (
                <Modal
                    title={`${t('payroll.adjustmentDetail.title')} - ${selectedEmployee?.user_name}`}
                    onClose={() => setShowAdjustmentDetailModal(false)}
                    size="large"
                >
                    {selectedAdjustments.length === 0 ? (
                        <div className="empty-log">{t('payroll.adjustmentDetail.noAdjustments')}</div>
                    ) : (
                        <div className="table-responsive">
                            <table className="table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                                <thead>
                                    <tr style={{ background: 'var(--color-bg-secondary)', textAlign: 'left' }}>
                                        <th style={{ padding: '10px' }}>{t('payroll.adjustmentModal.date')}</th>
                                        <th style={{ padding: '10px' }}>{t('payroll.adjustmentDetail.typeReason')}</th>
                                        <th style={{ padding: '10px', textAlign: 'right' }}>{t('payroll.adjustmentModal.amount')}</th>
                                        <th style={{ padding: '10px', textAlign: 'center' }}>{t('payroll.actions')}</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {selectedAdjustments.map((item, index) => (
                                        <tr key={index} style={{ borderBottom: '1px solid var(--color-border-primary)' }}>
                                            <td style={{ padding: '10px' }}>{item.date}</td>
                                            <td style={{ padding: '10px' }}>
                                                <strong>{item.type}</strong>
                                                {item.reason && <div className="text-muted" style={{ fontSize: '12px' }}>{item.reason}</div>}
                                            </td>
                                            <td style={{ padding: '10px', textAlign: 'right' }} className={item.amount > 0 ? 'text-success' : 'text-danger'}>
                                                <strong>{item.amount > 0 ? '+' : ''}{parseFloat(item.amount).toFixed(2)}</strong>
                                            </td>
                                            <td style={{ padding: '10px', textAlign: 'center' }}>
                                                <button
                                                    className="btn btn-secondary"
                                                    onClick={() => openEditAdjustmentModal(item)}
                                                >
                                                    {t('common.edit', t('payroll.edit'))}
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                    <div className="modal-actions">
                        <button className="btn btn-secondary" onClick={() => setShowAdjustmentDetailModal(false)}>
                            {t('common.close')}
                        </button>
                    </div>
                </Modal>
            )}

            {showEditAdjustmentModal && (
                <Modal
                    title={t('payroll.adjustmentDetail.editTitle', 'Sửa điều chỉnh')}
                    onClose={() => {
                        setShowEditAdjustmentModal(false);
                        setSelectedAdjustment(null);
                    }}
                    size="medium"
                >
                    <div className="form-group">
                        <label>{t('payroll.adjustmentModal.type')}</label>
                        <input
                            type="text"
                            className="form-control"
                            value={editAdjustmentForm.type}
                            onChange={(e) => setEditAdjustmentForm({ ...editAdjustmentForm, type: e.target.value })}
                            placeholder={t('payroll.adjustmentModal.typePlaceholder')}
                        />
                    </div>

                    <div className="form-row">
                        <div className="form-group">
                            <label>{t('payroll.adjustmentModal.amount')}</label>
                            <input
                                type="number"
                                className="form-control"
                                value={editAdjustmentForm.amount}
                                onChange={(e) => setEditAdjustmentForm({ ...editAdjustmentForm, amount: e.target.value })}
                                placeholder="0.00"
                                step="0.01"
                            />
                        </div>

                        <div className="form-group">
                            <label>{t('payroll.adjustmentModal.action')}</label>
                            <select
                                className="form-control"
                                value={editAdjustmentForm.category}
                                onChange={(e) => setEditAdjustmentForm({ ...editAdjustmentForm, category: e.target.value })}
                            >
                                <option value="add">{t('payroll.adjustmentModal.addReward')}</option>
                                <option value="deduct">{t('payroll.adjustmentModal.deductPenalty')}</option>
                            </select>
                        </div>
                    </div>

                    <div className="form-group">
                        <label>{t('payroll.adjustmentModal.date')}</label>
                        <input
                            type="date"
                            className="form-control"
                            value={editAdjustmentForm.date}
                            onChange={(e) => setEditAdjustmentForm({ ...editAdjustmentForm, date: e.target.value })}
                        />
                    </div>

                    <div className="form-group">
                        <label>{t('payroll.adjustmentDetail.reason', 'Lý do')}</label>
                        <textarea
                            className="form-control"
                            rows="3"
                            value={editAdjustmentForm.reason}
                            onChange={(e) => setEditAdjustmentForm({ ...editAdjustmentForm, reason: e.target.value })}
                            placeholder={t('payroll.adjustmentDetail.reasonPlaceholder', 'Nhập lý do điều chỉnh')}
                        />
                    </div>

                    <div className="modal-actions">
                        <button
                            className="btn btn-secondary"
                            onClick={() => {
                                setShowEditAdjustmentModal(false);
                                setSelectedAdjustment(null);
                            }}
                        >
                            {t('common.cancel')}
                        </button>
                        <button className="btn btn-primary" onClick={handleUpdateAdjustment} disabled={saving}>
                            {saving ? t('payroll.editRateModal.saving') : t('common.save')}
                        </button>
                    </div>
                </Modal>
            )}

            {/* Help Modal */}
            {showHelpModal && (
                <PayrollHelpModal onClose={() => setShowHelpModal(false)} />
            )}
        </div>
    );
};

export default PayrollReport;
