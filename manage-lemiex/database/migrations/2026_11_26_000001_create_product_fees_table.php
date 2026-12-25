<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Phi theo PRODUCT x TIER (thay cho phi chi theo tier).
 *
 * Product nao da co dong cho mot loai phi o mot tier thi dung bang nay; chua co
 * thi van lui ve bang phi cu cua tier (extra_fee, color_fee, ...), nen tao bang
 * khong lam doi gia don nao.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('product_fees', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('product_id');
            $table->integer('tier_id');
            // stitch | color | embroidery | refund | no_design
            $table->string('fee_type', 20);
            // stitch/color: NULL = moi mat, co gia tri = rieng mat do
            $table->string('position', 30)->nullable();
            // embroidery: 3D, Glitter, ...
            $table->string('embroidery_type', 30)->nullable();
            // so mui (stitch/embroidery/refund) hoac so mau (color); no_design bo trong
            $table->unsignedInteger('min_value')->nullable();
            $table->unsignedInteger('max_value')->nullable();
            $table->decimal('amount', 10, 2);
            $table->timestamps();

            $table->index(['product_id', 'tier_id', 'fee_type'], 'product_fees_lookup_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('product_fees');
    }
};
