<?php

namespace App\Console\Commands;

use App\Http\Controllers\ProductFeeController;
use App\Models\Product;
use App\Models\ProductFee;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

/**
 * Chep phi hien tai cua tier xuong tung product (product_fees).
 *
 * Chi chep vao o (product, tier, loai phi[, loai theu]) CHUA co phi rieng, nen
 * chay lai nhieu lan khong de len phi da sua. Gia don khong doi vi so lieu
 * giong het bang tier.
 */
class CopyTierFeesToProducts extends Command
{
    protected $signature = 'fees:copy-tier-to-products
        {--product=* : Chi chep cho cac product id nay}
        {--dry-run : Chi dem, khong ghi}';

    protected $description = 'Chep phi theo tier xuong product_fees cho cac o chua khai';

    public function handle(): int
    {
        $phiTier = collect(ProductFeeController::phiTheoTier());

        $products = Product::query()
            ->when($this->option('product'), fn ($q, $ids) => $q->whereIn('id', $ids))
            ->pluck('id');

        $khoaO = fn ($r) => $r['tier_id'] . '|' . $r['fee_type'] . '|' . ($r['fee_type'] === ProductFee::EMBROIDERY ? $r['embroidery_type'] : '');
        $theoO = $phiTier->groupBy($khoaO);

        $soDong = 0;
        $soO = 0;
        DB::transaction(function () use ($products, $theoO, $khoaO, &$soDong, &$soO) {
            foreach ($products as $productId) {
                $daCo = ProductFee::where('product_id', $productId)->get()
                    ->map(fn ($f) => $khoaO($f->toArray()))->unique()->flip();

                foreach ($theoO as $khoa => $rows) {
                    if (isset($daCo[$khoa])) {
                        continue;
                    }
                    $soO++;
                    foreach ($rows as $r) {
                        $soDong++;
                        if ($this->option('dry-run')) {
                            continue;
                        }
                        ProductFee::create([
                            'product_id' => $productId,
                            'tier_id' => $r['tier_id'],
                            'fee_type' => $r['fee_type'],
                            'position' => $r['position'],
                            'embroidery_type' => $r['embroidery_type'],
                            'min_value' => $r['min_value'],
                            'max_value' => $r['max_value'],
                            'amount' => $r['amount'],
                        ]);
                    }
                }
            }
        });

        $this->info(($this->option('dry-run') ? '[dry-run] ' : '') . "{$products->count()} product, {$soO} o, {$soDong} dong phi.");

        return self::SUCCESS;
    }
}
