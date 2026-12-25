import { useState, useCallback, memo } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Check, CupSoda, Spool, X } from 'lucide-react';
import './ProductCategoryModal.css';
import { useEmbFlow } from '../../utils/features';

const CategoryCard = memo(({ category, isSelected, onSelect }) => (
    <div
        className={`category-card ${isSelected ? 'selected' : ''}`}
        onClick={() => onSelect(category.id)}
        style={{ '--category-color': category.color }}
    >
        <div className="category-icon-wrapper">
            <div className="category-icon"><category.Icon size={24} /></div>
        </div>

        <div className="category-content">
            <h3 className="category-title">{category.title}</h3>
            <span className="category-subtitle">{category.subtitle}</span>
            <p className="category-description">{category.description}</p>

            <ul className="category-features">
                {category.features.map((feature, index) => (
                    <li key={index}>
                        <span className="feature-dot"></span>
                        {feature}
                    </li>
                ))}
            </ul>
        </div>

        {isSelected && (
            <div className="selected-badge">
                <Check size={16} />
            </div>
        )}
    </div>
));

CategoryCard.displayName = 'CategoryCard';

const ProductCategoryModal = ({ isOpen, onClose, onSelectCategory }) => {
    const { t } = useTranslation();
  const embFlow = useEmbFlow();
    const [selectedCategory, setSelectedCategory] = useState(null);

    const PRODUCT_CATEGORIES = [
        {
            id: 'embroidery',
            title: t('orders.tabs.embroidery'),
            subtitle: 'Thêu',
            description: t('createOrder.embroideryDesc', 'T-Shirts, Hoodies, Sweatshirts with embroidered designs'),
            Icon: Spool,
            features: [
                (embFlow ? t('createOrder.embSupported', 'EMB files supported') : t('createOrder.pesEmbSupported', 'PES/EMB files supported')),
                t('createOrder.multiplePositions', 'Multiple positions'),
                t('createOrder.extraStitchFees', 'Extra stitch fees'),
                t('createOrder.standardMetallic', 'Standard & Metallic threads')
            ],
            color: '#6366f1',
        },
        {
            id: 'tumbler',
            title: t('orders.tabs.tumbler', 'Tumbler Print'),
            subtitle: 'In cốc giữ nhiệt',
            description: t('createOrder.tumblerDesc', 'Tumblers and mugs with printed designs'),
            Icon: CupSoda,
            features: [
                t('createOrder.imageFilesOnly', 'Image files only (PNG/JPG)'),
                t('createOrder.singleWrap', 'Single wrap design'),
                t('createOrder.noStitchFees', 'No stitch fees'),
                t('createOrder.fastProcessing', 'Fast processing')
            ],
            color: '#10b981',
        },
    ];

    const handleSelect = useCallback((categoryId) => {
        setSelectedCategory(categoryId);
    }, []);

    const handleContinue = useCallback(() => {
        if (selectedCategory) {
            onSelectCategory(selectedCategory);
            setSelectedCategory(null);
        }
    }, [selectedCategory, onSelectCategory]);

    const handleOverlayClick = useCallback((e) => {
        if (e.target === e.currentTarget) {
            onClose();
            setSelectedCategory(null);
        }
    }, [onClose]);

    const handleClose = useCallback(() => {
        onClose();
        setSelectedCategory(null);
    }, [onClose]);

    if (!isOpen) return null;

    return createPortal(
        <div className="product-category-modal-overlay" onClick={handleOverlayClick}>
            <div className="product-category-modal-content" onClick={(e) => e.stopPropagation()}>
                <div className="product-category-modal-header">
                    <div className="header-text">
                        <h2>{t('createOrder.createNewOrder', 'Create New Order')}</h2>
                        <p>{t('createOrder.selectCategory', 'Select product category to continue')}</p>
                    </div>
                    <button className="modal-close-btn" onClick={handleClose} aria-label="Đóng"><X size={18} /></button>
                </div>

                <div className="product-category-modal-body">
                    <div className="categories-grid">
                        {PRODUCT_CATEGORIES.map((category) => (
                            <CategoryCard
                                key={category.id}
                                category={category}
                                isSelected={selectedCategory === category.id}
                                onSelect={handleSelect}
                            />
                        ))}
                    </div>
                </div>

                <div className="product-category-modal-footer">
                    <button className="btn-cancel" onClick={handleClose}>
                        {t('common.cancel')}
                    </button>
                    <button
                        className={`btn-continue ${!selectedCategory ? 'disabled' : ''}`}
                        onClick={handleContinue}
                        disabled={!selectedCategory}
                    >
                        {t('common.continue', 'Continue')}
                        <span className="btn-arrow"><ArrowRight size={16} /></span>
                    </button>
                </div>
            </div>
        </div>,
        document.body
    );
};

export default memo(ProductCategoryModal);
