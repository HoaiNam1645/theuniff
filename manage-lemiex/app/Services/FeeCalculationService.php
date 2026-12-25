<?php

namespace App\Services;

use App\Models\ExtraFee;
use App\Models\ColorFee;
use App\Models\RefundFee;
use App\Models\EmbroideryFee;
use App\Models\NoDesignFee;
use App\Models\PrintSize;
use App\Models\ProductFee;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Log;

class FeeCalculationService
{
    /** Calculate the per-side surcharge from the converted PES color count. */
    public function calColorFee(int $tierId, int $colorCount, ?string $position = null, ?int $productId = null): float
    {
        try {
            $rows = $this->phiSanPham($productId, $tierId, ProductFee::COLOR);
            if ($rows !== null) {
                return $this->tinhTheoKhoang($rows, $colorCount, $position, 'phi so mau', $tierId, $productId);
            }

            $base = fn () => ColorFee::where('tier_id', $tierId)
                ->where('min_colors', '<=', $colorCount)
                ->where('max_colors', '>=', $colorCount);

            $fee = $position !== null ? $base()->where('position', $position)->first() : null;
            $fee ??= $base()->whereNull('position')->first();

            if ($fee) {
                return (float) $fee->amount;
            }

            $maxFee = $position !== null
                ? ColorFee::where('tier_id', $tierId)->where('position', $position)->orderByDesc('max_colors')->first()
                : null;
            $maxFee ??= ColorFee::where('tier_id', $tierId)->whereNull('position')->orderByDesc('max_colors')->first();

            if ($maxFee && $colorCount > $maxFee->max_colors) {
                return (float) $maxFee->amount;
            }

            // An empty table means the feature is not configured for this tier yet.
            if (!ColorFee::where('tier_id', $tierId)->exists()) {
                return 0.00;
            }

            Log::warning('No color fee found', [
                'tier_id' => $tierId,
                'position' => $position,
                'color_count' => $colorCount,
            ]);

            return 0.00;
        } catch (\Throwable $e) {
            Log::error('Failed to calculate color fee', [
                'tier_id' => $tierId,
                'position' => $position,
                'color_count' => $colorCount,
                'error' => $e->getMessage(),
            ]);

            return 0.00;
        }
    }

    /**
     * Calculate extra fee based on tier and stitch count
     * 
     * @param int $tierId Tier ID (0:Silver, 1:Gold, 2:Platinum, 3:Diamond)
     * @param int $stitchCount Number of stitches
     * @return float Extra fee amount
     */
    public function calExtraFee(int $tierId, int $stitchCount, ?string $viTri = null, ?int $productId = null): float
    {
        try {
            $rows = $this->phiSanPham($productId, $tierId, ProductFee::STITCH);
            if ($rows !== null) {
                return $this->tinhTheoKhoang($rows, $stitchCount, $viTri, 'phi mui may', $tierId, $productId);
            }

            // Tra HAI TANG: bang gia rieng cua mat truoc, khong co thi lui ve
            // bang gia chung (position NULL). Mat chua khai gia van thu dung
            // nhu truoc chu khong tut ve $0.
            [$extraFee, $viTriDungDuoc] = $this->timKhungGia($tierId, $stitchCount, $viTri);

            if ($extraFee) {
                Log::info('Extra fee calculated', [
                    'tier_id' => $tierId,
                    'position' => $viTri,
                    'position_matched' => $viTriDungDuoc,
                    'stitch_count' => $stitchCount,
                    'amount' => $extraFee->amount
                ]);

                return (float) $extraFee->amount;
            }

            // Vuot khung cao nhat thi lay muc cao nhat — cung tra hai tang
            $maxFee = $this->timKhungCaoNhat($tierId, $viTri);

            if ($maxFee && $stitchCount > $maxFee->max_stitch) {
                Log::info('Extra fee calculated (max range)', [
                    'tier_id' => $tierId,
                    'position' => $viTri,
                    'stitch_count' => $stitchCount,
                    'amount' => $maxFee->amount
                ]);

                return (float) $maxFee->amount;
            }

            // Khong co khung gia nao khop -> phi ve 0. Truoc day chi ghi info
            // nen lan giua hang tram nghin dong log, khong ai thay (vu Giltter
            // 09/2026: 20 don thu thieu suot 2 tuan). Nay keu len va bao Telegram.
            Log::warning('No extra fee found', [
                'tier_id' => $tierId,
                'position' => $viTri,
                'stitch_count' => $stitchCount,
            ]);
            $this->baoThieuGia(
                'phi mui may',
                $tierId,
                \App\Constants\ViTriTheu::ten($viTri),
                $stitchCount
            );

            return 0.00;
        } catch (\Exception $e) {
            Log::error('Failed to calculate extra fee', [
                'tier_id' => $tierId,
                'stitch_count' => $stitchCount,
                'error' => $e->getMessage()
            ]);

            return 0.00;
        }
    }

    /**
     * Calculate refund fee for items with only one side
     * Refund applies when actual stitch count is LESS THAN the threshold in the table
     * 
     * @param int $tierId Tier ID (0:Silver, 1:Gold, 2:Platinum, 3:Diamond)
     * @param int $stitchCount Number of stitches
     * @return float Refund fee amount
     */
    public function calRefundFee(int $tierId, int $stitchCount, ?int $productId = null): float
    {
        try {
            // Refund theo product: so mui nam trong khoang thi hoan, ngoai khoang = 0
            // (khong lay muc cao nhat nhu phi mui).
            $rows = $this->phiSanPham($productId, $tierId, ProductFee::REFUND);
            if ($rows !== null) {
                $dong = $this->dongKhop($rows, $stitchCount);

                return $dong ? (float) $dong->amount : 0.00;
            }

            // Find the smallest threshold that is GREATER than the actual stitch count
            // Example: threshold=10000, amount=$2
            //   - stitchCount=9000 → 10000 > 9000 → Match → Refund $2
            //   - stitchCount=10800 → 10000 > 10800? NO → No match → $0
            $refundFee = RefundFee::where('tier_id', $tierId)
                ->where('stitch', '>', $stitchCount)
                ->orderBy('stitch', 'asc')
                ->first();

            if ($refundFee) {
                Log::info('Refund fee calculated', [
                    'tier_id' => $tierId,
                    'stitch_count' => $stitchCount,
                    'threshold' => $refundFee->stitch,
                    'amount' => $refundFee->amount
                ]);

                return (float) $refundFee->amount;
            }

            Log::info('No refund fee - stitch count exceeds all thresholds', [
                'tier_id' => $tierId,
                'stitch_count' => $stitchCount
            ]);

            return 0.00;
        } catch (\Exception $e) {
            Log::error('Failed to calculate refund fee', [
                'tier_id' => $tierId,
                'stitch_count' => $stitchCount,
                'error' => $e->getMessage()
            ]);

            return 0.00;
        }
    }

    /**
     * Calculate embroidery fee based on tier, embroidery type and stitch count
     * 
     * @param int $tierId Tier ID (0:Silver, 1:Gold, 2:Platinum, 3:Diamond)
     * @param string $embroideryType Embroidery type (standard, metallic, glow, puff)
     * @param int $stitchCount Number of stitches
     * @return float Embroidery fee amount
     */
    public function calEmbroideryFee(int $tierId, string $embroideryType, int $stitchCount, ?int $productId = null): float
    {
        try {
            // Standard type has no extra fee
            if ($embroideryType === EmbroideryFee::TYPE_STANDARD || empty($embroideryType)) {
                return 0.00;
            }

            $rows = $this->phiSanPham($productId, $tierId, ProductFee::EMBROIDERY, $embroideryType);
            if ($rows !== null) {
                return $this->tinhTheoKhoang($rows, $stitchCount, null, 'phi theu', $tierId, $productId, $embroideryType);
            }

            // Find matching fee by tier, type and stitch range
            $embroideryFee = EmbroideryFee::where('tier_id', $tierId)
                ->where('embroidery_type', $embroideryType)
                ->where('min_stitch', '<=', $stitchCount)
                ->where('max_stitch', '>=', $stitchCount)
                ->first();

            if ($embroideryFee) {
                Log::info('Embroidery fee calculated', [
                    'tier_id' => $tierId,
                    'embroidery_type' => $embroideryType,
                    'stitch_count' => $stitchCount,
                    'amount' => $embroideryFee->amount
                ]);

                return (float) $embroideryFee->amount;
            }

            // If no matching range found, check if stitch count exceeds max
            $maxFee = EmbroideryFee::where('tier_id', $tierId)
                ->where('embroidery_type', $embroideryType)
                ->orderBy('max_stitch', 'desc')
                ->first();

            if ($maxFee && $stitchCount > $maxFee->max_stitch) {
                Log::info('Embroidery fee calculated (max range)', [
                    'tier_id' => $tierId,
                    'embroidery_type' => $embroideryType,
                    'stitch_count' => $stitchCount,
                    'amount' => $maxFee->amount
                ]);

                return (float) $maxFee->amount;
            }

            Log::warning('No embroidery fee found', [
                'tier_id' => $tierId,
                'embroidery_type' => $embroideryType,
                'stitch_count' => $stitchCount,
            ]);
            $this->baoThieuGia('phi theu', $tierId, $embroideryType, $stitchCount);

            return 0.00;
        } catch (\Exception $e) {
            Log::error('Failed to calculate embroidery fee', [
                'tier_id' => $tierId,
                'embroidery_type' => $embroideryType,
                'stitch_count' => $stitchCount,
                'error' => $e->getMessage()
            ]);

            return 0.00;
        }
    }

    /**
     * Get the no-design fee configured for a tier.
     *
     * The no-design fee is charged once per item that has any no-design side. If a tier has no
     * configured row, keep the existing local behavior and charge 0.
     *
     * @param int $tierId Tier ID
     * @return float Per-unit no-design fee amount
     */
    public function calNoDesignFee(int $tierId, ?int $productId = null): float
    {
        try {
            $rows = $this->phiSanPham($productId, $tierId, ProductFee::NO_DESIGN);
            if ($rows !== null) {
                return (float) $rows->first()->amount;
            }

            $fee = NoDesignFee::where('tier_id', $tierId)->first();

            return $fee ? (float) $fee->amount : 0.00;
        } catch (\Exception $e) {
            Log::error('Failed to calculate no-design fee', [
                'tier_id' => $tierId,
                'error' => $e->getMessage(),
            ]);

            return 0.00;
        }
    }

    /**
     * Get the per-unit print size price for a tier + selected size (e.g. "4.72 × 4.72 in").
     *
     * The fee can be configured per product and per garment size (size_variant).
     * Resolution order (most specific -> most generic):
     *   1. (tier, product, size, size_variant)
     *   2. (tier, product, size, size_variant IS NULL)
     *   3. (tier, product IS NULL, size, size_variant)
     *   4. (tier, product IS NULL, size, size_variant IS NULL)
     *
     * Returns the configured amount for one print of that size; the caller multiplies by the
     * item quantity. Returns 0 when no size is selected or no matching row is configured.
     *
     * @param int $tierId Tier ID
     * @param string|null $size Selected print size label
     * @param string|null $sizeVariant Garment size of the ordered variant (e.g. "M", "3XL")
     * @param int|null $productId Product of the ordered variant (products.id)
     * @return float Per-unit print size price
     */
    public function calPrintSizeFee(int $tierId, ?string $size, ?string $sizeVariant = null, ?int $productId = null): float
    {
        if (empty($size)) {
            return 0.00;
        }

        try {
            // Fresh base query for each lookup level.
            $base = fn() => PrintSize::where('tier_id', $tierId)->where('size', $size);

            $row = null;

            // 1. exact product + exact garment size
            if ($productId && !empty($sizeVariant)) {
                $row = $base()->where('product_id', $productId)->where('size_variant', $sizeVariant)->first();
            }
            // 2. exact product + any garment size
            if (!$row && $productId) {
                $row = $base()->where('product_id', $productId)->whereNull('size_variant')->first();
            }
            // 3. any product + exact garment size
            if (!$row && !empty($sizeVariant)) {
                $row = $base()->whereNull('product_id')->where('size_variant', $sizeVariant)->first();
            }
            // 4. any product + any garment size
            if (!$row) {
                $row = $base()->whereNull('product_id')->whereNull('size_variant')->first();
            }

            return $row ? (float) $row->amount : 0.00;
        } catch (\Exception $e) {
            Log::error('Failed to calculate print size price', [
                'tier_id' => $tierId,
                'size' => $size,
                'size_variant' => $sizeVariant,
                'product_id' => $productId,
                'error' => $e->getMessage(),
            ]);

            return 0.00;
        }
    }

    /**
     * Khung gia khop so mui: uu tien dong RIENG cua mat, roi toi dong CHUNG.
     *
     * @return array{0: ?ExtraFee, 1: ?string} [dong gia, vi tri da dung]
     */
    private function timKhungGia(int $tierId, int $stitchCount, ?string $viTri): array
    {
            $loc = fn ($q) => $q->where('tier_id', $tierId)
            ->whereNull('product_id')
            ->where('min_stitch', '<=', $stitchCount)
            ->where('max_stitch', '>=', $stitchCount);

        if ($viTri !== null) {
            $rieng = $loc(ExtraFee::query())->where('position', $viTri)->first();
            if ($rieng) {
                return [$rieng, $viTri];
            }
        }

        return [$loc(ExtraFee::query())->whereNull('position')->first(), null];
    }

    /** Khung cao nhat de xu ly so mui vuot tran — cung tra hai tang. */
    private function timKhungCaoNhat(int $tierId, ?string $viTri): ?ExtraFee
    {
        if ($viTri !== null) {
            $rieng = ExtraFee::where('tier_id', $tierId)
                ->whereNull('product_id')
                ->where('position', $viTri)
                ->orderBy('max_stitch', 'desc')
                ->first();
            if ($rieng) {
                return $rieng;
            }
        }

        return ExtraFee::where('tier_id', $tierId)
            ->whereNull('product_id')
            ->whereNull('position')
            ->orderBy('max_stitch', 'desc')
            ->first();
    }

    /**
     * Map order_item.id => products.id (qua variant_id) de tra phi theo product.
     *
     * @param iterable<\App\Models\OrderItem> $items
     * @return array<int, int>
     */
    public function productIdTheoItem(iterable $items): array
    {
        $items = collect($items);
        $productTheoVariant = $this->productIdTheoVariant($items->pluck('variant_id')->all());

        return $items->mapWithKeys(fn ($item) => [
            $item->id => $productTheoVariant[$item->variant_id] ?? null,
        ])->filter()->all();
    }

    /**
     * Map variant_id (ma variant) => products.id.
     *
     * @return array<string, int>
     */
    public function productIdTheoVariant(array $variantIds): array
    {
        $variantIds = array_values(array_unique(array_filter($variantIds)));
        if (empty($variantIds)) {
            return [];
        }

        try {
            return \App\Models\ProductVariant::whereIn('variant_id', $variantIds)
                ->pluck('product_id', 'variant_id')
                ->map(fn ($id) => (int) $id)
                ->all();
        } catch (\Throwable $e) {
            Log::error('Khong tra duoc product cua variant', ['error' => $e->getMessage()]);

            return [];
        }
    }

    /**
     * Cac dong phi rieng cua product o tier cho mot loai phi.
     *
     * NULL = product chua khai loai phi nay o tier do -> caller lui ve bang phi
     * cua tier nhu cu. Muon mien phi cho product thi khai mot dong $0.
     */
    private function phiSanPham(?int $productId, int $tierId, string $loai, ?string $loaiTheu = null): ?Collection
    {
        if (!$productId) {
            return null;
        }

        $q = ProductFee::where('product_id', $productId)
            ->where('tier_id', $tierId)
            ->where('fee_type', $loai);
        if ($loaiTheu !== null) {
            $q->where('embroidery_type', $loaiTheu);
        }
        $rows = $q->get();

        return $rows->isEmpty() ? null : $rows;
    }

    /** Dong co khoang [min_value, max_value] chua gia tri; min/max bo trong = khong gioi han. */
    private function dongKhop(Collection $rows, int $giaTri): ?ProductFee
    {
        return $rows->first(fn (ProductFee $r) => ($r->min_value ?? 0) <= $giaTri
            && ($r->max_value === null || $giaTri <= $r->max_value));
    }

    /**
     * Tinh phi theo khoang cho phi mui / so mau / theu, cung luat voi bang tier:
     * uu tien dong rieng cua mat, roi dong chung; vuot khung cao nhat thi lay
     * muc cao nhat; khong khop dong nao thi $0 va canh bao.
     */
    private function tinhTheoKhoang(
        Collection $rows,
        int $giaTri,
        ?string $viTri,
        string $loaiPhi,
        int $tierId,
        int $productId,
        ?string $chiTiet = null
    ): float {
        $rieng = $viTri !== null ? $rows->where('position', $viTri) : collect();
        $chung = $rows->whereNull('position');

        foreach ([$rieng, $chung] as $nhom) {
            if ($dong = $this->dongKhop($nhom, $giaTri)) {
                return (float) $dong->amount;
            }
        }

        $caoNhat = ($rieng->isNotEmpty() ? $rieng : $chung)->sortByDesc('max_value')->first();
        if ($caoNhat && $caoNhat->max_value !== null && $giaTri > $caoNhat->max_value) {
            return (float) $caoNhat->amount;
        }

        Log::warning('No product fee range matched', [
            'fee' => $loaiPhi,
            'tier_id' => $tierId,
            'product_id' => $productId,
            'position' => $viTri,
            'detail' => $chiTiet,
            'value' => $giaTri,
        ]);
        // Bang tier cu khong bao Telegram cho phi so mau -> giu nguyen.
        if ($loaiPhi !== 'phi so mau') {
            $this->baoThieuGia($loaiPhi, $tierId, trim(($chiTiet ?? $viTri ?? '') . " product {$productId}"), $giaTri);
        }

        return 0.00;
    }

    /**
     * Day canh bao "tra bang gia khong ra dong nao" len topic van hanh.
     *
     * Dung queue de khong lam cham luong tao don, va nuot moi loi: canh bao
     * hong thi cung khong duoc phep lam chet viec tinh tien.
     */
    private function baoThieuGia(string $loaiPhi, int $tierId, ?string $chiTiet, int $soMui): void
    {
        try {
            \App\Jobs\NotifyMissingFeeTelegram::dispatch($loaiPhi, $tierId, $chiTiet, $soMui);
        } catch (\Throwable $e) {
            Log::error('Khong day duoc canh bao thieu gia', ['error' => $e->getMessage()]);
        }
    }
}
