import { Link } from 'react-router-dom';
import MasonSeo from '../components/MasonSeo';
import { masonCatalog } from '../data/catalog';
import { formatCurrency as money } from '../../utils/currency';


const MasonHomePage = () => {
  const featured = masonCatalog.slice(0, 20);

  return (
    <>
      <MasonSeo
        title="Mason Store | Personalized Gifts & Jewelry"
        description="Shop handcrafted personalized gifts, necklaces, rings, mugs and keepsakes at Mason Store."
      />
      <section className="mason-hero">
        <p className="eyebrow">Personalized Gifts</p>
        <h1>Meaningful products crafted for real stories</h1>
        <p>Discover trending keepsakes, custom jewelry, and family gifts designed to celebrate moments that matter.</p>
        <div className="actions">
          <Link to="/mason/catalog" className="btn-primary">Shop Catalog</Link>
          <Link to="/mason/cart" className="btn-ghost">View Cart</Link>
        </div>
      </section>

      <section className="mason-grid-section">
        <div className="section-head">
          <h2>Featured Collection</h2>
          <Link to="/mason/catalog">See all products</Link>
        </div>
        <div className="product-grid">
          {featured.map((item) => (
            <article key={item.slug} className="product-card">
              <Link to={`/mason/product/${item.slug}`}>
                <img src={item.images[0]} alt={item.name} loading="lazy" />
              </Link>
              <div className="content">
                <p className="cat">{item.category}</p>
                <h3><Link to={`/mason/product/${item.slug}`}>{item.name}</Link></h3>
                <p className="price">{money(item.price)}</p>
              </div>
            </article>
          ))}
        </div>
      </section>
    </>
  );
};

export default MasonHomePage;
