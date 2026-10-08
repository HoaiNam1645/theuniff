import { createContext, useContext, useEffect, useMemo, useState } from 'react';

const MasonCartContext = createContext(null);
const STORAGE_KEY = 'mason_cart_v1';

export const MasonCartProvider = ({ children }) => {
  const [items, setItems] = useState(() => {
    try {
      const cached = localStorage.getItem(STORAGE_KEY);
      return cached ? JSON.parse(cached) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  }, [items]);

  const addToCart = (product, quantity = 1) => {
    setItems((current) => {
      const found = current.find((item) => item.slug === product.slug);
      if (found) {
        return current.map((item) =>
          item.slug === product.slug
            ? { ...item, quantity: Math.min(item.quantity + quantity, 99) }
            : item
        );
      }
      return [
        ...current,
        {
          slug: product.slug,
          name: product.name,
          image: product.images?.[0],
          price: product.price,
          quantity: Math.max(1, quantity)
        }
      ];
    });
  };

  const removeFromCart = (slug) => {
    setItems((current) => current.filter((item) => item.slug !== slug));
  };

  const updateQty = (slug, quantity) => {
    const qty = Math.max(1, Math.min(99, quantity));
    setItems((current) => current.map((item) => (item.slug === slug ? { ...item, quantity: qty } : item)));
  };

  const clearCart = () => setItems([]);

  const totals = useMemo(() => {
    const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const shipping = subtotal > 99 || subtotal === 0 ? 0 : 8.99;
    const tax = subtotal * 0.07;
    const total = subtotal + shipping + tax;
    const count = items.reduce((sum, item) => sum + item.quantity, 0);
    return { subtotal, shipping, tax, total, count };
  }, [items]);

  const value = useMemo(
    () => ({ items, totals, addToCart, removeFromCart, updateQty, clearCart }),
    [items, totals]
  );

  return <MasonCartContext.Provider value={value}>{children}</MasonCartContext.Provider>;
};

export const useMasonCart = () => {
  const ctx = useContext(MasonCartContext);
  if (!ctx) throw new Error('useMasonCart must be used within MasonCartProvider');
  return ctx;
};
