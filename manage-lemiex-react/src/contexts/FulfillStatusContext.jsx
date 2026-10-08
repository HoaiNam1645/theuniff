import { createContext, useContext, useState, useEffect } from 'react';
import orderService from '../services/orderService';

const FulfillStatusContext = createContext();

export const useFulfillStatuses = () => {
  const context = useContext(FulfillStatusContext);
  if (!context) {
    throw new Error('useFulfillStatuses must be used within FulfillStatusProvider');
  }
  return context;
};

export const FulfillStatusProvider = ({ children }) => {
  const [statuses, setStatuses] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    // Chỉ load statuses nếu user đã đăng nhập
    const token = localStorage.getItem('token');
    if (token) {
      loadStatuses();
    }
  }, []);

  // Get user role from localStorage
  const getUserRole = () => {
    try {
      const userStr = localStorage.getItem('user');
      if (userStr) {
        const user = JSON.parse(userStr);
        return user?.role?.name || user?.role_name || null;
      }
    } catch (e) {
      console.error('Error parsing user from localStorage:', e);
    }
    return null;
  };

  const loadStatuses = async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await orderService.getFulfillStatuses();
      if (response.status) {
        let fetchedStatuses = response.data;

        // Filter out 'new_order' and 'in_stock' from dropdown for ALL roles
        // Users cannot transition any order back to these statuses
        fetchedStatuses = fetchedStatuses.filter(s =>
          s.value !== 'new_order' && s.value !== 'in_stock'
        );

        // Filter out 'pending_stock' for Seller role
        const userRole = getUserRole();
        const isSeller = userRole === 'Seller' || userRole === 'seller';
        const isAdmin = userRole === 'Admin' || userRole === 'admin';
        if (!isAdmin) {
          fetchedStatuses = fetchedStatuses.filter(s => s.value !== 'awaiting_shipped');
        }
        if (isSeller) {
          fetchedStatuses = fetchedStatuses.filter(s => s.value !== 'pending_stock');
        }

        setStatuses(fetchedStatuses);
      }
    } catch (err) {
      console.error('Failed to load statuses:', err);
      setError(err);
      // Không throw error để tránh crash app
    } finally {
      setLoading(false);
    }
  };

  return (
    <FulfillStatusContext.Provider value={{ statuses, loading, error, reload: loadStatuses }}>
      {children}
    </FulfillStatusContext.Provider>
  );
};
