import { useState, useEffect, useRef } from 'react';
import productService from '../../services/productService';
import './VariantSelect.css';

const VariantSelect = ({ value, onChange, onVariantSelect }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [variants, setVariants] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedVariant, setSelectedVariant] = useState(null);
  const dropdownRef = useRef(null);

  // Load variants when search changes
  useEffect(() => {
    const delayDebounce = setTimeout(() => {
      if (search.length >= 2 || isOpen) {
        loadVariants();
      }
    }, 300);

    return () => clearTimeout(delayDebounce);
  }, [search, isOpen]);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const loadVariants = async () => {
    try {
      setLoading(true);
      const response = await productService.getVariants({
        search: search,
        active: true,
        in_stock: true,
        per_page: 20,
      });

      if (response.status && response.data) {
        setVariants(response.data.data || []);
      }
    } catch (error) {
      console.error('Failed to load variants:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSelect = async (variant) => {
    setSelectedVariant(variant);
    onChange(variant.variant_id);
    setIsOpen(false);
    setSearch('');

    // Load full variant details and pass to parent
    if (onVariantSelect) {
      try {
        const response = await productService.getVariantById(variant.variant_id);
        if (response.status && response.data) {
          onVariantSelect(response.data);
        }
      } catch (error) {
        console.error('Failed to load variant details:', error);
      }
    }
  };

  const displayValue = selectedVariant
    ? `${selectedVariant.product?.name || ''} - ${selectedVariant.color} - ${selectedVariant.size}`
    : value || '';

  return (
    <div className="variant-select" ref={dropdownRef}>
      <div className="variant-select-input" onClick={() => setIsOpen(!isOpen)}>
        <input
          type="text"
          value={isOpen ? search : displayValue}
          onChange={(e) => setSearch(e.target.value)}
          onFocus={() => setIsOpen(true)}
          placeholder="Tìm theo tên, màu, kích thước hoặc mã biến thể..."
          className="variant-input"
        />
        <span className="variant-select-arrow">{isOpen ? '▲' : '▼'}</span>
      </div>

      {isOpen && (
        <div className="variant-select-dropdown">
          {loading ? (
            <div className="variant-select-loading">
              <span className="spinner-small"></span>
              Đang tải biến thể...
            </div>
          ) : variants.length > 0 ? (
            <div className="variant-select-list">
              {variants.map((variant) => (
                <div
                  key={variant.id}
                  className="variant-select-item"
                  onClick={() => handleSelect(variant)}
                >
                  <div className="variant-item-main">
                    <span className="variant-item-name">
                      {variant.product?.name || 'Unknown Product'}
                    </span>
                    <span className="variant-item-details">
                      {variant.color} • {variant.size}
                    </span>
                  </div>
                  <div className="variant-item-meta">
                    <span className="variant-item-id">{variant.variant_id}</span>
                    <span className={`variant-item-stock ${variant.stock > 0 ? 'in-stock' : 'out-stock'}`}>
                      Stock: {variant.stock}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="variant-select-empty">
              {search.length < 2
                ? 'Type at least 2 characters to search...'
                : 'No variants found. Try different keywords.'}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default VariantSelect;
