<?php

namespace Tests\Unit;

use App\Services\FeeCalculationService;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

/**
 * Phi theo product x tier: product da khai thi dung phi product, chua khai thi
 * lui ve phi cua tier nhu cu.
 */
class PhiTheoProductTest extends TestCase
{
    private FeeCalculationService $phi;

    protected function setUp(): void
    {
        parent::setUp();
        Queue::fake();

        foreach (['extra_fee', 'color_fee', 'refund_fee', 'embroidery_fee', 'no_design_fee', 'product_fees'] as $bang) {
            Schema::dropIfExists($bang);
        }
        Schema::create('extra_fee', function (Blueprint $t) {
            $t->id(); $t->integer('tier_id'); $t->unsignedBigInteger('product_id')->nullable(); $t->string('position', 20)->nullable();
            $t->integer('min_stitch'); $t->integer('max_stitch'); $t->decimal('amount', 10, 2); $t->timestamps();
        });
        Schema::create('color_fee', function (Blueprint $t) {
            $t->id(); $t->integer('tier_id'); $t->string('position', 30)->nullable();
            $t->integer('min_colors'); $t->integer('max_colors'); $t->decimal('amount', 10, 2); $t->timestamps();
        });
        Schema::create('refund_fee', function (Blueprint $t) {
            $t->id(); $t->integer('tier_id'); $t->integer('stitch'); $t->decimal('amount', 10, 2); $t->timestamps();
        });
        Schema::create('embroidery_fee', function (Blueprint $t) {
            $t->id(); $t->integer('tier_id'); $t->string('embroidery_type'); $t->integer('min_stitch');
            $t->integer('max_stitch'); $t->decimal('amount', 10, 2); $t->timestamps();
        });
        Schema::create('no_design_fee', function (Blueprint $t) {
            $t->id(); $t->integer('tier_id'); $t->decimal('amount', 10, 2); $t->timestamps();
        });
        (require base_path('database/migrations/2026_11_26_000001_create_product_fees_table.php'))->up();

        // Phi tier 3: 0-18k $0, 18k-25k $2.5, tren $6; refund duoi 10k $2; 3D $3
        DB::table('extra_fee')->insert([
            ['tier_id' => 3, 'position' => null, 'min_stitch' => 0, 'max_stitch' => 18000, 'amount' => 0],
            ['tier_id' => 3, 'position' => null, 'min_stitch' => 18001, 'max_stitch' => 25000, 'amount' => 2.5],
            ['tier_id' => 3, 'position' => null, 'min_stitch' => 25001, 'max_stitch' => 999999, 'amount' => 6],
        ]);
        DB::table('refund_fee')->insert(['tier_id' => 3, 'stitch' => 10000, 'amount' => 2]);
        DB::table('embroidery_fee')->insert(['tier_id' => 3, 'embroidery_type' => '3D', 'min_stitch' => 0, 'max_stitch' => 999999, 'amount' => 3]);

        $this->phi = new FeeCalculationService();
    }

    private function phiProduct(int $product, string $loai, ?int $min, ?int $max, float $tien, ?string $mat = null, ?string $theu = null, int $tier = 3): void
    {
        DB::table('product_fees')->insert([
            'product_id' => $product, 'tier_id' => $tier, 'fee_type' => $loai, 'position' => $mat,
            'embroidery_type' => $theu, 'min_value' => $min, 'max_value' => $max, 'amount' => $tien,
        ]);
    }

    public function test_product_chua_khai_thi_dung_phi_tier(): void
    {
        $this->assertSame(2.50, $this->phi->calExtraFee(3, 20000, 'front', 7));
        $this->assertSame(2.00, $this->phi->calRefundFee(3, 9000, 7));
        $this->assertSame(3.00, $this->phi->calEmbroideryFee(3, '3D', 5000, 7));
        $this->assertSame(0.00, $this->phi->calNoDesignFee(3, 7));
    }

    public function test_product_mien_phi_mui(): void
    {
        $this->phiProduct(7, 'stitch', 0, null, 0);

        $this->assertSame(0.00, $this->phi->calExtraFee(3, 40000, 'front', 7));
        // Product khac va goi khong co product van theo tier
        $this->assertSame(6.00, $this->phi->calExtraFee(3, 40000, 'front', 8));
        $this->assertSame(6.00, $this->phi->calExtraFee(3, 40000, 'front'));
        // Tier khac cua cung product chua khai -> khong bi anh huong
        $this->assertSame(0.00, $this->phi->calExtraFee(5, 40000, 'front', 7));
    }

    public function test_phi_mui_product_theo_khoang_va_vuot_tran(): void
    {
        $this->phiProduct(7, 'stitch', 0, 15000, 0);
        $this->phiProduct(7, 'stitch', 15001, 30000, 4);
        $this->phiProduct(7, 'stitch', 30001, 30000 + 20000, 9, 'back'); // rieng mat sau

        $this->assertSame(0.00, $this->phi->calExtraFee(3, 12000, 'front', 7));
        $this->assertSame(4.00, $this->phi->calExtraFee(3, 20000, 'front', 7));
        $this->assertSame(4.00, $this->phi->calExtraFee(3, 60000, 'front', 7)); // vuot tran -> muc cao nhat
        $this->assertSame(4.00, $this->phi->calExtraFee(3, 20000, 'back', 7));  // mat sau khong khop rieng -> chung
        $this->assertSame(9.00, $this->phi->calExtraFee(3, 40000, 'back', 7));
    }

    public function test_refund_va_no_design_va_theu_theo_product(): void
    {
        $this->phiProduct(7, 'refund', 0, 0, 0);          // khong hoan
        $this->phiProduct(7, 'no_design', null, null, 5);
        $this->phiProduct(7, 'embroidery', 0, null, 1.5, null, '3D');

        $this->assertSame(0.00, $this->phi->calRefundFee(3, 9000, 7));
        $this->assertSame(5.00, $this->phi->calNoDesignFee(3, 7));
        $this->assertSame(1.50, $this->phi->calEmbroideryFee(3, '3D', 5000, 7));
        // Loai theu product chua khai -> theo tier (khong co -> 0)
        $this->assertSame(0.00, $this->phi->calEmbroideryFee(3, 'Glitter', 5000, 7));
    }

    public function test_so_mau_theo_product(): void
    {
        $this->phiProduct(7, 'color', 0, 6, 0);
        $this->phiProduct(7, 'color', 7, 12, 1);

        $this->assertSame(1.00, $this->phi->calColorFee(3, 9, 'front', 7));
        $this->assertSame(1.00, $this->phi->calColorFee(3, 20, 'front', 7));
        $this->assertSame(0.00, $this->phi->calColorFee(3, 20, 'front', 8)); // tier chua khai
    }

    public function test_chep_phi_tier_xuong_product_giu_nguyen_gia(): void
    {
        Schema::dropIfExists('products');
        Schema::dropIfExists('tiers');
        Schema::create('products', function (Blueprint $t) { $t->id(); $t->string('name')->nullable(); $t->timestamps(); $t->softDeletes(); });
        Schema::create('tiers', function (Blueprint $t) { $t->id(); $t->integer('tier_id'); $t->string('name'); $t->timestamps(); });
        DB::table('products')->insert([['id' => 7, 'name' => 'Tee'], ['id' => 8, 'name' => 'Hoodie']]);
        DB::table('tiers')->insert([['tier_id' => 3, 'name' => 'Gold'], ['tier_id' => 5, 'name' => 'Silver']]);
        DB::table('color_fee')->insert(['tier_id' => 3, 'position' => null, 'min_colors' => 7, 'max_colors' => 12, 'amount' => 1]);
        $this->phiProduct(8, 'stitch', 0, null, 0); // product 8 da mien phi mui -> khong bi de

        $truoc = [];
        foreach ([0, 9000, 9999, 10000, 18000, 18001, 25001, 80000] as $mui) {
            $truoc[$mui] = [
                $this->phi->calExtraFee(3, $mui, 'front'), $this->phi->calRefundFee(3, $mui),
                $this->phi->calEmbroideryFee(3, '3D', $mui), $this->phi->calColorFee(3, $mui % 15, 'front'),
                $this->phi->calNoDesignFee(3), $this->phi->calNoDesignFee(5),
            ];
        }

        $this->artisan('fees:copy-tier-to-products')->assertSuccessful();
        $this->artisan('fees:copy-tier-to-products')->assertSuccessful(); // chay lai khong nhan doi

        foreach ($truoc as $mui => $gia) {
            $this->assertSame($gia, [
                $this->phi->calExtraFee(3, $mui, 'front', 7), $this->phi->calRefundFee(3, $mui, 7),
                $this->phi->calEmbroideryFee(3, '3D', $mui, 7), $this->phi->calColorFee(3, $mui % 15, 'front', 7),
                $this->phi->calNoDesignFee(3, 7), $this->phi->calNoDesignFee(5, 7),
            ], "lech o {$mui} mui");
        }
        $this->assertSame(0.00, $this->phi->calExtraFee(3, 80000, 'front', 8));
        $this->assertSame(1, DB::table('product_fees')->where(['product_id' => 7, 'fee_type' => 'refund'])->count());
        $this->assertSame(3, DB::table('product_fees')->where(['product_id' => 7, 'fee_type' => 'stitch'])->count());
    }
}
