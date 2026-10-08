<?php

namespace App\Enums;

use App\Enums\ProductCategoryType;

class OrderType
{
    // Embroidery types
    const SHIRT = 'Shirt';
    const POSTER = 'Poster';
    const COTTON_TOTE_BAG = 'Cotton tote bag';
    const JUTE_TOTE_BAG = 'Jute Tote Bag';

    // Print types (Tumbler/Mug)
    const TUMBLER = 'Tumbler';

    public static function all(): array
    {
        return [
            self::SHIRT,
            self::POSTER,
            self::COTTON_TOTE_BAG,
            self::JUTE_TOTE_BAG,
            self::TUMBLER,
        ];
    }

    public static function embroideryTypes(): array
    {
        return [
            self::SHIRT,
            self::POSTER,
            self::COTTON_TOTE_BAG,
            self::JUTE_TOTE_BAG,
        ];
    }

    public static function printTypes(): array
    {
        return [
            self::TUMBLER,
        ];
    }

    public static function isEmbroidery(string $type): bool
    {
        return in_array($type, self::embroideryTypes());
    }

    public static function isPrint(string $type): bool
    {
        return in_array($type, self::printTypes());
    }

    /**
     * Decoration channel an order of this type is placed in.
     *
     * Used as the fallback when a product supports BOTH channels and the variant
     * alone cannot say which one was ordered.
     */
    public static function decorationMethod(?string $type): string
    {
        return $type !== null && self::isPrint($type)
            ? ProductCategoryType::PRINT
            : ProductCategoryType::EMBROIDERY;
    }
}
