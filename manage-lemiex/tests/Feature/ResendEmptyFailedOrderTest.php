<?php

namespace Tests\Feature;

use App\Models\Order;
use App\Services\OrderService;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class ResendEmptyFailedOrderTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        Schema::create('orders', function (Blueprint $t) {
            $t->unsignedBigInteger('id')->primary();
            $t->string('ref_id')->nullable()->unique();
            $t->string('fulfill_status')->nullable();
            $t->string('processing_status')->nullable();
            $t->string('payment_status')->nullable();
            $t->string('order_stt')->nullable();
            $t->timestamps();
            $t->softDeletes();
        });
        Schema::create('order_items', function (Blueprint $t) {
            $t->id();
            $t->unsignedBigInteger('order_id');
            $t->timestamps();
            $t->softDeletes();
        });
    }

    protected function tearDown(): void
    {
        Schema::dropIfExists('order_items');
        Schema::dropIfExists('orders');
        parent::tearDown();
    }

    private function goiIdempotency(string $ref): void
    {
        app(OrderService::class)->thayDonRongLoi(Order::where('ref_id', $ref)->first());
    }

    public function test_empty_failed_order_is_renamed_and_soft_deleted(): void
    {
        $old = Order::create(['ref_id' => 'R1', 'fulfill_status' => 'on_hold', 'processing_status' => 'failed', 'payment_status' => 'pending']);

        $this->goiIdempotency('R1');

        $old = Order::withTrashed()->find($old->id);
        $this->assertSame('R1_failed_' . $old->id, $old->ref_id);
        $this->assertNotNull($old->deleted_at);
    }

    public function test_order_with_items_still_conflicts(): void
    {
        $old = Order::create(['ref_id' => 'R2', 'fulfill_status' => 'on_hold', 'processing_status' => 'failed', 'payment_status' => 'pending']);
        \DB::table('order_items')->insert(['order_id' => $old->id]);

        $this->goiIdempotency('R2');

        $this->assertSame('R2', Order::find($old->id)->ref_id);
    }

    public function test_paid_or_not_failed_order_is_kept(): void
    {
        $paid = Order::create(['ref_id' => 'R3', 'processing_status' => 'failed', 'payment_status' => 'paid']);
        $ok = Order::create(['ref_id' => 'R4', 'processing_status' => 'completed', 'payment_status' => 'pending']);

        $this->goiIdempotency('R3');
        $this->goiIdempotency('R4');

        $this->assertSame('R3', Order::find($paid->id)->ref_id);
        $this->assertSame('R4', Order::find($ok->id)->ref_id);
    }
}
