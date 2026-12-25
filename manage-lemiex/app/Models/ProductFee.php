<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Phi cua mot product o mot tier. Xem migration create_product_fees_table. */
class ProductFee extends Model
{
    public const STITCH = 'stitch';
    public const COLOR = 'color';
    public const EMBROIDERY = 'embroidery';
    public const REFUND = 'refund';
    public const NO_DESIGN = 'no_design';

    public const TYPES = [self::STITCH, self::COLOR, self::EMBROIDERY, self::REFUND, self::NO_DESIGN];

    protected $table = 'product_fees';

    protected $fillable = [
        'product_id',
        'tier_id',
        'fee_type',
        'position',
        'embroidery_type',
        'min_value',
        'max_value',
        'amount',
    ];

    protected $casts = [
        'product_id' => 'integer',
        'tier_id' => 'integer',
        'min_value' => 'integer',
        'max_value' => 'integer',
        'amount' => 'decimal:2',
    ];

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }

    public function tier(): BelongsTo
    {
        return $this->belongsTo(Tier::class, 'tier_id', 'tier_id');
    }
}
