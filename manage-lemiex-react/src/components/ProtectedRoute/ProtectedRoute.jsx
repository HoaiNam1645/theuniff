import { Navigate, useLocation } from 'react-router-dom';
import authService from '../../services/authService';
import { canAccessRoute, isValidRoute } from '../../utils/permissions';

const ProtectedRoute = ({ children }) => {
  const location = useLocation();
  const user = authService.getUser();

  // Check if user is authenticated
  if (!user) {
    // Redirect to login if not authenticated
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // Allow access to error pages, profile, and track for all authenticated users
  const publicAuthRoutes = ['/profile', '/forbidden', '/404', '/track'];
  const isPublicAuthRoute = publicAuthRoutes.some(route => location.pathname.startsWith(route));
  
  if (isPublicAuthRoute) {
    return children;
  }

  // Check if route exists in the system
  if (!isValidRoute(location.pathname)) {
    // Route doesn't exist → 404 Not Found
    // Let the catch-all route (*) handle this
    return children;
  }

  // Route exists, check if user has permission
  if (!canAccessRoute(user, location.pathname)) {
    // Route exists but user doesn't have permission → 403 Forbidden
    return <Navigate to="/forbidden" replace />;
  }

  // User is authenticated and has permission
  return children;
};

export default ProtectedRoute;
