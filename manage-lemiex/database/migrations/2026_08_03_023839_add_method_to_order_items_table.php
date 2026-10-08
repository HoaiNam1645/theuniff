<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Each line item carries its own decoration channel.
 *
 * Putting the channel on the ITEM (not the order) is what later allows a single
 * shipment to mix an embroidered item with a printed one. Until that is switched
 * on, every item in an order shares the same value — matching today's behaviour.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('order_items', function (Blueprint $table) {
            $table->enum('method', ['embroidery', 'print'])
                ->default('embroidery')
                ->after('variant_id');
        });

        // Backfill from the item's own product rather than orders.order_type:
        // the product is the authoritative source, and an item whose variant was
        // since removed simply keeps the 'embroidery' default.
        DB::statement("
            UPDATE order_items oi
            JOIN product_variants v ON v.variant_id = oi.variant_id
            JOIN products p ON p.id = v.product_id
            SET oi.method = p.category_type
            WHERE p.category_type IN ('embroidery', 'print')
        ");
    }

    public function down(): void
    {
        Schema::table('order_items', function (Blueprint $table) {
            $table->dropColumn('method');
        });
    }
};
