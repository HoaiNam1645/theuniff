<?php

namespace App\Jobs;

use App\Models\Order;
use App\Models\OrderItemMeta;
use App\Services\FeeCalculationService;
use App\Services\OrderProcessingService;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Log;
use RuntimeException;

class ProcessUpdatedPesChunkJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $tries = 3;
    public int $timeout = 240;

    public function __construct(
        private readonly int $orderId,
        private readonly array $targets,
        private readonly int $batchNumber,
        private readonly int $totalBatches,
    ) {
    }

    public function handle(
        OrderProcessingService $processingService,
        FeeCalculationService $feeService,
    ): void {
        $order = Order::with('seller.profile')->findOrFail($this->orderId);
        $tier = (int) ($order->seller?->profile?->private_seller ?? 0);

        $metas = collect($this->targets)->map(function ($target) {
            return OrderItemMeta::where('order_item_id', $target['item_id'])
                ->where('meta_key', $target['key'])
                ->first();
        })->filter()->unique('id')->values();

        if ($metas->isEmpty()) {
            throw new RuntimeException('No updated PES files were found for this batch.');
        }

        $result = $processingService->processConvertForMetas(
            $metas,
            $order,
            $feeService,
            $tier,
            OrderProcessingService::tinhLaiPhiKhiDoiPes($order), // Don da paid: thay PES khong doi gia
        );
        if (!($result['success'] ?? false)) {
            throw new RuntimeException($result['message'] ?? 'PES conversion failed.');
        }

        $itemIds = collect($this->targets)->pluck('item_id')->unique()->values()->all();
        $qrResults = $processingService->createQRCodesForItems($order, $itemIds);
        $failedQrCount = collect($qrResults)->where('status', false)->count();
        if ($failedQrCount > 0) {
            throw new RuntimeException("{$failedQrCount} QR code(s) failed.");
        }

        Log::info('Updated PES batch completed', [
            'order_id' => $this->orderId,
            'batch' => $this->batchNumber,
            'total_batches' => $this->totalBatches,
            'item_ids' => $itemIds,
        ]);
    }
}
