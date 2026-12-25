<?php

namespace App\Http\Controllers;

use App\Constants\HttpCode;
use App\Enums\UserRole;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\OrderItemRemake;
use App\Models\OrderItemWorkflow;
use App\Models\ProductVariant;
use App\Services\OrderItemService;
use App\Services\StockService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\Rule;

class OrderItemRemakeController extends Controller
{
    public function __construct(
        private readonly OrderItemService $orderItemService,
        private readonly StockService $stockService,
    ) {
    }

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $allowedRoles = [
            UserRole::ADMIN,
            UserRole::STAFF,
            UserRole::SUPPORT,
            UserRole::QC,
            UserRole::HR,
            UserRole::ACCOUNTANT,
        ];
        if (!$user || !in_array((int) $user->role_id, $allowedRoles, true)) {
            return response()->json([
                'success' => false,
                'message' => 'You do not have permission to view remake items.',
            ], HttpCode::FORBIDDEN);
        }

        $validated = $request->validate([
            'date_from' => ['nullable', 'date_format:Y-m-d'],
            'date_to' => ['nullable', 'date_format:Y-m-d', 'after_or_equal:date_from'],
            'search' => ['nullable', 'string', 'max:255'],
            'status' => ['nullable', 'string', Rule::in(['pending', 'producing', 'completed', 'reset_failed'])],
            'per_page' => ['nullable', 'integer', 'min:5', 'max:100'],
        ]);

        $query = OrderItemRemake::query()
            ->with(['operator:id,username', 'reporter:id,username'])
            ->when($validated['date_from'] ?? null, fn ($q, $date) => $q->whereDate('created_at', '>=', $date))
            ->when($validated['date_to'] ?? null, fn ($q, $date) => $q->whereDate('created_at', '<=', $date))
            ->when($validated['status'] ?? null, fn ($q, $status) => $q->where('status', $status))
            ->when($validated['search'] ?? null, function ($q, $search) {
                $term = '%' . trim($search) . '%';
                $q->where(function ($nested) use ($term) {
                    $nested->where('order_id', 'like', $term)
                        ->orWhere('variant_id', 'like', $term)
                        ->orWhere('style', 'like', $term)
                        ->orWhere('color', 'like', $term)
                        ->orWhere('size', 'like', $term)
                        ->orWhere('reason', 'like', $term)
                        ->orWhere('responsible_name', 'like', $term)
                        ->orWhereHas('operator', fn ($userQuery) => $userQuery->where('username', 'like', $term))
                        ->orWhereHas('reporter', fn ($userQuery) => $userQuery->where('username', 'like', $term));
                });
            });

        $summaryQuery = clone $query;
        $summary = [
            'remake_count' => (clone $summaryQuery)->count(),
            'order_count' => (clone $summaryQuery)->distinct('order_id')->count('order_id'),
            'total_quantity' => (float) (clone $summaryQuery)->sum('quantity'),
            'total_price' => (float) (clone $summaryQuery)->sum('price'),
        ];

        $paginator = $query->latest('created_at')
            ->latest('id')
            ->paginate((int) ($validated['per_page'] ?? 20));
        $paginator->getCollection()->transform(fn ($remake) => self::formatRemake($remake));

        return response()->json([
            'success' => true,
            'data' => [
                'summary' => $summary,
                'remakes' => $paginator,
            ],
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $user = $request->user();
        if (!$user || in_array((int) $user->role_id, UserRole::sellerRoleIds(), true)) {
            return response()->json([
                'success' => false,
                'message' => 'You do not have permission to report remake items.',
            ], HttpCode::FORBIDDEN);
        }

        $validated = $request->validate([
            'order_id' => ['required', 'integer', 'exists:orders,id'],
            'item_id' => ['required', 'integer', 'exists:order_items,id'],
            'quantity' => ['required', 'integer', 'min:1'],
            'operator_id' => ['nullable', 'integer', 'exists:users,id'],
            'error_source' => ['required', 'string', Rule::in(['operator', 'vn_design', 'supplier', 'machine'])],
            'responsible_name' => [
                'nullable',
                'string',
                'max:255',
                Rule::requiredIf(fn () => in_array(
                    $request->input('error_source'),
                    ['vn_design', 'supplier'],
                    true,
                )),
            ],
            'garment_source' => ['required', 'string', Rule::in(['item', 'other'])],
            'wrong_variant_id' => ['nullable', 'string', 'required_if:garment_source,other', 'exists:product_variants,variant_id'],
            'position' => ['nullable', 'string', Rule::in(OrderItemService::TRACKABLE_POSITIONS)],
            'reason' => ['required', 'string', 'max:2000'],
            'track_url' => ['required', 'url', 'max:2000'],
        ]);

        $order = Order::findOrFail($validated['order_id']);
        if (in_array($order->fulfill_status, ['shipped', 'delivered', 'cancelled', 'cancelled_refund_shipping', 'closed'], true)) {
            return response()->json([
                'success' => false,
                'message' => 'Cannot remake an item in a completed or cancelled order.',
            ], HttpCode::CONFLICT);
        }

        $item = OrderItem::with(['productVariant', 'workflows.completedByUser'])
            ->where('order_id', $order->id)
            ->findOrFail($validated['item_id']);

        $garmentVariant = $item->productVariant;
        if ($validated['garment_source'] === 'other') {
            if ($validated['wrong_variant_id'] === $item->variant_id) {
                return response()->json([
                    'success' => false,
                    'message' => 'The selected wrong garment must differ from the order item variant.',
                ], HttpCode::BAD_REQUEST);
            }

            $garmentVariant = ProductVariant::with('product')
                ->where('variant_id', $validated['wrong_variant_id'])
                ->firstOrFail();
        }

        if ((float) $validated['quantity'] > (float) $item->quantity) {
            return response()->json([
                'success' => false,
                'message' => 'Remake quantity cannot exceed item quantity.',
            ], HttpCode::BAD_REQUEST);
        }

        $position = $validated['position'] ?? null;
        $completedWorkflows = $item->workflows
            ->where('completed', true)
            ->when($position, fn ($rows) => $rows->where('position', $position));

        $operatorId = null;
        if ($validated['error_source'] === 'operator') {
            $operatorId = $validated['operator_id'] ?? $completedWorkflows
                ->where('stage', OrderItemWorkflow::STAGE_STAFF)
                ->sortByDesc('completed_at')
                ->first()?->completed_by;
        }

        $workflowSnapshot = $completedWorkflows->map(fn ($workflow) => [
            'position' => $workflow->position,
            'stage' => $workflow->stage,
            'completed_by' => $workflow->completed_by,
            'completed_by_name' => $workflow->completedByUser?->username,
            'completed_at' => $workflow->completed_at?->toISOString(),
        ])->values()->all();

        $itemNumber = OrderItem::where('order_id', $order->id)
            ->orderBy('id')
            ->pluck('id')
            ->search($item->id) + 1;
        $variant = $garmentVariant;
        // Gia remake = gia ao thuc te bi dung hong (bang remake_prices theo
        // product + size). Size chua khai gia thi lay gia item nhu truoc.
        $unitPrice = \App\Models\RemakePrice::giaCho($variant) ?? (float) ($item->price ?? 0);

        if (!$variant) {
            return response()->json([
                'success' => false,
                'message' => 'The garment variant for this remake could not be found.',
            ], HttpCode::BAD_REQUEST);
        }

        try {
            [$remake, $resetResult] = DB::transaction(function () use (
                $item,
                $itemNumber,
                $operatorId,
                $order,
                $position,
                $unitPrice,
                $user,
                $validated,
                $variant,
                $workflowSnapshot,
            ): array {
                $remake = OrderItemRemake::create([
                    'order_id' => $order->id,
                    'order_item_id' => $item->id,
                    'item_number' => $itemNumber,
                    'variant_id' => $variant->variant_id,
                    'track_url' => $validated['track_url'],
                    'mockup_url' => $validated['garment_source'] === 'other'
                        ? ($variant->url_mockup ?: $variant->product?->mockup)
                        : ($item->mockup ?: $item->mockup_back),
                    'quantity' => $validated['quantity'],
                    'style' => $variant->style,
                    'color' => $variant->color,
                    'size' => $variant->size,
                    'operator_id' => $operatorId,
                    'error_source' => $validated['error_source'],
                    'responsible_name' => in_array($validated['error_source'], ['vn_design', 'supplier'], true)
                        ? trim($validated['responsible_name'])
                        : null,
                    'garment_source' => $validated['garment_source'],
                    'reported_by' => $user->id,
                    'position' => $position,
                    'reason' => $validated['reason'],
                    'status' => 'pending',
                    'unit_price' => $unitPrice,
                    'price' => $unitPrice * $validated['quantity'],
                    'workflow_snapshot' => $workflowSnapshot,
                ]);

                $stockMetadata = [
                    'event' => 'order_item_remake_confirmed',
                    'remake_id' => $remake->id,
                    'order_id' => $order->id,
                    'order_ref' => $order->ref_id,
                    'order_item_id' => $item->id,
                    'item_number' => $itemNumber,
                    'ordered_variant_id' => $item->variant_id,
                    'deducted_variant_id' => $variant->variant_id,
                    'garment_source' => $validated['garment_source'],
                    'quantity' => $validated['quantity'],
                    'error_source' => $validated['error_source'],
                    'operator_id' => $operatorId,
                    'responsible_name' => in_array($validated['error_source'], ['vn_design', 'supplier'], true)
                        ? trim($validated['responsible_name'])
                        : null,
                    'reported_by' => $user->id,
                    'reported_by_name' => $user->username,
                    'reason' => $validated['reason'],
                    'track_url' => $validated['track_url'],
                ];

                $deductStock = function () use ($remake, $stockMetadata, $validated, $variant): void {
                    $stockResult = $this->stockService->adjustStock(
                        $variant->variant_id,
                        -$validated['quantity'],
                        'decrease',
                        "Garment consumed by confirmed remake #{$remake->id}",
                        $stockMetadata,
                    );

                    if (!($stockResult['success'] ?? false)) {
                        throw new \RuntimeException(
                            $stockResult['message'] ?? 'Could not deduct the remake garment from stock.'
                        );
                    }
                };

                // A wrong garment uses a different variant, so restore the ordered variant
                // during reset. A same-variant remake keeps the original garment consumed.
                if ($validated['garment_source'] === 'other') {
                    $deductStock();
                }

                $resetResult = $this->orderItemService->qcRejectItem(
                    $item->id,
                    false,
                    $validated['garment_source'] === 'other',
                );
                if (!($resetResult['success'] ?? false)) {
                    throw new \RuntimeException(
                        $resetResult['message'] ?? 'The remake workflow could not be reset.'
                    );
                }

                if ($validated['garment_source'] === 'item') {
                    $deductStock();
                }

                return [$remake, $resetResult];
            });
        } catch (\RuntimeException $exception) {
            Log::warning('Remake confirmation rolled back', [
                'order_id' => $order->id,
                'order_item_id' => $item->id,
                'variant_id' => $variant->variant_id,
                'garment_source' => $validated['garment_source'],
                'message' => $exception->getMessage(),
            ]);

            return response()->json([
                'success' => false,
                'message' => $exception->getMessage(),
            ], HttpCode::BAD_REQUEST);
        }

        Cache::forget("track_v2_{$order->id}");
        Cache::forget("track_v3_{$order->id}?page={$itemNumber}");
        Log::info('Remake confirmed and garment stock deducted', [
            'remake_id' => $remake->id,
            'order_id' => $order->id,
            'order_ref' => $order->ref_id,
            'order_item_id' => $item->id,
            'item_number' => $itemNumber,
            'ordered_variant_id' => $item->variant_id,
            'deducted_variant_id' => $variant->variant_id,
            'garment_source' => $validated['garment_source'],
            'quantity' => $validated['quantity'],
            'reported_by' => $user->id,
            'reason' => $validated['reason'],
        ]);
        $remake->load(['operator:id,username', 'reporter:id,username']);

        return response()->json([
            'success' => true,
            'message' => 'Remake item created, stock deducted, and returned to production.',
            'data' => $this->formatRemake($remake),
        ], HttpCode::SUCCESS);
    }

    public static function formatRemake(OrderItemRemake $remake): array
    {
        return [
            'id' => $remake->id,
            'link_id' => $remake->track_url,
            'date' => $remake->created_at,
            'order_id' => $remake->order_id,
            'order_item_id' => $remake->order_item_id,
            'item_number' => $remake->item_number,
            'variant_id' => $remake->variant_id,
            'mockup_url' => $remake->mockup_url,
            'quantity' => $remake->quantity,
            'style' => $remake->style,
            'color' => $remake->color,
            'size' => $remake->size,
            'operator' => $remake->operator ? [
                'id' => $remake->operator->id,
                'username' => $remake->operator->username,
            ] : null,
            'error_source' => $remake->error_source ?: 'operator',
            'responsible_name' => $remake->responsible_name,
            'garment_source' => $remake->garment_source ?: 'item',
            'reported_by' => $remake->reporter ? [
                'id' => $remake->reporter->id,
                'username' => $remake->reporter->username,
            ] : null,
            'position' => $remake->position,
            'reason' => $remake->reason,
            'status' => $remake->status,
            'unit_price' => $remake->unit_price,
            'price' => $remake->price,
            'created_at' => $remake->created_at,
        ];
    }

    /**
     * Gia du kien cua mot remake, de man track hien truoc khi bao.
     * Cung cach tinh voi store(): ao that bi dung hong (ao cua item, hoac ao
     * khac neu chon), tra bang remake_prices, chua khai thi lay gia item.
     */
    public function price(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'item_id' => 'required|integer|exists:order_items,id',
            'wrong_variant_id' => 'nullable|string|max:255',
        ]);

        $item = OrderItem::with('productVariant')->findOrFail($validated['item_id']);
        $variant = !empty($validated['wrong_variant_id'])
            ? ProductVariant::where('variant_id', $validated['wrong_variant_id'])->first()
            : $item->productVariant;

        $giaBang = \App\Models\RemakePrice::giaCho($variant);

        return response()->json([
            'success' => true,
            'data' => [
                'unit_price' => $giaBang ?? (float) ($item->price ?? 0),
                'from_price_table' => $giaBang !== null,
            ],
        ]);
    }
}
