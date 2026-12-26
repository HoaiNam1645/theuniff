<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class Tier extends Model
{
    protected $fillable = [
        'tier_id',
        'name',
    ];

    protected $casts = [
        'tier_id' => 'integer',
    ];

    public function extraFees(): HasMany
    {
        return $this->hasMany(ExtraFee::class, 'tier_id', 'tier_id')
            ->whereNull('product_id');
    }

    public function colorFees(): HasMany
    {
        return $this->hasMany(ColorFee::class, 'tier_id', 'tier_id');
    }

    public function refundFees(): HasMany
    {
        return $this->hasMany(RefundFee::class, 'tier_id', 'tier_id');
    }

    public function embroideryFees(): HasMany
    {
        return $this->hasMany(EmbroideryFee::class, 'tier_id', 'tier_id');
    }

    public function priorityFees(): HasMany
    {
        return $this->hasMany(FulfillmentPriority::class, 'tier_id', 'tier_id')->where('active', true);
    }

    // No-design fee is a single amount per tier (unique tier_id).
    public function noDesignFee(): HasOne
    {
        return $this->hasOne(NoDesignFee::class, 'tier_id', 'tier_id');
    }

    // Print size prices: many (size, amount) rows per tier.
    public function printSizes(): HasMany
    {
        return $this->hasMany(PrintSize::class, 'tier_id', 'tier_id');
    }
}
