<?php

namespace App\Jobs;

use App\Models\Order;
use App\Services\OrderService;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Log;
use RuntimeException;

class CreateOrderItemsChunkJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $tries = 3;
    public int $timeout = 120;

    public function __construct(
        private readonly int $orderId,
        private readonly array $lineItems,
        private readonly int $batchNumber,
        private readonly int $totalBatches,
    ) {
    }

    public function handle(OrderService $orderService): void
    {
        $order = Order::findOrFail($this->orderId);
        $marker = "batch_pipeline_create_{$this->batchNumber}";
        $result = $orderService->createOrderItemsWithDesign(
            $order,
            $this->lineItems,
            false,
            $marker,
        );

        if (!($result['success'] ?? false)) {
            throw new RuntimeException($result['message'] ?? 'Could not create order item batch.');
        }

        Log::info('Large order item batch created', [
            'order_id' => $this->orderId,
            'batch' => $this->batchNumber,
            'total_batches' => $this->totalBatches,
            'items' => count($this->lineItems),
            'skipped' => (bool) ($result['skipped'] ?? false),
        ]);
    }

    public function failed(\Throwable $exception): void
    {
        Order::whereKey($this->orderId)->update(['processing_status' => 'failed']);
        // Khong ha don da SHIPPED ve on_hold
        Order::whereKey($this->orderId)
            ->where('fulfill_status', '!=', \App\Enums\OrderFulfillStatus::SHIPPED)
            ->update(['fulfill_status' => 'on_hold']);

        Log::error('Large order item batch failed permanently', [
            'order_id' => $this->orderId,
            'batch' => $this->batchNumber,
            'error' => $exception->getMessage(),
        ]);
    }
}
