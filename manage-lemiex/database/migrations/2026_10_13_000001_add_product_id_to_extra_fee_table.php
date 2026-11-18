<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('extra_fee', function (Blueprint $table) {
            $table->foreignId('product_id')
                ->nullable()
                ->after('tier_id')
                ->constrained('products')
                ->nullOnDelete();
            $table->index(['tier_id', 'product_id'], 'extra_fee_tier_product_index');
        });
    }

    public function down(): void
    {
        Schema::table('extra_fee', function (Blueprint $table) {
            $table->dropIndex('extra_fee_tier_product_index');
            $table->dropConstrainedForeignId('product_id');
        });
    }
};
