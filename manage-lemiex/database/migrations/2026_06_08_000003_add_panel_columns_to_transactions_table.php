<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('transactions', function (Blueprint $table) {
            // Amount of the panel flow for this transaction (panel pricing).
            // `amount` keeps holding the base/system flow as before.
            $table->decimal('panel_amount', 10, 2)->nullable()->after('amount');
            // Difference between the two flows: panel_amount - amount (the seller's margin).
            $table->decimal('margin_amount', 10, 2)->nullable()->after('panel_amount');
        });
    }

    public function down(): void
    {
        Schema::table('transactions', function (Blueprint $table) {
            $table->dropColumn(['panel_amount', 'margin_amount']);
        });
    }
};
