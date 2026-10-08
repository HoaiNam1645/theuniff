import React from 'react';
import { useTranslation } from 'react-i18next';
import { BarChart3, Scale, TrendingUp, Wallet } from 'lucide-react';
import Modal from '../../components/Modal/Modal';
import './Payroll.css';

const PayrollHelpModal = ({ onClose }) => {
    const { t } = useTranslation();

    const guideSteps = [
        {
            title: t('payroll.guide.step1_title'),
            desc: t('payroll.guide.step1_desc'),
            Icon: BarChart3
        },
        {
            title: t('payroll.guide.step2_title'),
            desc: t('payroll.guide.step2_desc'),
            Icon: Wallet
        },
        {
            title: t('payroll.guide.step3_title'),
            desc: t('payroll.guide.step3_desc'),
            Icon: Scale
        },
        {
            title: t('payroll.guide.step4_title'),
            desc: t('payroll.guide.step4_desc'),
            Icon: TrendingUp
        }
    ];

    return (
        <Modal
            title={t('payroll.guide.title')}
            onClose={onClose}
            size="medium"
        >
            <div className="payroll-guide-container">
                {guideSteps.map((step, index) => (
                    <div key={index} className="guide-step">
                        <div className="guide-icon"><step.Icon size={20} /></div>
                        <div className="guide-content">
                            <h3>{step.title}</h3>
                            <p>{step.desc}</p>
                        </div>
                    </div>
                ))}
            </div>
            <div className="modal-actions">
                <button className="btn btn-primary" onClick={onClose}>
                    {t('common.close' || 'Close')}
                </button>
            </div>
        </Modal>
    );
};

export default PayrollHelpModal;
