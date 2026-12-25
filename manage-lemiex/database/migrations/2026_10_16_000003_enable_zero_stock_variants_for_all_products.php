<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('products', function (Blueprint $table) {
            $table->boolean('zero_stock_variants_active')->default(true)->change();
        });

        DB::table('products')->update(['zero_stock_variants_active' => true]);
        DB::table('product_variants')->where('stock', 0)->update(['active' => true]);
    }

    public function down(): void
    {
        Schema::table('products', function (Blueprint $table) {
            $table->boolean('zero_stock_variants_active')->default(false)->change();
        });
    }
};
