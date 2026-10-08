import { Navigate, useLocation } from 'react-router-dom';
import authService from '../../services/authService';
import { getUserRole } from '../../utils/permissions';

/**
 * ProtectedAdminRoute - Only allows Admin and Support roles
 * Used for system administration pages like user management
 */
const ProtectedAdminRoute = ({ children }) => {
  const location = useLocation();
  const user = authService.getUser();

  // Check if user is authenticated
  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // Get user role
  const userRole = getUserRole(user);

  // Only Admin and Support can access
  const allowedRoles = ['Admin', 'Support'];
  
  if (!allowedRoles.includes(userRole)) {
    // User doesn't have admin permission → 403 Forbidden
    return <Navigate to="/forbidden" replace />;
  }

  // User has admin permission
  return children;
};

export default ProtectedAdminRoute;
