<?php

namespace App\Http\Controllers;

use App\Constants\BuyLabelConstants;
use App\Constants\HttpCode;
use App\Services\BuyLabelService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Validator;

class BuyLabelController extends Controller
{
    private BuyLabelService $buyLabelService;

    public function __construct(BuyLabelService $buyLabelService)
    {
        $this->buyLabelService = $buyLabelService;
    }

    /**
     * Manual buy label for single order (ShipEngine)
     */
    public function buyLabelShipEngine(Request $request): JsonResponse
    {
        // Validate request
        $validator = Validator::make($request->all(), [
            BuyLabelConstants::FIELD_ORDER_ID => 'required|integer|exists:orders,id',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'code' => HttpCode::VALIDATION_ERROR,
                'status' => false,
                'message' => BuyLabelConstants::INVALID_ORDER_ID,
                'errors' => $validator->errors(),
            ], HttpCode::VALIDATION_ERROR);
        }

        $orderId = $request->input(BuyLabelConstants::FIELD_ORDER_ID);
        $user = Auth::user();
        // Call service
        $result = $this->buyLabelService->buyLabelForOrder($orderId, $user);

        return response()->json($result, $result['code']);
    }

    /**
     * Buy labels for multiple orders (batch)
     */
    public function buyAllLabel(Request $request): JsonResponse
    {
        // Validate request
        $validator = Validator::make($request->all(), [
            'order_ids' => 'required|array|min:1',
            'order_ids.*' => 'integer|exists:orders,id',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'code' => HttpCode::VALIDATION_ERROR,
                'status' => false,
                'message' => BuyLabelConstants::INVALID_ORDER_IDS,
                'errors' => $validator->errors(),
            ], HttpCode::VALIDATION_ERROR);
        }

        $orderIds = $request->input('order_ids');
        $user = Auth::user();

        // Call service
        $result = $this->buyLabelService->dispatchBatchBuyLabel($orderIds, $user);

        return response()->json($result, $result['code']);
    }

    /**
     * Check which orders are eligible for buying labels
     */
    public function checkEligibleOrders(Request $request): JsonResponse
    {
        // Validate request
        $validator = Validator::make($request->all(), [
            'order_ids' => 'required|array|min:1',
            'order_ids.*' => 'integer|exists:orders,id',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'code' => HttpCode::VALIDATION_ERROR,
                'status' => false,
                'message' => BuyLabelConstants::INVALID_ORDER_IDS,
                'errors' => $validator->errors(),
            ], HttpCode::VALIDATION_ERROR);
        }

        $orderIds = $request->input('order_ids');
        $user = Auth::user();

        // Call service
        $result = $this->buyLabelService->checkEligibleOrders($orderIds, $user);

        return response()->json($result, $result['code']);
    }

    /**
     * Hoan tien label Shippo cua mot don — NUT BAM THU CONG, chi Admin.
     *
     * Cung mot endpoint dam hai viec:
     *  - chua co yeu cau hoan (hoac lan truoc ERROR): tao yeu cau moi;
     *  - dang QUEUED/PENDING: query Shippo lay trang thai moi nhat.
     * Trang thai luu trong orders.shipping_json (khoa label_refund) — khong
     * them cot, va chi tiet don (transformForAdmin) doc ra tu day.
     */
    public function refundLabel(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'order_id' => 'required|integer|exists:orders,id',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'code' => HttpCode::VALIDATION_ERROR,
                'status' => false,
                'message' => 'Invalid order id',
                'errors' => $validator->errors(),
            ], HttpCode::VALIDATION_ERROR);
        }

        $user = Auth::user();
        if (!$user || !$user->role || strtolower($user->role->name) !== 'admin') {
            return response()->json([
                'code' => HttpCode::FORBIDDEN,
                'status' => false,
                'message' => 'Only Admin can refund labels',
            ], HttpCode::FORBIDDEN);
        }

        $order = \App\Models\Order::find($request->order_id);
        $json = json_decode($order->shipping_json ?? '', true) ?: [];
        $transactionId = $json['label_id'] ?? null;

        if (!is_string($transactionId) || $transactionId === '') {
            return response()->json([
                'code' => HttpCode::VALIDATION_ERROR,
                'status' => false,
                'message' => 'Order has no system-bought label (missing Shippo transaction id)',
            ], HttpCode::VALIDATION_ERROR);
        }

        if (str_starts_with($transactionId, 'se-')) {
            return response()->json([
                'code' => HttpCode::VALIDATION_ERROR,
                'status' => false,
                'message' => 'Label was bought via ShipEngine — cannot refund through Shippo',
            ], HttpCode::VALIDATION_ERROR);
        }

        $shippo = app(\App\Services\ShippoService::class);
        $refund = $json['label_refund'] ?? null;

        try {
            if ($refund && in_array($refund['status'] ?? '', ['QUEUED', 'PENDING'], true)) {
                // Da co yeu cau dang cho — cap nhat trang thai tu Shippo
                $moi = $shippo->getRefund($refund['object_id']);
                $refund['status'] = $moi['status'] ?? $refund['status'];
                $refund['checked_at'] = now()->toDateTimeString();
                $json['label_refund'] = $refund;
                $order->shipping_json = json_encode($json);
                $order->save();

                return response()->json([
                    'code' => HttpCode::SUCCESS,
                    'status' => true,
                    'message' => 'Refund status: ' . $refund['status'],
                    'data' => $refund,
                ]);
            }

            if ($refund && ($refund['status'] ?? '') === 'SUCCESS') {
                return response()->json([
                    'code' => HttpCode::SUCCESS,
                    'status' => true,
                    'message' => 'Label already refunded',
                    'data' => $refund,
                ]);
            }

            // Tao yeu cau hoan (lan dau, hoac thu lai sau ERROR)
            $kq = $shippo->refundLabel($transactionId);
            $refund = [
                'object_id' => $kq['object_id'] ?? null,
                'status' => $kq['status'] ?? 'QUEUED',
                'requested_at' => now()->toDateTimeString(),
                'requested_by' => $user->id,
            ];
            $json['label_refund'] = $refund;
            $order->shipping_json = json_encode($json);
            $order->save();

            \App\Models\Timeline::create([
                'object' => BuyLabelConstants::TIMELINE_OBJECT_ORDER,
                'object_id' => $order->id,
                'owner_id' => $user->id,
                'action' => 'refund_label',
                'note' => sprintf('Label refund requested by %s (Shippo %s, status %s)',
                    $user->username, $refund['object_id'] ?? '?', $refund['status']),
            ]);

            return response()->json([
                'code' => HttpCode::SUCCESS,
                'status' => true,
                'message' => 'Refund requested: ' . $refund['status'],
                'data' => $refund,
            ]);
        } catch (\Exception $e) {
            return response()->json([
                'code' => HttpCode::SERVER_ERROR,
                'status' => false,
                'message' => 'Refund failed: ' . $e->getMessage(),
            ], HttpCode::SERVER_ERROR);
        }
    }
}
