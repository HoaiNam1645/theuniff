<?php

namespace Tests\Feature;

use App\Services\FeeCalculationService;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class ProductFeeCalculationTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        Schema::create('product_fees', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('product_id');
            $table->integer('tier_id');
            $table->string('fee_type');
            $table->string('position')->nullable();
            $table->string('embroidery_type')->nullable();
            $table->unsignedInteger('min_value')->nullable();
            $table->unsignedInteger('max_value')->nullable();
            $table->decimal('amount', 10, 2);
            $table->timestamps();
        });

        Schema::create('extra_fee', function (Blueprint $table): void {
            $table->id();
            $table->integer('tier_id');
            $table->unsignedBigInteger('product_id')->nullable();
            $table->string('position')->nullable();
            $table->unsignedInteger('min_stitch');
            $table->unsignedInteger('max_stitch');
            $table->decimal('amount', 10, 2);
            $table->timestamps();
        });

        Schema::create('color_fee', function (Blueprint $table): void {
            $table->id();
            $table->integer('tier_id');
            $table->string('position')->nullable();
            $table->unsignedInteger('min_colors');
            $table->unsignedInteger('max_colors');
            $table->decimal('amount', 10, 2);
            $table->timestamps();
        });
    }

    protected function tearDown(): void
    {
        Schema::dropIfExists('color_fee');
        Schema::dropIfExists('extra_fee');
        Schema::dropIfExists('product_fees');

        parent::tearDown();
    }

    public function test_product_stitch_fee_takes_precedence_over_tier_fee(): void
    {
        DB::table('extra_fee')->insert([
            'tier_id' => 3,
            'product_id' => null,
            'position' => null,
            'min_stitch' => 0,
            'max_stitch' => 50000,
            'amount' => 20000,
        ]);
        DB::table('product_fees')->insert([
            'product_id' => 17,
            'tier_id' => 3,
            'fee_type' => 'stitch',
            'position' => 'front',
            'min_value' => 0,
            'max_value' => 50000,
            'amount' => 12000,
        ]);

        $service = app(FeeCalculationService::class);

        $this->assertSame(12000.0, $service->calExtraFee(3, 25000, 'front', 17));
        $this->assertSame(20000.0, $service->calExtraFee(3, 25000, 'front', 99));
    }

    public function test_product_color_fee_can_explicitly_make_a_product_free(): void
    {
        DB::table('color_fee')->insert([
            'tier_id' => 3,
            'position' => null,
            'min_colors' => 1,
            'max_colors' => 10,
            'amount' => 10000,
        ]);
        DB::table('product_fees')->insert([
            'product_id' => 17,
            'tier_id' => 3,
            'fee_type' => 'color',
            'position' => null,
            'min_value' => 1,
            'max_value' => 10,
            'amount' => 0,
        ]);

        $service = app(FeeCalculationService::class);

        $this->assertSame(0.0, $service->calColorFee(3, 5, 'front', 17));
        $this->assertSame(10000.0, $service->calColorFee(3, 5, 'front', 99));
    }
}
