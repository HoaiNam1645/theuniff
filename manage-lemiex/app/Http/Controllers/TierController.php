<?php

namespace App\Http\Controllers;

use App\Models\ExtraFee;
use App\Models\ColorFee;
use App\Models\ProductFee;
use App\Models\RefundFee;
use App\Models\EmbroideryFee;
use App\Models\NoDesignFee;
use App\Models\PrintSize;
use App\Models\Tier;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Symfony\Component\HttpFoundation\StreamedResponse;

class TierController extends Controller
{
    /**
     * Get all tiers with extra fees and refund fees
     */
    public function index(Request $request): JsonResponse
    {
        $tiers = Tier::with(['extraFees', 'colorFees', 'refundFees', 'embroideryFees', 'priorityFees', 'noDesignFee', 'printSizes.product:id,name'])
            ->orderBy('tier_id')
            ->get();

        return response()->json([
            'success' => true,
            'data' => [
                'tiers' => $tiers,
            ],
        ]);
    }

    /**
     * Get tier options for dropdown
     */
    public function getTierOptions(): JsonResponse
    {
        return response()->json([
            'success' => true,
            'data' => [
                'tiers' => Tier::orderBy('tier_id')->get(['id', 'tier_id', 'name']),
            ],
        ]);
    }

    /**
     * Get available embroidery types (from database)
     * Only returns types that have been configured with pricing
     */
    public function getEmbroideryTypes(Request $request): JsonResponse
    {
        // Seller chi duoc thay loai theu MA HANG CUA HO co bang gia. Tra ve ca
        // loai cua hang khac thi ho chon duoc thu ma he thong khong tinh tien
        // duoc -> phi ve 0 trong im lang. Xem App\Services\TierResolver.
        $hang = \App\Services\TierResolver::hangCuaNguoiGoi($request);

        $types = EmbroideryFee::select('embroidery_type')
            ->when($hang !== null, fn ($q) => $q->where('tier_id', $hang))
            ->distinct()
            ->orderBy('embroidery_type')
            ->pluck('embroidery_type');

        // Gop mau cua tung type tu moi dong phi (cac tier co the khai khac nhau)
        $mauTheoType = EmbroideryFee::whereNotNull('colors')
            ->when($hang !== null, fn ($q) => $q->where('tier_id', $hang))
            ->get(['embroidery_type', 'colors'])
            ->groupBy('embroidery_type')
            ->map(fn ($rows) => $rows->pluck('colors')->flatten()->unique()->values()->all());

        // Transform to format expected by frontend
        $data = $types->map(function ($type) use ($mauTheoType) {
            return [
                'value' => $type,
                'label' => ucfirst($type),
                'colors' => $mauTheoType->get($type, []),
            ];
        })->values();

        return response()->json([
            'success' => true,
            'status' => true,
            'data' => $data,
        ]);
    }

    /**
     * Export available embroidery types to CSV. The "Embroidery Type" column is the exact value
     * to put in the order-import template's *_embroidery_type columns (e.g. standard/metallic/glow/puff).
     */
    public function exportEmbroideryTypesCsv(Request $request): StreamedResponse
    {
        $filename = 'embroidery-types-' . date('Ymd-His') . '.csv';

        return response()->streamDownload(function () {
            $handle = fopen('php://output', 'w');
            fwrite($handle, "\xEF\xBB\xBF");
            fputcsv($handle, ['Embroidery Type', 'Label']);

            $types = EmbroideryFee::select('embroidery_type')
                ->distinct()
                ->orderBy('embroidery_type')
                ->pluck('embroidery_type')
                ->all();

            // 'standard' is the default (used when the column is left blank) — always list it.
            if (!in_array('standard', $types, true)) {
                array_unshift($types, 'standard');
            }

            foreach ($types as $type) {
                fputcsv($handle, [$type, ucfirst($type)]);
            }

            fclose($handle);
        }, $filename, ['Content-Type' => 'text/csv']);
    }

    /**
     * Create a new tier
     */
    public function store(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'name' => 'required|string|max:100',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => 'Validation failed',
                'errors' => $validator->errors(),
            ], 422);
        }

        $name = trim($request->name);

        if (Tier::whereRaw('LOWER(name) = ?', [strtolower($name)])->exists()) {
            return response()->json([
                'success' => false,
                'message' => 'Tier name already exists',
            ], 400);
        }

        $tierId = ((int) Tier::max('tier_id')) + 1;

        $tier = Tier::create([
            'tier_id' => $tierId,
            'name' => $name,
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Tier created successfully',
            'data' => $tier->load(['extraFees', 'refundFees']),
        ], 201);
    }

    /**
     * Update tier name
     */
    public function update(Request $request, int $id): JsonResponse
    {
        $tier = Tier::find($id);

        if (!$tier) {
            return response()->json([
                'success' => false,
                'message' => 'Tier not found',
            ], 404);
        }

        $validator = Validator::make($request->all(), [
            'name' => 'required|string|max:100',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => 'Validation failed',
                'errors' => $validator->errors(),
            ], 422);
        }

        $tier->update(['name' => $request->name]);

        return response()->json([
            'success' => true,
            'message' => 'Tier updated successfully',
            'data' => $tier->load(['extraFees', 'refundFees']),
        ]);
    }

    /**
     * Delete a tier
     */
    public function destroy(int $id): JsonResponse
    {
        $tier = Tier::find($id);

        if (!$tier) {
            return response()->json([
                'success' => false,
                'message' => 'Tier not found',
            ], 404);
        }

        // Delete related extra fees and refund fees
        ExtraFee::where('tier_id', $tier->tier_id)->delete();
        ColorFee::where('tier_id', $tier->tier_id)->delete();
        ProductFee::where('tier_id', $tier->tier_id)->delete();
        RefundFee::where('tier_id', $tier->tier_id)->delete();
        \App\Models\ProductFee::where('tier_id', $tier->tier_id)->delete();

        $tier->delete();

        return response()->json([
            'success' => true,
            'message' => 'Tier deleted successfully',
        ]);
    }

    // ==================== EXTRA FEE MANAGEMENT ====================

    /**
     * Add extra fee to tier
     */
    public function addExtraFee(Request $request, int $tierId): JsonResponse
    {
        $tier = Tier::where('tier_id', $tierId)->first();

        if (!$tier) {
            return response()->json([
                'success' => false,
                'message' => 'Tier not found',
            ], 404);
        }

        $validator = Validator::make($request->all(), [
            // NULL/rong = dong gia chung cho moi mat
            'position' => ['nullable', 'string', \Illuminate\Validation\Rule::in(\App\Constants\ViTriTheu::tatCa())],
            'min_stitch' => 'required|integer|min:0',
            'max_stitch' => 'required|integer|gt:min_stitch',
            'amount' => 'required|numeric|min:0',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => 'Validation failed',
                'errors' => $validator->errors(),
            ], 422);
        }

        // Check for overlapping ranges
        $viTri = $request->input('position') ?: null;
        $overlap = ExtraFee::where('tier_id', $tierId)
            ->whereNull('product_id')
            // Khung chi coi la trung khi o CUNG mot mat. Gia rieng cua front va
            // gia chung duoc phep cung phu mot khoang mui — do la co che de rieng
            // de len chung.
            ->where(fn ($q) => $viTri === null ? $q->whereNull('position') : $q->where('position', $viTri))
            ->where(function ($query) use ($request) {
                $query->whereBetween('min_stitch', [$request->min_stitch, $request->max_stitch])
                    ->orWhereBetween('max_stitch', [$request->min_stitch, $request->max_stitch])
                    ->orWhere(function ($q) use ($request) {
                        $q->where('min_stitch', '<=', $request->min_stitch)
                            ->where('max_stitch', '>=', $request->max_stitch);
                    });
            })
            ->exists();

        if ($overlap) {
            return response()->json([
                'success' => false,
                'message' => 'Stitch range overlaps with existing extra fee',
            ], 400);
        }

        $extraFee = ExtraFee::create([
            'tier_id' => $tierId,
            'product_id' => null,
            'position' => $viTri,
            'min_stitch' => $request->min_stitch,
            'max_stitch' => $request->max_stitch,
            'amount' => $request->amount,
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Extra fee added successfully',
            'data' => $extraFee,
        ], 201);
    }

    /**
     * Update extra fee
     */
    public function updateExtraFee(Request $request, int $tierId, int $id): JsonResponse
    {
        $extraFee = ExtraFee::where('tier_id', $tierId)
            ->whereNull('product_id')
            ->where('id', $id)
            ->first();

        if (!$extraFee) {
            return response()->json([
                'success' => false,
                'message' => 'Extra fee not found',
            ], 404);
        }

        $validator = Validator::make($request->all(), [
            // NULL/rong = dong gia chung cho moi mat
            'position' => ['nullable', 'string', \Illuminate\Validation\Rule::in(\App\Constants\ViTriTheu::tatCa())],
            'min_stitch' => 'required|integer|min:0',
            'max_stitch' => 'required|integer|gt:min_stitch',
            'amount' => 'required|numeric|min:0',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => 'Validation failed',
                'errors' => $validator->errors(),
            ], 422);
        }

        // Check for overlapping ranges (excluding current record).
        // Chi trung khi o CUNG mot mat — xem ghi chu o addExtraFee.
        $viTri = $request->has('position') ? ($request->input('position') ?: null) : $extraFee->position;
        $overlap = ExtraFee::where('tier_id', $tierId)
            ->whereNull('product_id')
            ->where('id', '!=', $id)
            ->where(fn ($q) => $viTri === null ? $q->whereNull('position') : $q->where('position', $viTri))
            ->where(function ($query) use ($request) {
                $query->whereBetween('min_stitch', [$request->min_stitch, $request->max_stitch])
                    ->orWhereBetween('max_stitch', [$request->min_stitch, $request->max_stitch])
                    ->orWhere(function ($q) use ($request) {
                        $q->where('min_stitch', '<=', $request->min_stitch)
                            ->where('max_stitch', '>=', $request->max_stitch);
                    });
            })
            ->exists();

        if ($overlap) {
            return response()->json([
                'success' => false,
                'message' => 'Stitch range overlaps with existing extra fee',
            ], 400);
        }

        $extraFee->update([
            'position' => $viTri,
            'min_stitch' => $request->min_stitch,
            'max_stitch' => $request->max_stitch,
            'amount' => $request->amount,
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Extra fee updated successfully',
            'data' => $extraFee,
        ]);
    }

    /**
     * Delete extra fee
     */
    public function deleteExtraFee(int $tierId, int $id): JsonResponse
    {
        $extraFee = ExtraFee::where('tier_id', $tierId)
            ->whereNull('product_id')
            ->where('id', $id)
            ->first();

        if (!$extraFee) {
            return response()->json([
                'success' => false,
                'message' => 'Extra fee not found',
            ], 404);
        }

        $extraFee->delete();

        return response()->json([
            'success' => true,
            'message' => 'Extra fee deleted successfully',
        ]);
    }

    // ==================== COLOR FEE MANAGEMENT ====================

    public function addColorFee(Request $request, int $tierId): JsonResponse
    {
        if (!Tier::where('tier_id', $tierId)->exists()) {
            return response()->json(['success' => false, 'message' => 'Tier not found'], 404);
        }

        $validator = Validator::make($request->all(), [
            'position' => ['nullable', 'string', \Illuminate\Validation\Rule::in(\App\Constants\ViTriTheu::tatCa())],
            'min_colors' => 'required|integer|min:0',
            'max_colors' => 'required|integer|gte:min_colors',
            'amount' => 'required|numeric|min:0',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => 'Validation failed',
                'errors' => $validator->errors(),
            ], 422);
        }

        $position = $request->input('position') ?: null;
        if ($this->colorFeeRangeOverlaps($tierId, $position, $request->integer('min_colors'), $request->integer('max_colors'))) {
            return response()->json([
                'success' => false,
                'message' => 'Color range overlaps with existing color fee',
            ], 400);
        }

        $colorFee = ColorFee::create([
            'tier_id' => $tierId,
            'position' => $position,
            'min_colors' => $request->integer('min_colors'),
            'max_colors' => $request->integer('max_colors'),
            'amount' => $request->input('amount'),
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Color fee added successfully',
            'data' => $colorFee,
        ], 201);
    }

    public function updateColorFee(Request $request, int $tierId, int $id): JsonResponse
    {
        $colorFee = ColorFee::where('tier_id', $tierId)->where('id', $id)->first();
        if (!$colorFee) {
            return response()->json(['success' => false, 'message' => 'Color fee not found'], 404);
        }

        $validator = Validator::make($request->all(), [
            'position' => ['nullable', 'string', \Illuminate\Validation\Rule::in(\App\Constants\ViTriTheu::tatCa())],
            'min_colors' => 'required|integer|min:0',
            'max_colors' => 'required|integer|gte:min_colors',
            'amount' => 'required|numeric|min:0',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => 'Validation failed',
                'errors' => $validator->errors(),
            ], 422);
        }

        $position = $request->has('position') ? ($request->input('position') ?: null) : $colorFee->position;
        if ($this->colorFeeRangeOverlaps(
            $tierId,
            $position,
            $request->integer('min_colors'),
            $request->integer('max_colors'),
            $id
        )) {
            return response()->json([
                'success' => false,
                'message' => 'Color range overlaps with existing color fee',
            ], 400);
        }

        $colorFee->update([
            'position' => $position,
            'min_colors' => $request->integer('min_colors'),
            'max_colors' => $request->integer('max_colors'),
            'amount' => $request->input('amount'),
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Color fee updated successfully',
            'data' => $colorFee,
        ]);
    }

    public function deleteColorFee(int $tierId, int $id): JsonResponse
    {
        $colorFee = ColorFee::where('tier_id', $tierId)->where('id', $id)->first();
        if (!$colorFee) {
            return response()->json(['success' => false, 'message' => 'Color fee not found'], 404);
        }

        $colorFee->delete();

        return response()->json([
            'success' => true,
            'message' => 'Color fee deleted successfully',
        ]);
    }

    private function colorFeeRangeOverlaps(
        int $tierId,
        ?string $position,
        int $minColors,
        int $maxColors,
        ?int $exceptId = null
    ): bool {
        return ColorFee::where('tier_id', $tierId)
            ->when($exceptId, fn ($query) => $query->where('id', '!=', $exceptId))
            ->where(fn ($query) => $position === null
                ? $query->whereNull('position')
                : $query->where('position', $position))
            ->where('min_colors', '<=', $maxColors)
            ->where('max_colors', '>=', $minColors)
            ->exists();
    }

    // ==================== REFUND FEE MANAGEMENT ====================

    /**
     * Add refund fee to tier
     */
    public function addRefundFee(Request $request, int $tierId): JsonResponse
    {
        $tier = Tier::where('tier_id', $tierId)->first();

        if (!$tier) {
            return response()->json([
                'success' => false,
                'message' => 'Tier not found',
            ], 404);
        }

        $validator = Validator::make($request->all(), [
            'stitch' => 'required|integer|min:0',
            'amount' => 'required|numeric|min:0',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => 'Validation failed',
                'errors' => $validator->errors(),
            ], 422);
        }

        // Check if stitch value already exists for this tier
        if (RefundFee::where('tier_id', $tierId)->where('stitch', $request->stitch)->exists()) {
            return response()->json([
                'success' => false,
                'message' => 'Refund fee for this stitch count already exists',
            ], 400);
        }

        $refundFee = RefundFee::create([
            'tier_id' => $tierId,
            'stitch' => $request->stitch,
            'amount' => $request->amount,
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Refund fee added successfully',
            'data' => $refundFee,
        ], 201);
    }

    /**
     * Update refund fee
     */
    public function updateRefundFee(Request $request, int $tierId, int $id): JsonResponse
    {
        $refundFee = RefundFee::where('tier_id', $tierId)->where('id', $id)->first();

        if (!$refundFee) {
            return response()->json([
                'success' => false,
                'message' => 'Refund fee not found',
            ], 404);
        }

        $validator = Validator::make($request->all(), [
            'stitch' => 'required|integer|min:0',
            'amount' => 'required|numeric|min:0',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => 'Validation failed',
                'errors' => $validator->errors(),
            ], 422);
        }

        // Check if stitch value already exists (excluding current record)
        if (RefundFee::where('tier_id', $tierId)
            ->where('stitch', $request->stitch)
            ->where('id', '!=', $id)
            ->exists()
        ) {
            return response()->json([
                'success' => false,
                'message' => 'Refund fee for this stitch count already exists',
            ], 400);
        }

        $refundFee->update([
            'stitch' => $request->stitch,
            'amount' => $request->amount,
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Refund fee updated successfully',
            'data' => $refundFee,
        ]);
    }

    /**
     * Delete refund fee
     */
    public function deleteRefundFee(int $tierId, int $id): JsonResponse
    {
        $refundFee = RefundFee::where('tier_id', $tierId)->where('id', $id)->first();

        if (!$refundFee) {
            return response()->json([
                'success' => false,
                'message' => 'Refund fee not found',
            ], 404);
        }

        $refundFee->delete();

        return response()->json([
            'success' => true,
            'message' => 'Refund fee deleted successfully',
        ]);
    }

    /** Chuan hoa danh sach mau: trim, bo rong, bo trung (giu thu tu nhap). */
    private static function locMau($mau): ?array
    {
        if (!is_array($mau)) {
            return null;
        }
        $sach = [];
        foreach ($mau as $m) {
            $m = trim((string) $m);
            if ($m !== '' && !in_array($m, $sach, true)) {
                $sach[] = $m;
            }
        }
        return $sach ?: null;
    }

    // ============== EMBROIDERY FEE METHODS ==============

    /**
     * Add embroidery fee to tier
     */
    public function addEmbroideryFee(Request $request, int $tierId): JsonResponse
    {
        $tier = Tier::where('tier_id', $tierId)->first();

        if (!$tier) {
            return response()->json([
                'success' => false,
                'message' => 'Tier not found',
            ], 404);
        }

        $validator = Validator::make($request->all(), [
            'embroidery_type' => 'required|string|max:50',
            // Danh sach mau cua loai theu — chi de chon/hien thi, khong anh
            // huong gia (gia van theo embroidery_type).
            'colors' => 'nullable|array|max:30',
            'colors.*' => 'string|max:50',
            'min_stitch' => 'required|integer|min:0',
            'max_stitch' => 'required|integer|gt:min_stitch',
            'amount' => 'required|numeric|min:0',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => 'Validation failed',
                'errors' => $validator->errors(),
            ], 422);
        }

        // Check for overlapping ranges within same embroidery type
        $overlap = EmbroideryFee::where('tier_id', $tierId)
            ->where('embroidery_type', $request->embroidery_type)
            ->where(function ($query) use ($request) {
                $query->whereBetween('min_stitch', [$request->min_stitch, $request->max_stitch])
                    ->orWhereBetween('max_stitch', [$request->min_stitch, $request->max_stitch])
                    ->orWhere(function ($q) use ($request) {
                        $q->where('min_stitch', '<=', $request->min_stitch)
                            ->where('max_stitch', '>=', $request->max_stitch);
                    });
            })
            ->exists();

        if ($overlap) {
            return response()->json([
                'success' => false,
                'message' => 'Stitch range overlaps with existing embroidery fee for this type',
            ], 400);
        }

        $embroideryFee = EmbroideryFee::create([
            'tier_id' => $tierId,
            'embroidery_type' => $request->embroidery_type,
            'colors' => self::locMau($request->input('colors')),
            'min_stitch' => $request->min_stitch,
            'max_stitch' => $request->max_stitch,
            'amount' => $request->amount,
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Embroidery fee added successfully',
            'data' => $embroideryFee,
        ], 201);
    }

    /**
     * Update embroidery fee
     */
    public function updateEmbroideryFee(Request $request, int $tierId, int $id): JsonResponse
    {
        $embroideryFee = EmbroideryFee::where('tier_id', $tierId)->where('id', $id)->first();

        if (!$embroideryFee) {
            return response()->json([
                'success' => false,
                'message' => 'Embroidery fee not found',
            ], 404);
        }

        $validator = Validator::make($request->all(), [
            'embroidery_type' => 'sometimes|string|max:50',
            'colors' => 'sometimes|nullable|array|max:30',
            'colors.*' => 'string|max:50',
            'min_stitch' => 'sometimes|integer|min:0',
            'max_stitch' => 'sometimes|integer',
            'amount' => 'sometimes|numeric|min:0',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => 'Validation failed',
                'errors' => $validator->errors(),
            ], 422);
        }

        $minStitch = $request->min_stitch ?? $embroideryFee->min_stitch;
        $maxStitch = $request->max_stitch ?? $embroideryFee->max_stitch;
        $embType = $request->embroidery_type ?? $embroideryFee->embroidery_type;

        if ($maxStitch <= $minStitch) {
            return response()->json([
                'success' => false,
                'message' => 'max_stitch must be greater than min_stitch',
            ], 422);
        }

        // Check for overlapping ranges (excluding current record)
        $overlap = EmbroideryFee::where('tier_id', $tierId)
            ->where('embroidery_type', $embType)
            ->where('id', '!=', $id)
            ->where(function ($query) use ($minStitch, $maxStitch) {
                $query->whereBetween('min_stitch', [$minStitch, $maxStitch])
                    ->orWhereBetween('max_stitch', [$minStitch, $maxStitch])
                    ->orWhere(function ($q) use ($minStitch, $maxStitch) {
                        $q->where('min_stitch', '<=', $minStitch)
                            ->where('max_stitch', '>=', $maxStitch);
                    });
            })
            ->exists();

        if ($overlap) {
            return response()->json([
                'success' => false,
                'message' => 'Stitch range overlaps with existing embroidery fee for this type',
            ], 400);
        }

        $embroideryFee->update([
            'colors' => $request->has('colors') ? self::locMau($request->input('colors')) : $embroideryFee->colors,
            'embroidery_type' => $embType,
            'min_stitch' => $minStitch,
            'max_stitch' => $maxStitch,
            'amount' => $request->amount ?? $embroideryFee->amount,
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Embroidery fee updated successfully',
            'data' => $embroideryFee,
        ]);
    }

    /**
     * Delete embroidery fee
     */
    public function deleteEmbroideryFee(int $tierId, int $id): JsonResponse
    {
        $embroideryFee = EmbroideryFee::where('tier_id', $tierId)->where('id', $id)->first();

        if (!$embroideryFee) {
            return response()->json([
                'success' => false,
                'message' => 'Embroidery fee not found',
            ], 404);
        }

        $embroideryFee->delete();

        return response()->json([
            'success' => true,
            'message' => 'Embroidery fee deleted successfully',
        ]);
    }

    /**
     * Set (create or update) the no-design fee for a tier — a single amount per tier.
     * Charged per no-design side per quantity unit on orders with print_files[].is_no_design = true.
     */
    public function setNoDesignFee(Request $request, int $tierId): JsonResponse
    {
        $tier = Tier::where('tier_id', $tierId)->first();

        if (!$tier) {
            return response()->json([
                'success' => false,
                'message' => 'Tier not found',
            ], 404);
        }

        $validator = Validator::make($request->all(), [
            'amount' => 'required|numeric|min:0',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => 'Validation failed',
                'errors' => $validator->errors(),
            ], 422);
        }

        $noDesignFee = NoDesignFee::updateOrCreate(
            ['tier_id' => $tierId],
            ['amount' => $request->amount]
        );

        return response()->json([
            'success' => true,
            'message' => 'No-design fee saved successfully',
            'data' => $noDesignFee,
        ]);
    }

    /**
     * Add a print size price (one (size, amount) row) for a tier.
     */
    public function addPrintSize(Request $request, int $tierId): JsonResponse
    {
        $tier = Tier::where('tier_id', $tierId)->first();

        if (!$tier) {
            return response()->json(['success' => false, 'message' => 'Tier not found'], 404);
        }

        $validator = Validator::make($request->all(), [
            'size' => 'required|string|max:100',
            'size_variant' => 'nullable|string|max:50',
            'product_id' => 'nullable|integer|exists:products,id',
            'amount' => 'required|numeric|min:0',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => 'Validation failed',
                'errors' => $validator->errors(),
            ], 422);
        }

        // Empty values mean "applies to all" -> store as NULL.
        $sizeVariant = $request->filled('size_variant') ? $request->size_variant : null;
        $productId = $request->filled('product_id') ? (int) $request->product_id : null;

        $duplicate = PrintSize::where('tier_id', $tierId)
            ->where('size', $request->size)
            ->where(fn($q) => is_null($sizeVariant) ? $q->whereNull('size_variant') : $q->where('size_variant', $sizeVariant))
            ->where(fn($q) => is_null($productId) ? $q->whereNull('product_id') : $q->where('product_id', $productId))
            ->exists();

        if ($duplicate) {
            return response()->json([
                'success' => false,
                'message' => 'This size already exists for this tier',
            ], 400);
        }

        $printSize = PrintSize::create([
            'tier_id' => $tierId,
            'product_id' => $productId,
            'size' => $request->size,
            'size_variant' => $sizeVariant,
            'amount' => $request->amount,
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Print size added successfully',
            'data' => $printSize,
        ], 201);
    }

    /**
     * Update a print size price.
     */
    public function updatePrintSize(Request $request, int $tierId, int $id): JsonResponse
    {
        $printSize = PrintSize::where('tier_id', $tierId)->where('id', $id)->first();

        if (!$printSize) {
            return response()->json(['success' => false, 'message' => 'Print size not found'], 404);
        }

        $validator = Validator::make($request->all(), [
            'size' => 'sometimes|string|max:100',
            'size_variant' => 'nullable|string|max:50',
            'product_id' => 'nullable|integer|exists:products,id',
            'amount' => 'sometimes|numeric|min:0',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => 'Validation failed',
                'errors' => $validator->errors(),
            ], 422);
        }

        $size = $request->size ?? $printSize->size;
        // Only override these when the field was sent; empty value -> NULL (applies to all).
        $sizeVariant = $request->has('size_variant')
            ? ($request->filled('size_variant') ? $request->size_variant : null)
            : $printSize->size_variant;
        $productId = $request->has('product_id')
            ? ($request->filled('product_id') ? (int) $request->product_id : null)
            : $printSize->product_id;

        // Prevent duplicate (tier, product, size, size_variant) on rename.
        $duplicate = PrintSize::where('tier_id', $tierId)
            ->where('size', $size)
            ->where(fn($q) => is_null($sizeVariant) ? $q->whereNull('size_variant') : $q->where('size_variant', $sizeVariant))
            ->where(fn($q) => is_null($productId) ? $q->whereNull('product_id') : $q->where('product_id', $productId))
            ->where('id', '!=', $id)
            ->exists();

        if ($duplicate) {
            return response()->json([
                'success' => false,
                'message' => 'This size already exists for this tier',
            ], 400);
        }

        $printSize->update([
            'size' => $size,
            'product_id' => $productId,
            'size_variant' => $sizeVariant,
            'amount' => $request->amount ?? $printSize->amount,
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Print size updated successfully',
            'data' => $printSize,
        ]);
    }

    /**
     * Delete a print size price.
     */
    public function deletePrintSize(int $tierId, int $id): JsonResponse
    {
        $printSize = PrintSize::where('tier_id', $tierId)->where('id', $id)->first();

        if (!$printSize) {
            return response()->json(['success' => false, 'message' => 'Print size not found'], 404);
        }

        $printSize->delete();

        return response()->json([
            'success' => true,
            'message' => 'Print size deleted successfully',
        ]);
    }

    /**
     * Bulk-rename a print size (khổ thêu) label across every row of that size in a tier
     * (all products, all garment sizes). Keeps the label consistent everywhere.
     */
    public function renamePrintSizeGroup(Request $request, int $tierId): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'old_size' => 'required|string|max:100',
            'new_size' => 'required|string|max:100',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'success' => false,
                'message' => 'Validation failed',
                'errors' => $validator->errors(),
            ], 422);
        }

        $oldSize = $request->old_size;
        $newSize = $request->new_size;

        if ($oldSize === $newSize) {
            return response()->json(['success' => true, 'message' => 'No change', 'data' => ['renamed' => 0, 'merged' => 0]]);
        }

        $oldRows = PrintSize::where('tier_id', $tierId)->where('size', $oldSize)->get();

        if ($oldRows->isEmpty()) {
            return response()->json(['success' => false, 'message' => 'Print size not found'], 404);
        }

        // Rename each old row to the new label. If a row already exists under the new label for the
        // same (product, garment size), keep that existing one and drop the duplicate old row (merge).
        $renamed = 0;
        $merged = 0;

        DB::transaction(function () use ($oldRows, $tierId, $newSize, &$renamed, &$merged) {
            foreach ($oldRows as $row) {
                $conflict = PrintSize::where('tier_id', $tierId)
                    ->where('size', $newSize)
                    ->where('id', '!=', $row->id)
                    ->where(fn($q) => is_null($row->product_id) ? $q->whereNull('product_id') : $q->where('product_id', $row->product_id))
                    ->where(fn($q) => is_null($row->size_variant) ? $q->whereNull('size_variant') : $q->where('size_variant', $row->size_variant))
                    ->exists();

                if ($conflict) {
                    $row->delete(); // existing new-label row wins; remove the duplicate
                    $merged++;
                } else {
                    $row->update(['size' => $newSize]);
                    $renamed++;
                }
            }
        });

        return response()->json([
            'success' => true,
            'message' => 'Print size renamed successfully',
            'data' => ['renamed' => $renamed, 'merged' => $merged, 'old_size' => $oldSize, 'new_size' => $newSize],
        ]);
    }

    /**
     * Get the distinct print sizes configured (for the order-create select).
     */
    public function getPrintSizes(): JsonResponse
    {
        $sizes = PrintSize::select('size')
            ->distinct()
            ->orderBy('size')
            ->pluck('size')
            ->map(fn($size) => ['value' => $size, 'label' => $size])
            ->values();

        return response()->json([
            'success' => true,
            'status' => true,
            'data' => $sizes,
        ]);
    }
}
