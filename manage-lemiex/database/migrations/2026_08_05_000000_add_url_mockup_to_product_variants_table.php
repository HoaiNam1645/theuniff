<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Ảnh mockup riêng cho từng biến thể.
 *
 * Trước đây chỉ `products.mockup` có ảnh, nghĩa là mọi màu và mọi size của một
 * sản phẩm đều dùng chung một tấm. Cột này cho phép mỗi biến thể mang ảnh của
 * đúng màu đó.
 *
 * Để nullable và không backfill: biến thể nào chưa có ảnh riêng thì giao diện
 * tự lùi về `products.mockup` như cũ, nên dữ liệu cũ không đổi hành vi.
 *
 * Dài 500 ký tự cho khớp `products.mockup` (validate 'nullable|url|max:500').
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('product_variants', function (Blueprint $table) {
            $table->string('url_mockup', 500)->nullable()->after('supplier_price')
                ->comment('Ảnh mockup của riêng biến thể này; trống thì dùng products.mockup');
        });
    }

    public function down(): void
    {
        Schema::table('product_variants', function (Blueprint $table) {
            $table->dropColumn('url_mockup');
        });
    }
};
