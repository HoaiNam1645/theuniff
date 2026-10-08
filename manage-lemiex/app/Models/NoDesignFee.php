<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class NoDesignFee extends Model
{
    protected $table = 'no_design_fee';

    protected $fillable = [
        'tier_id',
        'amount',
    ];

    protected $casts = [
        'tier_id' => 'integer',
        'amount' => 'decimal:2',
    ];

    public function tier(): BelongsTo
    {
        return $this->belongsTo(Tier::class, 'tier_id', 'tier_id');
    }
}
