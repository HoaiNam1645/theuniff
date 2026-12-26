<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('order_item_metas', function (Blueprint $table) {
            $table->string('all_color_codes', 500)->nullable()->after('color_codes');
        });
    }

    public function down(): void
    {
        Schema::table('order_item_metas', function (Blueprint $table) {
            $table->dropColumn('all_color_codes');
        });
    }
};
