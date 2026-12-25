<?php

namespace App\Jobs;

use App\Models\Order;
use App\Models\OrderItem;
use App\Models\OrderItemMeta;
use App\Models\OrderMeta;
use App\Services\FeeCalculationService;
use App\Services\OrderProcessingService;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Log;
use RuntimeException;

class ProcessOrderItemsChunkJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $tries = 3;
    public int $timeout = 240;

    public function __construct(
        private readonly int $orderId,
        private readonly int $offset,
        private readonly int $limit,
        private readonly int $tier,
        private readonly int $batchNumber,
        private readonly int $totalBatches,
    ) {
    }

    public function handle(
        OrderProcessingService $processingService,
        FeeCalculationService $feeService,
    ): void {
        $marker = "batch_pipeline_process_{$this->batchNumber}";
        if (OrderMeta::where('object_id', $this->orderId)->where('meta_key', $marker)->exists()) {
            return;
        }

        $order = Order::findOrFail($this->orderId);
        $itemIds = OrderItem::where('order_id', $this->orderId)
            ->orderBy('id')
            ->offset($this->offset)
            ->limit($this->limit)
            ->pluck('id')
            ->all();

        if (count($itemIds) !== $this->limit) {
            throw new RuntimeException('Order item batch is incomplete.');
        }

        $metas = OrderItemMeta::whereIn('order_item_id', $itemIds)
            ->whereIn('meta_key', ['front', 'back', 'sleeve_left', 'sleeve_right', 'neck'])
            ->get();

        if (\App\Services\EmbConvService::enabled()) {
            // LUONG EMB (thu nghiem): chi doc so mui tu EMB cho lo nay; phi tinh mot lan
            // o FinalizeOrderBatchJob (recalculateOrderFees doc lai so mui o dong _emb).
            $processingService->processEmb($order, $feeService, $this->tier, $itemIds, false);
        } elseif ($metas->isNotEmpty()) {
            $result = $processingService->processConvertForMetas(
                $metas,
                $order,
                $feeService,
                $this->tier,
                false,
            );

            if (!($result['success'] ?? false)) {
                throw new RuntimeException($result['message'] ?? 'PES conversion failed.');
            }
        }

        $qrResults = $processingService->createQRCodesForItems($order, $itemIds);
        $failedQrCount = collect($qrResults)->where('status', false)->count();
        if ($failedQrCount > 0) {
            throw new RuntimeException("{$failedQrCount} QR code(s) failed in batch.");
        }

        OrderMeta::updateOrCreate(
            ['object_id' => $this->orderId, 'meta_key' => $marker],
            ['meta_value' => now()->toISOString()]
        );

        Log::info('Large order processing batch completed', [
            'order_id' => $this->orderId,
            'batch' => $this->batchNumber,
            'total_batches' => $this->totalBatches,
            'item_ids' => $itemIds,
        ]);
    }

    public function failed(\Throwable $exception): void
    {
        Order::whereKey($this->orderId)->update(['processing_status' => 'failed']);
        // Khong ha don da SHIPPED ve on_hold
        Order::whereKey($this->orderId)
            ->where('fulfill_status', '!=', \App\Enums\OrderFulfillStatus::SHIPPED)
            ->update(['fulfill_status' => 'on_hold']);

        Log::error('Large order processing batch failed permanently', [
            'order_id' => $this->orderId,
            'batch' => $this->batchNumber,
            'error' => $exception->getMessage(),
        ]);
    }
}
