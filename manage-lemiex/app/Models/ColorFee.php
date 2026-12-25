<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ColorFee extends Model
{
    protected $table = 'color_fee';

    protected $fillable = [
        'tier_id',
        'position',
        'min_colors',
        'max_colors',
        'amount',
    ];

    protected $casts = [
        'min_colors' => 'integer',
        'max_colors' => 'integer',
        'amount' => 'decimal:2',
    ];

    public function tier(): BelongsTo
    {
        return $this->belongsTo(Tier::class, 'tier_id', 'tier_id');
    }
}
