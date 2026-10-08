<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Per-tier puff fee config (one amount per tier). Charged per flagged side per quantity.
        // NOTE: This feature was later renamed to "no design" — see the rename migration that follows.
        Schema::create('puff_fee', function (Blueprint $table) {
            $table->id();
            $table->integer('tier_id')->index();
            $table->decimal('amount', 10, 2)->default(0);
            $table->timestamps();
            $table->unique('tier_id');
        });

        Schema::table('orders', function (Blueprint $table) {
            $table->decimal('puff_fee', 10, 2)->default(0)->after('embroidery_fee');
        });

        Schema::table('order_panels', function (Blueprint $table) {
            $table->decimal('puff_fee', 10, 2)->default(0)->after('embroidery_fee');
        });
    }

    public function down(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            $table->dropColumn('puff_fee');
        });
        Schema::table('order_panels', function (Blueprint $table) {
            $table->dropColumn('puff_fee');
        });
        Schema::dropIfExists('puff_fee');
    }
};
