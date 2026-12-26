<?php

namespace App\Models;

use App\Enums\ProductCategoryType;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Product extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'name',
        'style',
        'status',
        'zero_stock_variants_active',
        'category_type',
        'mockup',
        'brand',
        'warehouse_name',
    ];

    protected $casts = [
        'status' => 'boolean',
        'zero_stock_variants_active' => 'boolean',
    ];

    public function variants(): HasMany
    {
        return $this->hasMany(ProductVariant::class);
    }

    /**
     * Decoration capabilities. A product may carry several — "can be embroidered"
     * AND "can be printed" — which is why this replaced the single-valued
     * category_type column as the source of truth for catalog filtering.
     */
    public function decorationMethods(): HasMany
    {
        return $this->hasMany(ProductDecorationMethod::class);
    }

    public function sellerAccesses(): HasMany
    {
        return $this->hasMany(ProductSellerAccess::class);
    }

    /**
     * Scope for products that can be embroidered
     */
    public function scopeEmbroidery($query)
    {
        return ProductDecorationMethod::constrain($query, ProductCategoryType::EMBROIDERY);
    }

    /**
     * Scope for products that can be printed (Tumbler, Mug, and any garment
     * whose print capability has been enabled)
     */
    public function scopePrint($query)
    {
        return ProductDecorationMethod::constrain($query, ProductCategoryType::PRINT);
    }

    /**
     * Whether this product can be embroidered. Not mutually exclusive with isPrint().
     */
    public function isEmbroidery(): bool
    {
        return $this->hasDecorationMethod(ProductCategoryType::EMBROIDERY);
    }

    /**
     * Whether this product can be printed. Not mutually exclusive with isEmbroidery().
     */
    public function isPrint(): bool
    {
        return $this->hasDecorationMethod(ProductCategoryType::PRINT);
    }

    /**
     * Uses the loaded relation when available so callers that eager-load
     * `decorationMethods` don't fire a query per product.
     */
    public function hasDecorationMethod(string $method): bool
    {
        if ($this->relationLoaded('decorationMethods')) {
            return $this->decorationMethods->contains('method', $method);
        }

        return $this->decorationMethods()->where('method', $method)->exists();
    }
}
