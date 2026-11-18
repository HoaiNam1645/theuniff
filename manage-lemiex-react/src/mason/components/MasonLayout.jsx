import { Link, NavLink, Outlet } from 'react-router-dom';
import { useMasonCart } from '../context/MasonCartContext';
import '../mason.css';

const MasonLayout = () => {
  const { totals } = useMasonCart();

  return (
    <div className="mason-shell">
      <header className="mason-header">
        <div className="mason-topbar">Free shipping over 99 ₫ | Secure checkout | Updated May 2026</div>
        <div className="mason-header-main">
          <div className="mason-header-left">
            <Link to="/mason" className="mason-brand">Mason Store</Link>
            <p className="mason-brand-sub">Meaningful Jewelry & Custom Gifts</p>
          </div>
          <div className="mason-header-right">
            <NavLink to="/mason/cart" className="mason-cart-link">Cart ({totals.count})</NavLink>
          </div>
        </div>
        <nav className="mason-nav" aria-label="Main navigation">
          <NavLink to="/mason" end>Home</NavLink>
          <NavLink to="/mason/catalog">Catalog</NavLink>
          <NavLink to="/mason/cart">Shopping Cart</NavLink>
        </nav>
      </header>

      <main className="mason-main">
        <Outlet />
      </main>

      <footer className="mason-footer">
        <section className="mason-footer-top">
          <div>
            <h3>DragonBug LLC</h3>
            <p>Registered Address: 30 N Gould St Ste N Sheridan, WY 82801, Wyoming, United States.</p>
            <p>Registered Agent: Nguyen Dang Ngoc Thanh (Thanh Dang Ngoc Nguyen)</p>
            <p>Filing Date: 04/14/2026 | EIN: 98-1932106</p>
            <p>
              Contact: <a href="mailto:contact@dragonbugllc.com">contact@dragonbugllc.com</a> |
              <a href="tel:+13072485984"> +1 (307) 248-5984</a>
            </p>
          </div>
          <div>
            <h4>Policies</h4>
            <div className="mason-policy-links">
              <a href="/mason-policies/privacy">Privacy Policy</a>
              <a href="/mason-policies/terms">Terms of Service</a>
              <a href="/mason-policies/refund">Refund Policy</a>
              <a href="/mason-policies/shipping">Shipping Policy</a>
              <a href="/mason-policies/contact">Contact & Support</a>
            </div>
            <p>For support or compliance requests, please email contact@dragonbugllc.com.</p>
          </div>
        </section>
        <section className="mason-footer-bottom">
          <div className="mason-footer-brand">DragonBug LLC</div>
          <div className="mason-footer-inline-links">
            <a href="/mason-policies/privacy">Privacy Policy</a>
            <a href="/mason-policies/terms">Terms of Service</a>
            <a href="/mason-policies/refund">Refund Policy</a>
            <a href="/mason-policies/shipping">Shipping Policy</a>
            <a href="/mason-policies/contact">Contact & Support</a>
          </div>
          <p>© 2026 DragonBug LLC. All rights reserved.</p>
        </section>
      </footer>
    </div>
  );
};

export default MasonLayout;
