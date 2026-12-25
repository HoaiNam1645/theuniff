<?php

namespace App\Services;

class QrStyleService
{
    private const SHORT_NAMES = [
        'T-Shirt comfort' => 'Comfort',
        'SkinnyTumbler' => 'Tumbler',
        'Knit Christmas Stocking' => 'KH09',
        'Embroidered Ornament' => 'Ornament',
        'Dog Xmas Stocking KH08' => 'KH08',
        'Velvet Xmas Stocking KH07' => 'KH07',
        'Port Authority Alpine Pom Beanie C991' => 'C991',
        'Baby Knit Romper' => 'Romper',
    ];

    public static function shortName(?string $style): string
    {
        $style = trim($style ?? '');

        if ($style === '') {
            return 'Unknown';
        }

        return self::SHORT_NAMES[$style] ?? $style;
    }
}
