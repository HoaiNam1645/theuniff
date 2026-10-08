import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Inbox } from 'lucide-react';
import StockVariantTable from '../StockVariantTable/StockVariantTable';
import './StockProductTabs.css';

const StockProductTabs = ({
  products,
  selectedVariants,
  onSelectedVariantsChange,
  onVariantUpdate,
  onBulkUpdate,
  activeStyle,
  onTabChange,
}) => {
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState(0);

  // Auto-select tab based on filtered style
  useEffect(() => {
    if (activeStyle && products.length > 0) {
      const index = products.findIndex((p) => p.style === activeStyle);
      if (index !== -1) {
        setActiveTab(index);
      }
    } else if (products.length > 0) {
      setActiveTab(0);
    }
  }, [activeStyle, products]);

  // Notify parent when tab changes
  useEffect(() => {
    if (products.length > 0 && products[activeTab]) {
      onTabChange?.(products[activeTab].id);
    }
  }, [activeTab, products, onTabChange]);

  if (products.length === 0) {
    return (
      <div className="stock-empty-state">
        <div className="empty-icon"><Inbox size={24} /></div>
        <h3>{t('stock.empty.title', 'No products found')}</h3>
        <p>{t('stock.empty.message', 'Try adjusting your filters to see more results')}</p>
      </div>
    );
  }

  const activeProduct = products[activeTab];

  return (
    <div className="stock-product-tabs">
      <div className="tabs-header">
        <div className="tabs-list">
          {products.map((product, index) => (
            <button
              key={product.id}
              className={`tab-button ${activeTab === index ? 'active' : ''}`}
              onClick={() => setActiveTab(index)}
            >
              <span className="tab-name">{product.name}</span>
              <span className="tab-style">{product.style}</span>
              <span className="tab-count">{product.variants?.length || 0} {t('stock.variants', 'variants')}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="tab-content">
        {activeProduct && (
          <StockVariantTable
            product={activeProduct}
            variants={activeProduct.variants || []}
            selectedVariants={selectedVariants}
            onSelectedVariantsChange={onSelectedVariantsChange}
            onVariantUpdate={onVariantUpdate}
            onBulkUpdate={onBulkUpdate}
          />
        )}
      </div>
    </div>
  );
};

export default StockProductTabs;
