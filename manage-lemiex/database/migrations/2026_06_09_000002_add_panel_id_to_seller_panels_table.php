<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Link each seller_panels membership to its parent panel. The per-row panel_tier_id is
     * kept (always synced to the panel's tier) so the pricing logic stays unchanged.
     */
    public function up(): void
    {
        Schema::table('seller_panels', function (Blueprint $table) {
            $table->unsignedBigInteger('panel_id')->nullable()->after('seller_id');
            $table->index('panel_id');
            $table->foreign('panel_id')->references('id')->on('panels')->onDelete('cascade');
        });
    }

    public function down(): void
    {
        Schema::table('seller_panels', function (Blueprint $table) {
            $table->dropForeign(['panel_id']);
            $table->dropIndex(['panel_id']);
            $table->dropColumn('panel_id');
        });
    }
};
