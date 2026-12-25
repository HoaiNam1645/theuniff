<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class OrderItemRemake extends Model
{
    protected $fillable = [
        'order_id',
        'order_item_id',
        'item_number',
        'variant_id',
        'track_url',
        'mockup_url',
        'quantity',
        'style',
        'color',
        'size',
        'operator_id',
        'error_source',
        'responsible_name',
        'garment_source',
        'reported_by',
        'position',
        'reason',
        'status',
        'unit_price',
        'price',
        'workflow_snapshot',
    ];

    protected $casts = [
        'quantity' => 'decimal:2',
        'unit_price' => 'decimal:2',
        'price' => 'decimal:2',
        'workflow_snapshot' => 'array',
    ];

    public function order(): BelongsTo
    {
        return $this->belongsTo(Order::class);
    }

    public function orderItem(): BelongsTo
    {
        return $this->belongsTo(OrderItem::class);
    }

    public function operator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'operator_id');
    }

    public function reporter(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reported_by');
    }
}
