<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PrintSize extends Model
{
    protected $table = 'print_size';

    protected $fillable = [
        'tier_id',
        'product_id',
        'size',
        'size_variant',
        'amount',
    ];

    protected $casts = [
        'tier_id' => 'integer',
        'product_id' => 'integer',
        'amount' => 'decimal:2',
    ];

    public function tier(): BelongsTo
    {
        return $this->belongsTo(Tier::class, 'tier_id', 'tier_id');
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class, 'product_id', 'id');
    }
}
