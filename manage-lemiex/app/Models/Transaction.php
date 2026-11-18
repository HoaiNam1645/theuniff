<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;

class Transaction extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'seller_id',
        'order_id',
        'amount',
        'panel_amount',
        'margin_amount',
        'fee',
        'remaining_balance',
        'type',
        'type_surcharge',
        'status',
        'note',
        'approved_by',
        'transaction_id',
    ];

    protected $casts = [
        'amount' => 'decimal:2',
        'panel_amount' => 'decimal:2',
        'margin_amount' => 'decimal:2',
        'fee' => 'decimal:2',
        'remaining_balance' => 'decimal:2',
    ];

    public function seller(): BelongsTo
    {
        return $this->belongsTo(User::class, 'seller_id');
    }

    public function order(): BelongsTo
    {
        return $this->belongsTo(Order::class);
    }

    public function retailReceiptPayment(): HasOne
    {
        return $this->hasOne(RetailReceipt::class, 'paid_transaction_id');
    }
}
