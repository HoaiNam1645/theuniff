<?php

namespace Tests\Feature;

use App\Exceptions\ShippedOrderLockedException;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\User;
use App\Services\OrderItemService;
use App\Services\OrderService;
use App\Services\ProductionService;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class ShippedOrderLockTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        Schema::create('orders', function (Blueprint $table) {
            $table->unsignedBigInteger('id')->primary();
            $table->string('fulfill_status')->nullable();
            $table->string('processing_status')->nullable();
            $table->string('note')->nullable();
            $table->timestamps();
            $table->softDeletes();
        });
        Schema::create('order_items', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('order_id');
            $table->string('product_name')->nullable();
            $table->boolean('status')->default(false);
            $table->timestamps();
            $table->softDeletes();
        });
        Schema::create('productions', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('order_item_id');
            $table->timestamps();
        });
    }

    protected function tearDown(): void
    {
        Schema::dropIfExists('productions');
        Schema::dropIfExists('order_items');
        Schema::dropIfExists('orders');
        parent::tearDown();
    }

    private function dangNhap(?string $role): void
    {
        if ($role === null) {
            Auth::forgetUser();
            return;
        }
        $user = new User();
        $user->id = 99;
        $user->setRelation('role', (object) ['name' => $role]);
        Auth::setUser($user);
    }

    private function taoDon(string $status): Order
    {
        $order = new Order();
        $order->fulfill_status = $status;
        $order->save();
        return $order->fresh();
    }

    public function test_non_admin_cannot_move_shipped_order(): void
    {
        $order = $this->taoDon('shipped');

        foreach (['Staff', 'HR', 'Seller', null] as $role) {
            $this->dangNhap($role);
            try {
                $order->update(['fulfill_status' => 'cancelled']);
                $this->fail("Role " . var_export($role, true) . " should be blocked");
            } catch (ShippedOrderLockedException) {
                $order->refresh();
            }
            $this->assertSame('shipped', $order->fulfill_status);
        }
    }

    public function test_admin_can_move_shipped_order(): void
    {
        $order = $this->taoDon('shipped');
        $this->dangNhap('Admin');

        $order->update(['fulfill_status' => 'return_to_support']);

        $this->assertSame('return_to_support', $order->fresh()->fulfill_status);
    }

    public function test_non_status_fields_on_shipped_order_still_editable(): void
    {
        $order = $this->taoDon('shipped');
        $this->dangNhap('Staff');

        $order->update(['note' => 'ok']);

        $this->assertSame('ok', $order->fresh()->note);
    }

    public function test_other_statuses_are_not_locked(): void
    {
        $order = $this->taoDon('confirm');
        $this->dangNhap('Staff');

        $order->update(['fulfill_status' => 'producing']);

        $this->assertSame('producing', $order->fresh()->fulfill_status);
    }

    public function test_job_hold_helper_skips_shipped_but_keeps_other_fields(): void
    {
        $this->dangNhap(null);
        $shipped = $this->taoDon('shipped');
        $confirm = $this->taoDon('confirm');

        $shipped->chuyenOnHoldNeuChuaShip(['processing_status' => 'failed']);
        $confirm->chuyenOnHoldNeuChuaShip(['processing_status' => 'failed']);

        $this->assertSame('shipped', $shipped->fresh()->fulfill_status);
        $this->assertSame('failed', $shipped->fresh()->processing_status);
        $this->assertSame('on_hold', $confirm->fresh()->fulfill_status);
    }

    public function test_non_admin_qc_reject_on_shipped_order_returns_forbidden(): void
    {
        $order = $this->taoDon('shipped');
        $item = new OrderItem();
        $item->order_id = $order->id;
        $item->product_name = 'Test item';
        $item->save();
        $this->dangNhap('QC');

        $service = new OrderItemService(
            \Mockery::mock(ProductionService::class),
            \Mockery::mock(OrderService::class)
        );
        $result = $service->qcRejectItem($item->id);

        $this->assertFalse($result['success']);
        $this->assertSame(403, $result['code']);
        $this->assertSame('shipped', $order->fresh()->fulfill_status);
    }
}
