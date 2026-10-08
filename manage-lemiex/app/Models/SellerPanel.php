<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class SellerPanel extends Model
{
    protected $fillable = [
        'seller_id',
        'panel_id',
        'panel_tier_id',
        'active',
        'note',
    ];

    protected $casts = [
        'panel_id' => 'integer',
        'panel_tier_id' => 'integer',
        'active' => 'boolean',
    ];

    public function seller(): BelongsTo
    {
        return $this->belongsTo(User::class, 'seller_id');
    }

    public function panel(): BelongsTo
    {
        return $this->belongsTo(Panel::class);
    }

    public function tier(): BelongsTo
    {
        return $this->belongsTo(Tier::class, 'panel_tier_id', 'tier_id');
    }

    public function orderPanels(): HasMany
    {
        return $this->hasMany(OrderPanel::class);
    }
}
