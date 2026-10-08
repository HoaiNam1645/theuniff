<?php

namespace App\Http\Controllers;

use App\Models\Design;
use App\Models\DesignItem;
use App\Models\OrderItem;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;

class DesignController extends Controller
{
    /** The 4 design sides shown as upload slots (one row per order item). */
    private const SIDES = ['front', 'back', 'sleeve_left', 'sleeve_right'];

    /** Max upload size (50MB) — same as the existing design upload limit. */
    private const MAX_SIZE_KB = 50 * 1024;

    /**
     * List order items (one row per item) with their order_id, mockup, and the design file of each
     * of the 4 sides. Searchable by order ref/stt/id or item id.
     */
    public function index(Request $request): JsonResponse
    {
        try {
            $perPage = (int) $request->input('per_page', 20);

            // Separate search inputs (each optional). Guard against literal "undefined"/"null".
            $clean = function ($v) {
                $v = trim((string) $v);
                return in_array(strtolower($v), ['undefined', 'null'], true) ? '' : $v;
            };
            $orderId = $clean($request->input('order_id', ''));
            $refId = $clean($request->input('ref_id', ''));

            $query = OrderItem::query()
                // Only items the seller flagged as "No Design" (team must create the design).
                ->where('is_no_design', true)
                ->with([
                    'order:id,ref_id,order_stt',
                    'productVariant:id,variant_id,style,color,size',
                    'designs.items',
                ])
                ->select(['id', 'order_id', 'variant_id', 'product_name', 'quantity', 'mockup', 'mockup_back', 'is_no_design']);

            // Order id: match orders.id (exact when numeric) or order_stt.
            if ($orderId !== '') {
                $query->whereHas('order', function ($o) use ($orderId) {
                    $o->where('order_stt', 'like', "%{$orderId}%");
                    if (is_numeric($orderId)) {
                        $o->orWhere('id', (int) $orderId);
                    }
                });
            }

            // Ref id: match orders.ref_id.
            if ($refId !== '') {
                $query->whereHas('order', function ($o) use ($refId) {
                    $o->where('ref_id', 'like', "%{$refId}%");
                });
            }

            $items = $query->orderByDesc('order_id')->orderBy('id')->paginate($perPage);

            $rows = $items->getCollection()->map(function ($item) {
                $design = $item->designs->first();
                $bySide = [];
                if ($design) {
                    foreach ($design->items as $di) {
                        if ($di->type) {
                            $bySide[$di->type] = [
                                'design_item_id' => $di->id,
                                'file_name' => $di->file_name,
                                'url' => $di->file_path,
                            ];
                        }
                    }
                }

                $sides = [];
                foreach (self::SIDES as $side) {
                    $sides[$side] = $bySide[$side] ?? null;
                }

                return [
                    'item_id' => $item->id,
                    'order_id' => $item->order_id,
                    'order_ref' => $item->order->ref_id ?? null,
                    'order_stt' => $item->order->order_stt ?? null,
                    'product_name' => $item->product_name,
                    'variant' => $item->productVariant ? [
                        'variant_id' => $item->productVariant->variant_id,
                        'style' => $item->productVariant->style,
                        'color' => $item->productVariant->color,
                        'size' => $item->productVariant->size,
                    ] : null,
                    'mockup' => $item->mockup,
                    'mockup_back' => $item->mockup_back,
                    'sides' => $sides,
                ];
            });

            return response()->json([
                'code' => 200,
                'status' => true,
                'message' => 'Designs retrieved successfully',
                'data' => [
                    'items' => $rows,
                    'pagination' => [
                        'current_page' => $items->currentPage(),
                        'per_page' => $items->perPage(),
                        'total' => $items->total(),
                        'last_page' => $items->lastPage(),
                        'from' => $items->firstItem(),
                        'to' => $items->lastItem(),
                    ],
                ],
            ]);
        } catch (\Exception $e) {
            Log::error('Failed to list designs', ['error' => $e->getMessage()]);
            return response()->json([
                'code' => 500,
                'status' => false,
                'message' => 'Failed to load designs',
                'error' => config('app.debug') ? $e->getMessage() : null,
            ], 500);
        }
    }

    /**
     * Upload (or replace) the design file of one side of an order item. Accepts ANY file format.
     */
    public function upload(Request $request): JsonResponse
    {
        $request->validate([
            'item_id' => 'required|integer|exists:order_items,id',
            'side' => 'required|in:' . implode(',', self::SIDES),
            'file' => 'required|file|max:' . self::MAX_SIZE_KB,
        ]);

        try {
            $item = OrderItem::findOrFail($request->item_id);

            // One design per order item; create it (with order_id) on first upload.
            $design = Design::firstOrCreate(
                ['item_id' => $item->id],
                ['user_id' => Auth::id(), 'order_id' => $item->order_id, 'status' => 1]
            );
            if (!$design->order_id) {
                $design->update(['order_id' => $item->order_id]);
            }

            // Store the raw file to B2 (any format; file_type left null on purpose).
            // Name = designs/{order_id}_{item_id}_{side}_{timestamp}.{ext} (no original name).
            $file = $request->file('file');
            $original = $file->getClientOriginalName();
            $ext = $file->getClientOriginalExtension();
            $filename = "designs/{$item->order_id}_{$item->id}_{$request->side}_" . time()
                . ($ext ? ".{$ext}" : '');
            Storage::disk('b2')->put($filename, file_get_contents($file->getRealPath()), 'public');
            $url = env('B2_URL', 'https://s3.us-east-005.backblazeb2.com') . '/' . env('B2_BUCKET', 'Lemiex-Fulfillment') . '/' . $filename;

            // Replace the existing file for this side, if any.
            $designItem = DesignItem::updateOrCreate(
                ['design_id' => $design->id, 'type' => $request->side],
                ['file_path' => $url, 'file_name' => $original, 'file_type' => null]
            );

            return response()->json([
                'code' => 200,
                'status' => true,
                'message' => 'Uploaded successfully',
                'data' => [
                    'item_id' => $item->id,
                    'side' => $request->side,
                    'design_item_id' => $designItem->id,
                    'file_name' => $original,
                    'url' => $url,
                ],
            ]);
        } catch (\Exception $e) {
            Log::error('Failed to upload design', ['error' => $e->getMessage()]);
            return response()->json([
                'code' => 500,
                'status' => false,
                'message' => 'Upload failed',
                'error' => config('app.debug') ? $e->getMessage() : null,
            ], 500);
        }
    }

    /**
     * Remove the design file of one side (deletes the design_item row).
     */
    public function deleteFile($id): JsonResponse
    {
        $designItem = DesignItem::find($id);
        if (!$designItem) {
            return response()->json([
                'code' => 404,
                'status' => false,
                'message' => 'Design file not found',
            ], 404);
        }

        try {
            $designItem->delete();
            return response()->json([
                'code' => 200,
                'status' => true,
                'message' => 'Removed successfully',
            ]);
        } catch (\Exception $e) {
            return response()->json([
                'code' => 500,
                'status' => false,
                'message' => 'Failed to remove design file',
                'error' => config('app.debug') ? $e->getMessage() : null,
            ], 500);
        }
    }
}
