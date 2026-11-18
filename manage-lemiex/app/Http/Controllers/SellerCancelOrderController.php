<?php

namespace App\Http\Controllers;

use App\Constants\HttpCode;
use App\Enums\OrderFulfillStatus;
use App\Enums\OrderPaymentStatus;
use App\Models\Order;
use App\Models\Timeline;
use App\Services\OrderFulfillStatusService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class SellerCancelOrderController extends Controller
{
    public function __construct(
        protected OrderFulfillStatusService $orderFulfillStatusService
    ) {}

    /**
     * Seller self-cancel unpaid order
     * 
     * This endpoint allows sellers to cancel their own orders that:
     * - Are still in 'new_order' status
     * - Have NOT been paid yet
     * 
     * No payment refund is needed. Any stock mapped early is restored before
     * the production records are cancelled.
     * 
     * @param Request $request
     * @return JsonResponse
     */
    public function sellerCancel(Request $request): JsonResponse
    {
        $request->validate([
            'order_id' => 'required|integer|exists:orders,id',
            'reason' => 'nullable|string|max:500',
        ]);

        try {
            $orderId = $request->input('order_id');
            $reason = $request->input('reason', 'Seller cancelled');

            $user = Auth::user();
            $userRole = $user->role->name ?? null;

            // Load order
            $order = Order::find($orderId);

            if (!$order) {
                return response()->json([
                    'code' => HttpCode::NOT_FOUND,
                    'status' => false,
                    'message' => 'Order not found',
                    'data' => null
                ], HttpCode::NOT_FOUND);
            }

            // Check if user is the seller of this order (for Seller role)
            if ($userRole === 'Seller' && $order->seller_id !== $user->id) {
                return response()->json([
                    'code' => HttpCode::FORBIDDEN,
                    'status' => false,
                    'message' => 'You can only cancel your own orders',
                    'data' => null
                ], HttpCode::FORBIDDEN);
            }

            // Check 1: Order must be in 'new_order' status
            if ($order->fulfill_status !== OrderFulfillStatus::NEW_ORDER) {
                return response()->json([
                    'code' => HttpCode::BAD_REQUEST,
                    'status' => false,
                    'message' => 'Only new orders can be cancelled by seller. Current status: ' . $order->fulfill_status,
                    'data' => null
                ], HttpCode::BAD_REQUEST);
            }

            // Check 2: Order must NOT be paid
            if ($order->payment_status === OrderPaymentStatus::PAID) {
                return response()->json([
                    'code' => HttpCode::BAD_REQUEST,
                    'status' => false,
                    'message' => 'Cannot cancel paid orders. Please contact support for assistance.',
                    'data' => null
                ], HttpCode::BAD_REQUEST);
            }

            $username = $user->username ?? 'Seller';

            DB::transaction(function () use ($order, $user, $username, $reason) {
                // Safe no-op for regular orders; only mapped productions restore stock.
                $this->orderFulfillStatusService->unmapStock(
                    $order->id,
                    'order cancelled before production'
                );
                $this->orderFulfillStatusService->cancelProductions($order);

                $order->fulfill_status = OrderFulfillStatus::CANCELLED;
                $order->save();

                Timeline::create([
                    'object' => 'order',
                    'object_id' => $order->id,
                    'owner_id' => $user->id,
                    'action' => 'cancelled',
                    'note' => "{$username} cancelled order #{$order->id}" . ($reason ? " - Reason: {$reason}" : '')
                ]);
            });

            Log::info('Seller cancelled order', [
                'order_id' => $orderId,
                'seller_id' => $order->seller_id,
                'cancelled_by' => $user->id,
                'reason' => $reason,
            ]);

            return response()->json([
                'code' => HttpCode::SUCCESS,
                'status' => true,
                'message' => 'Order cancelled successfully',
                'data' => [
                    'id' => $order->id,
                    'fulfill_status' => $order->fulfill_status,
                    'updated_at' => $order->updated_at,
                ]
            ], HttpCode::SUCCESS);
        } catch (\Exception $e) {
            Log::error('Failed to cancel order by seller', [
                'order_id' => $request->input('order_id'),
                'error' => $e->getMessage(),
                'trace' => $e->getTraceAsString()
            ]);

            return response()->json([
                'code' => HttpCode::SERVER_ERROR,
                'status' => false,
                'message' => 'Failed to cancel order: ' . $e->getMessage(),
                'data' => null
            ], HttpCode::SERVER_ERROR);
        }
    }
}
