<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Gia ao khi remake (ao hong phai lam lai), theo product + size.
 * Size chua co gia thi remake lay gia item nhu truoc.
 */
return new class extends Migration
{
    private const GIA = [
        8 => ['S-XL' => 3.11, '2XL' => 5.01, '3XL' => 6.20],    // T-Shirt G5000
        9 => ['S-XL' => 9.32, '2XL' => 10.43, '3XL' => 12.01],  // Sweatshirt G18000
        10 => ['S-XL' => 12.76, '2XL' => 15.73, '3XL' => 18.44], // Hoodie G18500
        11 => ['S-XL' => 6.62, '2XL' => 7.89, '3XL' => 9.99],   // T-Shirt comfort 1717
        20 => ['S-XL' => 13.23, '2XL' => 14.70, '3XL' => 16.02], // Quarter Zip Jerzees 995M
    ];

    public function up(): void
    {
        Schema::create('remake_prices', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('product_id');
            $table->string('size', 20);
            $table->decimal('price', 10, 2);
            $table->timestamps();

            $table->unique(['product_id', 'size']);
        });

        $now = now();
        $rows = [];
        foreach (self::GIA as $productId => $nhom) {
            if (!DB::table('products')->where('id', $productId)->exists()) {
                continue;
            }
            foreach ($nhom as $sizes => $gia) {
                foreach ($sizes === 'S-XL' ? ['S', 'M', 'L', 'XL'] : [$sizes] as $size) {
                    $rows[] = ['product_id' => $productId, 'size' => $size, 'price' => $gia, 'created_at' => $now, 'updated_at' => $now];
                }
            }
        }
        DB::table('remake_prices')->insert($rows);
    }

    public function down(): void
    {
        Schema::dropIfExists('remake_prices');
    }
};
