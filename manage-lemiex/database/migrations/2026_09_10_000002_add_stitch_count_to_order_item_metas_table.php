<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('order_item_metas', function (Blueprint $table) {
            if (!Schema::hasColumn('order_item_metas', 'stitch_count')) {
                $table->unsignedInteger('stitch_count')->nullable()->after('switch');
            }
        });
    }

    public function down(): void
    {
        Schema::table('order_item_metas', function (Blueprint $table) {
            if (Schema::hasColumn('order_item_metas', 'stitch_count')) {
                $table->dropColumn('stitch_count');
            }
        });
    }
};
