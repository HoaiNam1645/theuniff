<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class RetailReceiptItem extends Model
{
    protected $fillable = [
        'product_variant_id',
        'variant_id',
        'product_name',
        'color',
        'size',
        'quantity',
        'unit_price',
        'line_total',
    ];

    protected $casts = [
        'unit_price' => 'decimal:2',
        'line_total' => 'decimal:2',
    ];

    public function receipt(): BelongsTo
    {
        return $this->belongsTo(RetailReceipt::class, 'retail_receipt_id');
    }
}
