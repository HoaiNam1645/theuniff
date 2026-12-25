<?php

namespace App\Services;

use App\Models\Order;
use App\Models\Timeline;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Log;

class OrderPaymentTimelineService
{
    private const ACTION_PAYMENT_BLOCKED = 'payment blocked';
    private const DEDUPE_HOURS = 6;

    public function recordBlocked(Order $order, string $reason, array $context = []): void
    {
        $note = $this->buildNote($reason, $context);

        $exists = Timeline::where('object', 'order')
            ->where('object_id', $order->id)
            ->where('action', self::ACTION_PAYMENT_BLOCKED)
            ->where('note', $note)
            ->where('created_at', '>=', now()->subHours(self::DEDUPE_HOURS))
            ->exists();

        if ($exists) {
            return;
        }

        try {
            Timeline::create([
                'object' => 'order',
                'object_id' => $order->id,
                'owner_id' => null,
                'action' => self::ACTION_PAYMENT_BLOCKED,
                'note' => $note,
            ]);
        } catch (\Throwable $e) {
            Log::warning('Could not create payment blocked timeline', [
                'order_id' => $order->id,
                'reason' => $reason,
                'error' => $e->getMessage(),
            ]);
        }
    }

    private function buildNote(string $reason, array $context): string
    {
        $note = "Auto-payment blocked: {$reason}";

        $details = array_filter([
            'missing' => $this->listText(Arr::get($context, 'missing')),
            'status' => Arr::get($context, 'status'),
            'seller' => Arr::get($context, 'seller'),
            'wallet' => $this->money(Arr::get($context, 'wallet_balance')),
            'max debit' => $this->money(Arr::get($context, 'max_debit')),
            'order total' => $this->money(Arr::get($context, 'total_cost')),
            'shortage' => $this->money(Arr::get($context, 'shortage')),
            'error' => Arr::get($context, 'error'),
        ], fn ($value) => $value !== null && $value !== '');

        if (!empty($details)) {
            $note .= ' | ' . collect($details)
                ->map(fn ($value, $key) => "{$key}: {$value}")
                ->implode('; ');
        }

        return mb_substr($note, 0, 1000);
    }

    private function listText($value): ?string
    {
        if (is_array($value)) {
            return implode(', ', array_slice($value, 0, 10)) . (count($value) > 10 ? ', ...' : '');
        }

        return $value !== null ? (string) $value : null;
    }

    private function money($value): ?string
    {
        if ($value === null || $value === '') {
            return null;
        }

        return '$' . number_format((float) $value, 2);
    }
}
