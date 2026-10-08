-- ============================================
-- SEED DATA FOR MANAGE-LEMIEX PROJECT
-- Created: 2024-12-04
-- Purpose: Test data for Order NO DESIGN feature
-- ============================================

-- Disable foreign key checks temporarily
SET FOREIGN_KEY_CHECKS = 0;

-- ============================================
-- 1. ROLES
-- ============================================
INSERT INTO `roles` (`id`, `name`, `display_name`, `description`, `removable`, `created_at`, `updated_at`) VALUES
(1, 'Admin', 'Administrator', 'Full system access', 0, NOW(), NOW()),
(2, 'Seller', 'Seller', 'Can create and manage orders', 1, NOW(), NOW()),
(3, 'Staff', 'Staff', 'Support and operations', 1, NOW(), NOW()),
(4, 'Designer', 'Designer', 'Create and manage designs', 1, NOW(), NOW()),
(11, 'HR', 'HR', 'Human resources and payroll', 1, NOW(), NOW());

-- ============================================
-- 2. TIERS (Seller Tiers)
-- ============================================
INSERT INTO `tiers` (`id`, `tier_id`, `name`, `created_at`, `updated_at`) VALUES
(1, 0, 'Silver', NOW(), NOW()),
(2, 1, 'Gold', NOW(), NOW()),
(3, 2, 'Platinum', NOW(), NOW()),
(4, 3, 'Diamond', NOW(), NOW());

-- ============================================
-- 3. COUNTRIES
-- ============================================
INSERT INTO `countries` (`id`, `name`, `iso_code`, `currency_code`, `phone_code`, `flag`, `active`) VALUES
(1, 'United States', 'US', 'USD', '+1', '🇺🇸', 1),
(2, 'Vietnam', 'VN', 'VND', '+84', '🇻🇳', 1),
(3, 'China', 'CN', 'CNY', '+86', '🇨🇳', 1);

-- ============================================
-- 4. USERS
-- ============================================
-- Admin User
INSERT INTO `users` (`id`, `email`, `username`, `role_id`, `status`, `email_verified_at`, `last_login`, `api_key`, `created_at`, `updated_at`) VALUES
(1, 'admin@lemiex.com', 'admin', 1, 'Active', NOW(), NOW(), NULL, NOW(), NOW());

-- Seller Users (Different Tiers)
INSERT INTO `users` (`id`, `email`, `username`, `role_id`, `status`, `email_verified_at`, `last_login`, `api_key`, `created_at`, `updated_at`) VALUES
(2, 'seller.gold@example.com', 'seller_gold', 2, 'Active', NOW(), NOW(), 'sk_live_gold_abc123xyz789', NOW(), NOW()),
(3, 'seller.diamond@example.com', 'seller_diamond', 2, 'Active', NOW(), NOW(), 'sk_live_diamond_def456uvw012', NOW(), NOW()),
(4, 'seller.silver@example.com', 'seller_silver', 2, 'Active', NOW(), NOW(), 'sk_live_silver_ghi789rst345', NOW(), NOW()),
(5, 'seller.platinum@example.com', 'seller_platinum', 2, 'Active', NOW(), NOW(), 'sk_live_platinum_jkl012mno678', NOW(), NOW());

-- Staff User
INSERT INTO `users` (`id`, `email`, `username`, `role_id`, `status`, `email_verified_at`, `last_login`, `api_key`, `created_at`, `updated_at`) VALUES
(6, 'staff@lemiex.com', 'staff', 3, 'Active', NOW(), NOW(), NULL, NOW(), NOW());

-- ============================================
-- 5. USER PROFILES
-- ============================================
-- Admin Profile
INSERT INTO `user_profiles` (`user_id`, `first_name`, `last_name`, `phone`, `country_id`, `wallet_balance`, `private_seller`, `created_at`, `updated_at`) VALUES
(1, 'Admin', 'User', '0123456789', 1, 0.00, 0, NOW(), NOW());

-- Seller Profiles (Different Tiers)
INSERT INTO `user_profiles` (`user_id`, `first_name`, `last_name`, `phone`, `country_id`, `wallet_balance`, `private_seller`, `created_at`, `updated_at`) VALUES
(2, 'John', 'Gold', '0987654321', 1, 1000.00, 1, NOW(), NOW()),  -- Gold Tier
(3, 'Jane', 'Diamond', '0912345678', 1, 5000.00, 3, NOW(), NOW()),  -- Diamond Tier
(4, 'Bob', 'Silver', '0934567890', 1, 100.00, 0, NOW(), NOW()),  -- Silver Tier
(5, 'Alice', 'Platinum', '0956789012', 1, 2500.00, 2, NOW(), NOW());  -- Platinum Tier

-- Staff Profile
INSERT INTO `user_profiles` (`user_id`, `first_name`, `last_name`, `phone`, `country_id`, `wallet_balance`, `private_seller`, `created_at`, `updated_at`) VALUES
(6, 'Support', 'Staff', '0978901234', 1, 0.00, 0, NOW(), NOW());

-- ============================================
-- 6. STORES
-- ============================================
INSERT INTO `stores` (`id`, `user_id`, `name`, `api_key`, `created_at`, `updated_at`) VALUES
(1, 2, 'Gold Shop', 'sk_live_gold_abc123xyz789', NOW(), NOW()),
(2, 3, 'Diamond Store', 'sk_live_diamond_def456uvw012', NOW(), NOW()),
(3, 4, 'Silver Market', 'sk_live_silver_ghi789rst345', NOW(), NOW()),
(4, 5, 'Platinum Boutique', 'sk_live_platinum_jkl012mno678', NOW(), NOW());

-- ============================================
-- 7. PRODUCTS
-- ============================================
INSERT INTO `products` (`id`, `name`, `style`, `status`, `brand`, `warehouse_name`, `created_at`, `updated_at`) VALUES
(1, 'Basic T-Shirt', 'T-Shirt', 1, 'Gildan', 'Main Warehouse', NOW(), NOW()),
(2, 'Premium Hoodie', 'Hoodie', 1, 'Bella+Canvas', 'Main Warehouse', NOW(), NOW()),
(3, 'Cotton Tote Bag', 'Tote Bag', 1, 'Liberty Bags', 'Main Warehouse', NOW(), NOW()),
(4, 'Long Sleeve Shirt', 'Long Sleeve', 1, 'Gildan', 'Main Warehouse', NOW(), NOW());

-- ============================================
-- 8. PRODUCT VARIANTS
-- ============================================
-- T-Shirt Variants
INSERT INTO `product_variants` (`id`, `product_id`, `variant_id`, `sku`, `style`, `color`, `size`, `stock`, `active`, `supplier_price`, `created_at`, `updated_at`) VALUES
(1, 1, 'TSHIRT-BLACK-S', 'SKU-TS-BLK-S', 'T-Shirt', 'Black', 'S', 100, 1, 10.00, NOW(), NOW()),
(2, 1, 'TSHIRT-BLACK-M', 'SKU-TS-BLK-M', 'T-Shirt', 'Black', 'M', 150, 1, 10.00, NOW(), NOW()),
(3, 1, 'TSHIRT-BLACK-L', 'SKU-TS-BLK-L', 'T-Shirt', 'Black', 'L', 120, 1, 10.00, NOW(), NOW()),
(4, 1, 'TSHIRT-BLACK-XL', 'SKU-TS-BLK-XL', 'T-Shirt', 'Black', 'XL', 80, 1, 10.50, NOW(), NOW()),
(5, 1, 'TSHIRT-WHITE-M', 'SKU-TS-WHT-M', 'T-Shirt', 'White', 'M', 200, 1, 9.50, NOW(), NOW()),
(6, 1, 'TSHIRT-WHITE-L', 'SKU-TS-WHT-L', 'T-Shirt', 'White', 'L', 180, 1, 9.50, NOW(), NOW()),
(7, 1, 'TSHIRT-RED-M', 'SKU-TS-RED-M', 'T-Shirt', 'Red', 'M', 90, 1, 10.00, NOW(), NOW()),
(8, 1, 'TSHIRT-BLUE-L', 'SKU-TS-BLU-L', 'T-Shirt', 'Blue', 'L', 110, 1, 10.00, NOW(), NOW());

-- Hoodie Variants
INSERT INTO `product_variants` (`id`, `product_id`, `variant_id`, `sku`, `style`, `color`, `size`, `stock`, `active`, `supplier_price`, `created_at`, `updated_at`) VALUES
(9, 2, 'HOODIE-BLACK-M', 'SKU-HD-BLK-M', 'Hoodie', 'Black', 'M', 50, 1, 25.00, NOW(), NOW()),
(10, 2, 'HOODIE-BLACK-L', 'SKU-HD-BLK-L', 'Hoodie', 'Black', 'L', 45, 1, 25.00, NOW(), NOW()),
(11, 2, 'HOODIE-GRAY-M', 'SKU-HD-GRY-M', 'Hoodie', 'Gray', 'M', 60, 1, 24.50, NOW(), NOW());

-- Tote Bag Variants
INSERT INTO `product_variants` (`id`, `product_id`, `variant_id`, `sku`, `style`, `color`, `size`, `stock`, `active`, `supplier_price`, `created_at`, `updated_at`) VALUES
(12, 3, 'TOTE-NATURAL-OS', 'SKU-TB-NAT-OS', 'Tote Bag', 'Natural', 'One Size', 200, 1, 5.00, NOW(), NOW()),
(13, 3, 'TOTE-BLACK-OS', 'SKU-TB-BLK-OS', 'Tote Bag', 'Black', 'One Size', 150, 1, 5.50, NOW(), NOW());

-- ============================================
-- 9. PRODUCT PRICE VARIANTS (Tier Pricing)
-- ============================================
-- T-Shirt Black M (TSHIRT-BLACK-M) - All Tiers
INSERT INTO `product_price_variants` (`product_variant_id`, `tier_id`, `type`, `price`, `created_at`, `updated_at`) VALUES
-- Silver Tier (tier_id = 0)
('TSHIRT-BLACK-M', 0, 'base_cost', 10.00, NOW(), NOW()),
('TSHIRT-BLACK-M', 0, 'tiktok_shipping', 0.50, NOW(), NOW()),
('TSHIRT-BLACK-M', 0, 'seller_shipping', 5.00, NOW(), NOW()),
('TSHIRT-BLACK-M', 0, 'priority_shipping', 1.50, NOW(), NOW()),
('TSHIRT-BLACK-M', 0, 'additional_standard', 0.50, NOW(), NOW()),

-- Gold Tier (tier_id = 1)
('TSHIRT-BLACK-M', 1, 'base_cost', 8.50, NOW(), NOW()),
('TSHIRT-BLACK-M', 1, 'tiktok_shipping', 0.50, NOW(), NOW()),
('TSHIRT-BLACK-M', 1, 'seller_shipping', 4.50, NOW(), NOW()),
('TSHIRT-BLACK-M', 1, 'priority_shipping', 1.00, NOW(), NOW()),
('TSHIRT-BLACK-M', 1, 'additional_standard', 0.40, NOW(), NOW()),

-- Platinum Tier (tier_id = 2)
('TSHIRT-BLACK-M', 2, 'base_cost', 7.50, NOW(), NOW()),
('TSHIRT-BLACK-M', 2, 'tiktok_shipping', 0.50, NOW(), NOW()),
('TSHIRT-BLACK-M', 2, 'seller_shipping', 4.00, NOW(), NOW()),
('TSHIRT-BLACK-M', 2, 'priority_shipping', 1.00, NOW(), NOW()),
('TSHIRT-BLACK-M', 2, 'additional_standard', 0.35, NOW(), NOW()),

-- Diamond Tier (tier_id = 3)
('TSHIRT-BLACK-M', 3, 'base_cost', 7.00, NOW(), NOW()),
('TSHIRT-BLACK-M', 3, 'tiktok_shipping', 0.75, NOW(), NOW()),
('TSHIRT-BLACK-M', 3, 'seller_shipping', 3.50, NOW(), NOW()),
('TSHIRT-BLACK-M', 3, 'priority_shipping', 0.85, NOW(), NOW()),
('TSHIRT-BLACK-M', 3, 'additional_standard', 0.30, NOW(), NOW());

-- T-Shirt White M (TSHIRT-WHITE-M) - All Tiers
INSERT INTO `product_price_variants` (`product_variant_id`, `tier_id`, `type`, `price`, `created_at`, `updated_at`) VALUES
('TSHIRT-WHITE-M', 0, 'base_cost', 9.50, NOW(), NOW()),
('TSHIRT-WHITE-M', 0, 'tiktok_shipping', 0.50, NOW(), NOW()),
('TSHIRT-WHITE-M', 1, 'base_cost', 8.00, NOW(), NOW()),
('TSHIRT-WHITE-M', 1, 'tiktok_shipping', 0.50, NOW(), NOW()),
('TSHIRT-WHITE-M', 2, 'base_cost', 7.00, NOW(), NOW()),
('TSHIRT-WHITE-M', 2, 'tiktok_shipping', 0.50, NOW(), NOW()),
('TSHIRT-WHITE-M', 3, 'base_cost', 6.50, NOW(), NOW()),
('TSHIRT-WHITE-M', 3, 'tiktok_shipping', 0.75, NOW(), NOW());

-- Hoodie Black M (HOODIE-BLACK-M) - All Tiers
INSERT INTO `product_price_variants` (`product_variant_id`, `tier_id`, `type`, `price`, `created_at`, `updated_at`) VALUES
('HOODIE-BLACK-M', 0, 'base_cost', 25.00, NOW(), NOW()),
('HOODIE-BLACK-M', 0, 'tiktok_shipping', 0.50, NOW(), NOW()),
('HOODIE-BLACK-M', 1, 'base_cost', 22.00, NOW(), NOW()),
('HOODIE-BLACK-M', 1, 'tiktok_shipping', 0.50, NOW(), NOW()),
('HOODIE-BLACK-M', 2, 'base_cost', 20.00, NOW(), NOW()),
('HOODIE-BLACK-M', 2, 'tiktok_shipping', 0.50, NOW(), NOW()),
('HOODIE-BLACK-M', 3, 'base_cost', 18.00, NOW(), NOW()),
('HOODIE-BLACK-M', 3, 'tiktok_shipping', 0.75, NOW(), NOW());

-- Tote Bag Natural (TOTE-NATURAL-OS) - All Tiers
INSERT INTO `product_price_variants` (`product_variant_id`, `tier_id`, `type`, `price`, `created_at`, `updated_at`) VALUES
('TOTE-NATURAL-OS', 0, 'base_cost', 5.00, NOW(), NOW()),
('TOTE-NATURAL-OS', 0, 'tiktok_shipping', 0.50, NOW(), NOW()),
('TOTE-NATURAL-OS', 1, 'base_cost', 4.50, NOW(), NOW()),
('TOTE-NATURAL-OS', 1, 'tiktok_shipping', 0.50, NOW(), NOW()),
('TOTE-NATURAL-OS', 2, 'base_cost', 4.00, NOW(), NOW()),
('TOTE-NATURAL-OS', 2, 'tiktok_shipping', 0.50, NOW(), NOW()),
('TOTE-NATURAL-OS', 3, 'base_cost', 3.50, NOW(), NOW()),
('TOTE-NATURAL-OS', 3, 'tiktok_shipping', 0.75, NOW(), NOW());

-- ============================================
-- 10. SETTINGS (Optional)
-- ============================================
INSERT INTO `settings` (`key`, `value`, `created_at`, `updated_at`) VALUES
('site_name', 'Manage Theuniff', NOW(), NOW()),
('site_email', 'support@lemiex.com', NOW(), NOW()),
('currency', 'USD', NOW(), NOW()),
('timezone', 'America/New_York', NOW(), NOW());

-- Enable foreign key checks
SET FOREIGN_KEY_CHECKS = 1;

-- ============================================
-- VERIFICATION QUERIES
-- ============================================
-- Run these to verify data:

-- Check Roles
-- SELECT * FROM roles;

-- Check Users and their Tiers
-- SELECT u.id, u.email, u.username, r.name as role, up.private_seller as tier, s.api_key
-- FROM users u
-- JOIN roles r ON u.role_id = r.id
-- LEFT JOIN user_profiles up ON u.id = up.user_id
-- LEFT JOIN stores s ON u.id = s.user_id
-- WHERE u.role_id = 2;

-- Check Products and Variants
-- SELECT p.name, pv.variant_id, pv.color, pv.size, pv.stock, pv.supplier_price
-- FROM products p
-- JOIN product_variants pv ON p.id = pv.product_id
-- ORDER BY p.id, pv.id;

-- Check Pricing for a Variant
-- SELECT pv.variant_id, ppv.tier_id, t.name as tier_name, ppv.type, ppv.price
-- FROM product_variants pv
-- JOIN product_price_variants ppv ON pv.variant_id = ppv.product_variant_id
-- JOIN tiers t ON ppv.tier_id = t.tier_id
-- WHERE pv.variant_id = 'TSHIRT-BLACK-M'
-- ORDER BY ppv.tier_id, ppv.type;

-- ============================================
-- SUMMARY
-- ============================================
-- Roles: 4 (Admin, Seller, Staff, Designer)
-- Tiers: 4 (Silver, Gold, Platinum, Diamond)
-- Users: 6 (1 Admin, 4 Sellers, 1 Staff)
-- Stores: 4 (One per Seller)
-- Products: 4 (T-Shirt, Hoodie, Tote Bag, Long Sleeve)
-- Variants: 13 (Different colors and sizes)
-- Price Variants: 48+ (Tier-based pricing)
-- ============================================
