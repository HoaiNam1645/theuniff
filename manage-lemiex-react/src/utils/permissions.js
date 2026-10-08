// Permission configuration for each role
export const PERMISSIONS = {
  Admin: {
    canAccessAll: true,
    routes: ['*'], // All routes
  },
  Support: {
    canAccessAll: true,
    routes: ['*'], // All routes
  },
  Seller: {
    canAccessAll: false,
    routes: [
      '/dashboard',
      '/orders',
      '/orders/*',
      '/products',
      '/products/*',
      '/stores',
      '/stores/*',
      '/tickets',
      '/tickets/*',
      '/wallets',
      '/wallets/transactions',
    ],
  },
  // SellerPartner (panel leader) has the same access as a Seller.
  SellerPartner: {
    canAccessAll: false,
    routes: [
      '/dashboard',
      '/orders',
      '/orders/*',
      '/products',
      '/products/*',
      '/stores',
      '/stores/*',
      '/tickets',
      '/tickets/*',
      '/wallets',
      '/wallets/transactions',
    ],
  },
  Staff: {
    canAccessAll: false,
    routes: [
      '/dashboard',
      '/orders',
      '/orders/*',
      '/stock',
      '/stock/dashboard',
      '/stock/manage',
      '/stock/productions',
      '/stock/shortage',
      '/stock/shortage-by-variant',
      '/stock/audit-logs',

      '/embroidery-progress',
    ],
  },
  HR: {
    canAccessAll: true,
    routes: ['*'],
  },
  QC: {
    canAccessAll: false,
    routes: [
      '/welcome',
    ],
  },
  Packing: {
    canAccessAll: false,
    routes: [
      '/welcome',
    ],
  },
  Shipout: {
    canAccessAll: false,
    routes: [
      '/welcome',
    ],
  },
};

// All valid routes in the system (for 404 detection)
export const VALID_ROUTES = [
  '/dashboard',
  '/welcome',
  '/orders',
  '/orders/*',
  '/designs',
  '/designs/*',
  '/products',
  '/products/variants',
  '/products/variants/*',
  '/products/create',
  '/stock',
  '/stock/dashboard',
  '/stock/manage',
  '/stock/productions',
  '/stock/shortage',
  '/stock/shortage-by-variant',
  '/stock/audit-logs',
  '/stores',
  '/stores/*',
  '/staff-report',
  '/staff-report/*',
  '/attendances',
  '/attendances/*',
  '/payroll',
  '/payroll/*',
  '/payroll/tiers',
  '/trackings',
  '/trackings/*',
  '/tickets',
  '/tickets/*',
  '/wallets',
  '/wallets/transactions',
  '/wallets/pending-fund',
  '/wallets/refunds',
  '/wallets/surcharge',
  '/wallets/debits',
  '/history',
  '/history/*',
  '/tiers',
  '/tiers/*',
  '/seller-panels',
  '/systems',
  '/systems/users',
  '/systems/users/*',
  '/systems/permissions',
  '/systems/roles',
  '/embroidery-progress',
  '/profile',
  '/track/*',
];

/**
 * Check if a route exists in the system
 * @param {string} path - Route path to check
 * @returns {boolean} - True if route exists
 */
export const isValidRoute = (path) => {
  if (!path) return false;

  // Check if path matches any valid route
  return VALID_ROUTES.some(route => {
    // Exact match
    if (route === path) return true;

    // Wildcard match (e.g., /orders/* matches /orders/123)
    if (route.endsWith('/*')) {
      const baseRoute = route.slice(0, -2);
      return path.startsWith(baseRoute + '/') || path === baseRoute;
    }

    return false;
  });
};

/**
 * Check if user has permission to access a route
 * @param {string} userRole - User's role (Admin, Support, Seller, Staff)
 * @param {string} path - Route path to check
 * @returns {boolean} - True if user has permission
 */
export const hasPermission = (userRole, path) => {
  if (!userRole || !path) return false;

  const rolePermissions = PERMISSIONS[userRole];

  if (!rolePermissions) return false;

  // Admin, Support, and HR have access to all routes
  if (rolePermissions.canAccessAll) return true;

  // Check if path matches any allowed route
  return rolePermissions.routes.some(route => {
    if (route === '*') return true;

    // Exact match
    if (route === path) return true;

    // Wildcard match (e.g., /orders/* matches /orders/123)
    if (route.endsWith('/*')) {
      const baseRoute = route.slice(0, -2);
      return path.startsWith(baseRoute);
    }

    return false;
  });
};

/**
 * Get user role from auth service
 * @param {object} user - User object from authService
 * @returns {string} - User role name
 */
export const getUserRole = (user) => {
  if (!user) return null;
  return user.role?.name || user.role || null;
};

/**
 * Check if user can access route and redirect if not
 * @param {object} user - User object
 * @param {string} path - Route path
 * @returns {boolean} - True if can access
 */
export const canAccessRoute = (user, path) => {
  const role = getUserRole(user);
  return hasPermission(role, path);
};
