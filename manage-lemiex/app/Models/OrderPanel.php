<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class OrderPanel extends Model
{
    protected $fillable = [
        'order_id',
        'seller_panel_id',
        'print_cost',
        'shipping_cost',
        'priority_fee',
        'extra_fee',
        'refund_fee',
        'embroidery_fee',
        'total_cost',
        'paid_cost',
    ];

    protected $casts = [
        'print_cost' => 'decimal:2',
        'shipping_cost' => 'decimal:2',
        'priority_fee' => 'decimal:2',
        'extra_fee' => 'decimal:2',
        'refund_fee' => 'decimal:2',
        'embroidery_fee' => 'decimal:2',
        'total_cost' => 'decimal:2',
        'paid_cost' => 'decimal:2',
    ];

    public function order(): BelongsTo
    {
        return $this->belongsTo(Order::class);
    }

    public function sellerPanel(): BelongsTo
    {
        return $this->belongsTo(SellerPanel::class);
    }
}
