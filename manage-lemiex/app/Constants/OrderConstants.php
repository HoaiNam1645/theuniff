<?php

namespace App\Constants;

class OrderConstants
{
    // Pagination
    const DEFAULT_PER_PAGE = 20;
    const DEFAULT_PAGE = 1;

    // Sorting
    const DEFAULT_SORT_BY = 'created_at';
    const DEFAULT_SORT_ORDER = 'asc';

    // Cache settings
    const FAILED_AUTH_CACHE_TTL = 300; // 5 minutes
    const API_KEY_LOCK_TTL = 900; // 15 minutes
    const MAX_FAILED_AUTH_ATTEMPTS = 5;

    // Sellers whose orders ALWAYS charge a fixed print size (khổ) on every design side,
    // overriding whatever size was picked. Keyed by seller user id => print_size label.
    // NOTE: the label MUST match the `size` value in the print_size table exactly,
    // otherwise calPrintSizeFee() finds no row and the surcharge becomes 0.
    const SELLER_FORCED_PRINT_SIZE = [
        43 => '7 x 7',
    ];

    // TheUniff has no seller-specific EMB restriction before the global EMB flow is enabled.
    const SELLER_EMB_ONLY = [];

    // Sellers (user ids) that MUST pick a print size (khổ) on every design side at order
    // creation. Orders with any design side missing a size are rejected. e.g. 45 = seller_vananh.
    const SELLER_REQUIRE_PRINT_SIZE = [
        45,
    ];

    // Sellers (user ids) whose orders CANNOT be paid (autopay OR manual force-pay) while any design
    // side is missing its print size (khổ) — paying would surcharge the khổ at $0 (undercharge).
    // Checked against the STORED metas, so seller 43 (forced '7 x 7') always passes; 45 is enforced.
    const SELLER_REQUIRE_PRINT_SIZE_ON_PAY = [
        43,
        45,
    ];

    // Calculation percentages
    const SELLER_PAYOUT_PERCENTAGE = 0.7; // 70%
    const PLATFORM_FEE_PERCENTAGE = 0.3; // 30%
    const SELLER_PROFIT_PERCENTAGE = 0.35; // 35%
    const ESTIMATED_COST_PERCENTAGE = 0.6; // 60%

    // Delivery estimates (in days)
    const PRODUCTION_DEADLINE_DAYS = 3;
    const ESTIMATED_DELIVERY_DAYS = 7;
    const OVERDUE_THRESHOLD_DAYS = 5;

    // Default values
    const DEFAULT_EXTRA_FEE = 0.00;
    const DEFAULT_REFUND_FEE = 0.00;
    const DEFAULT_PRIORITY_LEVEL = 'normal';
    const HIGH_VALUE_THRESHOLD = 100;

    // Order types
    const ORDER_TYPE_NO_DESIGN = 'no_design';
    const ORDER_TYPE_SELLER_SHIP = 'seller_ship';
    const ORDER_TYPE_LABEL_SHIP = 'label_ship';

    // Address placeholder
    const ADDRESS_PLACEHOLDER = '*';

    // Design file positions
    const DESIGN_POSITION_FRONT = 'front';
    const DESIGN_POSITION_BACK = 'back';

    // Design file types
    const DESIGN_FILE_PDF = 'pdf';
    const DESIGN_FILE_DST = 'dst';
    const DESIGN_FILE_EMB = 'emb';
    const DESIGN_FILE_PES = 'pes';

    // Date range labels
    const DATE_RANGE_ALL = 'all';
    const DATE_RANGE_TODAY = 'today';
    const DATE_RANGE_LAST_7_DAYS = 'last_7_days';
    const DATE_RANGE_LAST_30_DAYS = 'last_30_days';
    const DATE_RANGE_CUSTOM = 'custom';

    // Time periods
    const PERIOD_TODAY = 'today';
    const PERIOD_WEEK = 'week';
    const PERIOD_MONTH = 'month';
    const PERIOD_LAST_MONTH = 'last_month';
}
