import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { DollarSign, Info } from 'lucide-react';
import { formatCurrency } from '../../utils/currency';
import './OrderPricingInfo.css';

/**
 * Component hiển thị thông tin pricing estimate cho NO DESIGN order
 * Dựa trên logic trong ORDER_NO_DESIGN.md
 */
const OrderPricingInfo = ({ orderStatus, shippingMethod, lineItems, tier = 'gold' }) => {
  const { t } = useTranslation();

  const pricingInfo = useMemo(() => {
    // Estimate base costs (actual costs from database)
    const tierBaseCosts = {
      diamond: 7.0,
      platinum: 8.0,
      gold: 8.5,
      silver: 12.0,
    };

    const tierShipping = {
      diamond: 0.75,
      platinum: 0.5,
      gold: 0.5,
      silver: 0.5,
    };

    const baseCost = tierBaseCosts[tier] || tierBaseCosts.gold;
    const shippingCost = tierShipping[tier] || tierShipping.gold;

    // Calculate print cost
    const totalQuantity = lineItems.reduce((sum, item) => sum + (parseInt(item.quantity) || 0), 0);
    const printCost = baseCost * totalQuantity;

    // Total cost (no priority fee since priority status was removed)
    const totalCost = printCost + shippingCost;

    return {
      baseCost,
      totalQuantity,
      printCost,
      shippingCost,
      totalCost,
    };
  }, [lineItems, tier]);

  if (pricingInfo.totalQuantity === 0) {
    return null;
  }

  return (
    <div className="pricing-info-card">
      <div className="pricing-header">
        <h3><DollarSign size={20} /> {t('orderPricing.title', 'Pricing Estimate')}</h3>
        <span className="pricing-badge">{t('orderPricing.previewOnly', 'Preview Only')}</span>
      </div>

      <div className="pricing-breakdown">
        <div className="pricing-row">
          <span className="pricing-label">{t('orderPricing.baseCostPerItem', 'Base Cost per Item')}:</span>
          <span className="pricing-value">{formatCurrency(pricingInfo.baseCost)}</span>
        </div>

        <div className="pricing-row">
          <span className="pricing-label">{t('orderPricing.totalQuantity', 'Total Quantity')}:</span>
          <span className="pricing-value">{pricingInfo.totalQuantity} {t('orderPricing.items', 'items')}</span>
        </div>

        <div className="pricing-row highlight">
          <span className="pricing-label">{t('orderPricing.printCost', 'Print Cost')}:</span>
          <span className="pricing-value">{formatCurrency(pricingInfo.printCost)}</span>
        </div>

        <div className="pricing-row">
          <span className="pricing-label">{t('orderPricing.shippingCost', 'Shipping Cost (TikTok)')}:</span>
          <span className="pricing-value">{formatCurrency(pricingInfo.shippingCost)}</span>
        </div>

        <div className="pricing-divider"></div>

        <div className="pricing-row total">
          <span className="pricing-label">{t('orderPricing.estimatedTotal', 'Estimated Total')}:</span>
          <span className="pricing-value">{formatCurrency(pricingInfo.totalCost)}</span>
        </div>
      </div>

      <div className="pricing-note">
        <span className="note-icon"><Info size={16} /></span>
        <small>
          {t('orderPricing.note', 'This is an estimate. Actual pricing will be calculated based on your tier and current rates. NO DESIGN orders only include base cost (no design fees).')}
        </small>
      </div>
    </div>
  );
};

export default OrderPricingInfo;

