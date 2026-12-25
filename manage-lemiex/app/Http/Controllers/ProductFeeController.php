<?php

namespace App\Http\Controllers;

use App\Models\ColorFee;
use App\Models\EmbroideryFee;
use App\Models\ExtraFee;
use App\Models\NoDesignFee;
use App\Models\Product;
use App\Models\ProductFee;
use App\Models\RefundFee;
use App\Models\Tier;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;

/**
 * Phi theo product x tier (phi mui, so mau, theu, refund, no design).
 *
 * Mot "o" = (tier, loai phi[, loai theu]). O chua khai thi don van tinh theo
 * phi cua tier; API tra ca phi tier de man hinh hien gia dang ap.
 */
class ProductFeeController extends Controller
{
    public function show(int $id): JsonResponse
    {
        $product = Product::find($id, ['id', 'name']);
        if (!$product) {
            return response()->json(['success' => false, 'message' => 'Product not found'], 404);
        }

        return response()->json([
            'success' => true,
            'data' => [
                'product' => $product,
                'tiers' => Tier::orderBy('tier_id')->get(['tier_id', 'name']),
                'embroidery_types' => $this->loaiTheu(),
                'fees' => ProductFee::where('product_id', $id)
                    ->orderBy('tier_id')->orderBy('fee_type')->orderBy('min_value')
                    ->get(['id', 'tier_id', 'fee_type', 'position', 'embroidery_type', 'min_value', 'max_value', 'amount']),
                'tier_fees' => self::phiTheoTier(),
            ],
        ]);
    }

    /**
     * Luu nhieu o mot lan. Moi phan tu cua `cells`:
     *   { tier_id, fee_type, embroidery_type?, use_tier: bool, rows: [{position?, min_value?, max_value?, amount}] }
     * use_tier = true -> xoa phi rieng, quay ve phi cua tier.
     */
    public function update(Request $request, int $id): JsonResponse
    {
        if (!Product::whereKey($id)->exists()) {
            return response()->json(['success' => false, 'message' => 'Product not found'], 404);
        }

        $validator = Validator::make($request->all(), [
            'cells' => 'required|array|min:1',
            'cells.*.tier_id' => 'required|integer|exists:tiers,tier_id',
            'cells.*.fee_type' => 'required|in:' . implode(',', ProductFee::TYPES),
            'cells.*.embroidery_type' => 'nullable|string|max:30',
            'cells.*.use_tier' => 'boolean',
            'cells.*.rows' => 'array',
            'cells.*.rows.*.position' => 'nullable|string|max:30',
            'cells.*.rows.*.min_value' => 'nullable|integer|min:0',
            'cells.*.rows.*.max_value' => 'nullable|integer|min:0',
            'cells.*.rows.*.amount' => 'required|numeric|min:0|max:9999',
        ]);
        if ($validator->fails()) {
            return response()->json(['success' => false, 'message' => $validator->errors()->first(), 'errors' => $validator->errors()], 422);
        }

        $cells = $request->input('cells');
        foreach ($cells as $i => $cell) {
            $loi = $this->kiemTraO($cell);
            if ($loi) {
                return response()->json(['success' => false, 'message' => "Dòng " . ($i + 1) . ": {$loi}"], 422);
            }
        }

        DB::transaction(function () use ($cells, $id) {
            foreach ($cells as $cell) {
                $q = ProductFee::where('product_id', $id)
                    ->where('tier_id', $cell['tier_id'])
                    ->where('fee_type', $cell['fee_type']);
                if ($cell['fee_type'] === ProductFee::EMBROIDERY) {
                    $q->where('embroidery_type', $cell['embroidery_type']);
                }
                $q->delete();

                if (!empty($cell['use_tier'])) {
                    continue;
                }

                foreach ($cell['rows'] as $row) {
                    $coKhoang = $cell['fee_type'] !== ProductFee::NO_DESIGN;
                    ProductFee::create([
                        'product_id' => $id,
                        'tier_id' => $cell['tier_id'],
                        'fee_type' => $cell['fee_type'],
                        'position' => in_array($cell['fee_type'], [ProductFee::STITCH, ProductFee::COLOR], true)
                            ? ($row['position'] ?? null ?: null) : null,
                        'embroidery_type' => $cell['fee_type'] === ProductFee::EMBROIDERY ? $cell['embroidery_type'] : null,
                        'min_value' => $coKhoang ? (int) ($row['min_value'] ?? 0) : null,
                        'max_value' => $coKhoang && isset($row['max_value']) ? (int) $row['max_value'] : null,
                        'amount' => round((float) $row['amount'], 2),
                    ]);
                }
            }
        });

        return $this->show($id);
    }

    /** Kiem tra mot o truoc khi luu: co dong, khoang hop le, khong chong nhau. */
    private function kiemTraO(array $cell): ?string
    {
        if (!empty($cell['use_tier'])) {
            return null;
        }
        $rows = $cell['rows'] ?? [];
        if (empty($rows)) {
            return 'chưa có dòng phí nào (muốn miễn phí thì nhập $0)';
        }
        if ($cell['fee_type'] === ProductFee::EMBROIDERY && empty($cell['embroidery_type'])) {
            return 'thiếu loại thêu';
        }
        if ($cell['fee_type'] === ProductFee::NO_DESIGN) {
            return count($rows) > 1 ? 'No design chỉ có một mức phí' : null;
        }

        $theoMat = collect($rows)->groupBy(fn ($r) => $r['position'] ?? '');
        foreach ($theoMat as $nhom) {
            $sapXep = $nhom->sortBy(fn ($r) => (int) ($r['min_value'] ?? 0))->values();
            foreach ($sapXep as $k => $r) {
                $min = (int) ($r['min_value'] ?? 0);
                $max = isset($r['max_value']) ? (int) $r['max_value'] : null;
                if ($max !== null && $max < $min) {
                    return "khoảng {$min}–{$max} bị ngược";
                }
                $truoc = $sapXep[$k - 1] ?? null;
                if ($truoc) {
                    $maxTruoc = isset($truoc['max_value']) ? (int) $truoc['max_value'] : null;
                    if ($maxTruoc === null || $maxTruoc >= $min) {
                        return "khoảng bắt đầu từ {$min} chồng lên khoảng trước";
                    }
                }
            }
        }

        return null;
    }

    private function loaiTheu(): array
    {
        return EmbroideryFee::select('embroidery_type')
            ->where('embroidery_type', '!=', EmbroideryFee::TYPE_STANDARD)
            ->distinct()->orderBy('embroidery_type')
            ->pluck('embroidery_type')->all();
    }

    /** Phi hien tai cua tier, cung dang dong voi product_fees, de hien "dang theo tier". */
    public static function phiTheoTier(): array
    {
        $ra = [];
        foreach (ExtraFee::whereNull('product_id')->orderBy('min_stitch')->get() as $f) {
            $ra[] = ['tier_id' => $f->tier_id, 'fee_type' => ProductFee::STITCH, 'position' => $f->position, 'embroidery_type' => null, 'min_value' => $f->min_stitch, 'max_value' => $f->max_stitch, 'amount' => $f->amount];
        }
        foreach (ColorFee::orderBy('min_colors')->get() as $f) {
            $ra[] = ['tier_id' => $f->tier_id, 'fee_type' => ProductFee::COLOR, 'position' => $f->position, 'embroidery_type' => null, 'min_value' => $f->min_colors, 'max_value' => $f->max_colors, 'amount' => $f->amount];
        }
        foreach (EmbroideryFee::where('embroidery_type', '!=', EmbroideryFee::TYPE_STANDARD)->orderBy('min_stitch')->get() as $f) {
            $ra[] = ['tier_id' => $f->tier_id, 'fee_type' => ProductFee::EMBROIDERY, 'position' => null, 'embroidery_type' => $f->embroidery_type, 'min_value' => $f->min_stitch, 'max_value' => $f->max_stitch, 'amount' => $f->amount];
        }
        // Refund cu luu "duoi nguong nho nhat lon hon so mui" -> doi ra cac khoang
        // noi tiep: [0, n1-1], [n1, n2-1], ...
        foreach (RefundFee::orderBy('stitch')->get()->groupBy('tier_id') as $tierId => $nguong) {
            $tu = 0;
            foreach ($nguong as $f) {
                $den = (int) $f->stitch - 1;
                if ($den < $tu) {
                    continue;
                }
                $ra[] = ['tier_id' => (int) $tierId, 'fee_type' => ProductFee::REFUND, 'position' => null, 'embroidery_type' => null, 'min_value' => $tu, 'max_value' => $den, 'amount' => $f->amount];
                $tu = $den + 1;
            }
        }
        $coNoDesign = [];
        foreach (NoDesignFee::all() as $f) {
            $coNoDesign[$f->tier_id] = true;
            $ra[] = ['tier_id' => $f->tier_id, 'fee_type' => ProductFee::NO_DESIGN, 'position' => null, 'embroidery_type' => null, 'min_value' => null, 'max_value' => null, 'amount' => $f->amount];
        }
        // Tier chua khai no design: he thong local hien khong thu.
        foreach (Tier::pluck('tier_id') as $tierId) {
            if (empty($coNoDesign[$tierId])) {
                $ra[] = ['tier_id' => $tierId, 'fee_type' => ProductFee::NO_DESIGN, 'position' => null, 'embroidery_type' => null, 'min_value' => null, 'max_value' => null, 'amount' => '0.00', 'is_default' => true];
            }
        }

        return $ra;
    }
}
