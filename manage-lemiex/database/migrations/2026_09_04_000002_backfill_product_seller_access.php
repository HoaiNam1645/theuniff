<?php

use App\Enums\UserRole;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        $now = now();

        $productIds = DB::table('products')
            ->whereNull('deleted_at')
            ->pluck('id');

        $sellerIds = DB::table('users')
            ->whereIn('role_id', UserRole::sellerRoleIds())
            ->whereNull('deleted_at')
            ->pluck('id');

        foreach ($productIds->chunk(100) as $productChunk) {
            $rows = [];

            foreach ($productChunk as $productId) {
                foreach ($sellerIds as $sellerId) {
                    $rows[] = [
                        'product_id' => $productId,
                        'seller_id' => $sellerId,
                        'can_view_stock' => true,
                        'created_at' => $now,
                        'updated_at' => $now,
                    ];
                }
            }

            if (!empty($rows)) {
                DB::table('product_seller_access')->upsert(
                    $rows,
                    ['product_id', 'seller_id'],
                    ['can_view_stock', 'updated_at']
                );
            }
        }
    }

    public function down(): void
    {
        DB::table('product_seller_access')->delete();
    }
};
