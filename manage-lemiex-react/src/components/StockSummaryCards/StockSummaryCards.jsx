import React from 'react';
import { useTranslation } from 'react-i18next';
import { Package, Lock, CheckCircle2, AlertTriangle } from 'lucide-react';
import './StockSummaryCards.css';

const StockSummaryCards = ({ summary, loading }) => {
  const { t } = useTranslation();

  const cards = [
    {
      title: t('stock.summary.totalStock', 'Total Stock'),
      value: summary?.total_stock || 0,
      icon: Package,
      color: 'blue',
    },
    {
      title: t('stock.summary.reserved', 'Reserved'),
      value: summary?.reserved || 0,
      icon: Lock,
      color: 'orange',
    },
    {
      title: t('stock.summary.available', 'Available'),
      value: summary?.available || 0,
      icon: CheckCircle2,
      color: 'green',
    },
    {
      title: t('stock.summary.lowStockItems', 'Low Stock Items'),
      value: summary?.low_stock_items || 0,
      icon: AlertTriangle,
      color: 'red',
    },
  ];

  return (
    <div className="stock-summary-cards">
      {cards.map((card, index) => (
        <div key={index} className={`summary-card ${card.color}`}>
          <div className="card-icon"><card.icon size={20} /></div>
          <div className="card-content">
            <div className="card-title">{card.title}</div>
            <div className="card-value">
              {loading ? '...' : card.value.toLocaleString()}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
};

export default StockSummaryCards;
