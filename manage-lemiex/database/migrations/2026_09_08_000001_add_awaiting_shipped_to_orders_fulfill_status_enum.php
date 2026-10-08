<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        $enumValues = "'new_order','producing','qc_pass','packed','confirm','pending_stock','on_hold','awaiting_shipped','shipped','return_to_support','cancelled','cancelled_refund_shipping','in_stock','closed','test_order'";

        DB::statement("ALTER TABLE orders MODIFY COLUMN fulfill_status ENUM({$enumValues}) NOT NULL DEFAULT 'new_order'");
    }

    public function down(): void
    {
        DB::table('orders')
            ->where('fulfill_status', 'awaiting_shipped')
            ->update(['fulfill_status' => 'packed']);

        $enumValues = "'new_order','producing','qc_pass','packed','confirm','pending_stock','on_hold','shipped','return_to_support','cancelled','cancelled_refund_shipping','in_stock','closed','test_order'";

        DB::statement("ALTER TABLE orders MODIFY COLUMN fulfill_status ENUM({$enumValues}) NOT NULL DEFAULT 'new_order'");
    }
};
