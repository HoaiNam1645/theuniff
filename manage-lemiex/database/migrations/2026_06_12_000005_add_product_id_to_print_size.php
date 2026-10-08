<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('print_size', function (Blueprint $table) {
            // Product this print-size fee applies to (products.id).
            // NULL = applies to all products (default fallback).
            $table->unsignedBigInteger('product_id')->nullable()->after('tier_id');
            $table->index('product_id');

            // Fee may now differ per (tier, product, print size, garment size).
            $table->dropUnique(['tier_id', 'size', 'size_variant']);
            $table->unique(['tier_id', 'product_id', 'size', 'size_variant'], 'print_size_tier_product_size_variant_unique');
        });
    }

    public function down(): void
    {
        Schema::table('print_size', function (Blueprint $table) {
            $table->dropUnique('print_size_tier_product_size_variant_unique');
            $table->unique(['tier_id', 'size', 'size_variant']);
            $table->dropIndex(['product_id']);
            $table->dropColumn('product_id');
        });
    }
};
