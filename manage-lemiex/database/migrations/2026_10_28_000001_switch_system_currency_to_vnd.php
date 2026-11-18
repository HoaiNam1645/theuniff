<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('salary_tiers')) {
            DB::table('salary_tiers')->update(['currency' => 'VND']);
        }

        if (Schema::hasTable('settings')) {
            DB::table('settings')->where('key', 'currency')->update(['value' => 'VND']);
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('salary_tiers')) {
            DB::table('salary_tiers')->update(['currency' => 'USD']);
        }

        if (Schema::hasTable('settings')) {
            DB::table('settings')->where('key', 'currency')->update(['value' => 'USD']);
        }
    }
};
