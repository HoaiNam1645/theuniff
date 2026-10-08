<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Day MA MAU CHI phai chuan bi cua design (da loai trang/den, sap tang dan,
     * cach nhau khoang trang — vd "8 10 28 60"). Nam tren dong `{vi_tri}_dst`
     * canh so mui (`switch`) va so mau (`color_count`).
     *
     * Dung cho: tem QR (in "code: 8_10_28...") va man "Xep chuyen theu" (gom
     * item khac des nhung trung mau de ga chi mot lan cho ca nhom). Luu DB de
     * man gom nhom khong phai fetch JSON tren B2 moi lan xem.
     */
    public function up(): void
    {
        Schema::table('order_item_metas', function (Blueprint $table) {
            $table->string('color_codes', 500)->nullable()->after('color_count');
        });
    }

    public function down(): void
    {
        Schema::table('order_item_metas', function (Blueprint $table) {
            $table->dropColumn('color_codes');
        });
    }
};
