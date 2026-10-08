<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Rename the "puff fee" feature to "no design fee" while PRESERVING existing data
 * (the feature was already live on prod with configured amounts + order columns).
 *
 * Every step is guarded so the migration is idempotent and safe regardless of the
 * starting state — it renames only when the old name still exists and the new one does not.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('puff_fee') && !Schema::hasTable('no_design_fee')) {
            Schema::rename('puff_fee', 'no_design_fee');
        }

        if (Schema::hasColumn('orders', 'puff_fee') && !Schema::hasColumn('orders', 'no_design_fee')) {
            DB::statement('ALTER TABLE orders RENAME COLUMN puff_fee TO no_design_fee');
        }

        if (Schema::hasColumn('order_panels', 'puff_fee') && !Schema::hasColumn('order_panels', 'no_design_fee')) {
            DB::statement('ALTER TABLE order_panels RENAME COLUMN puff_fee TO no_design_fee');
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('no_design_fee') && !Schema::hasTable('puff_fee')) {
            Schema::rename('no_design_fee', 'puff_fee');
        }

        if (Schema::hasColumn('orders', 'no_design_fee') && !Schema::hasColumn('orders', 'puff_fee')) {
            DB::statement('ALTER TABLE orders RENAME COLUMN no_design_fee TO puff_fee');
        }

        if (Schema::hasColumn('order_panels', 'no_design_fee') && !Schema::hasColumn('order_panels', 'puff_fee')) {
            DB::statement('ALTER TABLE order_panels RENAME COLUMN no_design_fee TO puff_fee');
        }
    }
};
