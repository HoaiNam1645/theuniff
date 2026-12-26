<?php

namespace App\Jobs;

use App\Models\Order;
use App\Models\TelegramOrderMessage;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/**
 * Send a Telegram notification to a dedicated group when a watched seller
 * (e.g. seller IDs 42, 43) successfully creates a new order.
 *
 * The message carries a "👁 Xem đơn" button. Tapping it opens the order and,
 * via TelegramController@markOrderSeen, edits this message to "( Đã xem )".
 *
 * Dispatched from OrderController@createOrder after a successful creation.
 * It self-filters by seller, so it is safe to dispatch for every new order.
 */
class NotifyNewOrderTelegram implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public $tries = 3;
    public $timeout = 30;

    protected int $orderId;

    public function __construct(int $orderId)
    {
        $this->orderId = $orderId;
    }

    public function handle(): void
    {
        $botToken = config('services.telegram.bot_token');
        $chatId = config('services.telegram.new_order_chat_id');
        $threadId = config('services.telegram.new_order_thread_id');

        if (!$botToken || !$chatId) {
            Log::warning('Telegram new-order config missing', [
                'has_bot_token' => !empty($botToken),
                'has_chat_id' => !empty($chatId),
            ]);
            return;
        }

        $order = Order::with('seller')->find($this->orderId);

        // Only notify for watched sellers; silently skip everyone else.
        if (!$order || !in_array((int) $order->seller_id, $this->targetSellerIds(), true)) {
            return;
        }

        $seller = $order->seller;
        $username = $seller->username ?? $seller->email ?? ('#' . $order->seller_id);
        $orderUrl = $this->orderUrl($order->id);

        try {
            $payload = [
                'chat_id' => $chatId,
                'text' => "🆕 Có đơn hàng mới của {$username}\n{$orderUrl}",
                'disable_web_page_preview' => true,
                'reply_markup' => json_encode([
                    'inline_keyboard' => [[
                        [
                            'text' => "Xem đơn #{$order->id}",
                            'url' => route('telegram.order.seen', ['order' => $order->id]),
                        ],
                    ]],
                ]),
            ];

            if ($threadId) {
                $payload['message_thread_id'] = (int) $threadId;
            }

            $response = Http::timeout(10)
                ->post("https://api.telegram.org/bot{$botToken}/sendMessage", $payload);

            if (!$response->successful()) {
                Log::error('Telegram new-order send failed', [
                    'order_id' => $order->id,
                    'status' => $response->status(),
                    'response' => $response->body(),
                ]);
                return;
            }

            // Remember the message so the button can edit it to "( Đã xem )" later.
            $messageId = data_get($response->json(), 'result.message_id');
            if ($messageId) {
                TelegramOrderMessage::create([
                    'order_id' => $order->id,
                    'chat_id' => (string) $chatId,
                    'message_id' => $messageId,
                ]);
            }
        } catch (\Throwable $e) {
            Log::error('Telegram new-order exception', [
                'order_id' => $order->id,
                'error' => $e->getMessage(),
            ]);
        }
    }

    /**
     * Watched seller IDs, configurable via TELEGRAM_NEW_ORDER_SELLER_IDS
     * (comma separated). Defaults to 42, 43 and 45 (seller_vananh).
     *
     * @return array<int>
     */
    protected function targetSellerIds(): array
    {
        $raw = (string) config('services.telegram.new_order_seller_ids', '42,43,45');

        return collect(explode(',', $raw))
            ->map(fn ($id) => (int) trim($id))
            ->filter()
            ->unique()
            ->values()
            ->all();
    }

    protected function orderUrl(int $orderId): string
    {
        $base = rtrim(env('FRONTEND_URL', 'https://manage.lemiex.us'), '/');

        return "{$base}/orders?order_id={$orderId}";
    }
}
