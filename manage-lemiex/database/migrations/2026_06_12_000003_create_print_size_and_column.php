<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Per-tier print size price config: one amount per (tier, size) e.g. "4.72 × 4.72 in".
        Schema::create('print_size', function (Blueprint $table) {
            $table->id();
            $table->integer('tier_id')->index();
            $table->string('size');
            $table->decimal('amount', 10, 2)->default(0);
            $table->timestamps();
            $table->unique(['tier_id', 'size']);
        });

        // The selected print size for a side (stored next to embroidery_type on the side meta).
        Schema::table('order_item_metas', function (Blueprint $table) {
            $table->string('print_size')->nullable()->after('embroidery_type');
        });
    }

    public function down(): void
    {
        Schema::table('order_item_metas', function (Blueprint $table) {
            $table->dropColumn('print_size');
        });
        Schema::dropIfExists('print_size');
    }
};
