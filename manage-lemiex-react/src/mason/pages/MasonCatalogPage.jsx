import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import MasonSeo from '../components/MasonSeo';
import { masonCatalog, masonCategories } from '../data/catalog';
import { formatCurrency as money } from '../../utils/currency';


const MasonCatalogPage = () => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');

  const filtered = useMemo(() => {
    return masonCatalog.filter((item) => {
      const matchCategory = category === 'All' || item.category === category;
      const q = query.trim().toLowerCase();
      const matchQuery =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.sku.toLowerCase().includes(q);
      return matchCategory && matchQuery;
    });
  }, [query, category]);

  return (
    <>
      <MasonSeo
        title="Catalog | Mason Store"
        description="Browse the Mason Store catalog with personalized gifts and handcrafted keepsakes."
      />

      <section className="catalog-toolbar">
        <h1>Catalog</h1>
        <div className="filters">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search products..."
            aria-label="Search products"
          />
          <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Filter by category">
            {masonCategories.map((item) => (
              <option key={item} value={item}>{item}</option>
            ))}
          </select>
        </div>
        <p>{filtered.length} products</p>
      </section>

      <section className="product-grid">
        {filtered.map((item) => (
          <article key={item.slug} className="product-card">
            <Link to={`/mason/product/${item.slug}`}>
              <img src={item.images[0]} alt={item.name} loading="lazy" />
            </Link>
            <div className="content">
              <p className="cat">{item.category}</p>
              <h3><Link to={`/mason/product/${item.slug}`}>{item.name}</Link></h3>
              <p className="price-row">
                <span className="price">{money(item.price)}</span>
                <span className="compare">{money(item.compareAtPrice)}</span>
              </p>
            </div>
          </article>
        ))}
      </section>
    </>
  );
};

export default MasonCatalogPage;
