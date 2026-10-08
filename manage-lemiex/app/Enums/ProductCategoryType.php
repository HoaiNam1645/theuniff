<?php

namespace App\Enums;

class ProductCategoryType
{
    const EMBROIDERY = 'embroidery';
    const PRINT = 'print';

    public static function all(): array
    {
        return [
            self::EMBROIDERY,
            self::PRINT,
        ];
    }

    public static function labels(): array
    {
        return [
            self::EMBROIDERY => 'Embroidery (Thêu)',
            self::PRINT => 'Print (In)',
        ];
    }

    public static function getLabel(string $type): string
    {
        return self::labels()[$type] ?? $type;
    }
}
