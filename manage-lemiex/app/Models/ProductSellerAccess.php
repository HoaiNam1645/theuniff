<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ProductSellerAccess extends Model
{
    protected $table = 'product_seller_access';

    protected $fillable = [
        'product_id',
        'seller_id',
        'can_view_stock',
    ];

    protected $casts = [
        'can_view_stock' => 'boolean',
    ];

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }

    public function seller(): BelongsTo
    {
        return $this->belongsTo(User::class, 'seller_id');
    }
}
