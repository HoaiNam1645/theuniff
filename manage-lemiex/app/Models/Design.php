<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Design extends Model
{
    /** Trang thai xu ly thiet ke (cot designs.status). Item chua co ban ghi Design = pending. */
    public const STATUS_PENDING = 1;
    public const STATUS_BOOKED = 2;
    public const STATUS_COMPLETED = 3;

    /** Ten trang thai <-> so luu trong DB. */
    public const STATUS_NAMES = [
        self::STATUS_PENDING => 'pending',
        self::STATUS_BOOKED => 'booked',
        self::STATUS_COMPLETED => 'completed',
    ];

    protected $fillable = [
        'user_id',
        'order_id',
        'item_id',
        'note',
        'total_price',
        'status',
    ];

    protected $casts = [
        'total_price' => 'decimal:2',
    ];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function order(): BelongsTo
    {
        return $this->belongsTo(Order::class);
    }

    public function orderItem(): BelongsTo
    {
        return $this->belongsTo(OrderItem::class, 'item_id');
    }

    public function items(): HasMany
    {
        return $this->hasMany(DesignItem::class);
    }

    public function images(): HasMany
    {
        return $this->hasMany(DesignImage::class);
    }
}
