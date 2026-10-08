<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * A panel groups multiple sellers under one shared pricing tier, optionally with a
     * leader (a SellerPartner user) who can view all member sellers' orders & transactions.
     */
    public function up(): void
    {
        Schema::create('panels', function (Blueprint $table) {
            $table->id();
            $table->string('name')->nullable();
            // Shared tier for every member of this panel (tiers.tier_id business key).
            $table->integer('panel_tier_id')->comment('tiers.tier_id shared by all members');
            // The SellerPartner who leads this panel; can see all members' data. Nullable.
            $table->unsignedBigInteger('leader_id')->nullable();
            $table->boolean('active')->default(true);
            $table->text('note')->nullable();
            $table->timestamps();

            $table->index('leader_id');
            $table->index('active');
            $table->foreign('leader_id')->references('id')->on('users')->onDelete('set null');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('panels');
    }
};
