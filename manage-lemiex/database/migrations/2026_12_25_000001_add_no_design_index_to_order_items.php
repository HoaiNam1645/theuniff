<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Trang Designs loc `is_no_design = 1` va sap xep theo order_id. Khong co index thi MySQL quet
 * ~40% bang order_items roi filesort (28k dong luc 25/12/2026, se tang nhanh). Index ghep
 * (is_no_design, order_id) cho phep lay thang dung trang can xem.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('order_items', function (Blueprint $table) {
            $table->index(['is_no_design', 'order_id'], 'order_items_no_design_order_idx');
        });
    }

    public function down(): void
    {
        Schema::table('order_items', function (Blueprint $table) {
            $table->dropIndex('order_items_no_design_order_idx');
        });
    }
};
