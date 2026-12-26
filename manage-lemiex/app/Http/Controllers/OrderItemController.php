<?php

namespace App\Http\Controllers;

use App\Enums\UserRole;
use App\Http\Requests\ChangeItemStatusRequest;
use App\Models\OrderItem;
use App\Services\OrderItemService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;

class OrderItemController extends Controller
{
    protected $orderItemService;

    public function __construct(OrderItemService $orderItemService)
    {
        $this->orderItemService = $orderItemService;
    }

    /**
     * Update the note on a single order item.
     */
    public function updateItemNote(Request $request): JsonResponse
    {
        try {
            $validated = $request->validate([
                'item_id' => 'required|integer',
                'note' => 'nullable|string|max:2000',
            ]);

            $user = Auth::user();
            if (!$user) {
                return response()->json([
                    'code' => 401,
                    'status' => false,
                    'message' => 'Unauthorized',
                    'data' => null,
                ], 401);
            }

            $item = OrderItem::find($validated['item_id']);
            if (!$item) {
                return response()->json([
                    'code' => 404,
                    'status' => false,
                    'message' => 'Item not found',
                    'data' => null,
                ], 404);
            }

            $item->note = $validated['note'] ?? null;
            $item->save();

            // Notify the group when a note is set/changed on this item.
            if (trim((string) $item->note) !== '') {
                \App\Jobs\NotifyItemNoteTelegram::dispatch($item->order_id, [(int) $item->id], 'updated');
            }

            // The track-order endpoint caches its response for 10 minutes, so the new
            // note would not show until it expires. Invalidate that cache now.
            $this->clearTrackOrderCache($item->order_id);

            return response()->json([
                'code' => 200,
                'status' => true,
                'message' => 'Item note updated',
                'data' => ['item_id' => $item->id, 'note' => $item->note],
            ]);
        } catch (\Illuminate\Validation\ValidationException $e) {
            return response()->json([
                'code' => 422,
                'status' => false,
                'message' => $e->getMessage(),
                'data' => $e->errors(),
            ], 422);
        } catch (\Exception $e) {
            Log::error('updateItemNote failed', ['error' => $e->getMessage()]);
            return response()->json([
                'code' => 500,
                'status' => false,
                'message' => 'Failed to update item note',
                'data' => null,
            ], 500);
        }
    }

    /**
     * Invalidate the cached track-order responses for an order (all stt / item_id /
     * item_stt variants), mirroring OrderController@clearTrackOrderCache. Used after
     * mutating item data so the change shows immediately instead of after the cache TTL.
     */
    private function clearTrackOrderCache(int $orderId): void
    {
        try {
            $items = OrderItem::where('order_id', $orderId)->select('id', 'quantity')->get();
            $trackPrefixes = ["track_{$orderId}", "track_v2_{$orderId}"];

            foreach ($trackPrefixes as $baseKey) {
                Cache::forget($baseKey);
            }

            $cumulativeStt = 0;
            $itemStt = 0;
            foreach ($items as $item) {
                $itemStt++;
                $itemId = $item->id;
                $quantity = (int) ($item->quantity ?? 1);
                Cache::forget("track_v3_{$orderId}?page={$itemStt}");

                foreach ($trackPrefixes as $prefix) {
                    Cache::forget("{$prefix}?item_stt={$itemStt}");
                    Cache::forget("{$prefix}?item_id={$itemId}");
                    Cache::forget("{$prefix}?item_id={$itemId}&item_stt={$itemStt}");
                }

                for ($q = 1; $q <= $quantity; $q++) {
                    $cumulativeStt++;
                    foreach ($trackPrefixes as $prefix) {
                        Cache::forget("{$prefix}?stt={$cumulativeStt}");
                        Cache::forget("{$prefix}?stt={$cumulativeStt}&item_id={$itemId}");
                        Cache::forget("{$prefix}?stt={$cumulativeStt}&item_stt={$itemStt}");
                        Cache::forget("{$prefix}?stt={$cumulativeStt}&item_id={$itemId}&item_stt={$itemStt}");
                    }
                }
            }
        } catch (\Exception $e) {
            Log::error('Failed to clear track order cache (item note)', [
                'order_id' => $orderId,
                'error' => $e->getMessage(),
            ]);
        }
    }

    /**
     * Change item workflow status
     * Stage is determined by user role:
     * - Staff/Admin/Support → stage: staff
     * - QC → stage: qc
     * - Packing → stage: packing
     * - Shipout → stage: shipout
     */
    public function changeItemStatus(ChangeItemStatusRequest $request): JsonResponse
    {
        try {
            $itemId = $request->input('item_id');
            $metaKey = $request->input('meta_key'); // This is the position (front, back, etc.)
            $status = $request->boolean('status');

            $user = Auth::user();

            if (!$user) {
                return response()->json([
                    'code' => 401,
                    'status' => false,
                    'message' => 'Unauthorized',
                    'data' => null
                ], 401);
            }

            // Determine stage based on user role
            $stage = $this->getStageByRole($user->role_id);

            Log::info('Change item workflow status request', [
                'item_id' => $itemId,
                'position' => $metaKey,
                'stage' => $stage,
                'status' => $status,
                'user_id' => $user->id,
                'role_id' => $user->role_id
            ]);

            // For QC/Packing/Shipout: Auto-complete ALL positions (no need for meta_key)
            if (in_array($stage, ['qc', 'packing', 'shipout'])) {
                $result = $this->orderItemService->completeAllPositionsForStage($itemId, $stage, $status);
            } else {
                // For Staff: Update individual position
                $result = $this->orderItemService->changeWorkflowStatus($itemId, $metaKey, $stage, $status);
            }

            if (!$result['success']) {
                $httpCode = $result['code'] ?? 400;
                return response()->json([
                    'code' => $httpCode,
                    'status' => false,
                    'message' => $result['message'] ?? 'Failed to change item status',
                    'data' => null
                ], $httpCode);
            }

            return response()->json([
                'code' => 200,
                'status' => true,
                'message' => $result['message'] ?? 'Item status updated successfully',
                'data' => $result['data'] ?? null
            ], 200);
        } catch (\Exception $e) {
            Log::error('Failed to change item workflow status', [
                'item_id' => $request->input('item_id'),
                'meta_key' => $request->input('meta_key'),
                'error' => $e->getMessage(),
                'trace' => $e->getTraceAsString()
            ]);

            return response()->json([
                'code' => 500,
                'status' => false,
                'message' => 'Internal server error',
                'data' => null
            ], 500);
        }
    }

    /**
     * Get workflow stage based on user role
     */
    private function getStageByRole(int $roleId): string
    {
        return match ($roleId) {
            UserRole::QC => 'qc',
            UserRole::PACKING => 'packing',
            UserRole::SHIPOUT => 'shipout',
            default => 'staff', // Admin, Staff, Support, etc. → staff stage
        };
    }

    /**
     * QC Reject Item - Reset all workflows, unmap stock, return to support
     * Called by QC app when rejecting an item
     * 
     * Request: { item_id }
     */
    public function qcRejectItem(Request $request): JsonResponse
    {
        try {
            $itemId = $request->input('item_id');

            $user = Auth::user();

            if (!$user) {
                return response()->json([
                    'code' => 401,
                    'status' => false,
                    'message' => 'Unauthorized',
                    'data' => null
                ], 401);
            }

            // Only QC or Admin can reject
            if ($user->role_id !== UserRole::QC && $user->role_id !== UserRole::ADMIN) {
                return response()->json([
                    'code' => 403,
                    'status' => false,
                    'message' => 'Only QC can reject items',
                    'data' => null
                ], 403);
            }

            Log::info('QC reject item request', [
                'item_id' => $itemId,
                'user_id' => $user->id
            ]);

            $result = $this->orderItemService->qcRejectItem($itemId);

            if (!$result['success']) {
                $httpCode = $result['code'] ?? 400;
                return response()->json([
                    'code' => $httpCode,
                    'status' => false,
                    'message' => $result['message'] ?? 'Failed to reject item',
                    'data' => null
                ], $httpCode);
            }

            return response()->json([
                'code' => 200,
                'status' => true,
                'message' => $result['message'] ?? 'Item rejected successfully',
                'data' => $result['data'] ?? null
            ], 200);
        } catch (\Exception $e) {
            Log::error('Failed to reject item', [
                'item_id' => $request->input('item_id'),
                'error' => $e->getMessage(),
                'trace' => $e->getTraceAsString()
            ]);

            return response()->json([
                'code' => 500,
                'status' => false,
                'message' => 'Internal server error',
                'data' => null
            ], 500);
        }
    }
}
