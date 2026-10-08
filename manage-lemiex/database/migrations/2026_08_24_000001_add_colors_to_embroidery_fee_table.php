<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Danh sach mau cua LOAI theu (vd Glitter: Gold, Silver...). Mau chi de
     * seller chon va xuong doc — GIA van tinh theo embroidery_type, khong
     * theo mau (chot voi chu he thong 24/08/2026).
     */
    public function up(): void
    {
        Schema::table('embroidery_fee', function (Blueprint $table) {
            $table->json('colors')->nullable()->after('embroidery_type');
        });
    }

    public function down(): void
    {
        Schema::table('embroidery_fee', function (Blueprint $table) {
            $table->dropColumn('colors');
        });
    }
};
