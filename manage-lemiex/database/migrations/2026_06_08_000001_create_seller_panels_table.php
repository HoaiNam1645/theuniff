<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('seller_panels', function (Blueprint $table) {
            $table->id();
            // The seller that belongs to a panel. One panel config per seller.
            $table->foreignId('seller_id')->unique()->constrained('users')->onDelete('cascade');
            // Second pricing tier used for the panel flow (mirrors users.profile.private_seller).
            // Stored as a plain tier_id (the tiers.tier_id business key), like private_seller.
            $table->integer('panel_tier_id')->comment('tiers.tier_id used for the panel pricing flow');
            $table->boolean('active')->default(true);
            $table->text('note')->nullable();
            $table->timestamps();

            $table->index('active');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('seller_panels');
    }
};
