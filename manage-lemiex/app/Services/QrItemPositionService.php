<?php

namespace App\Services;

use App\Models\OrderItemMeta;

class QrItemPositionService
{
    private const POSITIONS = [
        'front' => 'FRONT',
        'back' => 'BACK',
        'sleeve_left' => 'LEFT SLEEVE',
        'sleeve_right' => 'RIGHT SLEEVE',
    ];

    public static function labels(int $orderItemId): string
    {
        $metaKeys = OrderItemMeta::query()
            ->where('order_item_id', $orderItemId)
            ->whereNotNull('meta_value')
            ->where('meta_value', '<>', '')
            ->pluck('meta_key')
            ->all();

        $labels = [];
        foreach (self::POSITIONS as $position => $label) {
            $hasPosition = collect($metaKeys)->contains(
                fn ($key) => $key === $position || str_starts_with($key, $position . '_')
            );

            if ($hasPosition) {
                $labels[] = $label;
            }
        }

        return implode(' / ', $labels);
    }
}
