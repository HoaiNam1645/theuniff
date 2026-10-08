-- ============================================
-- COMPLETE SEED DATA FOR MANAGE-LEMIEX PROJECT
-- Created: 2024-12-04
-- Purpose: Full database seed with realistic test data
-- ============================================

-- Disable foreign key checks temporarily
SET FOREIGN_KEY_CHECKS = 0;

-- Clear existing data (optional - comment out if you want to keep existing data)
TRUNCATE TABLE `permission_role`;
TRUNCATE TABLE `permissions`;
TRUNCATE TABLE `auth_providers`;
TRUNCATE TABLE `user_profiles`;
TRUNCATE TABLE `stores`;
TRUNCATE TABLE `product_price_variants`;
TRUNCATE TABLE `product_variants`;
TRUNCATE TABLE `products`;
TRUNCATE TABLE `users`;
TRUNCATE TABLE `roles`;
TRUNCATE TABLE `tiers`;
TRUNCATE TABLE `countries`;
TRUNCATE TABLE `settings`;
TRUNCATE TABLE `announcements`;
TRUNCATE TABLE `extra_fee`;
TRUNCATE TABLE `refund_fee`;
TRUNCATE TABLE `images`;
TRUNCATE TABLE `medias`;

-- ============================================
-- 1. COUNTRIES (5 countries)
-- ============================================
INSERT INTO `countries` (`id`, `name`, `iso_code`, `currency_code`, `phone_code`, `flag`, `active`) VALUES
(1, 'United States', 'US', 'USD', '+1', '🇺🇸', 1),
(2, 'Vietnam', 'VN', 'VND', '+84', '🇻🇳', 1),
(3, 'China', 'CN', 'CNY', '+86', '🇨🇳', 1),
(4, 'Canada', 'CA', 'CAD', '+1', '🇨🇦', 1),
(5, 'United Kingdom', 'GB', 'GBP', '+44', '🇬🇧', 1);

-- ============================================
-- 2. ROLES (5 roles)
-- ============================================
INSERT INTO `roles` (`id`, `name`, `display_name`, `description`, `removable`, `created_at`, `updated_at`) VALUES
(1, 'Admin', 'Administrator', 'Full system access and management', 0, NOW(), NOW()),
(2, 'Seller', 'Seller', 'Can create and manage orders, view reports', 1, NOW(), NOW()),
(3, 'Staff', 'Staff', 'Support and operations management', 1, NOW(), NOW()),
(4, 'Designer', 'Designer', 'Create and manage product designs', 1, NOW(), NOW()),
(11, 'HR', 'HR', 'Human resources and payroll', 1, NOW(), NOW());

-- ============================================
-- 3. PERMISSIONS (12 permissions)
-- ============================================
INSERT INTO `permissions` (`id`, `name`, `display_name`, `description`, `removable`, `created_at`, `updated_at`) VALUES
(1, 'users.manage', 'Manage Users', 'Create, edit, delete users', 0, NOW(), NOW()),
(2, 'orders.manage', 'Manage Orders', 'Create, edit, delete orders', 1, NOW(), NOW()),
(3, 'orders.view', 'View Orders', 'View order details', 1, NOW(), NOW()),
(4, 'products.manage', 'Manage Products', 'Create, edit, delete products', 1, NOW(), NOW()),
(5, 'products.view', 'View Products', 'View product catalog', 1, NOW(), NOW()),
(6, 'designs.manage', 'Manage Designs', 'Create, edit designs', 1, NOW(), NOW()),
(7, 'reports.view', 'View Reports', 'Access reports and analytics', 1, NOW(), NOW()),
(8, 'settings.manage', 'Manage Settings', 'Configure system settings', 0, NOW(), NOW()),
(9, 'support.manage', 'Manage Support', 'Handle support tickets', 1, NOW(), NOW()),
(10, 'transactions.view', 'View Transactions', 'View financial transactions', 1, NOW(), NOW()),
(11, 'stock.manage', 'Manage Stock', 'Adjust inventory levels', 1, NOW(), NOW()),
(12, 'tracking.view', 'View Tracking', 'View shipment tracking', 1, NOW(), NOW());

-- ============================================
-- 4. PERMISSION_ROLE (Role permissions mapping)
-- ============================================
INSERT INTO `permission_role` (`permission_id`, `role_id`) VALUES
-- Admin: All permissions
(1, 1), (2, 1), (3, 1), (4, 1), (5, 1), (6, 1), (7, 1), (8, 1), (9, 1), (10, 1), (11, 1), (12, 1),
-- Seller: Order and product viewing, reports
(2, 2), (3, 2), (5, 2), (7, 2), (10, 2), (12, 2),
-- Staff: Support, orders, products, tracking
(2, 3), (3, 3), (4, 3), (5, 3), (9, 3), (11, 3), (12, 3),
-- Designer: Designs, products view
(5, 4), (6, 4);

-- ============================================
-- 5. TIERS (4 seller tiers)
-- ============================================
INSERT INTO `tiers` (`id`, `tier_id`, `name`, `created_at`, `updated_at`) VALUES
(1, 0, 'Silver', NOW(), NOW()),
(2, 1, 'Gold', NOW(), NOW()),
(3, 2, 'Platinum', NOW(), NOW()),
(4, 3, 'Diamond', NOW(), NOW());

-- ============================================
-- 6. USERS (8 users)
-- ============================================
-- Admin User
INSERT INTO `users` (`id`, `email`, `username`, `role_id`, `status`, `email_verified_at`, `last_login`, `api_key`, `created_at`, `updated_at`) VALUES
(1, 'admin@lemiex.com', 'admin', 1, 'Active', NOW(), NOW(), NULL, NOW(), NOW());

-- Seller Users (Different Tiers)
INSERT INTO `users` (`id`, `email`, `username`, `role_id`, `status`, `email_verified_at`, `last_login`, `api_key`, `created_at`, `updated_at`) VALUES
(2, 'seller.gold@example.com', 'seller_gold', 2, 'Active', NOW(), NOW(), 'sk_live_gold_abc123xyz789', NOW(), NOW()),
(3, 'seller.diamond@example.com', 'seller_diamond', 2, 'Active', NOW(), NOW(), 'sk_live_diamond_def456uvw012', NOW(), NOW()),
(4, 'seller.silver@example.com', 'seller_silver', 2, 'Active', NOW(), NOW(), 'sk_live_silver_ghi789rst345', NOW(), NOW()),
(5, 'seller.platinum@example.com', 'seller_platinum', 2, 'Active', NOW(), NOW(), 'sk_live_platinum_jkl012mno678', NOW(), NOW()),
(6, 'seller.test@example.com', 'seller_test', 2, 'Active', NOW(), NOW(), 'sk_test_silver_test123456', NOW(), NOW());

-- Staff User
INSERT INTO `users` (`id`, `email`, `username`, `role_id`, `status`, `email_verified_at`, `last_login`, `api_key`, `created_at`, `updated_at`) VALUES
(7, 'staff@lemiex.com', 'staff_support', 3, 'Active', NOW(), NOW(), NULL, NOW(), NOW());

-- Designer User
INSERT INTO `users` (`id`, `email`, `username`, `role_id`, `status`, `email_verified_at`, `last_login`, `api_key`, `created_at`, `updated_at`) VALUES
(8, 'designer@lemiex.com', 'designer_john', 4, 'Active', NOW(), NOW(), NULL, NOW(), NOW());

-- ============================================
-- 7. USER PROFILES (8 profiles)
-- ============================================
-- Admin Profile
INSERT INTO `user_profiles` (`user_id`, `first_name`, `last_name`, `phone`, `country_id`, `wallet_balance`, `private_seller`, `webhook_url`, `max_debit`, `debit_status`, `production`, `created_at`, `updated_at`) VALUES
(1, 'Admin', 'System', '+1234567890', 1, 0.00, 0, NULL, 0.00, 0, 1, NOW(), NOW());

-- Seller Profiles
INSERT INTO `user_profiles` (`user_id`, `first_name`, `last_name`, `phone`, `country_id`, `wallet_balance`, `private_seller`, `webhook_url`, `max_debit`, `debit_status`, `production`, `created_at`, `updated_at`) VALUES
(2, 'John', 'Gold', '+1987654321', 1, 1500.00, 1, 'https://webhook.site/gold-seller', 500.00, 1, 1, NOW(), NOW()),
(3, 'Jane', 'Diamond', '+1912345678', 1, 8500.00, 3, 'https://webhook.site/diamond-seller', 2000.00, 1, 1, NOW(), NOW()),
(4, 'Bob', 'Silver', '+1934567890', 1, 250.00, 0, NULL, 100.00, 0, 1, NOW(), NOW()),
(5, 'Alice', 'Platinum', '+1956789012', 1, 3200.00, 2, 'https://webhook.site/platinum-seller', 1000.00, 1, 1, NOW(), NOW()),
(6, 'Test', 'Seller', '+1978901234', 1, 50.00, 0, NULL, 0.00, 0, 0, NOW(), NOW());

-- Staff Profile
INSERT INTO `user_profiles` (`user_id`, `first_name`, `last_name`, `phone`, `country_id`, `wallet_balance`, `private_seller`, `webhook_url`, `max_debit`, `debit_status`, `production`, `created_at`, `updated_at`) VALUES
(7, 'Support', 'Staff', '+1945678901', 1, 0.00, 0, NULL, 0.00, 0, 1, NOW(), NOW());

-- Designer Profile
INSERT INTO `user_profiles` (`user_id`, `first_name`, `last_name`, `phone`, `country_id`, `wallet_balance`, `private_seller`, `webhook_url`, `max_debit`, `debit_status`, `production`, `created_at`, `updated_at`) VALUES
(8, 'John', 'Designer', '+1923456789', 1, 0.00, 0, NULL, 0.00, 0, 1, NOW(), NOW());

-- ============================================
-- 8. AUTH PROVIDERS (8 records - local auth)
-- ============================================
-- Password for all users: "password"
INSERT INTO `auth_providers` (`user_id`, `provider`, `provider_id`, `password`, `created_at`) VALUES
(1, 'local', '1', '$2y$12$.QCa8EqMSaxre8mvpUwjLumdpjr9cs2KNGn9RGEu5nR1qOKi4vuSK', NOW()),
(2, 'local', '2', '$2y$12$.QCa8EqMSaxre8mvpUwjLumdpjr9cs2KNGn9RGEu5nR1qOKi4vuSK', NOW()),
(3, 'local', '3', '$2y$12$.QCa8EqMSaxre8mvpUwjLumdpjr9cs2KNGn9RGEu5nR1qOKi4vuSK', NOW()),
(4, 'local', '4', '$2y$12$.QCa8EqMSaxre8mvpUwjLumdpjr9cs2KNGn9RGEu5nR1qOKi4vuSK', NOW()),
(5, 'local', '5', '$2y$12$.QCa8EqMSaxre8mvpUwjLumdpjr9cs2KNGn9RGEu5nR1qOKi4vuSK', NOW()),
(6, 'local', '6', '$2y$12$.QCa8EqMSaxre8mvpUwjLumdpjr9cs2KNGn9RGEu5nR1qOKi4vuSK', NOW()),
(7, 'local', '7', '$2y$12$.QCa8EqMSaxre8mvpUwjLumdpjr9cs2KNGn9RGEu5nR1qOKi4vuSK', NOW()),
(8, 'local', '8', '$2y$12$.QCa8EqMSaxre8mvpUwjLumdpjr9cs2KNGn9RGEu5nR1qOKi4vuSK', NOW());

-- ============================================
-- 9. STORES (5 stores)
-- ============================================
INSERT INTO `stores` (`id`, `user_id`, `name`, `api_key`, `created_at`, `updated_at`) VALUES
(1, 2, 'Gold Premium Shop', 'sk_live_gold_abc123xyz789', NOW(), NOW()),
(2, 3, 'Diamond Elite Store', 'sk_live_diamond_def456uvw012', NOW(), NOW()),
(3, 4, 'Silver Starter Market', 'sk_live_silver_ghi789rst345', NOW(), NOW()),
(4, 5, 'Platinum Pro Boutique', 'sk_live_platinum_jkl012mno678', NOW(), NOW()),
(5, 6, 'Test Store', 'sk_test_silver_test123456', NOW(), NOW());


-- ============================================
-- 10. PRODUCTS (6 products)
-- ============================================
INSERT INTO `products` (`id`, `name`, `style`, `status`, `mockup`, `brand`, `warehouse_name`, `created_at`, `updated_at`) VALUES
(1, 'Basic T-Shirt', 'T-Shirt', 1, 'https://cdn.lemiex.com/mockups/tshirt-basic.jpg', 'Gildan', 'Main Warehouse', NOW(), NOW()),
(2, 'Premium Hoodie', 'Hoodie', 1, 'https://cdn.lemiex.com/mockups/hoodie-premium.jpg', 'Bella+Canvas', 'Main Warehouse', NOW(), NOW()),
(3, 'Cotton Tote Bag', 'Tote Bag', 1, 'https://cdn.lemiex.com/mockups/tote-cotton.jpg', 'Liberty Bags', 'Main Warehouse', NOW(), NOW()),
(4, 'Long Sleeve Shirt', 'Long Sleeve', 1, 'https://cdn.lemiex.com/mockups/longsleeve.jpg', 'Gildan', 'Main Warehouse', NOW(), NOW()),
(5, 'Crewneck Sweatshirt', 'Sweatshirt', 1, 'https://cdn.lemiex.com/mockups/sweatshirt.jpg', 'Gildan', 'Main Warehouse', NOW(), NOW()),
(6, 'Tank Top', 'Tank Top', 1, 'https://cdn.lemiex.com/mockups/tanktop.jpg', 'Bella+Canvas', 'Secondary Warehouse', NOW(), NOW());

-- ============================================
-- 11. PRODUCT VARIANTS (20 variants)
-- ============================================
-- T-Shirt Variants (8 variants)
INSERT INTO `product_variants` (`id`, `product_id`, `variant_id`, `sku`, `style`, `color`, `size`, `stock`, `active`, `weight`, `length`, `width`, `height`, `supplier_price`, `created_at`, `updated_at`) VALUES
(1, 1, 'TSHIRT-BLACK-S', 'SKU-TS-BLK-S', 'T-Shirt', 'Black', 'S', 150, 1, 200, 28, 20, 1, 10.00, NOW(), NOW()),
(2, 1, 'TSHIRT-BLACK-M', 'SKU-TS-BLK-M', 'T-Shirt', 'Black', 'M', 200, 1, 220, 29, 21, 1, 10.00, NOW(), NOW()),
(3, 1, 'TSHIRT-BLACK-L', 'SKU-TS-BLK-L', 'T-Shirt', 'Black', 'L', 180, 1, 240, 30, 22, 1, 10.00, NOW(), NOW()),
(4, 1, 'TSHIRT-BLACK-XL', 'SKU-TS-BLK-XL', 'T-Shirt', 'Black', 'XL', 120, 1, 260, 31, 23, 1, 10.50, NOW(), NOW()),
(5, 1, 'TSHIRT-WHITE-M', 'SKU-TS-WHT-M', 'T-Shirt', 'White', 'M', 250, 1, 220, 29, 21, 1, 9.50, NOW(), NOW()),
(6, 1, 'TSHIRT-WHITE-L', 'SKU-TS-WHT-L', 'T-Shirt', 'White', 'L', 220, 1, 240, 30, 22, 1, 9.50, NOW(), NOW()),
(7, 1, 'TSHIRT-RED-M', 'SKU-TS-RED-M', 'T-Shirt', 'Red', 'M', 130, 1, 220, 29, 21, 1, 10.00, NOW(), NOW()),
(8, 1, 'TSHIRT-BLUE-L', 'SKU-TS-BLU-L', 'Shirt', 'Blue', 'L', 160, 1, 240, 30, 22, 1, 10.00, NOW(), NOW());

-- Hoodie Variants (4 variants)
INSERT INTO `product_variants` (`id`, `product_id`, `variant_id`, `sku`, `style`, `color`, `size`, `stock`, `active`, `weight`, `length`, `width`, `height`, `supplier_price`, `created_at`, `updated_at`) VALUES
(9, 2, 'HOODIE-BLACK-M', 'SKU-HD-BLK-M', 'Hoodie', 'Black', 'M', 80, 1, 600, 32, 24, 2, 25.00, NOW(), NOW()),
(10, 2, 'HOODIE-BLACK-L', 'SKU-HD-BLK-L', 'Hoodie', 'Black', 'L', 70, 1, 650, 33, 25, 2, 25.00, NOW(), NOW()),
(11, 2, 'HOODIE-GRAY-M', 'SKU-HD-GRY-M', 'Hoodie', 'Gray', 'M', 90, 1, 600, 32, 24, 2, 24.50, NOW(), NOW()),
(12, 2, 'HOODIE-NAVY-L', 'SKU-HD-NVY-L', 'Hoodie', 'Navy', 'L', 60, 1, 650, 33, 25, 2, 25.00, NOW(), NOW());

-- Tote Bag Variants (3 variants)
INSERT INTO `product_variants` (`id`, `product_id`, `variant_id`, `sku`, `style`, `color`, `size`, `stock`, `active`, `weight`, `length`, `width`, `height`, `supplier_price`, `created_at`, `updated_at`) VALUES
(13, 3, 'TOTE-NATURAL-OS', 'SKU-TB-NAT-OS', 'Tote Bag', 'Natural', 'One Size', 300, 1, 150, 38, 42, 1, 5.00, NOW(), NOW()),
(14, 3, 'TOTE-BLACK-OS', 'SKU-TB-BLK-OS', 'Tote Bag', 'Black', 'One Size', 250, 1, 150, 38, 42, 1, 5.50, NOW(), NOW()),
(15, 3, 'TOTE-NAVY-OS', 'SKU-TB-NVY-OS', 'Tote Bag', 'Navy', 'One Size', 200, 1, 150, 38, 42, 1, 5.50, NOW(), NOW());

-- Long Sleeve Variants (3 variants)
INSERT INTO `product_variants` (`id`, `product_id`, `variant_id`, `sku`, `style`, `color`, `size`, `stock`, `active`, `weight`, `length`, `width`, `height`, `supplier_price`, `created_at`, `updated_at`) VALUES
(16, 4, 'LS-BLACK-M', 'SKU-LS-BLK-M', 'Long Sleeve', 'Black', 'M', 100, 1, 280, 30, 22, 1, 15.00, NOW(), NOW()),
(17, 4, 'LS-WHITE-L', 'SKU-LS-WHT-L', 'Long Sleeve', 'White', 'L', 90, 1, 300, 31, 23, 1, 15.00, NOW(), NOW()),
(18, 4, 'LS-GRAY-M', 'SKU-LS-GRY-M', 'Long Sleeve', 'Gray', 'M', 85, 1, 280, 30, 22, 1, 14.50, NOW(), NOW());

-- Sweatshirt Variants (2 variants)
INSERT INTO `product_variants` (`id`, `product_id`, `variant_id`, `sku`, `style`, `color`, `size`, `stock`, `active`, `weight`, `length`, `width`, `height`, `supplier_price`, `created_at`, `updated_at`) VALUES
(19, 5, 'SWEAT-BLACK-L', 'SKU-SW-BLK-L', 'Sweatshirt', 'Black', 'L', 75, 1, 500, 32, 24, 2, 20.00, NOW(), NOW()),
(20, 5, 'SWEAT-GRAY-M', 'SKU-SW-GRY-M', 'Sweatshirt', 'Gray', 'M', 80, 1, 480, 31, 23, 2, 19.50, NOW(), NOW());

-- ============================================
-- 12. PRODUCT PRICE VARIANTS (Tier Pricing - 80 records)
-- ============================================
-- T-Shirt Black M (TSHIRT-BLACK-M) - All Tiers & Types
INSERT INTO `product_price_variants` (`product_variant_id`, `tier_id`, `type`, `price`, `created_at`, `updated_at`) VALUES
-- Silver Tier (tier_id = 0)
('TSHIRT-BLACK-M', 0, 'base_cost', 10.00, NOW(), NOW()),
('TSHIRT-BLACK-M', 0, 'front', 3.00, NOW(), NOW()),
('TSHIRT-BLACK-M', 0, 'back', 3.00, NOW(), NOW()),
('TSHIRT-BLACK-M', 0, 'tiktok_shipping', 0.50, NOW(), NOW()),
('TSHIRT-BLACK-M', 0, 'seller_shipping', 5.00, NOW(), NOW()),
('TSHIRT-BLACK-M', 0, 'priority_shipping', 1.50, NOW(), NOW()),
('TSHIRT-BLACK-M', 0, 'additional_standard', 0.50, NOW(), NOW()),
('TSHIRT-BLACK-M', 0, 'additional_priority', 0.75, NOW(), NOW()),

-- Gold Tier (tier_id = 1)
('TSHIRT-BLACK-M', 1, 'base_cost', 8.50, NOW(), NOW()),
('TSHIRT-BLACK-M', 1, 'front', 2.50, NOW(), NOW()),
('TSHIRT-BLACK-M', 1, 'back', 2.50, NOW(), NOW()),
('TSHIRT-BLACK-M', 1, 'tiktok_shipping', 0.50, NOW(), NOW()),
('TSHIRT-BLACK-M', 1, 'seller_shipping', 4.50, NOW(), NOW()),
('TSHIRT-BLACK-M', 1, 'priority_shipping', 1.00, NOW(), NOW()),
('TSHIRT-BLACK-M', 1, 'additional_standard', 0.40, NOW(), NOW()),
('TSHIRT-BLACK-M', 1, 'additional_priority', 0.60, NOW(), NOW()),

-- Platinum Tier (tier_id = 2)
('TSHIRT-BLACK-M', 2, 'base_cost', 7.50, NOW(), NOW()),
('TSHIRT-BLACK-M', 2, 'front', 2.00, NOW(), NOW()),
('TSHIRT-BLACK-M', 2, 'back', 2.00, NOW(), NOW()),
('TSHIRT-BLACK-M', 2, 'tiktok_shipping', 0.50, NOW(), NOW()),
('TSHIRT-BLACK-M', 2, 'seller_shipping', 4.00, NOW(), NOW()),
('TSHIRT-BLACK-M', 2, 'priority_shipping', 1.00, NOW(), NOW()),
('TSHIRT-BLACK-M', 2, 'additional_standard', 0.35, NOW(), NOW()),
('TSHIRT-BLACK-M', 2, 'additional_priority', 0.50, NOW(), NOW()),

-- Diamond Tier (tier_id = 3)
('TSHIRT-BLACK-M', 3, 'base_cost', 7.00, NOW(), NOW()),
('TSHIRT-BLACK-M', 3, 'front', 1.80, NOW(), NOW()),
('TSHIRT-BLACK-M', 3, 'back', 1.80, NOW(), NOW()),
('TSHIRT-BLACK-M', 3, 'tiktok_shipping', 0.75, NOW(), NOW()),
('TSHIRT-BLACK-M', 3, 'seller_shipping', 3.50, NOW(), NOW()),
('TSHIRT-BLACK-M', 3, 'priority_shipping', 0.85, NOW(), NOW()),
('TSHIRT-BLACK-M', 3, 'additional_standard', 0.30, NOW(), NOW()),
('TSHIRT-BLACK-M', 3, 'additional_priority', 0.45, NOW(), NOW());

-- T-Shirt White M (TSHIRT-WHITE-M) - All Tiers
INSERT INTO `product_price_variants` (`product_variant_id`, `tier_id`, `type`, `price`, `created_at`, `updated_at`) VALUES
('TSHIRT-WHITE-M', 0, 'base_cost', 9.50, NOW(), NOW()),
('TSHIRT-WHITE-M', 0, 'front', 3.00, NOW(), NOW()),
('TSHIRT-WHITE-M', 0, 'tiktok_shipping', 0.50, NOW(), NOW()),
('TSHIRT-WHITE-M', 1, 'base_cost', 8.00, NOW(), NOW()),
('TSHIRT-WHITE-M', 1, 'front', 2.50, NOW(), NOW()),
('TSHIRT-WHITE-M', 1, 'tiktok_shipping', 0.50, NOW(), NOW()),
('TSHIRT-WHITE-M', 2, 'base_cost', 7.00, NOW(), NOW()),
('TSHIRT-WHITE-M', 2, 'front', 2.00, NOW(), NOW()),
('TSHIRT-WHITE-M', 2, 'tiktok_shipping', 0.50, NOW(), NOW()),
('TSHIRT-WHITE-M', 3, 'base_cost', 6.50, NOW(), NOW()),
('TSHIRT-WHITE-M', 3, 'front', 1.80, NOW(), NOW()),
('TSHIRT-WHITE-M', 3, 'tiktok_shipping', 0.75, NOW(), NOW());

-- Hoodie Black M (HOODIE-BLACK-M) - All Tiers
INSERT INTO `product_price_variants` (`product_variant_id`, `tier_id`, `type`, `price`, `created_at`, `updated_at`) VALUES
('HOODIE-BLACK-M', 0, 'base_cost', 25.00, NOW(), NOW()),
('HOODIE-BLACK-M', 0, 'front', 4.00, NOW(), NOW()),
('HOODIE-BLACK-M', 0, 'back', 4.00, NOW(), NOW()),
('HOODIE-BLACK-M', 0, 'tiktok_shipping', 0.50, NOW(), NOW()),
('HOODIE-BLACK-M', 1, 'base_cost', 22.00, NOW(), NOW()),
('HOODIE-BLACK-M', 1, 'front', 3.50, NOW(), NOW()),
('HOODIE-BLACK-M', 1, 'back', 3.50, NOW(), NOW()),
('HOODIE-BLACK-M', 1, 'tiktok_shipping', 0.50, NOW(), NOW()),
('HOODIE-BLACK-M', 2, 'base_cost', 20.00, NOW(), NOW()),
('HOODIE-BLACK-M', 2, 'front', 3.00, NOW(), NOW()),
('HOODIE-BLACK-M', 2, 'back', 3.00, NOW(), NOW()),
('HOODIE-BLACK-M', 2, 'tiktok_shipping', 0.50, NOW(), NOW()),
('HOODIE-BLACK-M', 3, 'base_cost', 18.00, NOW(), NOW()),
('HOODIE-BLACK-M', 3, 'front', 2.50, NOW(), NOW()),
('HOODIE-BLACK-M', 3, 'back', 2.50, NOW(), NOW()),
('HOODIE-BLACK-M', 3, 'tiktok_shipping', 0.75, NOW(), NOW());

-- Tote Bag Natural (TOTE-NATURAL-OS) - All Tiers
INSERT INTO `product_price_variants` (`product_variant_id`, `tier_id`, `type`, `price`, `created_at`, `updated_at`) VALUES
('TOTE-NATURAL-OS', 0, 'base_cost', 5.00, NOW(), NOW()),
('TOTE-NATURAL-OS', 0, 'front', 2.00, NOW(), NOW()),
('TOTE-NATURAL-OS', 0, 'tiktok_shipping', 0.50, NOW(), NOW()),
('TOTE-NATURAL-OS', 1, 'base_cost', 4.50, NOW(), NOW()),
('TOTE-NATURAL-OS', 1, 'front', 1.80, NOW(), NOW()),
('TOTE-NATURAL-OS', 1, 'tiktok_shipping', 0.50, NOW(), NOW()),
('TOTE-NATURAL-OS', 2, 'base_cost', 4.00, NOW(), NOW()),
('TOTE-NATURAL-OS', 2, 'front', 1.50, NOW(), NOW()),
('TOTE-NATURAL-OS', 2, 'tiktok_shipping', 0.50, NOW(), NOW()),
('TOTE-NATURAL-OS', 3, 'base_cost', 3.50, NOW(), NOW()),
('TOTE-NATURAL-OS', 3, 'front', 1.30, NOW(), NOW()),
('TOTE-NATURAL-OS', 3, 'tiktok_shipping', 0.75, NOW(), NOW());

-- Long Sleeve Black M (LS-BLACK-M) - All Tiers
INSERT INTO `product_price_variants` (`product_variant_id`, `tier_id`, `type`, `price`, `created_at`, `updated_at`) VALUES
('LS-BLACK-M', 0, 'base_cost', 15.00, NOW(), NOW()),
('LS-BLACK-M', 0, 'front', 3.50, NOW(), NOW()),
('LS-BLACK-M', 0, 'sleeve_left', 2.00, NOW(), NOW()),
('LS-BLACK-M', 0, 'sleeve_right', 2.00, NOW(), NOW()),
('LS-BLACK-M', 1, 'base_cost', 13.00, NOW(), NOW()),
('LS-BLACK-M', 1, 'front', 3.00, NOW(), NOW()),
('LS-BLACK-M', 1, 'sleeve_left', 1.80, NOW(), NOW()),
('LS-BLACK-M', 1, 'sleeve_right', 1.80, NOW(), NOW()),
('LS-BLACK-M', 2, 'base_cost', 12.00, NOW(), NOW()),
('LS-BLACK-M', 2, 'front', 2.50, NOW(), NOW()),
('LS-BLACK-M', 2, 'sleeve_left', 1.50, NOW(), NOW()),
('LS-BLACK-M', 2, 'sleeve_right', 1.50, NOW(), NOW()),
('LS-BLACK-M', 3, 'base_cost', 11.00, NOW(), NOW()),
('LS-BLACK-M', 3, 'front', 2.20, NOW(), NOW()),
('LS-BLACK-M', 3, 'sleeve_left', 1.30, NOW(), NOW()),
('LS-BLACK-M', 3, 'sleeve_right', 1.30, NOW(), NOW());


-- ============================================
-- 13. EXTRA FEE (Embroidery stitch fees by tier - 12 records)
-- ============================================
INSERT INTO `extra_fee` (`id`, `tier_id`, `min_stitch`, `max_stitch`, `amount`, `created_at`, `updated_at`) VALUES
-- Silver Tier
(1, 0, 0, 5000, 0.00, NOW(), NOW()),
(2, 0, 5001, 10000, 2.00, NOW(), NOW()),
(3, 0, 10001, 999999, 4.00, NOW(), NOW()),
-- Gold Tier
(4, 1, 0, 5000, 0.00, NOW(), NOW()),
(5, 1, 5001, 10000, 1.50, NOW(), NOW()),
(6, 1, 10001, 999999, 3.00, NOW(), NOW()),
-- Platinum Tier
(7, 2, 0, 5000, 0.00, NOW(), NOW()),
(8, 2, 5001, 10000, 1.00, NOW(), NOW()),
(9, 2, 10001, 999999, 2.50, NOW(), NOW()),
-- Diamond Tier
(10, 3, 0, 5000, 0.00, NOW(), NOW()),
(11, 3, 5001, 10000, 0.80, NOW(), NOW()),
(12, 3, 10001, 999999, 2.00, NOW(), NOW());

-- ============================================
-- 14. REFUND FEE (Refund fees by tier and stitch - 16 records)
-- ============================================
INSERT INTO `refund_fee` (`id`, `tier_id`, `stitch`, `amount`, `created_at`, `updated_at`) VALUES
-- Silver Tier
(1, 0, 0, 5.00, NOW(), NOW()),
(2, 0, 1, 7.00, NOW(), NOW()),
(3, 0, 2, 9.00, NOW(), NOW()),
(4, 0, 3, 11.00, NOW(), NOW()),
-- Gold Tier
(5, 1, 0, 4.50, NOW(), NOW()),
(6, 1, 1, 6.00, NOW(), NOW()),
(7, 1, 2, 8.00, NOW(), NOW()),
(8, 1, 3, 10.00, NOW(), NOW()),
-- Platinum Tier
(9, 2, 0, 4.00, NOW(), NOW()),
(10, 2, 1, 5.50, NOW(), NOW()),
(11, 2, 2, 7.00, NOW(), NOW()),
(12, 2, 3, 9.00, NOW(), NOW()),
-- Diamond Tier
(13, 3, 0, 3.50, NOW(), NOW()),
(14, 3, 1, 5.00, NOW(), NOW()),
(15, 3, 2, 6.50, NOW(), NOW()),
(16, 3, 3, 8.00, NOW(), NOW());

-- ============================================
-- 15. SETTINGS (10 system settings)
-- ============================================
INSERT INTO `settings` (`key`, `value`, `created_at`, `updated_at`) VALUES
('site_name', 'Manage Theuniff', NOW(), NOW()),
('site_email', 'support@lemiex.com', NOW(), NOW()),
('currency', 'USD', NOW(), NOW()),
('timezone', 'America/New_York', NOW(), NOW()),
('order_prefix', 'LMX', NOW(), NOW()),
('default_shipping_service', 'USPS', NOW(), NOW()),
('min_wallet_balance', '10.00', NOW(), NOW()),
('max_order_items', '50', NOW(), NOW()),
('enable_webhook', 'true', NOW(), NOW()),
('maintenance_mode', 'false', NOW(), NOW());

-- ============================================
-- 16. ANNOUNCEMENTS (3 announcements)
-- ============================================
INSERT INTO `announcements` (`title`, `body`, `action_text`, `action_url`, `created_at`, `updated_at`) VALUES
('Welcome to Theuniff Fulfillment', 'Start creating your custom products today! We offer fast turnaround and competitive pricing.', 'Get Started', '/dashboard', NOW(), NOW()),
('New Product: Premium Hoodies', 'Check out our new premium hoodie collection with multiple color options and sizes.', 'View Products', '/products', NOW(), NOW()),
('Holiday Sale - 15% Off', 'Special discount for Diamond tier sellers this month. Upgrade your tier to save more!', 'Upgrade Now', '/settings/tier', NOW(), NOW());

-- ============================================
-- 17. IMAGES (5 sample images)
-- ============================================
INSERT INTO `images` (`url`, `created_at`, `updated_at`) VALUES
('https://cdn.lemiex.com/images/sample-design-1.png', NOW(), NOW()),
('https://cdn.lemiex.com/images/sample-design-2.png', NOW(), NOW()),
('https://cdn.lemiex.com/images/sample-logo.png', NOW(), NOW()),
('https://cdn.lemiex.com/images/sample-mockup-front.jpg', NOW(), NOW()),
('https://cdn.lemiex.com/images/sample-mockup-back.jpg', NOW(), NOW());

-- ============================================
-- 18. MEDIAS (5 sample media files)
-- ============================================
INSERT INTO `medias` (`url`, `created_at`, `updated_at`) VALUES
('https://cdn.lemiex.com/media/tutorial-video.mp4', NOW(), NOW()),
('https://cdn.lemiex.com/media/product-showcase.mp4', NOW(), NOW()),
('https://cdn.lemiex.com/media/design-guide.pdf', NOW(), NOW()),
('https://cdn.lemiex.com/media/size-chart.pdf', NOW(), NOW()),
('https://cdn.lemiex.com/media/brand-assets.zip', NOW(), NOW());

-- ============================================
-- 19. REPORT SETTINGS (5 report configurations)
-- ============================================
INSERT INTO `report_settings` (`key`, `value`, `created_at`, `updated_at`) VALUES
('stock_alert_threshold', '20', NOW(), NOW()),
('daily_report_time', '08:00:00', NOW(), NOW()),
('weekly_report_day', 'Monday', NOW(), NOW()),
('report_recipients', 'admin@lemiex.com,staff@lemiex.com', NOW(), NOW()),
('enable_auto_reports', 'true', NOW(), NOW());

-- Enable foreign key checks
SET FOREIGN_KEY_CHECKS = 1;

-- ============================================
-- VERIFICATION QUERIES
-- ============================================
SELECT 'Seed data completed successfully!' as status;

-- Count records in each table
SELECT 
    'countries' as table_name, COUNT(*) as total_records FROM countries
UNION ALL SELECT 'roles', COUNT(*) FROM roles
UNION ALL SELECT 'permissions', COUNT(*) FROM permissions
UNION ALL SELECT 'permission_role', COUNT(*) FROM permission_role
UNION ALL SELECT 'tiers', COUNT(*) FROM tiers
UNION ALL SELECT 'users', COUNT(*) FROM users
UNION ALL SELECT 'user_profiles', COUNT(*) FROM user_profiles
UNION ALL SELECT 'auth_providers', COUNT(*) FROM auth_providers
UNION ALL SELECT 'stores', COUNT(*) FROM stores
UNION ALL SELECT 'products', COUNT(*) FROM products
UNION ALL SELECT 'product_variants', COUNT(*) FROM product_variants
UNION ALL SELECT 'product_price_variants', COUNT(*) FROM product_price_variants
UNION ALL SELECT 'extra_fee', COUNT(*) FROM extra_fee
UNION ALL SELECT 'refund_fee', COUNT(*) FROM refund_fee
UNION ALL SELECT 'settings', COUNT(*) FROM settings
UNION ALL SELECT 'announcements', COUNT(*) FROM announcements
UNION ALL SELECT 'images', COUNT(*) FROM images
UNION ALL SELECT 'medias', COUNT(*) FROM medias
UNION ALL SELECT 'report_settings', COUNT(*) FROM report_settings;

-- ============================================
-- DETAILED VERIFICATION QUERIES (Optional)
-- ============================================

-- Check Users with their Roles and Tiers
-- SELECT 
--     u.id, 
--     u.email, 
--     u.username, 
--     r.name as role, 
--     CASE up.private_seller
--         WHEN 0 THEN 'Silver'
--         WHEN 1 THEN 'Gold'
--         WHEN 2 THEN 'Platinum'
--         WHEN 3 THEN 'Diamond'
--     END as tier,
--     up.wallet_balance,
--     s.name as store_name,
--     s.api_key
-- FROM users u
-- JOIN roles r ON u.role_id = r.id
-- LEFT JOIN user_profiles up ON u.id = up.user_id
-- LEFT JOIN stores s ON u.id = s.user_id
-- ORDER BY u.id;

-- Check Products with Variants and Stock
-- SELECT 
--     p.name as product_name,
--     pv.variant_id,
--     pv.color,
--     pv.size,
--     pv.stock,
--     pv.supplier_price,
--     COUNT(ppv.id) as price_tiers
-- FROM products p
-- JOIN product_variants pv ON p.id = pv.product_id
-- LEFT JOIN product_price_variants ppv ON pv.variant_id = ppv.product_variant_id
-- GROUP BY p.id, pv.id
-- ORDER BY p.id, pv.id;

-- Check Pricing for T-Shirt Black M across all tiers
-- SELECT 
--     pv.variant_id,
--     t.name as tier_name,
--     ppv.type,
--     ppv.price
-- FROM product_variants pv
-- JOIN product_price_variants ppv ON pv.variant_id = ppv.product_variant_id
-- JOIN tiers t ON ppv.tier_id = t.tier_id
-- WHERE pv.variant_id = 'TSHIRT-BLACK-M'
-- ORDER BY ppv.tier_id, ppv.type;

-- Check Permissions by Role
-- SELECT 
--     r.name as role_name,
--     GROUP_CONCAT(p.display_name SEPARATOR ', ') as permissions
-- FROM roles r
-- LEFT JOIN permission_role pr ON r.id = pr.role_id
-- LEFT JOIN permissions p ON pr.permission_id = p.id
-- GROUP BY r.id
-- ORDER BY r.id;

-- ============================================
-- SUMMARY
-- ============================================
-- ✅ TABLES SEEDED (19 tables):
-- 1. countries (5 records)
-- 2. roles (4 records)
-- 3. permissions (12 records)
-- 4. permission_role (24 records)
-- 5. tiers (4 records)
-- 6. users (8 records)
-- 7. user_profiles (8 records)
-- 8. auth_providers (8 records)
-- 9. stores (5 records)
-- 10. products (6 records)
-- 11. product_variants (20 records)
-- 12. product_price_variants (80+ records)
-- 13. extra_fee (12 records)
-- 14. refund_fee (16 records)
-- 15. settings (10 records)
-- 16. announcements (3 records)
-- 17. images (5 records)
-- 18. medias (5 records)
-- 19. report_settings (5 records)
--
-- 📝 TABLES NOT SEEDED (Will be populated by application):
-- - orders, order_items, order_item_metas, order_metas
-- - productions, stock_audit_logs
-- - transactions, debits, money_exchange
-- - tracking
-- - supports, support_chats
-- - designs, design_items, design_images
-- - report_sellers, report_stocks, report_stock_items
-- - timeline, user_activity
-- - sessions, cache, cache_locks, jobs, job_batches, failed_jobs
--
-- 🔑 TEST CREDENTIALS:
-- All users password: "password"
-- 
-- Admin: admin@lemiex.com
-- Sellers:
--   - seller.gold@example.com (API: sk_live_gold_abc123xyz789)
--   - seller.diamond@example.com (API: sk_live_diamond_def456uvw012)
--   - seller.silver@example.com (API: sk_live_silver_ghi789rst345)
--   - seller.platinum@example.com (API: sk_live_platinum_jkl012mno678)
--   - seller.test@example.com (API: sk_test_silver_test123456)
-- Staff: staff@lemiex.com
-- Designer: designer@lemiex.com
-- ============================================
