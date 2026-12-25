<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Luu phi mui may cua TUNG MAT ngay tren dong meta cua mat do.
 *
 * Truoc day phi chi duoc cong don vao orders.extra_fee, khong con dau vet mat
 * nao gop bao nhieu. Khi seller thac mac "sao don toi bi thu tung nay" thi
 * khong tra loi duoc, va cung khong doi soat duoc khi bang gia thay doi.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('order_item_metas', function (Blueprint $table) {
            $table->decimal('extra_fee', 10, 2)->nullable()->after('color_codes')
                ->comment('Phi mui may tinh cho rieng mat nay, luc convert');
        });
    }

    public function down(): void
    {
        Schema::table('order_item_metas', function (Blueprint $table) {
            $table->dropColumn('extra_fee');
        });
    }
};
