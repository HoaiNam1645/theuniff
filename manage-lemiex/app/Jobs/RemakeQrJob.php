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

/**
 * Sinh lai tem QR cho MOT don — chay nen.
 *
 * Vi sao la job: batch remake tung chay dong bo trong request; moi don vi
 * so luong ton ~1-2s goi dich vu QR (gio them doc JSON mau chi de in so kim),
 * vai chuc tem la vuot 60s va nginx tra 504 du PHP van chay tiep phia sau.
 * Xep hang moi don mot job thi request tra ve ngay, tem sinh dan trong nen.
 */
class RemakeQrJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public $tries = 2;
    public $timeout = 240;

    public function __construct(protected int $orderId)
    {
    }

    public function handle(OrderProcessingService $service): void
    {
        $order = Order::with('items')->find($this->orderId);

        if (!$order || $order->items->isEmpty()) {
            Log::warning('RemakeQrJob: don khong ton tai hoac khong co item', [
                'order_id' => $this->orderId,
            ]);
            return;
        }

        $itemIds = $order->items->pluck('id')->toArray();
        $ketQua = $service->createQRCodesForItems($order, $itemIds);

        $loi = collect($ketQua)->where('status', false)->count();
        Log::info('RemakeQrJob: xong', [
            'order_id' => $this->orderId,
            'items' => count($itemIds),
            'tem_loi' => $loi,
        ]);
    }
}
