<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('employee_salaries', function (Blueprint $table) {
            $table->decimal('hourly_rate_snapshot', 10, 2)
                ->nullable()
                ->after('custom_hourly_rate');
        });

        DB::table('employee_salaries')
            ->orderBy('id')
            ->get()
            ->each(function ($salary) {
                $rate = $salary->custom_hourly_rate;

                if ($rate === null && $salary->salary_tier_id) {
                    $rate = DB::table('salary_tiers')
                        ->where('id', $salary->salary_tier_id)
                        ->value('hourly_rate');
                }

                DB::table('employee_salaries')
                    ->where('id', $salary->id)
                    ->update(['hourly_rate_snapshot' => $rate ?? 0]);
            });
    }

    public function down(): void
    {
        Schema::table('employee_salaries', function (Blueprint $table) {
            $table->dropColumn('hourly_rate_snapshot');
        });
    }
};
