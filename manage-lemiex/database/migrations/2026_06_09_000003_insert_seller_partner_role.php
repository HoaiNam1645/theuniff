<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Add the SellerPartner role (id 12) on existing installs where RoleSeeder already ran.
     */
    public function up(): void
    {
        DB::table('roles')->updateOrInsert(
            ['id' => 12],
            [
                'name' => 'SellerPartner',
                'display_name' => 'Seller Partner',
                'description' => 'Panel leader — same permissions as Seller, can view all sellers in the panel',
                'removable' => false,
                'updated_at' => now(),
                'created_at' => now(),
            ]
        );
    }

    public function down(): void
    {
        DB::table('roles')->where('id', 12)->where('name', 'SellerPartner')->delete();
    }
};
