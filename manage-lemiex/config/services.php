<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Mailgun, Postmark, AWS and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'postmark' => [
        'token' => env('POSTMARK_TOKEN'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'resend' => [
        'key' => env('RESEND_KEY'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

    /*
    |--------------------------------------------------------------------------
    | ShipEngine Configuration (Legacy - kept for reference)
    |--------------------------------------------------------------------------
    */
    'shipengine' => [
        'api_key' => env('SHIPENGINE_API_KEY'),
        'test_mode' => env('SHIPENGINE_TEST_MODE', false),
        'test_carrier_id' => env('SHIPENGINE_TEST_CARRIER_ID'),
        'carrier_id' => env('SHIPENGINE_CARRIER_ID'),
    ],

    /*
    |--------------------------------------------------------------------------
    | Shippo Configuration (Active)
    |--------------------------------------------------------------------------
    */
    // Bat cong no (chay am vi) cho TOAN BO seller cua he nay — theuniff bat,
    // lemiex.us tat. Xem SellerConstants::canHaveUnlimitedDebt().
    'seller_unlimited_debt_all' => env('SELLER_UNLIMITED_DEBT_ALL', false),

    // Deduct stock as soon as order production records exist, either globally or
    // for the legacy comma-separated seller allowlist.
    'immediate_stock_deduction_all_sellers' => env('IMMEDIATE_STOCK_DEDUCTION_ALL_SELLERS', false),
    'immediate_stock_deduction_seller_ids' => env('IMMEDIATE_STOCK_DEDUCTION_SELLER_IDS', ''),

// Danh sach product_id DUOC MIEN kiem tra "da set gia base_cost chua" khi
    // tao don — vd theuniff ban 3 dong ao theu ke thua tu he cu von khong co
    // bang gia base_cost (dat "12,13,14"). He nao khong khai thi guard giu
    // nguyen. Don cua san pham mien kiem se tinh gia goc 0 + cac phi.
    'skip_price_guard_product_ids' => env('SKIP_PRICE_GUARD_PRODUCT_IDS', ''),

    'shippo' => [
        'api_key' => env('SHIPPO_KEY'),
        'test_mode' => env('SHIPPO_TEST_MODE', false),
    ],

    /*
    |--------------------------------------------------------------------------
    | Telegram Bot Configuration
    |--------------------------------------------------------------------------
    */
    'telegram' => [
        'bot_token' => env('TELEGRAM_BOT_TOKEN'),
        'chat_id' => env('TELEGRAM_CHAT_ID'),
        // New-order notifications for watched sellers (e.g. 42, 43)
        'new_order_chat_id' => env('TELEGRAM_NEW_ORDER_CHAT_ID', '-5262364635'),
        'new_order_thread_id' => env('TELEGRAM_NEW_ORDER_THREAD_ID'),
        'new_order_seller_ids' => env('TELEGRAM_NEW_ORDER_SELLER_IDS', '42,43'),
        // Per-item note notifications (one message per item that has a note), on create & update.
        'item_note_chat_id' => env('TELEGRAM_ITEM_NOTE_CHAT_ID', '-5563645925'),
        'item_note_thread_id' => env('TELEGRAM_ITEM_NOTE_THREAD_ID'),
        // Order-level note notifications. Unset = reuse the item-note group above.
        'order_note_chat_id' => env('TELEGRAM_ORDER_NOTE_CHAT_ID'),
        'order_note_thread_id' => env('TELEGRAM_ORDER_NOTE_THREAD_ID'),
        'track_report_chat_id' => env('TELEGRAM_TRACK_REPORT_CHAT_ID'),
        'track_report_thread_id' => env('TELEGRAM_TRACK_REPORT_THREAD_ID'),
        'missing_fee_chat_id' => env('TELEGRAM_MISSING_FEE_CHAT_ID'),
        'missing_fee_thread_id' => env('TELEGRAM_MISSING_FEE_THREAD_ID'),
    ],

    'label_ocr' => [
        'python' => env('LABEL_OCR_PYTHON', '/var/www/Lemiex-convert-file/venv/bin/python'),
        'api_dir' => env('LABEL_OCR_API_DIR', '/var/www/Lemiex-convert-file/api'),
    ],

    /*
    |--------------------------------------------------------------------------
    | Dropbox Configuration
    |--------------------------------------------------------------------------
    */
    'dropbox' => [
        'app_key' => env('DROPBOX_APP_KEY'),
        'app_secret' => env('DROPBOX_APP_SECRET'),
        'refresh_token' => env('DROPBOX_REFRESH_TOKEN'),
    ],

];
