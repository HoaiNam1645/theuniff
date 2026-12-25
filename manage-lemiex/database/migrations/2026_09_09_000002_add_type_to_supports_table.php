<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('supports', function (Blueprint $table) {
            if (!Schema::hasColumn('supports', 'type')) {
                $table->string('type', 32)->default('support')->after('order_item_id')->index();
            }
        });

        DB::table('supports')
            ->whereNotNull('order_item_id')
            ->update(['type' => 'track_report']);

        DB::table('supports')
            ->whereNull('order_item_id')
            ->where(function ($query) {
                $query->whereNull('type')->orWhere('type', '');
            })
            ->update(['type' => 'support']);
    }

    public function down(): void
    {
        Schema::table('supports', function (Blueprint $table) {
            if (Schema::hasColumn('supports', 'type')) {
                $table->dropIndex(['type']);
                $table->dropColumn('type');
            }
        });
    }
};
