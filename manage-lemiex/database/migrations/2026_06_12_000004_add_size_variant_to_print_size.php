<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('print_size', function (Blueprint $table) {
            // Garment size this print-size fee applies to (e.g. "S", "M", "XL", "3XL").
            // NULL = applies to all garment sizes (default fallback).
            $table->string('size_variant', 50)->nullable()->after('size');

            // Fee may now differ per (tier, print size, garment size).
            $table->dropUnique(['tier_id', 'size']);
            $table->unique(['tier_id', 'size', 'size_variant']);
        });
    }

    public function down(): void
    {
        Schema::table('print_size', function (Blueprint $table) {
            $table->dropUnique(['tier_id', 'size', 'size_variant']);
            $table->unique(['tier_id', 'size']);
            $table->dropColumn('size_variant');
        });
    }
};
