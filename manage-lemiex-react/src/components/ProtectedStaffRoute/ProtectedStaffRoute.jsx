import { Navigate, useLocation } from 'react-router-dom';
import authService from '../../services/authService';
import { getUserRole } from '../../utils/permissions';

/**
 * ProtectedStaffRoute - Only allows Admin, Support, and Staff roles
 * Used for staff-only pages like stock management
 */
const ProtectedStaffRoute = ({ children }) => {
  const location = useLocation();
  const user = authService.getUser();

  // Check if user is authenticated
  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // Get user role
  const userRole = getUserRole(user);

  // Only Admin, Support, and Staff can access
  const allowedRoles = ['Admin', 'Support', 'Staff'];
  
  if (!allowedRoles.includes(userRole)) {
    // User doesn't have staff permission → 403 Forbidden
    return <Navigate to="/forbidden" replace />;
  }

  // User has staff permission
  return children;
};

export default ProtectedStaffRoute;
