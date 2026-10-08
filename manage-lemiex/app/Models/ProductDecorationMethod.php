<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\DB;

/**
 * A decoration capability label on a product: "can be embroidered", "can be printed".
 *
 * A product may carry both, which is the whole point — it lets one physical garment
 * be sold through either channel without being duplicated into two product rows
 * (which would split its stock and cause false shortages).
 */
class ProductDecorationMethod extends Model
{
    protected $fillable = [
        'product_id',
        'method',
    ];

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }

    /**
     * Constrain a query to products carrying the given label.
     *
     * Works on an Eloquent Product builder and equally on a raw builder that has
     * joined `products` (the cascade selectors do this), so every catalog filter
     * in the app shares one implementation.
     *
     * @param  \Illuminate\Database\Eloquent\Builder|\Illuminate\Database\Query\Builder  $query
     * @param  string  $productsTable  Table/alias holding the product row.
     */
    public static function constrain($query, string $method, string $productsTable = 'products')
    {
        return $query->whereExists(function ($sub) use ($method, $productsTable) {
            $sub->select(DB::raw(1))
                ->from('product_decoration_methods as pdm')
                ->whereColumn('pdm.product_id', "{$productsTable}.id")
                ->where('pdm.method', $method);
        });
    }

    /**
     * Labels carried by the product behind a variant id, keyed by variant id.
     *
     * @param  iterable<string>  $variantIds
     * @return array<string, string[]>
     */
    public static function labelsByVariant(iterable $variantIds): array
    {
        $ids = collect($variantIds)->filter()->map(fn($v) => (string) $v)->unique()->values();

        if ($ids->isEmpty()) {
            return [];
        }

        return DB::table('product_variants as v')
            ->join('product_decoration_methods as pdm', 'pdm.product_id', '=', 'v.product_id')
            ->whereIn('v.variant_id', $ids->all())
            ->get(['v.variant_id', 'pdm.method'])
            ->groupBy('variant_id')
            ->map(fn($rows) => $rows->pluck('method')->unique()->values()->all())
            ->all();
    }

    /**
     * Which channel an item on this variant is decorated in.
     *
     * A product supporting exactly one channel settles it outright — that holds for
     * every product today and keeps order types the system doesn't map (Poster, tote
     * bags) correct without guessing. Only a product supporting BOTH is ambiguous,
     * and there the channel the order was placed in decides.
     */
    public static function resolveForVariant(?string $variantId, string $orderChannel, ?array $labels = null): string
    {
        $labels ??= self::labelsByVariant([$variantId])[(string) $variantId] ?? [];

        return count($labels) === 1 ? $labels[0] : $orderChannel;
    }
}
