<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasColumn('order_item_metas', 'stitch_count')
            && !Schema::hasColumn('order_item_metas', 'manual_stitch_count')) {
            DB::statement('ALTER TABLE order_item_metas CHANGE stitch_count manual_stitch_count INT UNSIGNED NULL');
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('order_item_metas', 'manual_stitch_count')
            && !Schema::hasColumn('order_item_metas', 'stitch_count')) {
            DB::statement('ALTER TABLE order_item_metas CHANGE manual_stitch_count stitch_count INT UNSIGNED NULL');
        }
    }
};
