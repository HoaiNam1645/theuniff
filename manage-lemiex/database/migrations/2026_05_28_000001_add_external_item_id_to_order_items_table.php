<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('order_items', function (Blueprint $table) {
            // Seller-supplied identifier to map an item back to their own system.
            // Optional. When a line_item with quantity > 1 is split into multiple rows,
            // each row gets a "-{n}" suffix to keep it unique (e.g. A01 -> A01-1, A01-2).
            $table->string('external_item_id')->nullable()->after('variant_id');
            $table->index('external_item_id');
        });
    }

    public function down(): void
    {
        Schema::table('order_items', function (Blueprint $table) {
            $table->dropIndex(['external_item_id']);
            $table->dropColumn('external_item_id');
        });
    }
};
