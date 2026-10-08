<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * So mau chi khac nhau cua design, luu tren dong `{vi_tri}_dst` canh so mui
     * (`switch`). Staff report phan bac do nang thay mau: nhe <=2, vua 3-7,
     * nang >=8 (xem App\Constants\MauChi). Dong cu backfill tu file JSON tren B2.
     */
    public function up(): void
    {
        Schema::table('order_item_metas', function (Blueprint $table) {
            $table->unsignedSmallInteger('color_count')->nullable()->after('switch');
        });
    }

    public function down(): void
    {
        Schema::table('order_item_metas', function (Blueprint $table) {
            $table->dropColumn('color_count');
        });
    }
};
