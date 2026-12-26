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
 * Send ONE Telegram message when an order carries a note, to the same group used for
 * per-item notes (see NotifyItemNoteTelegram).
 *
 * Dispatched after an order is created (any flow) and after an update that changed the
 * order note. Silently no-ops when the telegram config is missing or the note is empty.
 *
 * Message format:
 *   Xin chào, đơn {order} có note :
 *   - nội dung note: {note}
 */
class NotifyOrderNoteTelegram implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public $tries = 3;
    public $timeout = 30;

    protected int $orderId;

    /** 'created' | 'updated' — for logging context only. */
    protected string $context;

    public function __construct(int $orderId, string $context = 'created')
    {
        $this->orderId = $orderId;
        $this->context = $context;
    }

    public function handle(): void
    {
        $botToken = config('services.telegram.bot_token');
        // Falls back to the item-note group so both note types land together by default.
        $chatId = config('services.telegram.order_note_chat_id')
            ?: config('services.telegram.item_note_chat_id');
        $threadId = config('services.telegram.order_note_thread_id')
            ?: config('services.telegram.item_note_thread_id');

        if (!$botToken || !$chatId) {
            Log::warning('Telegram order-note config missing', [
                'has_bot_token' => !empty($botToken),
                'has_chat_id' => !empty($chatId),
            ]);
            return;
        }

        $order = Order::find($this->orderId);
        if (!$order) {
            return;
        }

        $note = trim((string) ($order->note ?? ''));
        if ($note === '') {
            return; // nothing to announce
        }

        $orderLabel = (string) $order->id;
        $text = "Xin chào, đơn {$orderLabel} có note :\n- nội dung note: {$note}";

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
                Log::error('Telegram order-note send failed', [
                    'order_id' => $order->id,
                    'context' => $this->context,
                    'status' => $response->status(),
                    'response' => $response->body(),
                ]);
            }
        } catch (\Throwable $e) {
            Log::error('Telegram order-note exception', [
                'order_id' => $order->id,
                'context' => $this->context,
                'error' => $e->getMessage(),
            ]);
        }
    }
}
