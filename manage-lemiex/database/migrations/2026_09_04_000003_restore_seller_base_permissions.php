<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    private array $permissionNames = [
        'dashboard.view',
        'orders.view',
        'orders.view.detail',
        'orders.create',
        'orders.update',
        'orders.seller_cancel',
        'products.view',
        'products.variants',
        'stores.view',
        'stores.create',
        'stores.update',
        'tickets.view',
        'tickets.create',
        'tickets.send_message',
        'transactions.view',
    ];

    public function up(): void
    {
        $permissionIds = DB::table('permissions')
            ->whereIn('name', $this->permissionNames)
            ->pluck('id');

        $roles = DB::table('roles')
            ->whereIn('name', ['Seller', 'SellerPartner'])
            ->get(['id']);

        foreach ($roles as $role) {
            foreach ($permissionIds as $permissionId) {
                DB::table('permission_role')->updateOrInsert([
                    'role_id' => $role->id,
                    'permission_id' => $permissionId,
                ]);
            }
        }
    }

    public function down(): void
    {
        // Permission restore is intentionally not rolled back.
    }
};
