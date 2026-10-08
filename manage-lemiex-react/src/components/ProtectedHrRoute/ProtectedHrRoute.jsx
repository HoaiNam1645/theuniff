import { Navigate, useLocation } from 'react-router-dom';
import authService from '../../services/authService';
import { getUserRole } from '../../utils/permissions';

/**
 * ProtectedHrRoute - Allows Admin, Support, Staff, and HR roles.
 * Used for HR and payroll pages that should remain available to existing staff roles.
 */
const ProtectedHrRoute = ({ children }) => {
  const location = useLocation();
  const user = authService.getUser();

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  const userRole = getUserRole(user);
  const allowedRoles = ['Admin', 'Support', 'Staff', 'HR'];

  if (!allowedRoles.includes(userRole)) {
    return <Navigate to="/forbidden" replace />;
  }

  return children;
};

export default ProtectedHrRoute;
