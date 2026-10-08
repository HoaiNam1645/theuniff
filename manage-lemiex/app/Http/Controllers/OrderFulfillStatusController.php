<?php

namespace App\Http\Controllers;

use App\Constants\HttpCode;
use App\Enums\OrderFulfillStatus;
use App\Http\Requests\ChangeFulfillStatusRequest;
use App\Services\OrderFulfillStatusService;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Log;

class OrderFulfillStatusController extends Controller
{
    protected $fulfillStatusService;

    public function __construct(OrderFulfillStatusService $fulfillStatusService)
    {
        $this->fulfillStatusService = $fulfillStatusService;
    }

    /**
     * Get all available fulfill statuses with counts
     * Supports optional category filter (embroidery/print)
     */
    public function getFulfillStatuses(\Illuminate\Http\Request $request): JsonResponse
    {
        $statuses = OrderFulfillStatus::allWithLabels();
        $user = $request->user();

        // Check if user is a Seller
        $isSeller = $user->role && strtolower($user->role->name) === 'seller';
        $isAdmin = $user->role && $user->role->name === 'Admin';

        // Scope the counts to what this user is allowed to see, same as the order list:
        // Seller -> own orders; SellerPartner -> their panel's sellers; Admin/Staff -> all (null).
        $visibleSellerIds = \App\Models\Panel::visibleSellerIdsFor($user);

        // Count orders by status
        $query = \App\Models\Order::query();

        if ($visibleSellerIds !== null) {
            $query->whereIn('seller_id', $visibleSellerIds);
        }

        // Apply category filter if provided
        if ($request->filled('category')) {
            $category = $request->input('category');
            if ($category === 'embroidery') {
                $query->whereIn('order_type', \App\Enums\OrderType::embroideryTypes());
            } elseif ($category === 'print') {
                $query->whereIn('order_type', \App\Enums\OrderType::printTypes());
            }
        }

        $counts = $query->select('fulfill_status', \Illuminate\Support\Facades\DB::raw('count(*) as total'))
            ->groupBy('fulfill_status')
            ->pluck('total', 'fulfill_status')
            ->toArray();

        // For Sellers: Merge pending_stock count into confirm
        if ($isSeller && isset($counts['pending_stock'])) {
            $counts['confirm'] = ($counts['confirm'] ?? 0) + $counts['pending_stock'];
            unset($counts['pending_stock']);
        }

        // Merge counts into statuses
        $data = array_map(function ($status) use ($counts) {
            $count = $counts[$status['value']] ?? 0;
            return [
                'value' => $status['value'],
                'label' => $status['label'],
                'count' => $count,
                'display_label' => $status['label'] . " ($count)"
            ];
        }, $statuses);

        if (!$isAdmin) {
            $data = array_values(array_filter($data, function ($status) {
                return $status['value'] !== OrderFulfillStatus::AWAITING_SHIPPED;
            }));
        }

        // For Sellers: Remove pending_stock from the list
        if ($isSeller) {
            $data = array_values(array_filter($data, fn ($status) => $status['value'] !== 'pending_stock'));
        }

        return response()->json([
            'code' => HttpCode::SUCCESS,
            'status' => true,
            'message' => 'Fulfill statuses retrieved successfully',
            'data' => $data
        ], HttpCode::SUCCESS);
    }

    /**
     * Change fulfill status of an order
     */
    public function changeFulfillStatus(ChangeFulfillStatusRequest $request): JsonResponse
    {
        try {
            $validated = $request->validated();
            $result = $this->fulfillStatusService->changeFulfillStatus(
                $validated['order_id'],
                $validated['fulfill_status']
            );

            if (!$result['success']) {
                return response()->json([
                    'code' => $result['code'] ?? HttpCode::BAD_REQUEST,
                    'status' => false,
                    'message' => $result['message'],
                    'data' => null
                ], $result['code'] ?? HttpCode::BAD_REQUEST);
            }

            return response()->json([
                'code' => HttpCode::SUCCESS,
                'status' => true,
                'message' => 'Fulfill status changed successfully',
                'data' => $result['data']
            ], HttpCode::SUCCESS);
        } catch (\Exception $e) {
            Log::error('Failed to change fulfill status', [
                'error' => $e->getMessage(),
                'trace' => $e->getTraceAsString()
            ]);

            return response()->json([
                'code' => HttpCode::SERVER_ERROR,
                'status' => false,
                'message' => 'Failed to change fulfill status: ' . $e->getMessage(),
                'data' => null
            ], HttpCode::SERVER_ERROR);
        }
    }
}
