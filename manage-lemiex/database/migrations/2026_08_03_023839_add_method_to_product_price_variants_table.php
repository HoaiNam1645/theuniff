<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Price rows gain a decoration channel, so the same variant can be sold at one
 * price when embroidered and another when printed.
 *
 * Every existing row is 'embroidery' by default; rows belonging to variants of a
 * print product are flipped to 'print'. The uniqueness key grows to include the
 * channel — (variant, tier, type) may now legitimately exist twice, once per channel.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('product_price_variants', function (Blueprint $table) {
            $table->enum('method', ['embroidery', 'print'])
                ->default('embroidery')
                ->after('type');
        });

        // Price rows of print products describe print pricing.
        // NOTE: product_price_variants.product_variant_id joins product_variants
        // on the STRING variant_id, not the numeric primary key.
        DB::statement("
            UPDATE product_price_variants ppv
            JOIN product_variants v ON v.variant_id = ppv.product_variant_id
            JOIN products p ON p.id = v.product_id
            SET ppv.method = 'print'
            WHERE p.category_type = 'print'
        ");

        Schema::table('product_price_variants', function (Blueprint $table) {
            $table->dropUnique('ppv_variant_tier_type_unique');
            $table->unique(
                ['product_variant_id', 'tier_id', 'type', 'method'],
                'ppv_variant_tier_type_method_unique'
            );
        });
    }

    public function down(): void
    {
        // Restore the original key first: it can only be re-created once the
        // per-channel duplicates it forbids are gone.
        DB::statement("
            DELETE ppv FROM product_price_variants ppv
            JOIN (
                SELECT MIN(id) AS keep_id, product_variant_id, tier_id, type
                FROM product_price_variants
                GROUP BY product_variant_id, tier_id, type
                HAVING COUNT(*) > 1
            ) dup
              ON dup.product_variant_id = ppv.product_variant_id
             AND dup.tier_id = ppv.tier_id
             AND dup.type = ppv.type
             AND ppv.id <> dup.keep_id
        ");

        Schema::table('product_price_variants', function (Blueprint $table) {
            $table->dropUnique('ppv_variant_tier_type_method_unique');
            $table->unique(['product_variant_id', 'tier_id', 'type'], 'ppv_variant_tier_type_unique');
            $table->dropColumn('method');
        });
    }
};
