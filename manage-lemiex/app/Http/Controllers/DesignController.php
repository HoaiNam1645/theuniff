<?php

namespace App\Http\Controllers;

use App\Enums\UserRole;
use App\Models\Design;
use App\Models\DesignItem;
use App\Models\DesignLog;
use App\Models\OrderItem;
use App\Models\Panel;
use App\Models\Timeline;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\Validator;
use Tymon\JWTAuth\Facades\JWTAuth;

class DesignController extends Controller
{
    /** The 4 design sides shown as upload slots (one row per order item). */
    private const SIDES = ['front', 'back', 'sleeve_left', 'sleeve_right'];

    /** Max upload size (50MB) — same as the existing design upload limit. */
    private const MAX_SIZE_KB = 50 * 1024;

    /** Max bytes downloaded while extracting an EMB preview. */
    private const MAX_EMB_PREVIEW_BYTES = 50 * 1024 * 1024;

    /**
     * List order items (one row per item) with their order_id, mockup, and the design file of each
     * of the 4 sides. Searchable by order ref/stt/id or item id.
     */
    public function index(Request $request): JsonResponse
    {
        try {
            $authUser = $this->resolveDesignIndexUser($request);
            if (!$authUser) {
                return response()->json([
                    'code' => 401,
                    'status' => false,
                    'message' => 'Unauthorized. Please provide a valid Bearer token or API key.',
                ], 401);
            }

            // 1..100: tranh mot request keo ca bang khi so design lon.
            $perPage = max(1, min(100, (int) $request->input('per_page', 20) ?: 20));

            // Separate search inputs (each optional). Guard against literal "undefined"/"null".
            $clean = function ($v) {
                $v = trim((string) $v);
                return in_array(strtolower($v), ['undefined', 'null'], true) ? '' : $v;
            };
            $orderId = $clean($request->input('order_id', ''));
            $refId = $clean($request->input('ref_id', ''));
            $status = $clean($request->input('status', ''));
            if ($status !== '' && !in_array($status, Design::STATUS_NAMES, true)) {
                return response()->json([
                    'code' => 422,
                    'status' => false,
                    'message' => 'status must be one of: ' . implode(', ', Design::STATUS_NAMES),
                ], 422);
            }

            $query = OrderItem::query()
                // Only items the seller flagged as "No Design" (team must create the design).
                ->where('is_no_design', true)
                ->with([
                    'order:id,ref_id,order_stt',
                    'productVariant:id,variant_id,style,color,size',
                    'metas:id,order_item_id,meta_key,meta_value',
                    'designs.items',
                    'designs.user:id,username',
                ])
                ->select(['id', 'order_id', 'variant_id', 'method', 'product_name', 'quantity', 'mockup', 'mockup_back', 'is_no_design']);

            $visibleSellerIds = Panel::visibleSellerIdsFor($authUser);
            // Seller chi thay 2 trang thai: pending (gom ca booked — voi seller deu la "chua xong") va completed;
            // khong lo nguoi thiet ke noi bo.
            $laSeller = is_array($visibleSellerIds);
            $cacTT = $laSeller ? ['pending', 'completed'] : array_values(Design::STATUS_NAMES);
            if ($laSeller && $status === 'booked') {
                $status = 'pending';
            }
            if (is_array($visibleSellerIds)) {
                $query->whereHas('order', function ($o) use ($visibleSellerIds) {
                    $o->whereIn('seller_id', $visibleSellerIds);
                });
            }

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

            // So luong theo tung trang thai (cung bo loc tim kiem / quyen xem), cho 3 cot kanban.
            // with_counts=0: bo qua (giao dien kanban chi can dem 1 lan cho ca 3 cot).
            $counts = null;
            $board = $request->boolean('board'); // board=1: tra ca 3 cot trong 1 request
            foreach ($request->boolean('with_counts', true) && !$board ? $cacTT : [] as $ten) {
                $counts[$ten] = $this->locTrangThai(clone $query, $ten, $laSeller)->count();
            }
            if ($status !== '') {
                $this->locTrangThai($query, $status, $laSeller);
            }

            $dongItem = function ($item) use ($laSeller) {
                $design = $item->designs->first();
                $bySide = [];
                $slotsBySide = []; // mat => [slot => file] (toi da 4 file / mat)
                if ($design) {
                    foreach ($design->items->sortBy('slot') as $di) {
                        if ($di->type) {
                            $slot = max(1, (int) ($di->slot ?: 1));
                            $slotsBySide[$di->type][$slot] = [
                                'design_item_id' => $di->id,
                                'slot' => $slot,
                                'file_name' => $di->file_name,
                                'url' => $di->file_path,
                                'source' => 'design_upload',
                            ];
                        }
                    }
                    foreach ($slotsBySide as $mat => $ds) {
                        // O 1 chua tai len -> file seller gui trong don (neu co) van la o 1, xem duoi.
                        if (isset($ds[1])) {
                            $bySide[$mat] = $ds[1];
                        }
                    }
                }

                $metasByKey = $item->metas->keyBy('meta_key');
                foreach (self::SIDES as $side) {
                    if (isset($bySide[$side])) {
                        continue;
                    }

                    $fallbacks = [
                        [$side . '_emb', 'order_emb'],
                        [$side . '_pes_original', 'order_pes_original'],
                        [$side, 'order_pes'],
                    ];

                    foreach ($fallbacks as [$metaKey, $source]) {
                        $meta = $metasByKey->get($metaKey);
                        if (!$meta || !$meta->meta_value) {
                            continue;
                        }

                        $path = parse_url($meta->meta_value, PHP_URL_PATH) ?: '';
                        $extension = $source === 'order_emb' ? 'emb' : 'pes';
                        $fileName = basename($path);
                        if (!$fileName || in_array($fileName, ['view', 'open', 'uc'], true)) {
                            $fileName = "{$side}.{$extension}";
                        }

                        $bySide[$side] = [
                            'design_item_id' => null,
                            'slot' => 1,
                            'file_name' => $fileName,
                            'url' => $meta->meta_value,
                            'source' => $source,
                        ];
                        break;
                    }
                }

                // Moi mat: `files` = du cac o (1..4) co file; ban than mat = file o nho nhat (hien ngoai the).
                $sides = [];
                foreach (self::SIDES as $side) {
                    $ds = $slotsBySide[$side] ?? [];
                    if (isset($bySide[$side])) {
                        $ds[1] = $bySide[$side];
                    }
                    ksort($ds);
                    $files = [];
                    foreach ($ds as $f) {
                        $files[] = $this->appendEmbPreviewUrl($f, $item, $side);
                    }
                    $sides[$side] = $files ? array_merge($files[0], ['files' => $files]) : null;
                }

                $maTrangThai = (int) ($design->status ?? Design::STATUS_PENDING);
                if ($laSeller && $maTrangThai === Design::STATUS_BOOKED) {
                    $maTrangThai = Design::STATUS_PENDING;
                }

                return [
                    'item_id' => $item->id,
                    'order_id' => $item->order_id,
                    'design_status' => Design::STATUS_NAMES[$maTrangThai] ?? 'pending',
                    // Nguoi nhan / hoan thanh thiet ke (null khi con pending).
                    'assignee' => (!$laSeller && $design && $maTrangThai !== Design::STATUS_PENDING && $design->user)
                        ? ['id' => $design->user->id, 'username' => $design->user->username]
                        : null,
                    'status_updated_at' => $design && $maTrangThai !== Design::STATUS_PENDING
                        ? optional($design->updated_at)->toIso8601String()
                        : null,
                    'order_ref' => $item->order->ref_id ?? null,
                    'order_stt' => $item->order->order_stt ?? null,
                    'method' => $item->method,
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
            };
            $phanTrang = fn ($p) => [
                'current_page' => $p->currentPage(),
                'per_page' => $p->perPage(),
                'total' => $p->total(),
                'last_page' => $p->lastPage(),
                'from' => $p->firstItem(),
                'to' => $p->lastItem(),
            ];

            // Kanban: trang 1 cua ca 3 cot + so luong (lay tu tong cua tung cot, khong dem rieng).
            if ($board) {
                $columns = [];
                $counts = [];
                foreach ($cacTT as $ten) {
                    $p = $this->locTrangThai(clone $query, $ten, $laSeller)
                        ->orderByDesc('order_id')->orderBy('id')
                        ->paginate($perPage, ['*'], 'page', 1);
                    $columns[$ten] = ['items' => $p->getCollection()->map($dongItem)->values(), 'pagination' => $phanTrang($p)];
                    $counts[$ten] = $p->total();
                }
                return response()->json([
                    'code' => 200,
                    'status' => true,
                    'message' => 'Designs retrieved successfully',
                    'data' => ['columns' => $columns, 'counts' => $counts],
                ]);
            }

            $items = $query->orderByDesc('order_id')->orderBy('id')->paginate($perPage);
            $rows = $items->getCollection()->map($dongItem);

            return response()->json([
                'code' => 200,
                'status' => true,
                'message' => 'Designs retrieved successfully',
                'data' => [
                    'items' => $rows,
                    'counts' => $counts, // null khi with_counts=0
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

    /** Loc item theo trang thai thiet ke. Item chua co ban ghi Design tinh la pending. */
    private function locTrangThai($query, string $ten, bool $laSeller = false)
    {
        $ma = array_search($ten, Design::STATUS_NAMES, true);
        if ($ma === Design::STATUS_PENDING && $laSeller) {
            // Seller: pending = chua hoan thanh (gom ca booked).
            return $query->whereDoesntHave('designs', fn ($d) => $d->where('status', Design::STATUS_COMPLETED));
        }
        if ($ma === Design::STATUS_PENDING) {
            return $query->whereDoesntHave('designs', function ($d) {
                $d->whereIn('status', [Design::STATUS_BOOKED, Design::STATUS_COMPLETED]);
            });
        }
        return $query->whereHas('designs', function ($d) use ($ma) {
            $d->where('status', $ma);
        });
    }

    /**
     * Doi trang thai thiet ke cua 1 item: pending | booked | completed.
     * Chuyen sang booked / completed thi ghi nguoi thao tac la nguoi phu trach.
     */
    public function updateStatus(Request $request, OrderItem $item): JsonResponse
    {
        $request->validate([
            'status' => 'required|in:' . implode(',', Design::STATUS_NAMES),
        ]);

        $ma = array_search($request->status, Design::STATUS_NAMES, true);
        $design = Design::firstOrCreate(
            ['item_id' => $item->id],
            ['user_id' => Auth::id(), 'order_id' => $item->order_id, 'status' => Design::STATUS_PENDING]
        );
        $cu = Design::STATUS_NAMES[(int) $design->status] ?? 'pending';

        $capNhat = ['status' => $ma, 'order_id' => $design->order_id ?: $item->order_id];
        if ($ma !== Design::STATUS_PENDING && Auth::id()) {
            $capNhat['user_id'] = Auth::id();
        }
        $design->update($capNhat);
        $design->touch();
        $design->load('user:id,username');

        if ($cu !== $request->status) {
            DesignLog::ghi($item, DesignLog::STATUS_CHANGED, ['from_value' => $cu, 'to_value' => $request->status]);
        }

        Log::info('Design status changed', [
            'item_id' => $item->id, 'from' => $cu, 'to' => $request->status, 'by' => Auth::id(),
        ]);

        return response()->json([
            'code' => 200,
            'status' => true,
            'message' => 'Design status updated',
            'data' => [
                'item_id' => $item->id,
                'design_status' => $request->status,
                'assignee' => $ma !== Design::STATUS_PENDING && $design->user
                    ? ['id' => $design->user->id, 'username' => $design->user->username]
                    : null,
                'status_updated_at' => $ma !== Design::STATUS_PENDING ? optional($design->updated_at)->toIso8601String() : null,
            ],
        ]);
    }

    /**
     * Nhat ky thiet ke cua 1 item (moi nhat truoc). Cung quyen xem voi danh sach Designs:
     * seller chi xem item thuoc don cua minh.
     */
    public function logs(Request $request, OrderItem $item): JsonResponse
    {
        $authUser = $this->resolveDesignIndexUser($request);
        if (!$authUser) {
            return response()->json(['code' => 401, 'status' => false, 'message' => 'Unauthorized'], 401);
        }
        $item->loadMissing('order:id,seller_id,created_at');
        $visible = Panel::visibleSellerIdsFor($authUser);
        if (is_array($visible) && !in_array((int) ($item->order->seller_id ?? 0), array_map('intval', $visible), true)) {
            return response()->json(['code' => 403, 'status' => false, 'message' => 'Forbidden'], 403);
        }

        $laSeller = is_array($visible);
        $logs = DesignLog::where('order_item_id', $item->id)
            ->orderByDesc('created_at')->orderByDesc('id')
            ->limit(300)
            ->get()
            // Seller: booked hien la pending; bo dong doi trang thai khong con y nghia (pending -> pending).
            ->map(function (DesignLog $l) use ($laSeller) {
                if ($laSeller) {
                    $l->from_value = $l->from_value === 'booked' ? 'pending' : $l->from_value;
                    $l->to_value = $l->to_value === 'booked' ? 'pending' : $l->to_value;
                }
                return $l;
            })
            ->reject(fn (DesignLog $l) => $laSeller && $l->action === DesignLog::STATUS_CHANGED && $l->from_value === $l->to_value)
            ->map(fn (DesignLog $l) => [
                'id' => $l->id,
                'action' => $l->action,
                'side' => $l->side,
                'slot' => $l->slot,
                'from' => $l->from_value,
                'to' => $l->to_value,
                'file_name' => $l->file_name,
                'file_url' => $l->file_url,
                'old_file_name' => $l->old_file_name,
                'old_file_url' => $l->old_file_url,
                'source' => $l->source,
                'note' => $l->note,
                // Seller khong thay ten nhan vien thiet ke: thao tac cua Lemiex hien chung la "Lemiex".
                'actor' => !$l->actor_name ? null : (($laSeller && (int) $l->user_id !== (int) $authUser->id) ? ['id' => null, 'username' => 'Lemiex'] : ['id' => $l->user_id, 'username' => $l->actor_name]),
                'created_at' => optional($l->created_at)->toIso8601String(),
            ])->values();

        // Moc dau: item vao hang cho thiet ke tu luc tao don (khi chua co log danh dau No Design).
        if ($item->is_no_design && !$logs->contains('action', DesignLog::NO_DESIGN_MARKED)) {
            $logs->push([
                'id' => 0,
                'action' => 'created_no_design',
                'side' => null, 'from' => null, 'to' => 'pending',
                'file_name' => null, 'file_url' => null, 'old_file_name' => null, 'old_file_url' => null,
                'source' => 'web', 'note' => null, 'actor' => null,
                'created_at' => optional($item->created_at ?? $item->order?->created_at)->toIso8601String(),
            ]);
        }

        return response()->json([
            'code' => 200,
            'status' => true,
            'message' => 'Design logs retrieved',
            'data' => ['item_id' => $item->id, 'order_id' => $item->order_id, 'logs' => $logs],
        ]);
    }

    /**
     * Upload (or replace) the design file of one side of an order item. Accepts ANY file format.
     */
    public function upload(Request $request): JsonResponse
    {
        $request->validate([
            'item_id' => 'required|integer|exists:order_items,id',
            'side' => 'required|in:' . implode(',', self::SIDES),
            'slot' => 'nullable|integer|min:1|max:' . DesignItem::MAX_SLOTS,
            'file' => 'required|file|max:' . self::MAX_SIZE_KB,
        ]);
        $slot = (int) ($request->input('slot') ?: 1);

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
            $filename = "designs/{$item->order_id}_{$item->id}_{$request->side}" . ($slot > 1 ? "_{$slot}" : '') . '_' . time()
                . ($ext ? ".{$ext}" : '');
            $contents = file_get_contents($file->getRealPath());
            Storage::disk('b2')->put($filename, $contents, 'public');
            $url = env('B2_URL', 'https://s3.us-east-005.backblazeb2.com') . '/' . env('B2_BUCKET', 'Lemiex-Fulfillment') . '/' . $filename;

            $previewUrl = null;
            $isEmb = strtolower($ext) === 'emb';
            if ($isEmb) {
                $previewUrl = $this->extractAndUploadEmbPreview($contents, $url, $item->id, $request->side);
                if ($previewUrl) {
                    \App\Services\EmbPreviewService::rememberPreviewUrl($url, $item->id, $request->side, $previewUrl);
                }
            }

            // File cu cua mat nay (file da tai len, hoac file seller gui trong don) -> ghi log thay the.
            $cu = $this->resolveSideFile($item, $request->side, $slot);

            // Replace the existing file for this side + slot, if any.
            $designItem = DesignItem::updateOrCreate(
                ['design_id' => $design->id, 'type' => $request->side, 'slot' => $slot],
                ['file_path' => $url, 'file_name' => $original, 'file_type' => $ext ?: null]
            );

            DesignLog::ghi($item, $cu ? DesignLog::FILE_REPLACED : DesignLog::FILE_UPLOADED, [
                'side' => $request->side,
                'slot' => $slot,
                'file_name' => $original,
                'file_url' => $url,
                'old_file_name' => $cu['file_name'] ?? null,
                'old_file_url' => $cu['url'] ?? null,
            ]);

            return response()->json([
                'code' => 200,
                'status' => true,
                'message' => 'Uploaded successfully',
                'data' => [
                    'item_id' => $item->id,
                    'side' => $request->side,
                    'slot' => $slot,
                    'design_item_id' => $designItem->id,
                    'file_name' => $original,
                    'url' => $url,
                    'preview_url' => $isEmb ? ($previewUrl ?: $this->embPreviewRoute($item->id, $request->side, $slot)) : null,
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
     * Extract the embedded raster preview from a Wilcom EMB file, upload it to B2,
     * and redirect the browser to that uploaded image.
     */
    public function embPreview(OrderItem $item, string $side)
    {
        if (!in_array($side, self::SIDES, true)) {
            abort(404);
        }

        $slot = (int) request()->query('slot', 0) ?: null;
        $file = $this->resolveSideFile($item, $side, $slot);
        if (!$file || !$this->looksLikeEmbFile($file)) {
            abort(404);
        }

        $previewUrl = $this->existingEmbPreviewUrl($file['url'], $item->id, $side);
        if (!$previewUrl) {
            $binary = $this->downloadEmbBinary($file['url']);
            $previewUrl = $this->extractAndUploadEmbPreview($binary, $file['url'], $item->id, $side);
        }

        if (!$previewUrl) {
            abort(404);
        }
        \App\Services\EmbPreviewService::rememberPreviewUrl($file['url'], $item->id, $side, $previewUrl);

        return redirect()->away($previewUrl, 302, [
            'Cache-Control' => 'public, max-age=86400',
        ]);
    }

    /**
     * External API: update finished PES URL for one or many design sides.
     */
    public function updateFile(Request $request): JsonResponse
    {
        $apiUser = $this->resolveDesignApiUser($request);
        if (!$apiUser) {
            return response()->json([
                'code' => 401,
                'status' => false,
                'message' => 'Invalid API key or insufficient permissions',
            ], 401);
        }

        $files = $this->normalizeUpdateFilePayload($request);
        $validator = Validator::make(['files' => $files], [
            'files' => 'required|array|min:1|max:100',
            'files.*.item_id' => 'required|integer|exists:order_items,id',
            'files.*.side' => 'required|in:' . implode(',', self::SIDES),
            'files.*.slot' => 'nullable|integer|min:1|max:' . DesignItem::MAX_SLOTS,
            'files.*.url' => 'required|string|max:2048',
            'files.*.file_name' => 'nullable|string|max:255',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'code' => 422,
                'status' => false,
                'message' => 'Invalid design file payload',
                'errors' => $validator->errors(),
            ], 422);
        }

        try {
            $items = OrderItem::whereIn('id', collect($files)->pluck('item_id')->unique()->all())
                ->get()
                ->keyBy('id');

            $updated = [];
            foreach ($files as $fileData) {
                $item = $items->get((int) $fileData['item_id']);
                if (!$item) {
                    continue;
                }

                $design = Design::firstOrCreate(
                    ['item_id' => $item->id],
                    ['user_id' => $apiUser->id, 'order_id' => $item->order_id, 'status' => 1]
                );
                if (!$design->order_id) {
                    $design->update(['order_id' => $item->order_id]);
                }

                $side = $fileData['side'];
                $url = trim($fileData['url']);
                $fileName = $fileData['file_name'] ?: $this->guessFileNameFromUrl($url, "{$side}.pes");

                $slot = (int) (($fileData['slot'] ?? null) ?: 1);
                $cu = $this->resolveSideFile($item, $side, $slot);
                $designItem = DesignItem::updateOrCreate(
                    ['design_id' => $design->id, 'type' => $side, 'slot' => $slot],
                    ['file_path' => $url, 'file_name' => $fileName, 'file_type' => 'pes']
                );
                $item->unsetRelation('designs');

                DesignLog::ghi($item, DesignLog::FILE_UPDATED_API, [
                    'side' => $side,
                    'slot' => $slot,
                    'file_name' => $fileName,
                    'file_url' => $url,
                    'old_file_name' => $cu['file_name'] ?? null,
                    'old_file_url' => $cu['url'] ?? null,
                    'source' => 'api',
                ], $apiUser);

                Timeline::create([
                    'object' => 'order',
                    'object_id' => $item->order_id,
                    'owner_id' => $apiUser->id,
                    'action' => 'update_design_file',
                    'note' => sprintf('Design file updated via API for item #%d side %s', $item->id, $side),
                ]);

                $updated[] = [
                    'item_id' => $item->id,
                    'order_id' => $item->order_id,
                    'side' => $side,
                    'slot' => $slot,
                    'design_id' => $design->id,
                    'design_item_id' => $designItem->id,
                    'file_name' => $fileName,
                    'url' => $url,
                    'source' => 'design_upload',
                ];
            }

            return response()->json([
                'code' => 200,
                'status' => true,
                'message' => 'Design file updated successfully',
                'data' => [
                    'files' => $updated,
                ],
            ]);
        } catch (\Exception $e) {
            Log::error('Failed to update design file via API', [
                'error' => $e->getMessage(),
            ]);

            return response()->json([
                'code' => 500,
                'status' => false,
                'message' => 'Failed to update design file',
                'error' => config('app.debug') ? $e->getMessage() : null,
            ], 500);
        }
    }

    private function resolveDesignApiUser(Request $request): ?User
    {
        $apiKey = $request->header('X-API-Key') ?: $request->input('api_key') ?: $request->query('api_key');
        if (!$apiKey) {
            return null;
        }

        $allowedRoleIds = [UserRole::ADMIN, UserRole::HR];
        $designApiKey = (string) env('DESIGN_API_KEY', '');
        if ($designApiKey !== '' && hash_equals($designApiKey, (string) $apiKey)) {
            return User::whereIn('role_id', $allowedRoleIds)->orderBy('id')->first();
        }

        return User::where('api_key', $apiKey)
            ->whereIn('role_id', $allowedRoleIds)
            ->first();
    }

    private function resolveDesignIndexUser(Request $request): ?User
    {
        try {
            $jwtUser = JWTAuth::parseToken()->authenticate();
            if ($jwtUser) {
                Auth::setUser($jwtUser);
                return $jwtUser;
            }
        } catch (\Throwable $e) {
            // Fall through to API-key auth below.
        }

        $apiUser = $this->resolveDesignApiUser($request);
        if ($apiUser) {
            Auth::setUser($apiUser);
        }

        return $apiUser;
    }

    private function normalizeUpdateFilePayload(Request $request): array
    {
        $rawFiles = $request->input('files');
        if (!is_array($rawFiles)) {
            $rawFiles = [[
                'item_id' => $request->input('item_id'),
                'side' => $request->input('side'),
                'url' => $request->input('url') ?: $request->input('file_url') ?: $request->input('pes_url'),
                'file_name' => $request->input('file_name'),
                'slot' => $request->input('slot'),
            ]];
        } elseif (!array_is_list($rawFiles)) {
            $rawFiles = [$rawFiles];
        }

        return collect($rawFiles)->map(function ($file) {
            return [
                'item_id' => $file['item_id'] ?? null,
                'side' => $file['side'] ?? null,
                'url' => $file['url'] ?? $file['file_url'] ?? $file['pes_url'] ?? null,
                'file_name' => $file['file_name'] ?? null,
                'slot' => $file['slot'] ?? null, // 1..4, mac dinh 1
            ];
        })->all();
    }

    private function guessFileNameFromUrl(string $url, string $fallback): string
    {
        $path = parse_url($url, PHP_URL_PATH) ?: '';
        $fileName = basename($path);
        if (!$fileName || in_array($fileName, ['view', 'open', 'uc'], true)) {
            return $fallback;
        }

        return $fileName;
    }

    private function appendEmbPreviewUrl(?array $file, OrderItem $item, string $side): ?array
    {
        if (!$file || !$this->looksLikeEmbFile($file)) {
            return $file;
        }

        // Danh sach KHONG goi B2 (moi file toi 4 lan kiem tra -> rat cham): link anh da biet lay tu cache,
        // chua biet thi tra route xem truoc; route tu tim / tao anh roi ghi cache cho lan sau.
        $file['preview_url'] = \App\Services\EmbPreviewService::cachedPreviewUrl($file['url'], (int) $item->id, $side)
            ?: $this->embPreviewRoute($item->id, $side, (int) ($file['slot'] ?? 1));

        return $file;
    }

    /**
     * File cua 1 mat. $slot = null: o 1 (hoac o nho nhat neu o 1 trong);
     * $slot = n: dung o n (o 1 trong thi lay file seller gui trong don).
     */
    private function resolveSideFile(OrderItem $item, string $side, ?int $slot = null): ?array
    {
        $item->loadMissing(['designs.items', 'metas']);

        $design = $item->designs->first();
        $cacO = $design?->items?->where('type', $side)->filter(fn ($d) => $d->file_path)->sortBy('slot');
        $designItem = $slot ? $cacO?->first(fn ($d) => (int) ($d->slot ?: 1) === $slot) : $cacO?->first(fn ($d) => (int) ($d->slot ?: 1) === 1);
        if ($designItem?->file_path) {
            return [
                'design_item_id' => $designItem->id,
                'slot' => (int) ($designItem->slot ?: 1),
                'file_name' => $designItem->file_name,
                'url' => $designItem->file_path,
                'source' => 'design_upload',
            ];
        }
        if ($slot && $slot > 1) {
            return null; // o 2..4 khong co file seller
        }

        $metasByKey = $item->metas->keyBy('meta_key');
        foreach ([[$side . '_emb', 'order_emb'], [$side . '_pes_original', 'order_pes_original'], [$side, 'order_pes']] as [$metaKey, $source]) {
            $meta = $metasByKey->get($metaKey);
            if (!$meta?->meta_value) {
                continue;
            }

            $extension = $source === 'order_emb' ? 'emb' : 'pes';
            return [
                'design_item_id' => null,
                'slot' => 1,
                'file_name' => $this->guessFileNameFromUrl($meta->meta_value, "{$side}.{$extension}"),
                'url' => $meta->meta_value,
                'source' => $source,
            ];
        }

        return null;
    }

    private function looksLikeEmbFile(array $file): bool
    {
        $src = strtolower(($file['file_name'] ?? '') . ' ' . ($file['url'] ?? ''));

        return (bool) preg_match('/\.emb($|[?#\s])/', $src)
            || ($file['source'] ?? null) === 'order_emb';
    }

    private function embPreviewRoute(int $itemId, string $side, int $slot = 1): string
    {
        return url("/api/designs/items/{$itemId}/emb-preview/{$side}") . ($slot > 1 ? "?slot={$slot}" : '');
    }

    private function existingEmbPreviewUrl(string $sourceUrl, int $itemId, string $side): ?string
    {
        foreach (['jpg', 'png', 'bmp', 'gif'] as $ext) {
            $path = $this->embPreviewPath($sourceUrl, $itemId, $side, $ext);
            if (Storage::disk('b2')->exists($path)) {
                return $this->b2Url($path);
            }
        }

        return null;
    }

    private function extractAndUploadEmbPreview(string $binary, string $sourceUrl, int $itemId, string $side): ?string
    {
        $image = $this->extractBestEmbeddedImage($binary);
        if (!$image) {
            Log::info('No EMB preview image found', [
                'item_id' => $itemId,
                'side' => $side,
                'source_url' => $sourceUrl,
            ]);
            return null;
        }

        $path = $this->embPreviewPath($sourceUrl, $itemId, $side, $image['extension']);
        Storage::disk('b2')->put($path, $image['data'], [
            'visibility' => 'public',
            'ContentType' => $image['mime'],
        ]);

        return $this->b2Url($path);
    }

    private function embPreviewPath(string $sourceUrl, int $itemId, string $side, string $extension): string
    {
        $hash = substr(sha1($sourceUrl), 0, 16);
        return "emb_previews/{$itemId}_{$side}_{$hash}.{$extension}";
    }

    private function b2Url(string $path): string
    {
        return rtrim(env('B2_URL', 'https://s3.us-east-005.backblazeb2.com'), '/')
            . '/'
            . trim(env('B2_BUCKET', 'Lemiex-Fulfillment'), '/')
            . '/'
            . ltrim($path, '/');
    }

    private function downloadEmbBinary(string $url): string
    {
        $downloadUrl = $this->directDownloadUrl($url);
        $response = Http::timeout(30)->get($downloadUrl);

        if (!$response->successful()) {
            throw new \RuntimeException("Cannot download EMB file: HTTP {$response->status()}");
        }

        $body = $response->body();
        if (strlen($body) > self::MAX_EMB_PREVIEW_BYTES) {
            throw new \RuntimeException('EMB file is too large for preview extraction');
        }

        return $body;
    }

    private function directDownloadUrl(string $url): string
    {
        if (!str_contains($url, 'drive.google.com')) {
            return $url;
        }

        $fileId = null;
        if (preg_match('~/file/d/([-\w]+)~', $url, $m) || preg_match('~[?&]id=([-\w]+)~', $url, $m) || preg_match('~/d/([-\w]+)~', $url, $m)) {
            $fileId = $m[1];
        }

        if (!$fileId) {
            throw new \RuntimeException('Cannot extract Google Drive file ID');
        }

        return "https://drive.google.com/uc?export=download&id={$fileId}";
    }

    private function extractBestEmbeddedImage(string $binary): ?array
    {
        $payloads = [$binary];
        foreach ($this->extractOlePayloads($binary) as $payload) {
            $payloads[] = $payload;
        }

        $candidates = [];
        foreach ($payloads as $payload) {
            $candidates = array_merge(
                $candidates,
                $this->findJpegCandidates($payload),
                $this->findPngCandidates($payload),
                $this->findBmpCandidates($payload)
            );
        }

        $best = null;
        foreach ($candidates as $candidate) {
            $info = @getimagesizefromstring($candidate['data']);
            if (!$info || empty($info[0]) || empty($info[1])) {
                continue;
            }

            $decoded = @imagecreatefromstring($candidate['data']);
            if (!$decoded) {
                continue;
            }
            imagedestroy($decoded);

            $area = (int) $info[0] * (int) $info[1];
            if ($area < 400) {
                continue;
            }

            $score = $area + min(strlen($candidate['data']), 1_000_000);
            if (!$best || $score > $best['score']) {
                $best = [
                    'data' => $candidate['data'],
                    'extension' => $candidate['extension'],
                    'mime' => $info['mime'] ?? image_type_to_mime_type($info[2]),
                    'score' => $score,
                ];
            }
        }

        return $best ? ['data' => $best['data'], 'extension' => $best['extension'], 'mime' => $best['mime']] : null;
    }

    private function extractOlePayloads(string $binary): array
    {
        if (!str_starts_with($binary, "\xD0\xCF\x11\xE0\xA1\xB1\x1A\xE1")) {
            return [];
        }

        try {
            $sectorSize = 1 << $this->readUInt16Le($binary, 30);
            $miniSectorSize = 1 << $this->readUInt16Le($binary, 32);
            $fatSectorCount = $this->readUInt32Le($binary, 44);
            $directoryStart = $this->readUInt32Le($binary, 48);
            $miniStreamCutoff = $this->readUInt32Le($binary, 56);
            $miniFatStart = $this->readUInt32Le($binary, 60);
            $miniFatSectorCount = $this->readUInt32Le($binary, 64);

            if (!in_array($sectorSize, [512, 4096], true) || $fatSectorCount <= 0) {
                return [];
            }

            $fatSectorIds = [];
            for ($i = 0; $i < 109; $i++) {
                $sector = $this->readUInt32Le($binary, 76 + ($i * 4));
                if ($sector !== 0xFFFFFFFF) {
                    $fatSectorIds[] = $sector;
                }
            }

            $fat = [];
            foreach (array_slice($fatSectorIds, 0, $fatSectorCount) as $sector) {
                $data = $this->readOleSector($binary, $sector, $sectorSize);
                for ($offset = 0; $offset + 4 <= strlen($data); $offset += 4) {
                    $fat[] = $this->readUInt32Le($data, $offset);
                }
            }

            if (!$fat) {
                return [];
            }

            $directoryData = $this->readOleSectorChain($binary, $directoryStart, $fat, $sectorSize);
            $entries = [];
            $root = null;
            for ($offset = 0; $offset + 128 <= strlen($directoryData); $offset += 128) {
                $entry = substr($directoryData, $offset, 128);
                $nameLength = $this->readUInt16Le($entry, 64);
                $type = ord($entry[66] ?? "\0");
                if ($nameLength < 2 || $type === 0) {
                    continue;
                }

                $name = @mb_convert_encoding(substr($entry, 0, $nameLength - 2), 'UTF-8', 'UTF-16LE') ?: '';
                $start = $this->readUInt32Le($entry, 116);
                $size = $this->readUInt64Le($entry, 120);
                $row = compact('name', 'type', 'start', 'size');
                $entries[] = $row;
                if ($type === 5) {
                    $root = $row;
                }
            }

            $miniFat = [];
            if ($miniFatSectorCount > 0) {
                $miniFatData = $this->readOleSectorChain($binary, $miniFatStart, $fat, $sectorSize, $miniFatSectorCount * $sectorSize);
                for ($offset = 0; $offset + 4 <= strlen($miniFatData); $offset += 4) {
                    $miniFat[] = $this->readUInt32Le($miniFatData, $offset);
                }
            }

            $miniStream = ($root && $root['start'] !== 0xFFFFFFFF)
                ? $this->readOleSectorChain($binary, $root['start'], $fat, $sectorSize, min($root['size'], self::MAX_EMB_PREVIEW_BYTES))
                : '';

            $payloads = [];
            foreach ($entries as $entry) {
                if ($entry['type'] !== 2 || $entry['size'] <= 0 || $entry['size'] > self::MAX_EMB_PREVIEW_BYTES) {
                    continue;
                }

                if ($entry['size'] < $miniStreamCutoff && $miniStream !== '' && $miniFat) {
                    $stream = $this->readOleMiniSectorChain($miniStream, $entry['start'], $miniFat, $miniSectorSize, $entry['size']);
                } else {
                    $stream = $this->readOleSectorChain($binary, $entry['start'], $fat, $sectorSize, $entry['size']);
                }

                if ($stream === '') {
                    continue;
                }

                $payloads[] = $stream;
                foreach ([0, 4, 8, 12, 16] as $zlibOffset) {
                    $compressed = substr($stream, $zlibOffset);
                    if (strlen($compressed) < 8 || $compressed[0] !== "\x78") {
                        continue;
                    }

                    $decompressed = @gzuncompress($compressed);
                    if (is_string($decompressed) && $decompressed !== '' && strlen($decompressed) <= self::MAX_EMB_PREVIEW_BYTES) {
                        $payloads[] = $decompressed;
                    }
                }
            }

            return $payloads;
        } catch (\Throwable $e) {
            Log::debug('Failed to inspect OLE EMB payloads', ['error' => $e->getMessage()]);
            return [];
        }
    }

    private function readOleSector(string $binary, int $sector, int $sectorSize): string
    {
        $offset = 512 + ($sector * $sectorSize);
        if ($sector < 0 || $offset < 512 || $offset >= strlen($binary)) {
            return '';
        }

        return substr($binary, $offset, $sectorSize);
    }

    private function readOleSectorChain(string $binary, int $start, array $fat, int $sectorSize, ?int $limit = null): string
    {
        $data = '';
        $seen = [];
        $sector = $start;
        while ($sector !== 0xFFFFFFFE && $sector !== 0xFFFFFFFF && isset($fat[$sector]) && !isset($seen[$sector])) {
            $seen[$sector] = true;
            $data .= $this->readOleSector($binary, $sector, $sectorSize);
            if ($limit !== null && strlen($data) >= $limit) {
                return substr($data, 0, $limit);
            }
            if (strlen($data) > self::MAX_EMB_PREVIEW_BYTES) {
                return substr($data, 0, self::MAX_EMB_PREVIEW_BYTES);
            }
            $sector = $fat[$sector];
        }

        return $limit !== null ? substr($data, 0, $limit) : $data;
    }

    private function readOleMiniSectorChain(string $miniStream, int $start, array $miniFat, int $miniSectorSize, int $size): string
    {
        $data = '';
        $seen = [];
        $sector = $start;
        while ($sector !== 0xFFFFFFFE && $sector !== 0xFFFFFFFF && isset($miniFat[$sector]) && !isset($seen[$sector])) {
            $seen[$sector] = true;
            $data .= substr($miniStream, $sector * $miniSectorSize, $miniSectorSize);
            if (strlen($data) >= $size) {
                return substr($data, 0, $size);
            }
            $sector = $miniFat[$sector];
        }

        return substr($data, 0, $size);
    }

    private function readUInt16Le(string $data, int $offset): int
    {
        if ($offset + 2 > strlen($data)) {
            return 0;
        }

        return unpack('v', substr($data, $offset, 2))[1];
    }

    private function readUInt32Le(string $data, int $offset): int
    {
        if ($offset + 4 > strlen($data)) {
            return 0;
        }

        return unpack('V', substr($data, $offset, 4))[1];
    }

    private function readUInt64Le(string $data, int $offset): int
    {
        if ($offset + 8 > strlen($data)) {
            return 0;
        }

        $parts = unpack('Vlow/Vhigh', substr($data, $offset, 8));
        if (($parts['high'] ?? 0) > 0) {
            return self::MAX_EMB_PREVIEW_BYTES + 1;
        }

        return (int) ($parts['low'] ?? 0);
    }

    private function findJpegCandidates(string $binary): array
    {
        $candidates = [];
        $offset = 0;
        while (($start = strpos($binary, "\xFF\xD8\xFF", $offset)) !== false) {
            $end = strpos($binary, "\xFF\xD9", $start + 3);
            if ($end === false) {
                break;
            }

            $candidates[] = [
                'extension' => 'jpg',
                'data' => substr($binary, $start, $end - $start + 2),
            ];
            $offset = $end + 2;
        }

        return $candidates;
    }

    private function findPngCandidates(string $binary): array
    {
        $candidates = [];
        $signature = "\x89PNG\r\n\x1A\n";
        $offset = 0;
        while (($start = strpos($binary, $signature, $offset)) !== false) {
            $iend = strpos($binary, 'IEND', $start + 8);
            if ($iend === false) {
                break;
            }

            $candidates[] = [
                'extension' => 'png',
                'data' => substr($binary, $start, $iend - $start + 8),
            ];
            $offset = $iend + 8;
        }

        return $candidates;
    }

    private function findBmpCandidates(string $binary): array
    {
        $candidates = [];
        $offset = 0;
        while (($start = strpos($binary, 'BM', $offset)) !== false) {
            if (strlen($binary) < $start + 6) {
                break;
            }

            $size = unpack('V', substr($binary, $start + 2, 4))[1] ?? 0;
            if ($size > 54 && $size <= self::MAX_EMB_PREVIEW_BYTES && strlen($binary) >= $start + $size) {
                $candidates[] = [
                    'extension' => 'bmp',
                    'data' => substr($binary, $start, $size),
                ];
            }
            $offset = $start + 2;
        }

        return $candidates;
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
            $design = Design::find($designItem->design_id);
            $item = $design ? OrderItem::find($design->item_id) : null;
            $designItem->delete();
            if ($item) {
                DesignLog::ghi($item, DesignLog::FILE_DELETED, [
                    'side' => $designItem->type,
                    'slot' => (int) ($designItem->slot ?: 1),
                    'old_file_name' => $designItem->file_name,
                    'old_file_url' => $designItem->file_path,
                ]);
            }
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
