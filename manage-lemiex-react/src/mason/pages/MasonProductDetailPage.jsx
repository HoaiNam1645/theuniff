import { useMemo, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import MasonSeo from '../components/MasonSeo';
import { findMasonProduct } from '../data/catalog';
import { formatCurrency as money } from '../../utils/currency';
import { useMasonCart } from '../context/MasonCartContext';

const cleanText = (text = '') =>
  text
    .replace(/[♥💕💝🌈]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\s*,\s*/g, ', ')
    .replace(/\s*\.\s*/g, '. ')
    .trim();

const buildFeatureList = (text = '') => {
  const start = text.toLowerCase().indexOf('it features');
  if (start === -1) return [];
  const raw = text.slice(start).split(':').slice(1).join(':');
  const stopIdx = raw.toLowerCase().indexOf('descriptionmaterial');
  const cut = stopIdx > -1 ? raw.slice(0, stopIdx) : raw;
  return cut
    .split(/(\d+\s*-\s*\d+|•|-)/)
    .join('|')
    .split('|')
    .map((item) => cleanText(item))
    .filter((item) => item.length > 8 && item.length < 140)
    .slice(0, 6);
};

const MasonProductDetailPage = () => {
  const { slug } = useParams();
  const product = findMasonProduct(slug || '');
  const [qty, setQty] = useState(1);
  const [expanded, setExpanded] = useState(false);
  const { addToCart } = useMasonCart();

  const jsonLd = useMemo(() => {
    if (!product) return null;
    return {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: product.name,
      image: product.images,
      description: product.shortDescription,
      sku: product.sku,
      brand: { '@type': 'Brand', name: product.brand },
      offers: {
        '@type': 'Offer',
        priceCurrency: product.currency,
        price: product.price,
        availability: product.inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock'
      }
    };
  }, [product]);

  if (!product) return <Navigate to="/mason/catalog" replace />;
  const cleanedDescription = cleanText(product.description);
  const featureList = buildFeatureList(cleanedDescription);
  const previewText = expanded ? cleanedDescription : `${cleanedDescription.slice(0, 520)}...`;

  return (
    <>
      <MasonSeo title={`${product.name} | Mason Store`} description={product.shortDescription} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      <div className="breadcrumb"><Link to="/mason/catalog">Catalog</Link> / <span>{product.name}</span></div>
      <section className="detail-layout">
        <div className="gallery">
          <img src={product.images[0]} alt={product.name} />
        </div>
        <div className="details">
          <p className="cat">{product.category}</p>
          <h1>{product.name}</h1>
          <p className="price-row">
            <span className="price">{money(product.price)}</span>
            <span className="compare">{money(product.compareAtPrice)}</span>
          </p>
          <p className="meta">SKU: {product.sku}</p>
          <p className="meta">Brand: {product.brand}</p>
          {featureList.length > 0 && (
            <div className="detail-features">
              <h3>Key Features</h3>
              <ul>
                {featureList.map((feature) => <li key={feature}>{feature}</li>)}
              </ul>
            </div>
          )}
          <p className="desc">{previewText}</p>
          {cleanedDescription.length > 520 && (
            <button className="link-btn" onClick={() => setExpanded((v) => !v)}>
              {expanded ? 'Show less' : 'Read more'}
            </button>
          )}
          <div className="qty-row">
            <label htmlFor="qty">Qty</label>
            <input
              id="qty"
              type="number"
              min="1"
              max="99"
              value={qty}
              onChange={(e) => setQty(Number(e.target.value) || 1)}
            />
          </div>
          <button className="btn-primary" onClick={() => addToCart(product, qty)}>Add to cart</button>
        </div>
      </section>
    </>
  );
};

export default MasonProductDetailPage;
