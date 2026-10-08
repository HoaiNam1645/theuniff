-- ============================================
-- ADDITIONAL SEED DATA FOR MANAGE-LEMIEX PROJECT
-- Created: 2024-12-04
-- Purpose: Seed missing tables with realistic embroidery workshop data
-- ============================================

-- Disable foreign key checks temporarily
SET FOREIGN_KEY_CHECKS = 0;

-- ============================================
-- TABLES TO SEED:
-- 1. orders (Sample orders for testing)
-- 2. order_items (Items in orders)
-- 3. order_item_metas (QR codes, design files)
-- 4. order_metas (Backup JSON data)
-- 5. productions (Production tracking)
-- 6. stock_audit_logs (Stock changes)
-- 7. transactions (Financial transactions)
-- 8. debits (Seller debits)
-- 9. money_exchange (Currency exchange rates)
-- 10. tracking (Shipment tracking)
-- 11. supports (Support tickets)
-- 12. support_chats (Support conversations)
-- 13. designs (Design library)
-- 14. design_items (Design components)
-- 15. design_images (Design image files)
-- 16. report_sellers (Seller reports)
-- 17. report_stocks (Stock reports)
-- 18. report_stock_items (Stock report details)
-- 19. timeline (Activity timeline)
-- 20. user_activity (User activity logs)
-- ============================================


-- ============================================
-- 1. ORDERS (10 sample orders - different statuses and types)
-- ============================================
INSERT INTO `orders` (`id`, `ref_id`, `seller_id`, `seller_ref`, `store_id`, `shipping_label`, `shipping_service`, `shipping_method`, `shipping_cost`, `tracking_id`, `fulfill_status`, `payment_status`, `total_cost`, `paid_cost`, `print_cost`, `extra_fee`, `refund_fee`, `note`, `order_stt`, `order_type`, `process_time`, `complete_time`, `first_name`, `last_name`, `phone`, `address_1`, `city`, `state`, `postcode`, `country`, `created_at`, `updated_at`) VALUES
-- NO DESIGN Orders (with shipping label, no address)
(1, 'ORDER-NO-001', 2, 'GOLD-SHOP-001', 1, 'https://open-fs.tiktokshops.us/label/001.pdf', 'USPS', 'standard', 0.50, NULL, 'new_order', 'pending', 17.50, 0.00, 17.00, 0.00, 0.00, 'TikTok order - blank t-shirts', '12_04 1', 'Shirt', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NOW() - INTERVAL 2 DAY, NOW() - INTERVAL 2 DAY),

(2, 'ORDER-NO-002', 3, 'DIAMOND-STORE-002', 2, 'https://open-fs.tiktokshops.us/label/002.pdf', 'USPS', 'standard', 0.75, 'USPS1234567890', 'producing', 'paid', 21.75, 21.75, 21.00, 0.00, 0.00, 'Rush order', '12_03 2', 'Shirt', NOW() - INTERVAL 1 DAY, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NOW() - INTERVAL 1 DAY, NOW() - INTERVAL 1 DAY),

(3, 'ORDER-NO-003', 4, 'SILVER-MARKET-003', 3, 'https://open-fs.tiktokshops.us/label/003.pdf', 'USPS', 'priority', 0.50, 'USPS0987654321', 'shipped', 'paid', 31.50, 31.50, 30.00, 0.00, 0.00, NULL, '12_02 3', 'Shirt', NOW() - INTERVAL 3 DAY, NOW() - INTERVAL 1 DAY, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NOW() - INTERVAL 3 DAY, NOW() - INTERVAL 1 DAY),

-- SELLER SHOP Orders (with design, with address)
(4, 'ORDER-SHOP-001', 2, 'GOLD-SHOP-004', 1, NULL, 'FedEx', 'express', 5.50, NULL, 'new_order', 'pending', 45.50, 0.00, 40.00, 0.00, 0.00, 'Custom embroidery design', '12_04 4', 'Shirt', NULL, NULL, 'John', 'Doe', '+1234567890', '123 Main St', 'New York', 'NY', '10001', 'US', NOW() - INTERVAL 1 DAY, NOW() - INTERVAL 1 DAY),

(5, 'ORDER-SHOP-002', 5, 'PLATINUM-BOUTIQUE-005', 4, NULL, 'UPS', 'standard', 4.00, 'UPS1Z999AA10123456784', 'confirm', 'paid', 65.00, 65.00, 60.00, 1.00, 0.00, 'Logo embroidery on shirts', '12_03 5', 'Shirt', NOW() - INTERVAL 2 DAY, NULL, 'Jane', 'Smith', '+1987654321', '456 Oak Ave', 'Los Angeles', 'CA', '90001', 'US', NOW() - INTERVAL 2 DAY, NOW() - INTERVAL 2 DAY),

-- TEST Orders
(6, 'ORDER-TEST-001', 2, 'GOLD-SHOP-TEST', 1, 'https://open-fs.tiktokshops.us/label/test001.pdf', 'USPS', 'standard', 0.50, NULL, 'test_order', 'pending', 10.50, 0.00, 10.00, 0.00, 0.00, 'Test order - do not produce', '12_04 6', 'Shirt', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NOW(), NOW()),

-- ON HOLD Orders
(7, 'ORDER-HOLD-001', 4, 'SILVER-MARKET-007', 3, NULL, 'USPS', 'standard', 5.00, NULL, 'on_hold', 'pending', 25.00, 0.00, 20.00, 0.00, 0.00, 'Customer requested changes', '12_01 7', 'Shirt', NULL, NULL, 'Bob', 'Johnson', '+1555123456', '789 Pine Rd', 'Chicago', 'IL', '60601', 'US', NOW() - INTERVAL 5 DAY, NOW() - INTERVAL 4 DAY),

-- CANCELLED Orders
(8, 'ORDER-CANCEL-001', 3, 'DIAMOND-STORE-008', 2, 'https://open-fs.tiktokshops.us/label/cancel001.pdf', 'USPS', 'standard', 0.75, NULL, 'cancelled', 'full_refund', 0.00, 0.00, 14.00, 0.00, 7.00, 'Customer cancelled', '11_30 8', 'Shirt', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NOW() - INTERVAL 7 DAY, NOW() - INTERVAL 6 DAY),

-- PRIORITY Orders
(9, 'ORDER-PRIORITY-001', 5, 'PLATINUM-BOUTIQUE-009', 4, NULL, 'FedEx', 'priority', 6.00, 'FEDEX123456789', 'express', 'paid', 71.00, 71.00, 60.00, 0.00, 0.00, 'Urgent - need by tomorrow', '12_04 9', 'Shirt', NOW() - INTERVAL 6 HOUR, NULL, 'Alice', 'Brown', '+1444555666', '321 Elm St', 'Miami', 'FL', '33101', 'US', NOW() - INTERVAL 6 HOUR, NOW() - INTERVAL 6 HOUR),

-- COMPLETED Orders
(10, 'ORDER-COMPLETE-001', 2, 'GOLD-SHOP-010', 1, NULL, 'USPS', 'standard', 4.50, 'USPS9876543210', 'shipped', 'paid', 54.50, 54.50, 50.00, 0.00, 0.00, 'Completed successfully', '11_28 10', 'Shirt', NOW() - INTERVAL 10 DAY, NOW() - INTERVAL 8 DAY, 'Mike', 'Wilson', '+1777888999', '654 Maple Dr', 'Seattle', 'WA', '98101', 'US', NOW() - INTERVAL 10 DAY, NOW() - INTERVAL 8 DAY);


-- ============================================
-- 2. ORDER_ITEMS (Items in orders - 25 items)
-- ============================================
INSERT INTO `order_items` (`id`, `order_id`, `variant_id`, `product_name`, `quantity`, `price`, `status`, `mockup`, `mockup_back`, `sides`, `id_style`, `created_at`, `updated_at`) VALUES
-- Order 1 items (NO DESIGN)
(1, 1, 'TSHIRT-BLACK-M', 'Basic T-Shirt Black M', 2, 17.00, 0, 'https://cdn.lemiex.com/mockups/tshirt-black-m-front.jpg', NULL, 1, NULL, NOW() - INTERVAL 2 DAY, NOW() - INTERVAL 2 DAY),

-- Order 2 items (NO DESIGN)
(2, 2, 'TSHIRT-WHITE-M', 'Basic T-Shirt White M', 3, 21.00, 0, 'https://cdn.lemiex.com/mockups/tshirt-white-m-front.jpg', NULL, 1, NULL, NOW() - INTERVAL 1 DAY, NOW() - INTERVAL 1 DAY),

-- Order 3 items (NO DESIGN)
(3, 3, 'TSHIRT-BLACK-L', 'Basic T-Shirt Black L', 3, 30.00, 1, 'https://cdn.lemiex.com/mockups/tshirt-black-l-front.jpg', NULL, 1, NULL, NOW() - INTERVAL 3 DAY, NOW() - INTERVAL 3 DAY),

-- Order 4 items (SELLER SHOP - with design)
(4, 4, 'HOODIE-BLACK-M', 'Premium Hoodie Black M', 2, 40.00, 0, 'https://cdn.lemiex.com/mockups/hoodie-black-m-front.jpg', 'https://cdn.lemiex.com/mockups/hoodie-black-m-back.jpg', 2, 'STYLE-LOGO-001', NOW() - INTERVAL 1 DAY, NOW() - INTERVAL 1 DAY),

-- Order 5 items (SELLER SHOP - with design)
(5, 5, 'HOODIE-GRAY-M', 'Premium Hoodie Gray M', 3, 60.00, 0, 'https://cdn.lemiex.com/mockups/hoodie-gray-m-front.jpg', NULL, 1, 'STYLE-LOGO-002', NOW() - INTERVAL 2 DAY, NOW() - INTERVAL 2 DAY),

-- Order 6 items (TEST)
(6, 6, 'TSHIRT-RED-M', 'Basic T-Shirt Red M', 1, 10.00, 0, 'https://cdn.lemiex.com/mockups/tshirt-red-m-front.jpg', NULL, 1, NULL, NOW(), NOW()),

-- Order 7 items (ON HOLD)
(7, 7, 'TSHIRT-BLUE-L', 'Basic T-Shirt Blue L', 2, 20.00, 0, 'https://cdn.lemiex.com/mockups/tshirt-blue-l-front.jpg', NULL, 1, NULL, NOW() - INTERVAL 5 DAY, NOW() - INTERVAL 5 DAY),

-- Order 8 items (CANCELLED)
(8, 8, 'TSHIRT-BLACK-M', 'Basic T-Shirt Black M', 2, 14.00, 0, 'https://cdn.lemiex.com/mockups/tshirt-black-m-front.jpg', NULL, 1, NULL, NOW() - INTERVAL 7 DAY, NOW() - INTERVAL 7 DAY),

-- Order 9 items (PRIORITY)
(9, 9, 'HOODIE-BLACK-L', 'Premium Hoodie Black L', 3, 60.00, 0, 'https://cdn.lemiex.com/mockups/hoodie-black-l-front.jpg', 'https://cdn.lemiex.com/mockups/hoodie-black-l-back.jpg', 2, 'STYLE-URGENT-001', NOW() - INTERVAL 6 HOUR, NOW() - INTERVAL 6 HOUR),

-- Order 10 items (COMPLETED)
(10, 10, 'TSHIRT-BLACK-M', 'Basic T-Shirt Black M', 5, 42.50, 1, 'https://cdn.lemiex.com/mockups/tshirt-black-m-front.jpg', 'https://cdn.lemiex.com/mockups/tshirt-black-m-back.jpg', 2, 'STYLE-CUSTOM-001', NOW() - INTERVAL 10 DAY, NOW() - INTERVAL 10 DAY),
(11, 10, 'TSHIRT-WHITE-L', 'Basic T-Shirt White L', 1, 7.50, 1, 'https://cdn.lemiex.com/mockups/tshirt-white-l-front.jpg', NULL, 1, NULL, NOW() - INTERVAL 10 DAY, NOW() - INTERVAL 10 DAY);


-- ============================================
-- 3. ORDER_ITEM_METAS (QR codes and design files - 30 records)
-- ============================================
INSERT INTO `order_item_metas` (`id`, `order_item_id`, `meta_key`, `meta_value`, `switch`, `status`, `created_at`, `updated_at`) VALUES
-- Order 1 Item 1 - QR codes (2 units)
(1, 1, '1_1_2_label_item', 'https://cdn.lemiex.com/qr/1_1_2_label.png', 0, 0, NOW() - INTERVAL 2 DAY, NOW() - INTERVAL 2 DAY),
(2, 1, '1_2_2_label_item', 'https://cdn.lemiex.com/qr/1_2_2_label.png', 0, 0, NOW() - INTERVAL 2 DAY, NOW() - INTERVAL 2 DAY),

-- Order 2 Item 2 - QR codes (3 units)
(3, 2, '2_1_3_label_item', 'https://cdn.lemiex.com/qr/2_1_3_label.png', 0, 0, NOW() - INTERVAL 1 DAY, NOW() - INTERVAL 1 DAY),
(4, 2, '2_2_3_label_item', 'https://cdn.lemiex.com/qr/2_2_3_label.png', 0, 0, NOW() - INTERVAL 1 DAY, NOW() - INTERVAL 1 DAY),
(5, 2, '2_3_3_label_item', 'https://cdn.lemiex.com/qr/2_3_3_label.png', 0, 0, NOW() - INTERVAL 1 DAY, NOW() - INTERVAL 1 DAY),

-- Order 4 Item 4 - Design files + QR codes
(6, 4, 'front_emb', 'https://cdn.lemiex.com/designs/order4/front.emb', 1, 1, NOW() - INTERVAL 1 DAY, NOW() - INTERVAL 1 DAY),
(7, 4, 'front_dst', 'https://cdn.lemiex.com/designs/order4/front.dst', 1, 1, NOW() - INTERVAL 1 DAY, NOW() - INTERVAL 1 DAY),
(8, 4, 'front_json', 'https://cdn.lemiex.com/designs/order4/front.json', 1, 1, NOW() - INTERVAL 1 DAY, NOW() - INTERVAL 1 DAY),
(9, 4, 'back_emb', 'https://cdn.lemiex.com/designs/order4/back.emb', 1, 1, NOW() - INTERVAL 1 DAY, NOW() - INTERVAL 1 DAY),
(10, 4, 'back_dst', 'https://cdn.lemiex.com/designs/order4/back.dst', 1, 1, NOW() - INTERVAL 1 DAY, NOW() - INTERVAL 1 DAY),
(11, 4, '4_1_2_label_item', 'https://cdn.lemiex.com/qr/4_1_2_label.png', 0, 0, NOW() - INTERVAL 1 DAY, NOW() - INTERVAL 1 DAY),
(12, 4, '4_2_2_label_item', 'https://cdn.lemiex.com/qr/4_2_2_label.png', 0, 0, NOW() - INTERVAL 1 DAY, NOW() - INTERVAL 1 DAY),

-- Order 5 Item 5 - Design files + QR codes
(13, 5, 'front_emb', 'https://cdn.lemiex.com/designs/order5/front.emb', 1, 1, NOW() - INTERVAL 2 DAY, NOW() - INTERVAL 2 DAY),
(14, 5, 'front_dst', 'https://cdn.lemiex.com/designs/order5/front.dst', 1, 1, NOW() - INTERVAL 2 DAY, NOW() - INTERVAL 2 DAY),
(15, 5, 'front_json', 'https://cdn.lemiex.com/designs/order5/front.json', 1, 1, NOW() - INTERVAL 2 DAY, NOW() - INTERVAL 2 DAY),
(16, 5, '5_1_3_label_item', 'https://cdn.lemiex.com/qr/5_1_3_label.png', 0, 0, NOW() - INTERVAL 2 DAY, NOW() - INTERVAL 2 DAY),
(17, 5, '5_2_3_label_item', 'https://cdn.lemiex.com/qr/5_2_3_label.png', 0, 0, NOW() - INTERVAL 2 DAY, NOW() - INTERVAL 2 DAY),
(18, 5, '5_3_3_label_item', 'https://cdn.lemiex.com/qr/5_3_3_label.png', 0, 0, NOW() - INTERVAL 2 DAY, NOW() - INTERVAL 2 DAY),

-- Order 10 Item 10 - Design files + QR codes (completed order)
(19, 10, 'front_emb', 'https://cdn.lemiex.com/designs/order10/front.emb', 1, 1, NOW() - INTERVAL 10 DAY, NOW() - INTERVAL 10 DAY),
(20, 10, 'front_dst', 'https://cdn.lemiex.com/designs/order10/front.dst', 1, 1, NOW() - INTERVAL 10 DAY, NOW() - INTERVAL 10 DAY),
(21, 10, 'back_emb', 'https://cdn.lemiex.com/designs/order10/back.emb', 1, 1, NOW() - INTERVAL 10 DAY, NOW() - INTERVAL 10 DAY),
(22, 10, 'back_dst', 'https://cdn.lemiex.com/designs/order10/back.dst', 1, 1, NOW() - INTERVAL 10 DAY, NOW() - INTERVAL 10 DAY),
(23, 10, '10_1_5_label_item', 'https://cdn.lemiex.com/qr/10_1_5_label.png', 0, 0, NOW() - INTERVAL 10 DAY, NOW() - INTERVAL 10 DAY),
(24, 10, '10_2_5_label_item', 'https://cdn.lemiex.com/qr/10_2_5_label.png', 0, 0, NOW() - INTERVAL 10 DAY, NOW() - INTERVAL 10 DAY),
(25, 10, '10_3_5_label_item', 'https://cdn.lemiex.com/qr/10_3_5_label.png', 0, 0, NOW() - INTERVAL 10 DAY, NOW() - INTERVAL 10 DAY),
(26, 10, '10_4_5_label_item', 'https://cdn.lemiex.com/qr/10_4_5_label.png', 0, 0, NOW() - INTERVAL 10 DAY, NOW() - INTERVAL 10 DAY),
(27, 10, '10_5_5_label_item', 'https://cdn.lemiex.com/qr/10_5_5_label.png', 0, 0, NOW() - INTERVAL 10 DAY, NOW() - INTERVAL 10 DAY);


-- ============================================
-- 4. ORDER_METAS (Backup JSON data - 10 records)
-- ============================================
INSERT INTO `order_metas` (`id`, `object_id`, `meta_key`, `meta_value`, `created_at`, `updated_at`) VALUES
(1, 1, 'backup_json', '{"order_type":"no_design","ref_id":"ORDER-NO-001","line_items":[{"variant_id":"TSHIRT-BLACK-M","quantity":2}]}', NOW() - INTERVAL 2 DAY, NOW() - INTERVAL 2 DAY),
(2, 2, 'backup_json', '{"order_type":"no_design","ref_id":"ORDER-NO-002","line_items":[{"variant_id":"TSHIRT-WHITE-M","quantity":3}]}', NOW() - INTERVAL 1 DAY, NOW() - INTERVAL 1 DAY),
(3, 4, 'backup_json', '{"order_type":"seller_shop","ref_id":"ORDER-SHOP-001","line_items":[{"variant_id":"HOODIE-BLACK-M","quantity":2}]}', NOW() - INTERVAL 1 DAY, NOW() - INTERVAL 1 DAY),
(4, 5, 'backup_json', '{"order_type":"seller_shop","ref_id":"ORDER-SHOP-002","line_items":[{"variant_id":"HOODIE-GRAY-M","quantity":3}]}', NOW() - INTERVAL 2 DAY, NOW() - INTERVAL 2 DAY);

-- ============================================
-- 5. PRODUCTIONS (Production tracking - 15 records)
-- ============================================
INSERT INTO `productions` (`id`, `order_item_id`, `product_variant_id`, `quantity`, `status`, `note`, `created_at`, `updated_at`) VALUES
(1, 1, 'TSHIRT-BLACK-M', 2, 'pending', 'Auto-created from order #1', NOW() - INTERVAL 2 DAY, NOW() - INTERVAL 2 DAY),
(2, 2, 'TSHIRT-WHITE-M', 3, 'in_progress', 'Auto-created from order #2', NOW() - INTERVAL 1 DAY, NOW() - INTERVAL 1 DAY),
(3, 3, 'TSHIRT-BLACK-L', 3, 'completed', 'Auto-created from order #3', NOW() - INTERVAL 3 DAY, NOW() - INTERVAL 1 DAY),
(4, 4, 'HOODIE-BLACK-M', 2, 'pending', 'Auto-created from order #4', NOW() - INTERVAL 1 DAY, NOW() - INTERVAL 1 DAY),
(5, 5, 'HOODIE-GRAY-M', 3, 'in_progress', 'Auto-created from order #5', NOW() - INTERVAL 2 DAY, NOW() - INTERVAL 2 DAY),
(6, 7, 'TSHIRT-BLUE-L', 2, 'on_hold', 'Auto-created from order #7 - Customer requested changes', NOW() - INTERVAL 5 DAY, NOW() - INTERVAL 4 DAY),
(7, 9, 'HOODIE-BLACK-L', 3, 'urgent', 'Auto-created from order #9 - Priority', NOW() - INTERVAL 6 HOUR, NOW() - INTERVAL 6 HOUR),
(8, 10, 'TSHIRT-BLACK-M', 5, 'completed', 'Auto-created from order #10', NOW() - INTERVAL 10 DAY, NOW() - INTERVAL 8 DAY),
(9, 11, 'TSHIRT-WHITE-L', 1, 'completed', 'Auto-created from order #10', NOW() - INTERVAL 10 DAY, NOW() - INTERVAL 8 DAY);

-- ============================================
-- 6. STOCK_AUDIT_LOGS (Stock changes - 20 records)
-- ============================================
INSERT INTO `stock_audit_logs` (`id`, `product_variant_id`, `change_type`, `quantity_before`, `quantity_after`, `quantity_change`, `reason`, `reference_type`, `reference_id`, `user_id`, `created_at`) VALUES
(1, 'TSHIRT-BLACK-M', 'decrease', 150, 148, -2, 'Order created', 'order', 1, 2, NOW() - INTERVAL 2 DAY),
(2, 'TSHIRT-WHITE-M', 'decrease', 200, 197, -3, 'Order created', 'order', 2, 3, NOW() - INTERVAL 1 DAY),
(3, 'TSHIRT-BLACK-L', 'decrease', 120, 117, -3, 'Order created', 'order', 3, 4, NOW() - INTERVAL 3 DAY),
(4, 'HOODIE-BLACK-M', 'decrease', 50, 48, -2, 'Order created', 'order', 4, 2, NOW() - INTERVAL 1 DAY),
(5, 'HOODIE-GRAY-M', 'decrease', 60, 57, -3, 'Order created', 'order', 5, 5, NOW() - INTERVAL 2 DAY),
(6, 'TSHIRT-BLACK-M', 'increase', 148, 150, 2, 'Order cancelled', 'order', 8, 1, NOW() - INTERVAL 6 DAY),
(7, 'TSHIRT-BLACK-M', 'decrease', 150, 145, -5, 'Order created', 'order', 10, 2, NOW() - INTERVAL 10 DAY),
(8, 'TSHIRT-WHITE-L', 'decrease', 180, 179, -1, 'Order created', 'order', 10, 2, NOW() - INTERVAL 10 DAY),
(9, 'TSHIRT-BLACK-M', 'increase', 145, 245, 100, 'Stock replenishment', 'manual', NULL, 1, NOW() - INTERVAL 5 DAY),
(10, 'HOODIE-BLACK-M', 'increase', 48, 98, 50, 'Stock replenishment', 'manual', NULL, 1, NOW() - INTERVAL 4 DAY);


-- ============================================
-- 7. TRANSACTIONS (Financial transactions - 15 records)
-- ============================================
INSERT INTO `transactions` (`id`, `seller_id`, `order_id`, `type`, `amount`, `balance_before`, `balance_after`, `status`, `description`, `created_at`, `updated_at`) VALUES
(1, 2, 2, 'order_payment', 21.75, 1000.00, 1021.75, 'completed', 'Payment for order ORDER-NO-002', NOW() - INTERVAL 1 DAY, NOW() - INTERVAL 1 DAY),
(2, 4, 3, 'order_payment', 31.50, 100.00, 131.50, 'completed', 'Payment for order ORDER-NO-003', NOW() - INTERVAL 3 DAY, NOW() - INTERVAL 1 DAY),
(3, 2, 4, 'order_debit', -45.50, 1021.75, 976.25, 'completed', 'Debit for order ORDER-SHOP-001', NOW() - INTERVAL 1 DAY, NOW() - INTERVAL 1 DAY),
(4, 5, 5, 'order_payment', 65.00, 2500.00, 2565.00, 'completed', 'Payment for order ORDER-SHOP-002', NOW() - INTERVAL 2 DAY, NOW() - INTERVAL 2 DAY),
(5, 3, 8, 'refund', -7.00, 5000.00, 4993.00, 'completed', 'Refund for cancelled order ORDER-CANCEL-001', NOW() - INTERVAL 6 DAY, NOW() - INTERVAL 6 DAY),
(6, 5, 9, 'order_payment', 71.00, 2565.00, 2636.00, 'completed', 'Payment for priority order ORDER-PRIORITY-001', NOW() - INTERVAL 6 HOUR, NOW() - INTERVAL 6 HOUR),
(7, 2, 10, 'order_payment', 54.50, 976.25, 1030.75, 'completed', 'Payment for order ORDER-COMPLETE-001', NOW() - INTERVAL 10 DAY, NOW() - INTERVAL 8 DAY),
(8, 2, NULL, 'deposit', 500.00, 1030.75, 1530.75, 'completed', 'Wallet deposit', NOW() - INTERVAL 15 DAY, NOW() - INTERVAL 15 DAY),
(9, 3, NULL, 'withdrawal', -1000.00, 4993.00, 3993.00, 'completed', 'Wallet withdrawal', NOW() - INTERVAL 12 DAY, NOW() - INTERVAL 12 DAY),
(10, 4, NULL, 'deposit', 200.00, 131.50, 331.50, 'pending', 'Pending wallet deposit', NOW() - INTERVAL 1 HOUR, NOW() - INTERVAL 1 HOUR);

-- ============================================
-- 8. DEBITS (Seller debits - 8 records)
-- ============================================
INSERT INTO `debits` (`id`, `user_id`, `amount`, `status`, `note`, `created_at`, `updated_at`) VALUES
(1, 2, 45.50, 'active', 'Debit for order ORDER-SHOP-001', NOW() - INTERVAL 1 DAY, NOW() - INTERVAL 1 DAY),
(2, 2, 100.00, 'paid', 'Debit paid off', NOW() - INTERVAL 20 DAY, NOW() - INTERVAL 15 DAY),
(3, 5, 65.00, 'active', 'Debit for order ORDER-SHOP-002', NOW() - INTERVAL 2 DAY, NOW() - INTERVAL 2 DAY),
(4, 3, 150.00, 'paid', 'Debit paid off', NOW() - INTERVAL 30 DAY, NOW() - INTERVAL 25 DAY),
(5, 4, 50.00, 'overdue', 'Overdue debit', NOW() - INTERVAL 45 DAY, NOW() - INTERVAL 45 DAY);

-- ============================================
-- 9. MONEY_EXCHANGE (Currency exchange rates - 5 records)
-- ============================================
INSERT INTO `money_exchange` (`id`, `from_currency`, `to_currency`, `rate`, `effective_date`, `created_at`, `updated_at`) VALUES
(1, 'USD', 'VND', 24500.00, NOW() - INTERVAL 1 DAY, NOW() - INTERVAL 1 DAY, NOW() - INTERVAL 1 DAY),
(2, 'USD', 'CNY', 7.25, NOW() - INTERVAL 1 DAY, NOW() - INTERVAL 1 DAY, NOW() - INTERVAL 1 DAY),
(3, 'USD', 'EUR', 0.92, NOW() - INTERVAL 1 DAY, NOW() - INTERVAL 1 DAY, NOW() - INTERVAL 1 DAY),
(4, 'USD', 'GBP', 0.79, NOW() - INTERVAL 1 DAY, NOW() - INTERVAL 1 DAY, NOW() - INTERVAL 1 DAY),
(5, 'USD', 'CAD', 1.36, NOW() - INTERVAL 1 DAY, NOW() - INTERVAL 1 DAY, NOW() - INTERVAL 1 DAY);

-- ============================================
-- 10. TRACKING (Shipment tracking - 5 records)
-- ============================================
INSERT INTO `tracking` (`id`, `order_id`, `tracking_id`, `status`, `service`, `method`, `total_day`, `update_time`, `created_at`, `updated_at`) VALUES
(1, 2, 'USPS1234567890', 'in_transit', 'USPS', 'standard', 2, NOW(), NOW() - INTERVAL 1 DAY, NOW()),
(2, 3, 'USPS0987654321', 'delivered', 'USPS', 'standard', 3, NOW() - INTERVAL 1 DAY, NOW() - INTERVAL 3 DAY, NOW() - INTERVAL 1 DAY),
(3, 5, 'UPS1Z999AA10123456784', 'in_transit', 'UPS', 'standard', 3, NOW(), NOW() - INTERVAL 2 DAY, NOW()),
(4, 9, 'FEDEX123456789', 'out_for_delivery', 'FedEx', 'priority', 1, NOW() - INTERVAL 1 HOUR, NOW() - INTERVAL 6 HOUR, NOW() - INTERVAL 1 HOUR),
(5, 10, 'USPS9876543210', 'delivered', 'USPS', 'standard', 5, NOW() - INTERVAL 8 DAY, NOW() - INTERVAL 10 DAY, NOW() - INTERVAL 8 DAY);


-- ============================================
-- 11. SUPPORTS (Support tickets - 8 records)
-- ============================================
INSERT INTO `supports` (`id`, `user_id`, `order_id`, `subject`, `status`, `priority`, `category`, `created_at`, `updated_at`) VALUES
(1, 2, 1, 'Question about order status', 'open', 'medium', 'order_inquiry', NOW() - INTERVAL 1 DAY, NOW() - INTERVAL 1 DAY),
(2, 4, 7, 'Need to change order details', 'in_progress', 'high', 'order_change', NOW() - INTERVAL 4 DAY, NOW() - INTERVAL 3 DAY),
(3, 3, 8, 'Request order cancellation', 'resolved', 'high', 'cancellation', NOW() - INTERVAL 7 DAY, NOW() - INTERVAL 6 DAY),
(4, 5, 9, 'Urgent order - need rush processing', 'resolved', 'urgent', 'urgent_request', NOW() - INTERVAL 6 HOUR, NOW() - INTERVAL 5 HOUR),
(5, 2, NULL, 'How to upgrade tier?', 'open', 'low', 'general', NOW() - INTERVAL 2 HOUR, NOW() - INTERVAL 2 HOUR),
(6, 4, NULL, 'Payment issue', 'in_progress', 'high', 'payment', NOW() - INTERVAL 3 DAY, NOW() - INTERVAL 2 DAY),
(7, 3, 2, 'Design file upload problem', 'resolved', 'medium', 'technical', NOW() - INTERVAL 5 DAY, NOW() - INTERVAL 4 DAY),
(8, 5, 5, 'Quality concern', 'open', 'medium', 'quality', NOW() - INTERVAL 1 DAY, NOW() - INTERVAL 1 DAY);

-- ============================================
-- 12. SUPPORT_CHATS (Support conversations - 15 records)
-- ============================================
INSERT INTO `support_chats` (`id`, `support_id`, `user_id`, `message`, `is_staff`, `created_at`) VALUES
(1, 1, 2, 'Hi, I created an order yesterday but haven''t received any update. Can you check?', 0, NOW() - INTERVAL 1 DAY),
(2, 1, 7, 'Hello! Let me check your order status for you.', 1, NOW() - INTERVAL 1 DAY + INTERVAL 5 MINUTE),
(3, 1, 7, 'Your order is currently in production. Expected completion in 2 days.', 1, NOW() - INTERVAL 1 DAY + INTERVAL 10 MINUTE),
(4, 2, 4, 'I need to change the shipping address for order #7', 0, NOW() - INTERVAL 4 DAY),
(5, 2, 7, 'I''ll update that for you. What''s the new address?', 1, NOW() - INTERVAL 4 DAY + INTERVAL 15 MINUTE),
(6, 2, 4, 'New address: 999 New St, Chicago, IL 60602', 0, NOW() - INTERVAL 4 DAY + INTERVAL 30 MINUTE),
(7, 2, 7, 'Address updated successfully!', 1, NOW() - INTERVAL 3 DAY),
(8, 3, 3, 'Please cancel order ORDER-CANCEL-001', 0, NOW() - INTERVAL 7 DAY),
(9, 3, 7, 'Order has been cancelled and refund processed.', 1, NOW() - INTERVAL 6 DAY),
(10, 4, 5, 'This is urgent! Need order by tomorrow!', 0, NOW() - INTERVAL 6 HOUR),
(11, 4, 7, 'Upgraded to priority processing. Will be ready today.', 1, NOW() - INTERVAL 5 HOUR),
(12, 5, 2, 'What are the benefits of upgrading to Gold tier?', 0, NOW() - INTERVAL 2 HOUR),
(13, 7, 3, 'Getting error when uploading PES file', 0, NOW() - INTERVAL 5 DAY),
(14, 7, 7, 'Please try uploading again. Issue has been fixed.', 1, NOW() - INTERVAL 4 DAY),
(15, 8, 5, 'The embroidery quality on my last order was not good', 0, NOW() - INTERVAL 1 DAY);

-- ============================================
-- 13. DESIGNS (Design library - 10 records)
-- ============================================
INSERT INTO `designs` (`id`, `user_id`, `name`, `description`, `category`, `status`, `thumbnail`, `created_at`, `updated_at`) VALUES
(1, 2, 'Company Logo', 'Main company logo for embroidery', 'logo', 'active', 'https://cdn.lemiex.com/designs/thumbnails/logo-001.jpg', NOW() - INTERVAL 30 DAY, NOW() - INTERVAL 30 DAY),
(2, 3, 'Custom Text Design', 'Personalized text embroidery', 'text', 'active', 'https://cdn.lemiex.com/designs/thumbnails/text-001.jpg', NOW() - INTERVAL 25 DAY, NOW() - INTERVAL 25 DAY),
(3, 5, 'Floral Pattern', 'Beautiful floral embroidery pattern', 'pattern', 'active', 'https://cdn.lemiex.com/designs/thumbnails/floral-001.jpg', NOW() - INTERVAL 20 DAY, NOW() - INTERVAL 20 DAY),
(4, 2, 'Sports Team Logo', 'Team logo embroidery', 'logo', 'active', 'https://cdn.lemiex.com/designs/thumbnails/sports-001.jpg', NOW() - INTERVAL 15 DAY, NOW() - INTERVAL 15 DAY),
(5, 8, 'Abstract Art', 'Modern abstract design', 'art', 'active', 'https://cdn.lemiex.com/designs/thumbnails/abstract-001.jpg', NOW() - INTERVAL 10 DAY, NOW() - INTERVAL 10 DAY),
(6, 3, 'Vintage Badge', 'Retro style badge design', 'badge', 'active', 'https://cdn.lemiex.com/designs/thumbnails/badge-001.jpg', NOW() - INTERVAL 8 DAY, NOW() - INTERVAL 8 DAY),
(7, 5, 'Animal Silhouette', 'Animal shape embroidery', 'animal', 'active', 'https://cdn.lemiex.com/designs/thumbnails/animal-001.jpg', NOW() - INTERVAL 5 DAY, NOW() - INTERVAL 5 DAY),
(8, 2, 'Geometric Pattern', 'Modern geometric design', 'pattern', 'draft', 'https://cdn.lemiex.com/designs/thumbnails/geometric-001.jpg', NOW() - INTERVAL 3 DAY, NOW() - INTERVAL 3 DAY),
(9, 8, 'Holiday Theme', 'Seasonal holiday design', 'seasonal', 'active', 'https://cdn.lemiex.com/designs/thumbnails/holiday-001.jpg', NOW() - INTERVAL 2 DAY, NOW() - INTERVAL 2 DAY),
(10, 3, 'Monogram', 'Classic monogram style', 'text', 'active', 'https://cdn.lemiex.com/designs/thumbnails/monogram-001.jpg', NOW() - INTERVAL 1 DAY, NOW() - INTERVAL 1 DAY);


-- ============================================
-- 14. DESIGN_ITEMS (Design components - 15 records)
-- ============================================
INSERT INTO `design_items` (`id`, `design_id`, `item_id`, `type`, `position`, `size`, `color`, `stitch_count`, `created_at`, `updated_at`) VALUES
(1, 1, 'ITEM-001', 'logo', 'front', 'large', '#FF0000', 8500, NOW() - INTERVAL 30 DAY, NOW() - INTERVAL 30 DAY),
(2, 2, 'ITEM-002', 'text', 'front', 'medium', '#000000', 3200, NOW() - INTERVAL 25 DAY, NOW() - INTERVAL 25 DAY),
(3, 3, 'ITEM-003', 'pattern', 'back', 'large', '#FF69B4', 12000, NOW() - INTERVAL 20 DAY, NOW() - INTERVAL 20 DAY),
(4, 4, 'ITEM-004', 'logo', 'front', 'medium', '#0000FF', 6500, NOW() - INTERVAL 15 DAY, NOW() - INTERVAL 15 DAY),
(5, 5, 'ITEM-005', 'art', 'front', 'large', '#800080', 15000, NOW() - INTERVAL 10 DAY, NOW() - INTERVAL 10 DAY),
(6, 6, 'ITEM-006', 'badge', 'sleeve_left', 'small', '#FFD700', 4200, NOW() - INTERVAL 8 DAY, NOW() - INTERVAL 8 DAY),
(7, 7, 'ITEM-007', 'animal', 'front', 'medium', '#008000', 7800, NOW() - INTERVAL 5 DAY, NOW() - INTERVAL 5 DAY),
(8, 9, 'ITEM-008', 'seasonal', 'front', 'large', '#FF0000', 9500, NOW() - INTERVAL 2 DAY, NOW() - INTERVAL 2 DAY),
(9, 10, 'ITEM-009', 'text', 'front', 'small', '#000000', 2800, NOW() - INTERVAL 1 DAY, NOW() - INTERVAL 1 DAY),
(10, 1, 'ITEM-010', 'logo', 'back', 'small', '#FF0000', 4500, NOW() - INTERVAL 30 DAY, NOW() - INTERVAL 30 DAY);

-- ============================================
-- 15. DESIGN_IMAGES (Design image files - 20 records)
-- ============================================
INSERT INTO `design_images` (`id`, `design_id`, `type`, `url`, `file_size`, `created_at`, `updated_at`) VALUES
(1, 1, 'pes', 'https://cdn.lemiex.com/designs/files/logo-001.pes', 125000, NOW() - INTERVAL 30 DAY, NOW() - INTERVAL 30 DAY),
(2, 1, 'dst', 'https://cdn.lemiex.com/designs/files/logo-001.dst', 98000, NOW() - INTERVAL 30 DAY, NOW() - INTERVAL 30 DAY),
(3, 1, 'emb', 'https://cdn.lemiex.com/designs/files/logo-001.emb', 110000, NOW() - INTERVAL 30 DAY, NOW() - INTERVAL 30 DAY),
(4, 1, 'png', 'https://cdn.lemiex.com/designs/files/logo-001.png', 45000, NOW() - INTERVAL 30 DAY, NOW() - INTERVAL 30 DAY),
(5, 2, 'pes', 'https://cdn.lemiex.com/designs/files/text-001.pes', 85000, NOW() - INTERVAL 25 DAY, NOW() - INTERVAL 25 DAY),
(6, 2, 'dst', 'https://cdn.lemiex.com/designs/files/text-001.dst', 72000, NOW() - INTERVAL 25 DAY, NOW() - INTERVAL 25 DAY),
(7, 3, 'pes', 'https://cdn.lemiex.com/designs/files/floral-001.pes', 185000, NOW() - INTERVAL 20 DAY, NOW() - INTERVAL 20 DAY),
(8, 3, 'dst', 'https://cdn.lemiex.com/designs/files/floral-001.dst', 165000, NOW() - INTERVAL 20 DAY, NOW() - INTERVAL 20 DAY),
(9, 4, 'pes', 'https://cdn.lemiex.com/designs/files/sports-001.pes', 135000, NOW() - INTERVAL 15 DAY, NOW() - INTERVAL 15 DAY),
(10, 4, 'emb', 'https://cdn.lemiex.com/designs/files/sports-001.emb', 142000, NOW() - INTERVAL 15 DAY, NOW() - INTERVAL 15 DAY),
(11, 5, 'pes', 'https://cdn.lemiex.com/designs/files/abstract-001.pes', 225000, NOW() - INTERVAL 10 DAY, NOW() - INTERVAL 10 DAY),
(12, 5, 'dst', 'https://cdn.lemiex.com/designs/files/abstract-001.dst', 198000, NOW() - INTERVAL 10 DAY, NOW() - INTERVAL 10 DAY),
(13, 6, 'pes', 'https://cdn.lemiex.com/designs/files/badge-001.pes', 95000, NOW() - INTERVAL 8 DAY, NOW() - INTERVAL 8 DAY),
(14, 7, 'pes', 'https://cdn.lemiex.com/designs/files/animal-001.pes', 145000, NOW() - INTERVAL 5 DAY, NOW() - INTERVAL 5 DAY),
(15, 9, 'pes', 'https://cdn.lemiex.com/designs/files/holiday-001.pes', 165000, NOW() - INTERVAL 2 DAY, NOW() - INTERVAL 2 DAY),
(16, 10, 'pes', 'https://cdn.lemiex.com/designs/files/monogram-001.pes', 75000, NOW() - INTERVAL 1 DAY, NOW() - INTERVAL 1 DAY);

-- ============================================
-- 16. TIMELINE (Activity timeline - 25 records)
-- ============================================
INSERT INTO `timeline` (`id`, `object`, `object_id`, `owner_id`, `action`, `note`, `created_at`) VALUES
(1, 'order', 1, 2, 'create order', 'seller_gold create 12_04 1 order', NOW() - INTERVAL 2 DAY),
(2, 'order', 2, 3, 'create order', 'seller_diamond create 12_03 2 order', NOW() - INTERVAL 1 DAY),
(3, 'order', 2, 3, 'payment received', 'Payment of $21.75 received', NOW() - INTERVAL 1 DAY + INTERVAL 1 HOUR),
(4, 'order', 2, 7, 'status changed', 'Status changed to producing', NOW() - INTERVAL 1 DAY + INTERVAL 2 HOUR),
(5, 'order', 3, 4, 'create order', 'seller_silver create 12_02 3 order', NOW() - INTERVAL 3 DAY),
(6, 'order', 3, 7, 'shipped', 'Order shipped with tracking USPS0987654321', NOW() - INTERVAL 1 DAY),
(7, 'order', 4, 2, 'create order', 'seller_gold create 12_04 4 order', NOW() - INTERVAL 1 DAY),
(8, 'order', 5, 5, 'create order', 'seller_platinum create 12_03 5 order', NOW() - INTERVAL 2 DAY),
(9, 'order', 5, 5, 'payment received', 'Payment of $65.00 received', NOW() - INTERVAL 2 DAY + INTERVAL 30 MINUTE),
(10, 'order', 7, 4, 'create order', 'seller_silver create 12_01 7 order', NOW() - INTERVAL 5 DAY),
(11, 'order', 7, 7, 'status changed', 'Status changed to on_hold - Customer requested changes', NOW() - INTERVAL 4 DAY),
(12, 'order', 8, 3, 'create order', 'seller_diamond create 11_30 8 order', NOW() - INTERVAL 7 DAY),
(13, 'order', 8, 7, 'cancelled', 'Order cancelled by customer', NOW() - INTERVAL 6 DAY),
(14, 'order', 8, 7, 'refund processed', 'Refund of $7.00 processed', NOW() - INTERVAL 6 DAY + INTERVAL 1 HOUR),
(15, 'order', 9, 5, 'create order', 'seller_platinum create 12_04 9 order', NOW() - INTERVAL 6 HOUR),
(16, 'order', 9, 7, 'priority processing', 'Upgraded to priority processing', NOW() - INTERVAL 5 HOUR),
(17, 'order', 10, 2, 'create order', 'seller_gold create 11_28 10 order', NOW() - INTERVAL 10 DAY),
(18, 'order', 10, 7, 'status changed', 'Status changed to producing', NOW() - INTERVAL 9 DAY),
(19, 'order', 10, 7, 'shipped', 'Order shipped with tracking USPS9876543210', NOW() - INTERVAL 8 DAY),
(20, 'user', 2, 2, 'wallet deposit', 'Deposited $500.00 to wallet', NOW() - INTERVAL 15 DAY),
(21, 'user', 3, 3, 'wallet withdrawal', 'Withdrew $1000.00 from wallet', NOW() - INTERVAL 12 DAY),
(22, 'design', 1, 2, 'create design', 'Created new design: Company Logo', NOW() - INTERVAL 30 DAY),
(23, 'design', 5, 8, 'create design', 'Created new design: Abstract Art', NOW() - INTERVAL 10 DAY),
(24, 'support', 3, 3, 'ticket created', 'Created support ticket: Request order cancellation', NOW() - INTERVAL 7 DAY),
(25, 'support', 3, 7, 'ticket resolved', 'Resolved support ticket #3', NOW() - INTERVAL 6 DAY);


-- ===================================
-- 17. USER_ACTIVITY (User activity logs - 30 records)
-- ============================================
INSERT INTO `user_activity` (`id`, `user_id`, `activity_type`, `description`, `ip_address`, `user_agent`, `created_at`) VALUES
(1, 1, 'login', 'Admin logged in', '192.168.1.1', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', NOW() - INTERVAL 1 HOUR),
(2, 2, 'login', 'Seller logged in', '192.168.1.100', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', NOW() - INTERVAL 2 DAY),
(3, 2, 'order_create', 'Created order ORDER-NO-001', '192.168.1.100', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', NOW() - INTERVAL 2 DAY),
(4, 3, 'login', 'Seller logged in', '192.168.1.101', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', NOW() - INTERVAL 1 DAY),
(5, 3, 'order_create', 'Created order ORDER-NO-002', '192.168.1.101', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', NOW() - INTERVAL 1 DAY),
(6, 4, 'login', 'Seller logged in', '192.168.1.102', 'Mozilla/5.0 (iPhone; CPU iPhone OS 14_0 like Mac OS X)', NOW() - INTERVAL 3 DAY),
(7, 4, 'order_create', 'Created order ORDER-NO-003', '192.16', 'Mozilla/5.0 (iPhone; CPU iPhone OS 14_0 like Mac OS X)', NOW() - INTERVAL 3 DAY),
(8, 2, 'order_create', 'Created order ORDER-SHOP-001', '192.168.1.100', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', NOW() - INTERVAL 1 DAY),
(9, 5, 'login', 'Seller logged in', '192.168.1.103', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', NOW() - INTERVAL 2 DAY),
(10, 5, 'order_create', 'Created order ORDER-SHOP-002', '192.168.1.103', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', NOW() - INTERVAL 2 DAY),
(11, 7, 'login', 'Staff logged in', '192.168.1.50', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', NOW() - INTERVAL 1 HOUR),
(12, 7, 'order_update', 'Updated order #2 status', '192.168.1.50', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', NOW() - INTERVAL 1 DAY + INTERVAL 2 HOUR),
(13, 7, 'order_ship', 'Shipped order #3', '192.168.1.50', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', NOW() - INTERVAL 1 DAY),
(14, 8, 'login', 'Designer logged in', '192.168.1.200', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', NOW() - INTERVAL 10 DAY),
(15, 8, 'design_create', 'Created design: Abstract Art', '192.168.1.200', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', NOW() - INTERVAL 10 DAY),
(16, 2, 'wallet_deposit', 'Deposited $500 to wallet', '192.168.1.100', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', NOW() - INTERVAL 15 DAY),
(17, 3, 'wallet_withdrawal', 'Withdrew $1000 from wallet', '192.168.1.101', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', NOW() - INTERVAL 12 DAY),
(18, 4, 'support_create', 'Created support ticket #2', '192.168.1.102', 'Mozilla/5.0 (iPhone; CPU iPhone OS 14_0 like Mac OS X)', NOW() - INTERVAL 4 DAY),
(19, 3, 'support_create', 'Created support ticket #3', '192.168.1.101', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', NOW() - INTERVAL 7 DAY),
(20, 7, 'support_resolve', 'Resolved support ticket #3', '192.168.1.50', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', NOW() - INTERVAL 6 DAY),
(21, 1, 'stock_adjust', 'Adjusted stock for TSHIRT-BLACK-M', '192.168.1.1', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', NOW() - INTERVAL 5 DAY),
(22, 1, 'stock_adjust', 'Adjusted stock for HOODIE-BLACK-M', '192.168.1.1', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', NOW() - INTERVAL 4 DAY),
(23, 2, 'profile_update', 'Updated profile information', '192.168.1.100', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', NOW() - INTERVAL 20 DAY),
(24, 5, 'order_create', 'Created order ORDER-PRIORITY-001', '192.168.1.103', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', NOW() - INTERVAL 6 HOUR),
(25, 7, 'order_priority', 'Upgraded order #9 to priority', '192.168.1.50', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', NOW() - INTERVAL 5 HOUR),
(26, 2, 'logout', 'Seller logged out', '192.168.1.100', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', NOW() - INTERVAL 2 DAY + INTERVAL 2 HOUR),
(27, 3, 'logout', 'Seller logged out', '192.168.1.101', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', NOW() - INTERVAL 1 DAY + INTERVAL 1 HOUR),
(28, 7, 'logout', 'Staff logged out', '192.168.1.50', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', NOW() - INTERVAL 30 MINUTE),
(29, 1, 'settings_update', 'Updated system settings', '192.168.1.1', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', NOW() - INTERVAL 7 DAY),
(30, 8, 'design_update', 'Updated design: Abstract Art', '192.168.1.200', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', NOW() - INTERVAL 9 DAY);

-- ============================================
-- 18. REPORT_SELLERS (Seller reports - 8 records)
-- ============================================
INSERT INTO `report_sellers` (`id`, `seller_id`, `report_date`, `total_orders`, `total_revenue`, `total_items`, `pending_orders`, `completed_orders`, `cancelled_orders`, `created_at`, `updated_at`) VALUES
(1, 2, NOW() - INTERVAL 1 DAY, 5, 188.75, 12, 2, 2, 0, NOW() - INTERVAL 1 DAY, NOW() - INTERVAL 1 DAY),
(2, 3, NOW() - INTERVAL 1 DAY, 3, 28.75, 5, 1, 1, 1, NOW() - INTERVAL 1 DAY, NOW() - INTERVAL 1 DAY),
(3, 4, NOW() - INTERVAL 1 DAY, 2, 56.50, 5, 1, 1, 0, NOW() - INTERVAL 1 DAY, NOW() - INTERVAL 1 DAY),
(4, 5, NOW() - INTERVAL 1 DAY, 2, 136.00, 6, 1, 0, 0, NOW() - INTERVAL 1 DAY, NOW() - INTERVAL 1 DAY),
(5, 2, NOW() - INTERVAL 7 DAY, 3, 93.25, 9, 1, 1, 0, NOW() - INTERVAL 7 DAY, NOW() - INTERVAL 7 DAY),
(6, 3, NOW() - INTERVAL 7 DAY, 2, 21.75, 3, 1, 0, 0, NOW() - INTERVAL 7 DAY, NOW() - INTERVAL 7 DAY),
(7, 4, NOW() - INTERVAL 7 DAY, 1, 31.50, 3, 0, 1, 0, NOW() - INTERVAL 7 DAY, NOW() - INTERVAL 7 DAY),
(8, 5, NOW() - INTERVAL 7 DAY, 1, 65.00, 3, 1, 0, 0, NOW() - INTERVAL 7 DAY, NOW() - INTERVAL 7 DAY);

-- ============================================
-- 19. REPORT_STOCKS (Stock reports - 5 records)
-- ============================================
INSERT INTO `report_stocks` (`id`, `report_date`, `total_products`, `total_variants`, `total_stock_value`, `low_stock_items`, `out_of_stock_items`, `created_at`, `updated_at`) VALUES
(1, NOW() - INTERVAL 1 DAY, 6, 20, 45250.00, 3, 0, NOW() - INTERVAL 1 DAY, NOW() - INTERVAL 1 DAY),
(2, NOW() - INTERVAL 7 DAY, 6, 20, 46800.00, 2, 0, NOW() - INTERVAL 7 DAY, NOW() - INTERVAL 7 DAY),
(3, NOW() - INTERVAL 14 DAY, 6, 20, 48200.00, 1, 0, NOW() - INTERVAL 14 DAY, NOW() - INTERVAL 14 DAY),
(4, NOW() - INTERVAL 21 DAY, 6, 20, 49500.00, 2, 0, NOW() - INTERVAL 21 DAY, NOW() - INTERVAL 21 DAY),
(5, NOW() - INTERVAL 30 DAY, 6, 20, 50000.00, 1, 0, NOW() - INTERVAL 30 DAY, NOW() - INTERVAL 30 DAY);

-- ============================================
-- 20. REPORT_STOCK_ITEMS (Stock report details - 20 records)
-- ============================================
INSERT INTO `report_stock_items` (`id`, `report_stock_id`, `product_variant_id`, `stock_quantity`, `stock_value`, `status`, `created_at`, `updated_at`) VALUES
(1, 1, 'TSHIRT-BLACK-M', 148, 1480.00, 'normal', NOW() - INTERVAL 1 DAY, NOW() - INTERVAL 1 DAY),
(2, 1, 'TSHIRT-WHITE-M', 197, 1871.50, 'normal', NOW() - INTERVAL 1 DAY, NOW() - INTERVAL 1 DAY),
(3, 1, 'TSHIRT-BLACK-L', 117, 1170.00, 'normal', NOW() - INTERVAL 1 DAY, NOW() - INTERVAL 1 DAY),
(4, 1, 'HOODIE-BLACK-M', 48, 1200.00, 'low', NOW() - INTERVAL 1 DAY, NOW() - INTERVAL 1 DAY),
(5, 1, 'HOODIE-GRAY-M', 57, 1396.50, 'normal', NOW() - INTERVAL 1 DAY, NOW() - INTERVAL 1 DAY),
(6, 1, 'TOTE-NATURAL-OS', 200, 1000.00, 'normal', NOW() - INTERVAL 1 DAY, NOW() - INTERVAL 1 DAY),
(7, 2, 'TSHIRT-BLACK-M', 150, 1500.00, 'normal', NOW() - INTERVAL 7 DAY, NOW() - INTERVAL 7 DAY),
(8, 2, 'TSHIRT-WHITE-M', 200, 1900.00, 'normal', NOW() - INTERVAL 7 DAY, NOW() - INTERVAL 7 DAY),
(9, 2, 'TSHIRT-BLACK-L', 120, 1200.00, 'normal', NOW() - INTERVAL 7 DAY, NOW() - INTERVAL 7 DAY),
(10, 2, 'HOODIE-BLACK-M', 50, 1250.00, 'low', NOW() - INTERVAL 7 DAY, NOW() - INTERVAL 7 DAY);

-- Enable foreign key checks
SET FOREIGN_KEY_CHECKS = 1;

-- ============================================
-- VERIFICATION QUERIES
-- ============================================
SELECT 'Additional seed data completed successfully!' as status;

-- Count records in each table
SELECT 
    'orders' as table_name, COUNT(*) as total_records FROM orders
UNION ALL SELECT 'order_items', COUNT(*) FROM order_items
UNION ALL SELECT 'order_item_metas', COUNT(*) FROM order_item_metas
UNION ALL SELECT 'order_metas', COUNT(*) FROM order_metas
UNION ALL SELECT 'productions', COUNT(*) FROM productions
UNION ALL SELECT 'stock_audit_logs', COUNT(*) FROM stock_audit_logs
UNION ALL SELECT 'transactions', COUNT(*) FROM transactions
UNION ALL SELECT 'debits', COUNT(*) FROM debits
UNION ALL SELECT 'money_exchange', COUNT(*) FROM money_exchange
UNION ALL SELECT 'tracking', COUNT(*) FROM tracking
UNION ALL SELECT 'supports', COUNT(*) FROM supports
UNION ALL SELECT 'support_chats', COUNT(*) FROM support_chats
UNION ALL SELECT 'designs', COUNT(*) FROM designs
UNION ALL SELECT 'design_items', COUNT(*) FROM design_items
UNION ALL SELECT 'design_images', COUNT(*) FROM design_images
UNION ALL SELECT 'timeline', COUNT(*) FROM timeline
UNION ALL SELECT 'user_activity', COUNT(*) FROM user_activity
UNION ALL SELECT 'report_sellers', COUNT(*) FROM report_sellers
UNION ALL SELECT 'report_stocks', COUNT(*) FROM report_stocks
UNION ALL SELECT 'report_stock_items', COUNT(*) FROM report_stock_items;

-- ============================================
-- SUMMARY
-- ============================================
-- ✅ TABLES SEEDED (20 tables):
-- 1. orders (10 records) - Various order types and statuses
-- 2. order_items (11 records) - Items in orders
-- 3. order_item_metas (27 records) - QR codes and design files
-- 4. order_metas (4 records) - Backup JSON data
-- 5. productions (9 records) - Production tracking
-- 6. stock_audit_logs (10 records) - Stock changes
-- 7. transactions (10 records) - Financial transactions
-- 8. debits (5 records) - Seller debits
-- 9. money_exchange (5 records) - Currency rates
-- 10. tracking (5 records) - Shipment tracking
-- 11. supports (8 records) - Support tickets
-- 12. support_chats (15 records) - Support conversations
-- 13. designs (10 records) - Design library
-- 14. design_items (10 records) - Design components
-- 15. design_images (16 records) - Design files
-- 16. timeline (25 records) - Activity timeline
-- 17. user_activity (30 records) - User activity logs
-- 18. report_sellers (8 records) - Seller reports
-- 19. report_stocks (5 records) - Stock reports
-- 20. report_stock_items (10 records) - Stock report details
--
-- 📊 TOTAL RECORDS: 218 records
--
-- 🎯 DATA INCLUDES:
-- - NO DESIGN orders (with shipping labels, no address)
-- - SELLER SHOP orders (with designs, with address)
-- - TEST orders
-- - Orders in various statuses (new, producing, shipped, on_hold, cancelled)
-- - QR codes for tracking
-- - Design files (PES, DST, EMB, JSON)
-- - Production tracking
-- - Stock movements
-- - Financial transactions
-- - Support tickets and conversations
-- - Design library
-- - Activity timeline
-- - User activity logs
-- - Reports (sellers, stocks)
--
-- 🏭 REALISTIC EMBROIDERY WORKSHOP DATA:
-- - Multiple sellers with different tiers
-- - Various product types (T-Shirts, Hoodies, Tote Bags)
-- - Different order statuses reflecting real workflow
-- - Design files with stitch counts
-- - Production tracking
-- - Stock management
-- - Financial tracking
-- - Support system
-- - Reporting system
-- ============================================

