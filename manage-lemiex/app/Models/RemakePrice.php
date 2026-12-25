<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** Gia ao khi remake theo product + size. */
class RemakePrice extends Model
{
    protected $fillable = ['product_id', 'size', 'price'];

    protected $casts = [
        'product_id' => 'integer',
        'price' => 'decimal:2',
    ];

    /** Gia remake cua mot variant; NULL = chua khai gia cho product/size nay. */
    public static function giaCho(?ProductVariant $variant): ?float
    {
        if (!$variant || !$variant->product_id || !$variant->size) {
            return null;
        }

        $gia = static::where('product_id', $variant->product_id)
            ->where('size', strtoupper(trim($variant->size)))
            ->value('price');

        return $gia === null ? null : (float) $gia;
    }
}
