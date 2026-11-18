import { Link } from 'react-router-dom';
import MasonSeo from '../components/MasonSeo';
import { useMasonCart } from '../context/MasonCartContext';
import { formatCurrency as money } from '../../utils/currency';


const MasonCartPage = () => {
  const { items, totals, removeFromCart, updateQty, clearCart } = useMasonCart();

  return (
    <>
      <MasonSeo
        title="Your Cart | Mason Store"
        description="Review your selected personalized products and proceed to checkout."
      />
      <section className="cart-shell">
        <h1>Your Cart</h1>
        {!items.length && (
          <div className="empty-state">
            <p>Your cart is empty.</p>
            <Link to="/mason/catalog" className="btn-primary">Browse products</Link>
          </div>
        )}

        {!!items.length && (
          <div className="cart-layout">
            <div className="cart-items">
              {items.map((item) => (
                <article key={item.slug} className="cart-item">
                  <img src={item.image} alt={item.name} />
                  <div>
                    <h3>{item.name}</h3>
                    <p>{money(item.price)}</p>
                    <label>
                      Qty
                      <input
                        type="number"
                        min="1"
                        max="99"
                        value={item.quantity}
                        onChange={(e) => updateQty(item.slug, Number(e.target.value) || 1)}
                      />
                    </label>
                    <button className="link-btn" onClick={() => removeFromCart(item.slug)}>Remove</button>
                  </div>
                </article>
              ))}
            </div>
            <aside className="summary">
              <h2>Order Summary</h2>
              <p><span>Subtotal</span><span>{money(totals.subtotal)}</span></p>
              <p><span>Shipping</span><span>{money(totals.shipping)}</span></p>
              <p><span>Tax</span><span>{money(totals.tax)}</span></p>
              <p className="total"><span>Total</span><span>{money(totals.total)}</span></p>
              <button className="btn-primary">Proceed to Checkout</button>
              <button className="btn-ghost" onClick={clearCart}>Clear cart</button>
            </aside>
          </div>
        )}
      </section>
    </>
  );
};

export default MasonCartPage;
