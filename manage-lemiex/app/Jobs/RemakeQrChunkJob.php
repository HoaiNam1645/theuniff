<?php

namespace App\Jobs;

use App\Models\Order;
use App\Services\OrderProcessingService;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Log;
use RuntimeException;

class RemakeQrChunkJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $tries = 3;
    public int $timeout = 120;

    public function __construct(
        private readonly int $orderId,
        private readonly array $itemIds,
        private readonly int $batchNumber,
        private readonly int $totalBatches,
    ) {
    }

    public function handle(OrderProcessingService $service): void
    {
        $order = Order::findOrFail($this->orderId);
        $results = $service->createQRCodesForItems($order, $this->itemIds);
        $failed = collect($results)->where('status', false)->count();

        if ($failed > 0) {
            throw new RuntimeException("{$failed} QR code(s) failed.");
        }

        Log::info('Remake QR batch completed', [
            'order_id' => $this->orderId,
            'batch' => $this->batchNumber,
            'total_batches' => $this->totalBatches,
            'item_ids' => $this->itemIds,
        ]);
    }
}
