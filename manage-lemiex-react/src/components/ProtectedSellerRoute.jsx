import { Navigate } from 'react-router-dom';
import authService from '../services/authService';

const ProtectedSellerRoute = ({ children }) => {
  const user = authService.getUser();

  if (!user) {
    // Not logged in, redirect to login
    return <Navigate to="/login" replace />;
  }

  // Check if user is Seller / SellerPartner or Admin
  const roleName = user.role?.name || user.role;
  const isSeller = roleName === 'Seller' || roleName === 'SellerPartner' || roleName === 'Admin';

  if (!isSeller) {
    // Not a seller, redirect to dashboard with message
    return <Navigate to="/dashboard" replace />;
  }

  return children;
};

export default ProtectedSellerRoute;
