<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasColumn('extra_fee', 'position')) {
            Schema::table('extra_fee', function (Blueprint $table): void {
                $table->string('position', 30)->nullable()->after('product_id');
                $table->index(['tier_id', 'position'], 'extra_fee_tier_position_idx');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('extra_fee', 'position')) {
            Schema::table('extra_fee', function (Blueprint $table): void {
                $table->dropIndex('extra_fee_tier_position_idx');
                $table->dropColumn('position');
            });
        }
    }
};
