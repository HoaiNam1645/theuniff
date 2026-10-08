<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Remove any duplicate rows before adding the unique constraint, keeping the latest one.
        DB::statement('
            DELETE ppv1 FROM product_price_variants ppv1
            INNER JOIN product_price_variants ppv2
            WHERE ppv1.id < ppv2.id
              AND ppv1.product_variant_id = ppv2.product_variant_id
              AND ppv1.tier_id = ppv2.tier_id
              AND ppv1.type = ppv2.type
        ');

        Schema::table('product_price_variants', function (Blueprint $table) {
            $table->unique(['product_variant_id', 'tier_id', 'type'], 'ppv_variant_tier_type_unique');
        });
    }

    public function down(): void
    {
        Schema::table('product_price_variants', function (Blueprint $table) {
            $table->dropUnique('ppv_variant_tier_type_unique');
        });
    }
};
