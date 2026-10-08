<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('order_items', function (Blueprint $table) {
            // True when the seller flagged the item as "No Design" (team creates the design).
            // Only these items appear in the /designs upload queue.
            $table->boolean('is_no_design')->default(false)->after('mockup_back');
        });
    }

    public function down(): void
    {
        Schema::table('order_items', function (Blueprint $table) {
            $table->dropColumn('is_no_design');
        });
    }
};
