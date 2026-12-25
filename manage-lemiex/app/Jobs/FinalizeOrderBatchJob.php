<?php

namespace App\Jobs;

use App\Models\Order;
use App\Models\Store;
use App\Services\FeeCalculationService;
use App\Services\OrderPricingService;
use App\Services\OrderProcessingService;
use App\Services\OrderService;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Log;
use RuntimeException;

class FinalizeOrderBatchJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $tries = 3;
    public int $timeout = 180;

    public function __construct(
        private readonly int $orderId,
        private readonly array $lineItems,
        private readonly int $tier,
        private readonly int $storeId,
        private readonly string $flow,
    ) {
    }

    public function handle(
        OrderService $orderService,
        OrderPricingService $pricingService,
        FeeCalculationService $feeService,
        OrderProcessingService $processingService,
    ): void {
        $order = Order::with('items')->findOrFail($this->orderId);
        $store = Store::with('user')->find($this->storeId);

        if ($this->flow === 'label_ship') {
            ProcessOrderLabelShip::backupShippingLabel($order);
            $order->refresh()->load('items');
            ProcessOrderLabelShip::postLabelConvert($order);
        }

        $productionResult = $orderService->createProductionRecords($order);
        if (!($productionResult['success'] ?? false) && !isset($productionResult['skipped'])) {
            throw new RuntimeException($productionResult['error'] ?? 'Could not create production records.');
        }

        $pricingResult = $pricingService->calculateOrderPricingWithDesign($order, $this->tier, $this->lineItems);
        if (!($pricingResult['success'] ?? false)) {
            throw new RuntimeException($pricingResult['error'] ?? 'Could not calculate order pricing.');
        }

        $pricingService->buildOrderPanel($order, $this->lineItems);
        $processingService->recalculateOrderFees($order, $feeService, $this->tier);
        $processingService->applyPanelConvertFees($order, $feeService);
        app(\App\Services\PanelOrderChargeService::class)->buildForOrder($order);

        $username = $store?->user?->username ?? 'Unknown';
        $suffix = $this->flow === 'seller_ship' ? ' (SELLER SHIP)' : '';
        $orderService->createTimeline(
            $order,
            'create order',
            "{$username} create {$order->order_stt} order{$suffix}"
        );

        NotifyItemNoteTelegram::dispatch($this->orderId, null, 'created');
        $order->update(['processing_status' => 'completed']);

        Log::info('Large order batch pipeline completed', [
            'order_id' => $this->orderId,
            'flow' => $this->flow,
            'items' => $order->items()->count(),
            'total_cost' => $order->fresh()->total_cost,
        ]);
    }

    public function failed(\Throwable $exception): void
    {
        Order::whereKey($this->orderId)->update(['processing_status' => 'failed']);
        // Khong ha don da SHIPPED ve on_hold
        Order::whereKey($this->orderId)
            ->where('fulfill_status', '!=', \App\Enums\OrderFulfillStatus::SHIPPED)
            ->update(['fulfill_status' => 'on_hold']);

        Log::error('Large order finalization failed permanently', [
            'order_id' => $this->orderId,
            'flow' => $this->flow,
            'error' => $exception->getMessage(),
        ]);
    }
}
