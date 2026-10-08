<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PanelOrderCharge extends Model
{
    protected $fillable = [
        'order_id',
        'order_item_id',
        'seller_id',
        'panel_id',
        'type',
        'note',
        'amount',
        'panel_amount',
        'margin_amount',
        'status',
        'paid_at',
        'transaction_id',
    ];

    protected $casts = [
        'amount' => 'decimal:2',
        'panel_amount' => 'decimal:2',
        'margin_amount' => 'decimal:2',
        'status' => 'integer',
        'paid_at' => 'datetime',
    ];

    public const STATUS_PENDING = 0;
    public const STATUS_PAID = 1;

    public function order(): BelongsTo
    {
        return $this->belongsTo(Order::class);
    }

    public function orderItem(): BelongsTo
    {
        return $this->belongsTo(OrderItem::class);
    }

    public function seller(): BelongsTo
    {
        return $this->belongsTo(User::class, 'seller_id');
    }
}
