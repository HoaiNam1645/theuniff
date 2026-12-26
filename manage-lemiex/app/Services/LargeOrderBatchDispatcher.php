<?php

namespace App\Services;

use App\Jobs\CreateOrderItemsChunkJob;
use App\Jobs\FinalizeOrderBatchJob;
use App\Jobs\ProcessOrderItemsChunkJob;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\OrderMeta;
use App\Models\Production;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\Log;

class LargeOrderBatchDispatcher
{
    public const ITEMS_PER_BATCH = 4;

    public function shouldBatch(array $lineItems): bool
    {
        return $this->countUnits($lineItems) > self::ITEMS_PER_BATCH;
    }

    public function dispatch(
        Order $order,
        array $lineItems,
        int $tier,
        int $storeId,
        string $flow,
        OrderService $orderService
    ): void {
        $unitItems = $this->expandToUnitItems($lineItems);
        $chunks = array_chunk($unitItems, self::ITEMS_PER_BATCH);

        $existingItemIds = OrderItem::where('order_id', $order->id)->pluck('id');
        $productionStarted = $existingItemIds->isNotEmpty() && (
            OrderItem::whereIn('id', $existingItemIds)->where('status', true)->exists()
            || Production::whereIn('order_item_id', $existingItemIds)->where('status', 'mapped')->exists()
        );
        if ($productionStarted) {
            throw new \RuntimeException(
                'Cannot rebuild a large order after production has started; recover only the missing items.'
            );
        }

        $orderService->deleteOldOrderItems($order->id);
        OrderMeta::where('object_id', $order->id)
            ->where('meta_key', 'like', 'batch_pipeline_%')
            ->delete();

        $jobs = [];
        foreach ($chunks as $index => $chunk) {
            $batchNumber = $index + 1;
            $jobs[] = new CreateOrderItemsChunkJob(
                $order->id,
                $chunk,
                $batchNumber,
                count($chunks),
            );
        }

        foreach ($chunks as $index => $chunk) {
            $jobs[] = new ProcessOrderItemsChunkJob(
                $order->id,
                $index * self::ITEMS_PER_BATCH,
                count($chunk),
                $tier,
                $index + 1,
                count($chunks),
            );
        }

        $jobs[] = new FinalizeOrderBatchJob(
            $order->id,
            $lineItems,
            $tier,
            $storeId,
            $flow,
        );

        $order->update(['processing_status' => 'processing']);
        Bus::chain($jobs)->dispatch();

        Log::info('Large order batch pipeline dispatched', [
            'order_id' => $order->id,
            'flow' => $flow,
            'items' => count($unitItems),
            'batch_size' => self::ITEMS_PER_BATCH,
            'batches' => count($chunks),
            'jobs' => count($jobs),
        ]);
    }

    private function countUnits(array $lineItems): int
    {
        return (int) collect($lineItems)->sum(fn ($item) => max(1, (int) ($item['quantity'] ?? 1)));
    }

    private function expandToUnitItems(array $lineItems): array
    {
        $units = [];

        foreach ($lineItems as $item) {
            $quantity = max(1, (int) ($item['quantity'] ?? 1));
            $externalItemId = $item['external_item_id'] ?? null;

            for ($index = 0; $index < $quantity; $index++) {
                $unit = $item;
                $unit['quantity'] = 1;
                $unit['_skip_source_cleanup'] = true;
                $unit['external_item_id'] = $externalItemId
                    ? ($quantity > 1 ? $externalItemId . '-' . ($index + 1) : $externalItemId)
                    : null;
                $units[] = $unit;
            }
        }

        return $units;
    }
}
