import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Check } from 'lucide-react';
import productService from '../../services/productService';
import './ProductVariantCascade.css';

/**
 * Cascade select: Product → Color → Size → Variant ID
 * @param {string} method - Kenh trang tri de loc san pham: embroidery | print
 */
/**
 * Chon bien the theo bac: san pham -> mau -> size.
 *
 * `method` quyet dinh danh sach san pham hien ra. Loc bang nhan san pham
 * (product_decoration_methods) chu khong phai bang loai san pham, nen san pham
 * mang CA HAI nhan se xuat hien o ca hai kenh — va them bao nhieu san pham
 * moi cung khong phai sua gi o day.
 */
const ProductVariantCascade = ({ value, onChange, onVariantSelect, method = 'embroidery' }) => {
  const { t } = useTranslation();
  const [products, setProducts] = useState([]);
  const [colors, setColors] = useState([]);
  const [sizes, setSizes] = useState([]);
  const [loading, setLoading] = useState({
    products: false,
    colors: false,
    sizes: false,
  });

  const [selected, setSelected] = useState({
    productId: '',
    color: '',
    size: '',
  });

  // Nap lai danh sach san pham moi khi doi kenh trang tri
  useEffect(() => {
    loadProducts();
  }, [method]);

  // Load colors when product selected
  useEffect(() => {
    if (selected.productId) {
      loadColors(selected.productId);
    } else {
      setColors([]);
      setSizes([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected.productId, method]);

  // Load sizes when color selected
  useEffect(() => {
    if (selected.productId && selected.color) {
      loadSizes(selected.productId, selected.color);
    } else {
      setSizes([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected.productId, selected.color, method]);

  // Get variant when all selected
  useEffect(() => {
    if (selected.productId && selected.color && selected.size) {
      getVariant(selected.productId, selected.color, selected.size);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected.productId, selected.color, selected.size, method]);

  const loadProducts = async () => {
    try {
      setLoading((prev) => ({ ...prev, products: true }));

      const response = await productService.getProducts({ category: method });

      if (response.data && Array.isArray(response.data)) {
        setProducts(response.data);
      }
    } catch (error) {
      console.error('Failed to load products:', error);
    } finally {
      setLoading((prev) => ({ ...prev, products: false }));
    }
  };

  const loadColors = async (productId) => {
    try {
      setLoading((prev) => ({ ...prev, colors: true }));

      const response = await productService.getColors({ product_id: productId, category: method });

      if (response.data && Array.isArray(response.data)) {
        setColors(response.data);
      }
    } catch (error) {
      console.error('Failed to load colors:', error);
    } finally {
      setLoading((prev) => ({ ...prev, colors: false }));
    }
  };

  const loadSizes = async (productId, color) => {
    try {
      setLoading((prev) => ({ ...prev, sizes: true }));

      const response = await productService.getSizes({ product_id: productId, color: color, category: method })

      if (response.data && Array.isArray(response.data)) {
        setSizes(response.data);
      }
    } catch (error) {
      console.error('Failed to load sizes:', error);
    } finally {
      setLoading((prev) => ({ ...prev, sizes: false }));
    }
  };

  const getVariant = async (productId, color, size) => {
    try {
      console.log('Getting variant for:', { productId, color, size, method });

      const response = await productService.getVariants({
          product_id: productId,
          color: color,
          size: size,
          per_page: 1,
        })

      console.log('Variants response:', response);

      // Handle response format: response.data might be the Laravel response directly
      let variantsList = [];
      if (response.data?.data?.data) {
        // Paginated response
        variantsList = response.data.data.data;
      } else if (response.data?.data) {
        // Direct data array
        variantsList = response.data.data;
      } else if (Array.isArray(response.data)) {
        // Direct array
        variantsList = response.data;
      }

      console.log('Variants list:', variantsList);

      if (variantsList.length > 0) {
        const variant = variantsList[0];
        console.log('Selected variant:', variant);

        // Call parent callbacks immediately
        if (onChange) {
          console.log('Calling onChange with:', variant.variant_id);
          onChange(variant.variant_id);
        }

        if (onVariantSelect) {
          // Get full variant details
          const detailResponse = await productService.getVariantById(variant.variant_id);
          console.log('Variant details:', detailResponse);

          if (detailResponse.data) {
            onVariantSelect(detailResponse.data);
          }
        }
      } else {
        console.log('No variants found');
      }
    } catch (error) {
      console.error('Failed to get variant:', error);
    }
  };

  const handleProductChange = (e) => {
    const productId = e.target.value;
    setSelected({
      productId,
      color: '',
      size: '',
    });
  };

  const handleColorChange = (e) => {
    const color = e.target.value;
    setSelected((prev) => ({
      ...prev,
      color,
      size: '',
    }));
  };

  const handleSizeChange = (e) => {
    const size = e.target.value;
    setSelected((prev) => ({
      ...prev,
      size,
    }));
  };

  return (
    <div className="variant-cascade">
      <div className="cascade-row">
        {/* Product Select */}
        <div className="cascade-field">
          <label>{t('variantCascade.product', 'Product')}</label>
          <select
            value={selected.productId}
            onChange={handleProductChange}
            disabled={loading.products}
            required
          >
            <option value="">{t('variantCascade.selectProduct', 'Select product...')}</option>
            {products.map((product) => (
              <option key={product.id} value={product.id}>
                {product.name}
              </option>
            ))}
          </select>
          {loading.products && <span className="loading-indicator">{t('common.loading', 'Loading...')}</span>}
        </div>

        {/* Color Select */}
        <div className="cascade-field">
          <label>{t('variantCascade.color', 'Color')}</label>
          <select
            value={selected.color}
            onChange={handleColorChange}
            disabled={!selected.productId || loading.colors}
            required
          >
            <option value="">{t('variantCascade.selectColor', 'Select color...')}</option>
            {colors.map((color) => (
              <option key={color} value={color}>
                {color}
              </option>
            ))}
          </select>
          {loading.colors && <span className="loading-indicator">{t('common.loading', 'Loading...')}</span>}
        </div>

        {/* Size Select */}
        <div className="cascade-field">
          <label>{t('variantCascade.size', 'Size')}</label>
          <select
            value={selected.size}
            onChange={handleSizeChange}
            disabled={!selected.color || loading.sizes}
            required
          >
            <option value="">{t('variantCascade.selectSize', 'Select size...')}</option>
            {sizes.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
          {loading.sizes && <span className="loading-indicator">{t('common.loading', 'Loading...')}</span>}
        </div>
      </div>

      {/* Selected Info */}
      {value && (
        <div className="selected-variant-info">
          <span className="info-icon"><Check size={16} /></span>
          <span>{t('variantCascade.variantId', 'Variant ID')}: <strong>{value}</strong></span>
        </div>
      )}
    </div>
  );
};

export default ProductVariantCascade;
