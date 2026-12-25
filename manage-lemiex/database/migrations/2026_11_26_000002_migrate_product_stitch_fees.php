<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasColumn('extra_fee', 'product_id')) {
            return;
        }

        $hasPosition = Schema::hasColumn('extra_fee', 'position');

        DB::table('extra_fee')
            ->whereNotNull('product_id')
            ->orderBy('id')
            ->chunkById(500, function ($fees) use ($hasPosition): void {
                $now = now();
                $rows = $fees->map(fn ($fee) => [
                    'product_id' => $fee->product_id,
                    'tier_id' => $fee->tier_id,
                    'fee_type' => 'stitch',
                    'position' => $hasPosition ? $fee->position : null,
                    'embroidery_type' => null,
                    'min_value' => $fee->min_stitch,
                    'max_value' => $fee->max_stitch,
                    'amount' => $fee->amount,
                    'created_at' => $now,
                    'updated_at' => $now,
                ])->all();

                DB::table('product_fees')->insert($rows);
            });
    }

    public function down(): void
    {
        DB::table('product_fees')->where('fee_type', 'stitch')->delete();
    }
};
