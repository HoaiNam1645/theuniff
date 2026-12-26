<?php

namespace App\Jobs;

use App\Models\Order;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/**
 * Send ONE Telegram message per order item that carries a note, to a dedicated group.
 *
 * Dispatched after an order is created (all items that have a note) or updated (pass the ids of
 * the items whose note changed). Silently no-ops when the telegram config is missing.
 *
 * Message format (per item):
 *   Xin chào, đơn {order} có note ở item {item} :
 *   - nội dung note: {note}
 */
class NotifyItemNoteTelegram implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public $tries = 3;
    public $timeout = 30;

    protected int $orderId;

    /** @var array<int>|null Only notify these item ids; null = every item that has a note. */
    protected ?array $itemIds;

    /** 'created' | 'updated' — for logging context only. */
    protected string $context;

    public function __construct(int $orderId, ?array $itemIds = null, string $context = 'created')
    {
        $this->orderId = $orderId;
        $this->itemIds = $itemIds;
        $this->context = $context;
    }

    public function handle(): void
    {
        $botToken = config('services.telegram.bot_token');
        $chatId = config('services.telegram.item_note_chat_id');
        $threadId = config('services.telegram.item_note_thread_id');

        if (!$botToken || !$chatId) {
            Log::warning('Telegram item-note config missing', [
                'has_bot_token' => !empty($botToken),
                'has_chat_id' => !empty($chatId),
            ]);
            return;
        }

        $order = Order::with(['items.productVariant:id,variant_id,style,color,size'])->find($this->orderId);
        if (!$order) {
            return;
        }

        $orderLabel = (string) $order->id;

        foreach ($order->items as $item) {
            // Restrict to the requested items (update flow); null = all items.
            if ($this->itemIds !== null && !in_array((int) $item->id, $this->itemIds, true)) {
                continue;
            }

            $note = trim((string) ($item->note ?? ''));
            if ($note === '') {
                continue; // only items that actually carry a note
            }

            $itemLabel = $this->itemLabel($item);
            $text = "Xin chào, đơn {$orderLabel} có note ở item {$itemLabel} :\n- nội dung note: {$note}";

            try {
                $payload = [
                    'chat_id' => $chatId,
                    'text' => $text,
                    'disable_web_page_preview' => true,
                ];

                if ($threadId) {
                    $payload['message_thread_id'] = (int) $threadId;
                }

                $response = Http::timeout(10)->post(
                    "https://api.telegram.org/bot{$botToken}/sendMessage",
                    $payload
                );

                if (!$response->successful()) {
                    Log::error('Telegram item-note send failed', [
                        'order_id' => $order->id,
                        'item_id' => $item->id,
                        'context' => $this->context,
                        'status' => $response->status(),
                        'response' => $response->body(),
                    ]);
                }
            } catch (\Throwable $e) {
                Log::error('Telegram item-note exception', [
                    'order_id' => $order->id,
                    'item_id' => $item->id,
                    'error' => $e->getMessage(),
                ]);
            }
        }
    }

    /**
     * Human-readable item label: "Product · Color Size · #ExternalId" (falls back gracefully).
     */
    protected function itemLabel($item): string
    {
        $parts = [];

        if (!empty($item->product_name)) {
            $parts[] = $item->product_name;
        }

        $variant = $item->productVariant;
        $variantBits = array_filter([$variant->color ?? null, $variant->size ?? null]);
        if (!empty($variantBits)) {
            $parts[] = implode(' ', $variantBits);
        } elseif (!empty($item->variant_id)) {
            $parts[] = $item->variant_id;
        }

        if (!empty($item->external_item_id)) {
            $parts[] = '#' . $item->external_item_id;
        }

        return $parts ? implode(' · ', $parts) : ('item ' . $item->id);
    }
}
