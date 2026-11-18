<?php

namespace App\Services;

use App\Enums\OrderFulfillStatus;
use App\Enums\OrderPaymentStatus;
use App\Enums\OrderType;
use App\Enums\ProductCategoryType;
use App\Enums\UserRole;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\OrderItemMeta;
use App\Models\Production;
use App\Models\ProductDecorationMethod;
use App\Models\ProductVariant;
use App\Models\Store;
use App\Models\Timeline;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Exception;
use Illuminate\Support\Facades\Auth;

class OrderService
{
    /**
     * Authenticate store by API key and check seller role
     */
    public function authenticateStore(string $apiKey): array
    {
        $store = Store::with(['user.role', 'user.profile.tier'])
            ->where('api_key', $apiKey)
            ->first();

        if (!$store) {
            return [
                'success' => false,
                'message' => 'Invalid API key',
                'code' => 401
            ];
        }

        if (!$store->user) {
            return [
                'success' => false,
                'message' => 'Store user not found',
                'code' => 404
            ];
        }

        // Check if user is a Seller (or SellerPartner, which has the same permissions)
        if (!in_array($store->user->role->name, UserRole::sellerRoleNames())) {
            return [
                'success' => false,
                'message' => 'Account is not Seller',
                'code' => 403
            ];
        }

        return [
            'success' => true,
            'store' => $store,
            'user' => $store->user,
            'tier' => $store->user->profile->private_seller ?? 0
        ];
    }

    /**
     * Convert order status string to fulfill_status enum
     */
    public function convertOrderStatus(string $orderStatus): string
    {
        $statusMap = [
            'new_order' => 'new_order',
            'test_order' => 'test_order',
            'priority' => 'new_order' // Map priority to new_order as priority is now handled by fulfillment_priority column
        ];

        return $statusMap[$orderStatus] ?? 'new_order';
    }

    /**
     * Create order with transaction
     */
    public function createOrder(array $orderData, array $requestData): array
    {
        try {
            DB::beginTransaction();

            // Check idempotency
            $existingOrder = Order::where('ref_id', $orderData['ref_id'])->first();
            if ($existingOrder) {
                DB::rollBack();

                // Check if order is completed (idempotent success)
                if (in_array($existingOrder->fulfill_status, ['shipped', 'cancelled'])) {
                    return [
                        'success' => true,
                        'order_id' => $existingOrder->id,
                        'message' => 'Order already exists (completed)',
                        'idempotent' => true
                    ];
                }

                // Check if order is being processed
                if (in_array($existingOrder->fulfill_status, ['producing', 'processing'])) {
                    return [
                        'success' => false,
                        'message' => 'Order is being processed',
                        'code' => 409
                    ];
                }

                // Order exists but in other status (new_order, on_hold, etc.)
                // Return existing order as idempotent response
                return [
                    'success' => true,
                    'order_id' => $existingOrder->id,
                    'message' => 'Order already exists',
                    'idempotent' => true
                ];
            }

            // Create order
            $order = Order::create($orderData);

            // Generate order_stt
            $orderStt = $this->generateOrderStt($order->id);
            $order->update(['order_stt' => $orderStt]);

            // Backup JSON to cloud
            $this->backupOrderJson($order->id, $requestData);

            DB::commit();

            // Notify the group when the order itself carries a note (mirrors the per-item
            // note notification). Dispatched here so every create flow is covered.
            if (trim((string) ($order->note ?? '')) !== '') {
                \App\Jobs\NotifyOrderNoteTelegram::dispatch($order->id, 'created');
            }

            return [
                'success' => true,
                'order' => $order
            ];
        } catch (Exception $e) {
            DB::rollBack();
            Log::error('Failed to create order', [
                'ref_id' => $orderData['ref_id'] ?? null,
                'error' => $e->getMessage(),
                'trace' => $e->getTraceAsString()
            ]);

            return [
                'success' => false,
                'message' => 'Failed to create order',
                'error' => config('app.debug') ? $e->getMessage() : null,
                'code' => 500
            ];
        }
    }

    /**
     * Duplicate an existing order into a brand-new order.
     *
     * Deep-copies line items, item metas and designs (incl. design files and
     * images) so the new order is identical to the source, but resets it to a
     * fresh "new order, not paid" state and clears all shipping/tracking
     * artifacts. Productions, workflows, transactions, panel charges, tickets
     * and order metas are intentionally NOT copied (a new order has none).
     */
    public function duplicateOrder(int $orderId): array
    {
        try {
            $source = Order::with([
                'items.metas',
                'items.designs.items',
                'items.designs.images',
            ])->find($orderId);

            if (!$source) {
                return ['success' => false, 'message' => 'Order not found', 'code' => 404];
            }

            DB::beginTransaction();

            // --- Clone the order header ---
            $new = $source->replicate();
            // Keep the original ref_id and append "_refund" so the user can tell this is a
            // refund order. ref_id is UNIQUE, so add a numeric suffix if it already exists
            // (e.g. duplicating the same order more than once).
            $baseRef = ($source->ref_id ?: ('order_' . $source->id)) . '_refund';
            $newRef = $baseRef;
            $suffix = 2;
            while (Order::where('ref_id', $newRef)->exists()) {
                $newRef = $baseRef . '_' . $suffix;
                $suffix++;
            }
            $new->ref_id = $newRef;
            $new->order_stt = null;                              // regenerated after insert
            $new->fulfill_status = OrderFulfillStatus::NEW_ORDER;
            $new->payment_status = OrderPaymentStatus::PENDING;  // "not paid"
            $new->processing_status = 'completed';               // data is ready; skip the build pipeline
            $new->paid_cost = 0;
            $new->refund_fee = 0;
            // Clear shipping / tracking / label artifacts
            $new->tracking_id = null;
            $new->tracking_link = null;
            $new->shipping_label = null;
            $new->convert_label = null;
            $new->override_label = null;
            $new->merged_url = null;
            $new->post_json = null;
            $new->complete_time = null;
            $new->scan_early = false;
            $new->save();

            // Sequential serial now that the new id exists
            $new->order_stt = $this->generateOrderStt($new->id);
            $new->save();

            // --- Clone items, their metas and designs ---
            foreach ($source->items as $item) {
                $newItem = $item->replicate();
                $newItem->order_id = $new->id;
                $newItem->status = false; // fresh item, not yet processed
                $newItem->save();

                // Create a fresh production record for the cloned item so the clone follows the
                // normal stock flow (map-for-production → stock deduction + audit log). The clone
                // skips the build pipeline (processing_status = completed), so createProductionRecords()
                // is never called for it — without this, a shipped clone would never deduct stock.
                Production::create([
                    'order_item_id' => $newItem->id,
                    'product_variant_id' => $newItem->variant_id,
                    'quantity' => $newItem->quantity,
                    'status' => 'pending',
                    'note' => "Auto-created from duplicated order #{$new->id} (Ref: {$new->ref_id})",
                ]);

                foreach ($item->metas as $meta) {
                    $newMeta = $meta->replicate();
                    $newMeta->order_item_id = $newItem->id;
                    $newMeta->save();
                }

                foreach ($item->designs as $design) {
                    $newDesign = $design->replicate();
                    $newDesign->order_id = $new->id;
                    $newDesign->item_id = $newItem->id;
                    $newDesign->save();

                    // Design files reference the same stored assets (no re-upload).
                    foreach ($design->items as $designItem) {
                        $clone = $designItem->replicate();
                        $clone->design_id = $newDesign->id;
                        $clone->save();
                    }
                    foreach ($design->images as $designImage) {
                        $clone = $designImage->replicate();
                        $clone->design_id = $newDesign->id;
                        $clone->save();
                    }
                }
            }

            DB::commit();

            return ['success' => true, 'order' => $new->fresh(), 'source_id' => $source->id];
        } catch (Exception $e) {
            DB::rollBack();
            Log::error('Failed to duplicate order', [
                'order_id' => $orderId,
                'error' => $e->getMessage(),
                'trace' => $e->getTraceAsString(),
            ]);

            return [
                'success' => false,
                'message' => 'Failed to duplicate order',
                'error' => config('app.debug') ? $e->getMessage() : null,
                'code' => 500,
            ];
        }
    }

    /**
     * Generate order serial number
     * Format: {month}_{day} {order_id with dots}
     */
    public function generateOrderStt(int $orderId): string
    {
        $month = date('m');
        $day = date('d');

        // Id de tran, KHONG chen dau cham phan nhom: may quet / tim kiem /
        // doi chieu voi tracking deu dung chuoi so lien, them cham chi lam
        // lech giua cac noi hien thi.
        return "{$month}_{$day} {$orderId}";
    }

    /**
     * Backup order JSON to B2
     */
    public function backupOrderJson(int $orderId, array $data): bool
    {
        try {
            $jsonContent = json_encode($data, JSON_PRETTY_PRINT);
            $fileName = "data_json/{$orderId}.json";

            // Upload to Backblaze B2
            Storage::disk('b2')->put($fileName, $jsonContent, 'public');
            $b2Url = Storage::disk('b2')->url($fileName);

            Log::info('Backed up order JSON to B2', [
                'order_id' => $orderId,
                'b2_url' => $b2Url,
                'file' => $fileName
            ]);

            return true;
        } catch (Exception $e) {
            Log::warning('Failed to backup order JSON', [
                'order_id' => $orderId,
                'error' => $e->getMessage()
            ]);

            // Save to order_metas as fallback
            try {
                DB::table('order_metas')->insert([
                    'object_id' => $orderId,
                    'meta_key' => 'backup_json',
                    'meta_value' => json_encode($data),
                    'created_at' => now(),
                    'updated_at' => now()
                ]);
            } catch (Exception $metaException) {
                Log::error('Failed to save JSON to order_metas', [
                    'order_id' => $orderId,
                    'error' => $metaException->getMessage()
                ]);
            }

            return false;
        }
    }

    /**
     * Delete old order items (for retry scenarios)
     */
    public function deleteOldOrderItems(int $orderId): void
    {
        OrderItem::where('order_id', $orderId)->delete();
    }

    /**
     * Build the per-row external_item_id when a line item is split by quantity.
     * Optional: returns null when the seller didn't supply one.
     * For quantity == 1 the value is kept as-is; for quantity > 1 each row gets a
     * "-{n}" suffix (1-based) to stay unique, e.g. "A01" -> "A01-1", "A01-2".
     */
    protected function buildExternalItemId(?string $externalItemId, int $index, int $quantity): ?string
    {
        if ($externalItemId === null || $externalItemId === '') {
            return null;
        }

        return $quantity > 1
            ? $externalItemId . '-' . ($index + 1)
            : $externalItemId;
    }

    /**
     * Create order items with transaction
     */
    public function createOrderItems(Order $order, array $lineItems): array
    {
        try {
            DB::beginTransaction();

            // Delete old items if any
            $this->deleteOldOrderItems($order->id);

            $createdItems = [];

            // Kenh mac dinh cua don, dung khi item khong tu noi ro.
            $orderChannel = OrderType::decorationMethod($order->order_type);
            $variantLabels = ProductDecorationMethod::labelsByVariant(array_column($lineItems, 'variant_id'));

            foreach ($lineItems as $item) {
                $quantity = (int) ($item['quantity'] ?? 1);
                $externalItemId = $item['external_item_id'] ?? null;

                // Hinh thuc trang tri cua RIENG item nay.
                // San pham mot nhan thi nhan do thang; san pham hai nhan moi
                // xet den `method` trong payload, roi cuoi cung moi lui ve
                // kenh mac dinh cua don.
                $labelsOfItem = $variantLabels[(string) ($item['variant_id'] ?? '')] ?? [];
                if (count($labelsOfItem) === 1) {
                    $itemMethod = $labelsOfItem[0];
                } elseif (in_array($item['method'] ?? null, ProductCategoryType::all(), true)) {
                    $itemMethod = $item['method'];
                } else {
                    $itemMethod = ProductDecorationMethod::resolveForVariant(
                        $item['variant_id'] ?? null,
                        $orderChannel,
                        $labelsOfItem ?: null
                    );
                }

                // Split items with quantity > 1 into separate rows
                // Each row will have quantity = 1
                for ($i = 0; $i < $quantity; $i++) {
                    $orderItem = OrderItem::create([
                        'order_id' => $order->id,
                        'variant_id' => $item['variant_id'],
                        'method' => $itemMethod,
                        'external_item_id' => $this->buildExternalItemId($externalItemId, $i, $quantity),
                        'product_name' => $item['product_name'],
                        'quantity' => 1, // Always 1 per row
                        'mockup' => $item['mockup'] ?? null,
                        'mockup_back' => $item['mockup_back'] ?? null,
                        'note' => $item['note'] ?? null, // per-item note from the create payload
                        'price' => null, // Will be calculated later
                        'status' => false, // Default status
                        'sides' => $item['sides'] ?? 1,
                        'id_style' => $item['id_style'] ?? null
                    ]);

                    $createdItems[] = $orderItem;
                }
            }

            Log::info('Order items created (split by quantity)', [
                'order_id' => $order->id,
                'original_items' => count($lineItems),
                'created_items' => count($createdItems)
            ]);

            DB::commit();

            return [
                'success' => true,
                'items' => $createdItems
            ];
        } catch (Exception $e) {
            DB::rollBack();
            Log::error('Failed to create order items', [
                'order_id' => $order->id,
                'error' => $e->getMessage()
            ]);

            return [
                'success' => false,
                'message' => 'Failed to create order items',
                'error' => $e->getMessage()
            ];
        }
    }

    /**
     * Create timeline entry
     */
    public function createTimeline(Order $order, string $action, string $note): bool
    {
        try {
            DB::transaction(function () use ($order, $action, $note) {
                Timeline::create([
                    'object' => 'order',
                    'object_id' => $order->id,
                    'owner_id' => $order->seller_id,
                    'action' => $action,
                    'note' => $note
                ]);
            });

            return true;
        } catch (Exception $e) {
            Log::warning('Failed to create timeline', [
                'order_id' => $order->id,
                'error' => $e->getMessage()
            ]);
            return false;
        }
    }

    /**
     * Create production records
     */
    public function createProductionRecords(Order $order): array
    {
        // Skip for test orders
        if ($order->fulfill_status === 'test_order') {
            return ['success' => true, 'skipped' => true];
        }

        try {
            DB::beginTransaction();

            $items = OrderItem::where('order_id', $order->id)->get();

            foreach ($items as $item) {
                // Check if production already exists
                $exists = Production::where('order_item_id', $item->id)->exists();
                if ($exists) {
                    continue;
                }

                Production::create([
                    'order_item_id' => $item->id,
                    'product_variant_id' => $item->variant_id,
                    'quantity' => $item->quantity,
                    'status' => 'pending',
                    'note' => "Auto-created from order #{$order->id} (Ref: {$order->ref_id})"
                ]);
            }

            DB::commit();

            return ['success' => true];
        } catch (Exception $e) {
            DB::rollBack();
            Log::error('Failed to create production records', [
                'order_id' => $order->id,
                'error' => $e->getMessage()
            ]);

            return [
                'success' => false,
                'error' => $e->getMessage()
            ];
        }
    }

    /**
     * Map stock immediately for sellers configured for immediate deduction.
     * Production records make the operation idempotent when the order ships.
     */
    public function deductStockImmediatelyForConfiguredSeller(Order $order): array
    {
        $deductForAllSellers = (bool) config('services.immediate_stock_deduction_all_sellers', false);
        $sellerIds = array_values(array_filter(array_map(
            'intval',
            explode(',', (string) config('services.immediate_stock_deduction_seller_ids', ''))
        )));

        if (!$deductForAllSellers && !in_array((int) $order->seller_id, $sellerIds, true)) {
            return ['applied' => false, 'success' => true];
        }

        try {
            DB::transaction(function () use ($order) {
                $order->loadMissing('items.productions');
                $productionService = app(ProductionService::class);

                foreach ($order->items as $item) {
                    $production = $item->productions->first();

                    if (!$production) {
                        throw new \RuntimeException("Missing production record for item #{$item->id}");
                    }

                    if ($production->status === 'mapped') {
                        continue;
                    }

                    $result = $productionService->mapStock($production);
                    if (!$result['success']) {
                        throw new \RuntimeException($result['message'] ?? "Unable to map stock for item #{$item->id}");
                    }
                }

                if (in_array($order->fulfill_status, ['new_order', 'pending_stock'], true)) {
                    $order->update(['fulfill_status' => 'confirm']);
                }
            });

            $order->refresh();
            $this->createTimeline($order, 'immediate_stock_deduction', 'Stock deducted immediately when order was created');

            Log::info('Immediate stock deduction completed', [
                'order_id' => $order->id,
                'seller_id' => $order->seller_id,
            ]);

            return ['applied' => true, 'success' => true];
        } catch (\Throwable $e) {
            $order->update(['fulfill_status' => 'pending_stock']);
            $this->createTimeline($order, 'immediate_stock_deduction_failed', 'Immediate stock deduction failed: ' . $e->getMessage());

            Log::warning('Immediate stock deduction failed', [
                'order_id' => $order->id,
                'seller_id' => $order->seller_id,
                'error' => $e->getMessage(),
            ]);

            return [
                'applied' => true,
                'success' => false,
                'message' => $e->getMessage(),
            ];
        }
    }

    /**
     * Create order items with design files (for LABEL SHIP)
     */
    public function createOrderItemsWithDesign(Order $order, array $lineItems): array
    {
        try {
            DB::beginTransaction();

            // Delete old items if any
            $this->deleteOldOrderItems($order->id);

            $createdItems = [];

            // Decoration channel per variant, resolved once for the whole payload.
            $orderChannel = OrderType::decorationMethod($order->order_type);
            $variantLabels = ProductDecorationMethod::labelsByVariant(array_column($lineItems, 'variant_id'));

            foreach ($lineItems as $item) {
                $quantity = (int) ($item['quantity'] ?? 1);
                $printFiles = $item['print_files'] ?? [];
                $externalItemId = $item['external_item_id'] ?? null;

                // Hinh thuc trang tri cua RIENG item nay (xem ghi chu o ham tren).
                $labelsOfItem = $variantLabels[(string) ($item['variant_id'] ?? '')] ?? [];
                if (count($labelsOfItem) === 1) {
                    $itemMethod = $labelsOfItem[0];
                } elseif (in_array($item['method'] ?? null, ProductCategoryType::all(), true)) {
                    $itemMethod = $item['method'];
                } else {
                    $itemMethod = ProductDecorationMethod::resolveForVariant(
                        $item['variant_id'] ?? null,
                        $orderChannel,
                        $labelsOfItem ?: null
                    );
                }

                // "No design" item: any side flagged is_no_design = team must create the design.
                // These are the only items shown in the /designs upload queue.
                $isNoDesign = collect($printFiles)->contains(fn($f) => !empty($f['is_no_design']));

                // Split items with quantity > 1 into separate rows
                // Each row will have quantity = 1 and the same design files
                for ($i = 0; $i < $quantity; $i++) {
                    // Create OrderItem
                    $orderItem = OrderItem::create([
                        'order_id' => $order->id,
                        'variant_id' => $item['variant_id'],
                        'method' => $itemMethod,
                        'external_item_id' => $this->buildExternalItemId($externalItemId, $i, $quantity),
                        'product_name' => $item['product_name'],
                        'quantity' => 1, // Always 1 per row
                        'mockup' => $item['mockup'] ?? null,
                        'mockup_back' => $item['mockup_back'] ?? null,
                        'note' => $item['note'] ?? null, // per-item note from the create payload
                        'is_no_design' => $isNoDesign,
                        'price' => null, // Will be calculated later
                        'status' => false
                    ]);

                    // Process print_files for each item row
                    foreach ($printFiles as $file) {
                        $key = $file['key'];
                        $embroideryType = $file['embroidery_type'] ?? 'standard';
                        $embroideryColor = $file['embroidery_color'] ?? null;
                        // Forced print size for specific sellers (e.g. id 43 → "7 x 7")
                        // overrides the per-side selection; everyone else keeps it optional.
                        $printSize = \App\Constants\OrderConstants::SELLER_FORCED_PRINT_SIZE[$order->seller_id]
                            ?? ($file['size'] ?? null);
                        $urlEmb = $file['url_emb'] ?? null;
                        $urlPes = $file['url_pes'] ?? null;
                        $url = $file['url'] ?? null;

                        // Skip if no URLs provided
                        if (!$urlEmb && !$urlPes && !$url) {
                            continue;
                        }

                        // ---- HANG IN ----
                        // File in la ANH (png/jpg/pdf), khong phai file may theu.
                        // Luu thang duoi meta_key '<mat>_print' de:
                        //   1. KHONG lot vao processConvert() — ham do quet cac
                        //      meta_key front/back/... roi day len dich vu dem mui
                        //      PES. Anh in ma di qua do se hong hoac ra so mui rac,
                        //      ma so mui lai quyet dinh extra_fee.
                        //   2. Nhin vao meta_key la biet ngay day la hang in.
                        if ($itemMethod === ProductCategoryType::PRINT) {
                            OrderItemMeta::create([
                                'order_item_id' => $orderItem->id,
                                'meta_key' => $key . '_print',
                                'meta_value' => $url ?: ($urlEmb ?: $urlPes),
                                'embroidery_type' => null,   // khai niem cua nghe theu
                                'embroidery_color' => null,
                                'print_size' => null,        // kho theu, khong ap dung cho in
                            ]);
                            continue;
                        }

                        // Save EMB file
                        if ($urlEmb) {
                            OrderItemMeta::create([
                                'order_item_id' => $orderItem->id,
                                'meta_key' => $key . '_emb',
                                'meta_value' => $urlEmb,
                                'embroidery_type' => $embroideryType,
                                'embroidery_color' => $embroideryColor,
                                'print_size' => $printSize
                            ]);
                        }

                        // Save PES file
                        if ($urlPes) {
                            $pesUrl = $urlPes;

                            // Check if Google Drive URL (only upload once for first item)
                            if (str_contains($urlPes, 'drive.google.com') && $i === 0) {
                                // Upload to local storage (B2 temporarily disabled)
                                try {
                                    $pushService = app(\App\Services\PushFileJsonToBackblazeService::class);

                                    // Get variant for filename
                                    $variant = ProductVariant::where('variant_id', $item['variant_id'])->first();
                                    $sStyle = $variant ? preg_replace('/[^a-zA-Z0-9]/', '', $variant->style ?? 'Unknown') : 'Unknown';
                                    $sSize = $variant ? preg_replace('/[^a-zA-Z0-9]/', '', $variant->size ?? 'Unknown') : 'Unknown';
                                    $sColor = $variant ? preg_replace('/[^a-zA-Z0-9]/', '', $variant->color ?? 'Unknown') : 'Unknown';

                                    $fileName = "{$order->id}_{$orderItem->id}_{$key}_{$sStyle}_{$sSize}_{$sColor}.pes";
                                    $result = $pushService->pushPesToBlaze(
                                        $urlPes,
                                        $fileName,
                                        env('B2_BUCKET', 'Lemiex-Fulfillment')
                                    );
                                    $pesUrl = $result['fileName'];

                                    Log::info('Uploaded Google Drive PES to storage', [
                                        'google_drive_url' => $urlPes,
                                        'storage_url' => $pesUrl,
                                        'file_name' => $fileName
                                    ]);

                                    // Store uploaded URL for subsequent items
                                    $file['url_pes'] = $pesUrl;
                                } catch (\App\Exceptions\InvalidPesFileException $e) {
                                    // Not a real PES file — fail the processing job loudly (order
                                    // goes on_hold) instead of silently pricing a garbage file.
                                    throw $e;
                                } catch (Exception $e) {
                                    Log::error('Failed to upload Google Drive PES', [
                                        'url' => $urlPes,
                                        'file_name' => $fileName,
                                        'error' => $e->getMessage()
                                    ]);
                                    // Fallback: keep original URL
                                }
                            } elseif (!str_contains($urlPes, 'drive.google.com')) {
                                // For non-Google Drive URLs (including B2 temp uploads)
                                try {
                                    $pushService = app(\App\Services\PushFileJsonToBackblazeService::class);

                                    // Get variant details from DB
                                    $variantStyle = 'Unknown';
                                    $variantSize = 'Unknown';
                                    $variantColor = 'Unknown';

                                    if (isset($item['variant_id'])) {
                                        $variantItem = ProductVariant::where('variant_id', $item['variant_id'])->first();
                                        if ($variantItem) {
                                            $variantStyle = $variantItem->style ?? 'Unknown';
                                            $variantSize = $variantItem->size ?? 'Unknown';
                                            $variantColor = $variantItem->color ?? 'Unknown';
                                        }
                                    }

                                    // Sanitize for filename (remove special chars, spaces to _)
                                    $sStyle = preg_replace('/[^a-zA-Z0-9]/', '', $variantStyle);
                                    $sSize = preg_replace('/[^a-zA-Z0-9]/', '', $variantSize);
                                    $sColor = preg_replace('/[^a-zA-Z0-9]/', '', $variantColor);

                                    // Format: {order_id}_{item_id}_{key}_{style}_{size}_{color}.pes
                                    $fileName = "{$order->id}_{$orderItem->id}_{$key}_{$sStyle}_{$sSize}_{$sColor}.pes";

                                    $result = $pushService->pushPesToBlaze(
                                        $urlPes,
                                        $fileName,
                                        env('B2_BUCKET', 'Lemiex-Fulfillment')
                                    );
                                    $pesUrl = $result['fileName'];

                                    Log::info('Renamed PES file to standard format', [
                                        'original_url' => $urlPes,
                                        'new_url' => $pesUrl,
                                        'file_name' => $fileName
                                    ]);

                                    // Cleanup: Delete temp file if it's from our B2 bucket
                                    // Only delete if this is the last usage (last quantity item)
                                    if (str_contains($urlPes, env('B2_BUCKET', 'Lemiex-Fulfillment')) && $urlPes !== $pesUrl && $i === $quantity - 1) {
                                        try {
                                            $tempPath = parse_url($urlPes, PHP_URL_PATH);
                                            // Remove bucket name from path
                                            $tempPath = str_replace('/' . env('B2_BUCKET', 'Lemiex-Fulfillment') . '/', '', $tempPath);
                                            Storage::disk('b2')->delete($tempPath);

                                            Log::info('Deleted temp file after rename', [
                                                'temp_url' => $urlPes,
                                                'temp_path' => $tempPath
                                            ]);
                                        } catch (Exception $cleanupEx) {
                                            Log::warning('Failed to cleanup temp file (non-critical)', [
                                                'temp_url' => $urlPes,
                                                'error' => $cleanupEx->getMessage()
                                            ]);
                                        }
                                    }

                                    // Store uploaded URL for subsequent items
                                    $file['url_pes'] = $pesUrl;
                                } catch (\App\Exceptions\InvalidPesFileException $e) {
                                    // Not a real PES file — fail the processing job loudly (order
                                    // goes on_hold) instead of silently pricing a garbage file.
                                    throw $e;
                                } catch (Exception $e) {
                                    Log::error('Failed to upload/rename PES file', [
                                        'url' => $urlPes,
                                        'file_name' => $fileName,
                                        'error' => $e->getMessage()
                                    ]);
                                    // Fallback: keep original URL
                                }
                            }

                            OrderItemMeta::create([
                                'order_item_id' => $orderItem->id,
                                'meta_key' => $key,
                                'meta_value' => $pesUrl,
                                'embroidery_type' => $embroideryType,
                                'embroidery_color' => $embroideryColor,
                                'print_size' => $printSize
                            ]);

                            // Preserve the seller's original PES link (e.g. Google Drive) before it was
                            // re-hosted to B2. Display-only via API (pes_original_url); the `$key` meta above
                            // keeps the production B2 link so processing/edit are unchanged.
                            if ($urlPes && $urlPes !== $pesUrl && str_contains($urlPes, 'drive.google.com')) {
                                OrderItemMeta::create([
                                    'order_item_id' => $orderItem->id,
                                    'meta_key' => $key . '_pes_original',
                                    'meta_value' => $urlPes,
                                    'embroidery_type' => $embroideryType,
                                    'embroidery_color' => $embroideryColor,
                                    'print_size' => $printSize
                                ]);
                            }
                        }

                        // Fallback: Save URL (PNG/JPG) as EMB
                        if (!$urlPes && !$urlEmb && $url) {
                            OrderItemMeta::create([
                                'order_item_id' => $orderItem->id,
                                'meta_key' => $key . '_emb',
                                'meta_value' => $url,
                                'embroidery_type' => $embroideryType,
                                'embroidery_color' => $embroideryColor,
                                'print_size' => $printSize
                            ]);
                        }
                    }

                    $createdItems[] = $orderItem;
                }
            }

            Log::info('Order items with design created (split by quantity)', [
                'order_id' => $order->id,
                'original_items' => count($lineItems),
                'created_items' => count($createdItems)
            ]);

            DB::commit();

            return [
                'success' => true,
                'items' => $createdItems
            ];
        } catch (Exception $e) {
            DB::rollBack();
            Log::error('Failed to create order items with design', [
                'order_id' => $order->id,
                'error' => $e->getMessage()
            ]);

            return [
                'success' => false,
                'message' => 'Failed to create order items with design',
                'error' => $e->getMessage()
            ];
        }
    }

    // uploadGoogleDrivePesToB2() method removed - logic moved inline to createOrderItemsWithDesign()

    /**
     * Update order with changed fields only
     * Supports both label_ship and seller_ship
     */
    public function updateOrder(Order $order, array $changedFields): array
    {
        try {
            DB::beginTransaction();

            // Build update data
            $updateData = [];

            if (isset($changedFields['shipping_method'])) {
                $updateData['shipping_method'] = $changedFields['shipping_method'];
            }

            if (isset($changedFields['shipping_service'])) {
                $updateData['shipping_service'] = $changedFields['shipping_service'];
            }

            if (isset($changedFields['note'])) {
                $updateData['note'] = $changedFields['note'];
            }

            // Handle shipping_label change (label_ship only)
            if (isset($changedFields['shipping_label'])) {
                $updateData['shipping_label'] = $changedFields['shipping_label'];
            }

            if (isset($changedFields['tracking_id'])) {
                $updateData['tracking_id'] = $changedFields['tracking_id'];
            }

            // Handle address change (seller_ship only)
            if (isset($changedFields['address'])) {
                $addressData = $this->buildAddressUpdateData($changedFields['address']);
                $updateData = array_merge($updateData, $addressData);
            }

            if (!empty($updateData)) {
                $order->update($updateData);
                Log::info('Order basic fields updated', [
                    'order_id' => $order->id,
                    'updated_fields' => array_keys($updateData),
                ]);
            }

            if (isset($changedFields['line_items'])) {
                $this->updateOrderItems($order, $changedFields['line_items']);

                // Re-price from the stored design state and settle the price difference on paid
                // orders (charge extra / refund). Throws to roll back the edit if the wallet is short.
                if ($order->order_type !== OrderType::TUMBLER) {
                    $this->settleEditPriceDifference($order);
                }
            }

            // Fulfillment priority change: recompute the priority fee + order total (and the
            // panel shadow). Done after line_items so the total reflects the latest components.
            if (isset($changedFields['fulfillment_priority'])) {
                $this->applyFulfillmentPriority($order, $changedFields['fulfillment_priority']);
            }

            DB::commit();

            // Notify the group when the order note was changed in this update. Uses the same
            // isset() guard as the write above, so a null note (which is not applied) never
            // re-announces the previous note.
            if (isset($changedFields['note']) && trim((string) ($order->note ?? '')) !== '') {
                \App\Jobs\NotifyOrderNoteTelegram::dispatch($order->id, 'updated');
            }

            // Notify the group about item notes that were added/changed in this update (one per item).
            if (isset($changedFields['line_items'])) {
                $noteChangedIds = collect($changedFields['line_items'])
                    ->filter(fn($ic) => is_array($ic) && array_key_exists('note', $ic))
                    ->pluck('item_id')
                    ->filter()
                    ->map(fn($id) => (int) $id)
                    ->values()
                    ->all();
                if (!empty($noteChangedIds)) {
                    \App\Jobs\NotifyItemNoteTelegram::dispatch($order->id, $noteChangedIds, 'updated');
                }
            }

            // Process shipping_label sau khi commit (ngoài transaction) - label_ship only
            if (isset($changedFields['shipping_label'])) {
                $this->processShippingLabelUpdate($order);
            }

            // Process print file follow-up after update
            if (isset($changedFields['line_items'])) {
                $hasPrintFilesChange = $this->hasPrintFilesChange($changedFields['line_items']);
                $needsTumblerMergeRegeneration = $this->needsTumblerMergeRegeneration($changedFields['line_items']);

                if ($hasPrintFilesChange || $needsTumblerMergeRegeneration) {
                    if ($order->order_type === OrderType::TUMBLER || $needsTumblerMergeRegeneration) {
                        $this->regenerateTumblerMergeImages($order, $changedFields['line_items']);
                    } elseif ($hasPrintFilesChange) {
                        $this->processPesConversion($order);
                    }
                }
            }

            // Create timeline for update
            $user = Auth::user();
            $username = $user ? $user->username : 'System';
            $changedFieldsList = implode(', ', array_keys($changedFields));

            $this->createTimeline(
                $order,
                'update order',
                "{$username} updated order #{$order->order_stt}: {$changedFieldsList}"
            );

            Log::info('Order updated successfully', [
                'order_id' => $order->id,
                'order_type' => empty($order->convert_label) ? 'seller_ship' : 'label_ship',
                'changed_fields' => array_keys($changedFields),
            ]);

            return [
                'success' => true,
                'message' => 'Order updated',
                'data' => [
                    'order_id' => $order->id,
                    'changed_fields' => array_keys($changedFields),
                ]
            ];
        } catch (\Illuminate\Http\Exceptions\HttpResponseException $e) {
            // e.g. insufficient wallet on an edit that raised the price — surface the 422 as-is.
            DB::rollBack();
            throw $e;
        } catch (Exception $e) {
            DB::rollBack();
            Log::error('Failed to update order', [
                'order_id' => $order->id,
                'error' => $e->getMessage(),
            ]);

            return [
                'success' => false,
                'message' => 'Failed to update order',
                'error' => $e->getMessage(),
            ];
        }
    }

    /**
     * Apply a fulfillment-priority change: recompute the priority fee from the
     * fulfillment_priorities config (at the order's base tier) and fold it into the order total.
     * Mirrors the change onto the order_panel shadow at the panel tier when present.
     *
     * Note: this updates pricing only — it does NOT touch the wallet/paid_cost. For an already-paid
     * order the total will differ from paid_cost until it is re-paid (e.g. via the manual pay endpoint).
     */
    protected function applyFulfillmentPriority(Order $order, string $priority): void
    {
        // Ensure components reflect any line_items recalc that ran earlier in this update.
        $order->refresh();

        $baseTier = (int) ($order->seller?->profile?->private_seller ?? 0);
        $priorityFee = \App\Models\FulfillmentPriority::getPriceForTier($priority, $baseTier);

        $total = (float) $order->print_cost
            + (float) $order->shipping_cost
            + (float) $order->extra_fee
            + (float) $order->embroidery_fee
            + (float) $order->no_design_fee
            - (float) $order->refund_fee
            + $priorityFee;

        $order->update([
            'fulfillment_priority' => $priority,
            'priority_fee' => $priorityFee,
            'total_cost' => round($total, 2),
        ]);

        // Panel shadow (SellerPartner pricing): recompute at the panel tier.
        $panel = \App\Models\OrderPanel::where('order_id', $order->id)->first();
        if ($panel) {
            $sellerPanel = \App\Models\SellerPanel::where('seller_id', $order->seller_id)
                ->where('active', true)
                ->first();
            $panelTier = $sellerPanel?->panel_tier_id;

            if ($panelTier) {
                $panelPriorityFee = \App\Models\FulfillmentPriority::getPriceForTier($priority, (int) $panelTier);
                $panelTotal = (float) $panel->print_cost
                    + (float) $panel->shipping_cost
                    + (float) $panel->extra_fee
                    + (float) $panel->embroidery_fee
                    + (float) $panel->no_design_fee
                    - (float) $panel->refund_fee
                    + $panelPriorityFee;

                $panel->update([
                    'priority_fee' => $panelPriorityFee,
                    'total_cost' => round($panelTotal, 2),
                ]);
            }
        }

        Log::info('Fulfillment priority updated', [
            'order_id' => $order->id,
            'priority' => $priority,
            'base_tier' => $baseTier,
            'priority_fee' => $priorityFee,
            'new_total' => $order->total_cost,
            'has_panel' => (bool) $panel,
        ]);
    }

    /**
     * Build address update data from changed address fields
     */
    protected function buildAddressUpdateData(array $addressChanges): array
    {
        $updateData = [];

        // Handle name → split into first_name + last_name
        if (isset($addressChanges['name'])) {
            $nameParts = explode(' ', $addressChanges['name'], 2);
            $updateData['first_name'] = $nameParts[0] ?? null;
            $updateData['last_name'] = $nameParts[1] ?? null;
        }

        // Map other fields
        $fieldMapping = [
            'phone' => 'phone',
            'street1' => 'address_1',
            'street2' => 'address_2',
            'city' => 'city',
            'state' => 'state',
            'zip' => 'postcode',
            'country' => 'country',
        ];

        foreach ($fieldMapping as $inputKey => $dbKey) {
            if (isset($addressChanges[$inputKey])) {
                $updateData[$dbKey] = $addressChanges[$inputKey];
            }
        }

        return $updateData;
    }

    /**
     * Process shipping label update (label_ship only)
     * - TikTok URL: backup to B2 → convert
     * - Non-TikTok: convert only
     */
    protected function processShippingLabelUpdate(Order $order): void
    {
        try {
            // Reload order để lấy shipping_label mới
            $order->refresh();

            // Step 1: Backup nếu là TikTok URL
            \App\Jobs\ProcessOrderLabelShip::backupShippingLabel($order);

            // Reload lại sau khi backup (có thể đã update shipping_label)
            $order->refresh();

            // Step 2: Post label convert
            \App\Jobs\ProcessOrderLabelShip::postLabelConvert($order);

            Log::info('Shipping label processed for update', [
                'order_id' => $order->id,
                'shipping_label' => $order->shipping_label,
            ]);
        } catch (Exception $e) {
            Log::error('Failed to process shipping label update', [
                'order_id' => $order->id,
                'error' => $e->getMessage(),
            ]);
            // Không throw exception - để update vẫn thành công
        }
    }

    /**
     * Update order items (mockup fields and print_files)
     */
    /**
     * Return the design positions (per item) that carry a design file but have NO print size (khổ)
     * on any of their metas — i.e. sides that would be surcharged at $0. Empty array = nothing missing.
     * Reads the STORED metas, so a forced-size seller (metas already hold '7 x 7') always returns [].
     *
     * @return array<string> e.g. ["item#8092 · sleeve_left", "item#8103 · front"]
     */
    public function getMissingPrintSizePositions(Order $order): array
    {
        $designKeys = ['front', 'back', 'sleeve_left', 'sleeve_right', 'neck'];

        // Khổ is an embroidery concept — printed items are never missing one.
        $itemIds = OrderItem::where('order_id', $order->id)
            ->where('method', '!=', ProductCategoryType::PRINT)
            ->pluck('id');
        if ($itemIds->isEmpty()) {
            return [];
        }

        $metas = OrderItemMeta::whereIn('order_item_id', $itemIds->all())
            ->get(['order_item_id', 'meta_key', 'meta_value', 'print_size']);

        // Per (item, position): does the position have a design file, and does it have a print size?
        $byPos = [];
        foreach ($metas as $m) {
            $pos = preg_replace('/_(image|pdf|dst|emb|pes_original|pes|json)$/', '', $m->meta_key);
            if (!in_array($pos, $designKeys, true)) {
                continue;
            }
            $key = $m->order_item_id . '|' . $pos;
            if (!isset($byPos[$key])) {
                $byPos[$key] = ['hasDesign' => false, 'hasSize' => false];
            }
            if (!empty($m->meta_value)) {
                $byPos[$key]['hasDesign'] = true;
            }
            if (!empty($m->print_size)) {
                $byPos[$key]['hasSize'] = true;
            }
        }

        $missing = [];
        foreach ($byPos as $key => $info) {
            if ($info['hasDesign'] && !$info['hasSize']) {
                [$itemId, $pos] = explode('|', $key, 2);
                $missing[] = "item#{$itemId} · {$pos}";
            }
        }

        return $missing;
    }

    /**
     * After a line-items edit, re-price the order from its stored design state (base + sides +
     * print-size khổ + shipping + stitch fees) and, if the order was already PAID, create a SEPARATE
     * transaction settling the difference: charge more when the total rose, refund when it fell.
     *
     * The wallet moves by the BASE delta; panel_amount/margin only RECORD the panel flow (mirrors
     * PayOrderJob). A top-up charge exceeding the wallet balance THROWS a 422 (HttpResponseException),
     * rolling back the whole edit so the seller must top up first. Unpaid orders only get their total
     * updated (the full amount is charged at pay time).
     */
    protected function settleEditPriceDifference(Order $order): void
    {
        $pricingService = app(\App\Services\OrderPricingService::class);
        $tier = (int) ($order->seller?->profile?->private_seller ?? 0);

        // Snapshot what was actually charged before re-pricing.
        $wasPaid = $order->payment_status === \App\Constants\OrderStatus::PAYMENT_PAID;
        $oldPaid = (float) $order->paid_cost;
        $panel = \App\Models\OrderPanel::where('order_id', $order->id)->first();
        $oldPanelPaid = $panel ? (float) $panel->paid_cost : null;

        // Re-price authoritatively from stored design state, then keep panel + charge breakdown in sync.
        $result = $pricingService->recalculatePricingWithDesignFromState($order, $tier);
        if (!($result['success'] ?? false)) {
            throw new \RuntimeException('Re-pricing failed after edit: ' . ($result['error'] ?? 'unknown'));
        }
        $pricingService->buildOrderPanel($order);
        app(\App\Services\PanelOrderChargeService::class)->buildForOrder($order);
        $order->refresh();
        $panel = \App\Models\OrderPanel::where('order_id', $order->id)->first();

        // Unpaid: the new total is charged in full at pay time — nothing to settle now.
        if (!$wasPaid) {
            return;
        }

        $newTotal = (float) $order->total_cost;
        $delta = round($newTotal - $oldPaid, 2); // >0 charge more, <0 refund
        if (abs($delta) < 0.005) {
            return; // price unchanged
        }

        $newPanelTotal = $panel ? (float) $panel->total_cost : null;
        $panelDelta = ($newPanelTotal !== null && $oldPanelPaid !== null)
            ? round($newPanelTotal - $oldPanelPaid, 2)
            : null;

        $seller = $order->seller;
        $wallet = (float) ($seller->profile->wallet_balance ?? 0);

        // Block the edit when a top-up charge can't be covered by the wallet.
        // Seller duoc cong no (UNLIMITED_DEBT_USERNAMES / SELLER_UNLIMITED_DEBT_ALL)
        // thi cho vi am — giong luc pay don (PayOrderJob).
        $hasUnlimitedDebt = \App\Constants\SellerConstants::canHaveUnlimitedDebt($seller->username);
        if ($delta > 0 && $wallet < $delta && !$hasUnlimitedDebt) {
            throw new \Illuminate\Http\Exceptions\HttpResponseException(
                response()->json([
                    'code' => \App\Constants\HttpCode::VALIDATION_ERROR,
                    'status' => false,
                    'message' => sprintf(
                        'Ví seller không đủ để charge phần chênh lệch $%.2f (số dư $%.2f). Cần nạp thêm rồi sửa lại.',
                        $delta,
                        $wallet
                    ),
                    'errors' => ['insufficient_balance' => ['required' => $delta, 'balance' => $wallet]],
                ], \App\Constants\HttpCode::VALIDATION_ERROR)
            );
        }

        $newBalance = round($wallet - $delta, 2); // delta>0 lowers, delta<0 raises

        \App\Models\Transaction::create([
            'seller_id' => $seller->id,
            'order_id' => $order->id,
            'amount' => -$delta, // signed: charge negative, refund positive
            'panel_amount' => $panelDelta !== null ? -$panelDelta : null,
            'margin_amount' => $panelDelta !== null ? ($delta - $panelDelta) : null,
            'remaining_balance' => $newBalance,
            'type' => $delta > 0 ? 'payment' : 'refund',
            'status' => 'approved',
            'note' => sprintf(
                'Edit adjustment order #%d (Ref: %s): %s $%.2f. Paid $%.2f -> $%.2f',
                $order->id,
                $order->ref_id,
                $delta > 0 ? 'charge' : 'refund',
                abs($delta),
                $oldPaid,
                $newTotal
            ),
        ]);

        $seller->profile->update(['wallet_balance' => $newBalance]);
        $order->update(['paid_cost' => $newTotal]);
        if ($panel && $newPanelTotal !== null) {
            $panel->update(['paid_cost' => $newPanelTotal]);
        }

        Timeline::create([
            'object' => 'order',
            'object_id' => $order->id,
            'owner_id' => Auth::id(),
            'action' => $delta > 0 ? 'edit_charge' : 'edit_refund',
            'note' => sprintf(
                'Re-priced after edit. %s $%.2f. Total $%.2f -> $%.2f. Balance -> $%.2f',
                $delta > 0 ? 'Charged' : 'Refunded',
                abs($delta),
                $oldPaid,
                $newTotal,
                $newBalance
            ),
        ]);
    }

    protected function updateOrderItems(Order $order, array $changedItems): void
    {
        foreach ($changedItems as $itemChange) {
            // Skip new/deleted items (xử lý ở phase sau)
            if (isset($itemChange['_is_new']) || isset($itemChange['_is_deleted'])) {
                Log::info('Skipping new/deleted item in update', [
                    'order_id' => $order->id,
                    'item_id' => $itemChange['item_id'] ?? null,
                    'variant_id' => $itemChange['variant_id'] ?? null,
                    'is_new' => $itemChange['_is_new'] ?? false,
                    'is_deleted' => $itemChange['_is_deleted'] ?? false,
                ]);
                continue;
            }

            // Priority: Use item_id if provided (for exact item identification)
            // Fallback: Use variant_id for legacy support (may cause issues with duplicate variants)
            $itemId = $itemChange['item_id'] ?? null;
            $variantId = $itemChange['variant_id'] ?? null;

            $orderItem = null;

            if ($itemId) {
                // Exact match by item_id - preferred method
                $orderItem = OrderItem::where('order_id', $order->id)
                    ->where('id', $itemId)
                    ->first();
            } elseif ($variantId) {
                // Fallback to variant_id (legacy) - may match first item if duplicates exist
                $orderItem = OrderItem::where('order_id', $order->id)
                    ->where('variant_id', $variantId)
                    ->first();

                Log::warning('updateOrderItems using variant_id fallback - may cause issues with duplicate variants', [
                    'order_id' => $order->id,
                    'variant_id' => $variantId,
                ]);
            }

            if (!$orderItem) {
                Log::warning('Order item not found for update', [
                    'order_id' => $order->id,
                    'item_id' => $itemId,
                    'variant_id' => $variantId,
                ]);
                continue;
            }

            // Update mockup fields
            $updateData = [];

            if (isset($itemChange['mockup'])) {
                $updateData['mockup'] = $itemChange['mockup'];
            }

            if (isset($itemChange['mockup_back'])) {
                $updateData['mockup_back'] = $itemChange['mockup_back'];
            }

            // Per-item note (array_key_exists so clearing to null also applies).
            if (array_key_exists('note', $itemChange)) {
                $updateData['note'] = $itemChange['note'];
            }

            if (!empty($updateData)) {
                $orderItem->update($updateData);
                Log::info('Order item mockup updated', [
                    'order_id' => $order->id,
                    'item_id' => $orderItem->id,
                    'variant_id' => $variantId,
                    'updated_fields' => array_keys($updateData),
                ]);
            }

            // Update print_files
            if (isset($itemChange['print_files']) && !empty($itemChange['print_files'])) {
                $this->updateOrderItemPrintFiles($order, $orderItem, $itemChange['print_files']);
            }
        }
    }

    /**
     * Update order item print files (PES/EMB)
     * - Google Drive PES: upload to B2
     * - Other URLs: save directly
     */
    protected function updateOrderItemPrintFiles(Order $order, OrderItem $orderItem, array $printFiles): void
    {
        $pushService = app(\App\Services\PushFileJsonToBackblazeService::class);
        $bucketName = env('B2_BUCKET', 'Lemiex-Fulfillment');

        foreach ($printFiles as $file) {
            $key = $file['key'] ?? null;
            if (!$key) continue;

            if ($order->order_type === OrderType::TUMBLER) {
                $url = $file['url'] ?? null;

                Log::info('Processing print image update', [
                    'order_id' => $order->id,
                    'item_id' => $orderItem->id,
                    'key' => $key,
                    'url' => $url,
                ]);

                if ($url) {
                    OrderItemMeta::updateOrCreate(
                        [
                            'order_item_id' => $orderItem->id,
                            'meta_key' => $key . '_image',
                        ],
                        [
                            'meta_value' => $url,
                        ]
                    );
                }

                continue;
            }

            $urlPes = $file['url_pes'] ?? null;
            $urlEmb = $file['url_emb'] ?? null;

            Log::info('Processing print file update', [
                'order_id' => $order->id,
                'item_id' => $orderItem->id,
                'key' => $key,
                'url_pes' => $urlPes,
                'url_emb' => $urlEmb,
            ]);

            // Process url_pes
            if ($urlPes) {
                // Get existing meta to check for old file
                $existingPesMeta = OrderItemMeta::where('order_item_id', $orderItem->id)
                    ->where('meta_key', $key)
                    ->first();

                $currentPesUrl = $existingPesMeta?->meta_value;

                // Delete old file if URL changed and is a B2 link
                if ($currentPesUrl && $currentPesUrl !== $urlPes && str_contains($currentPesUrl, 'backblazeb2.com')) {
                    try {
                        // Extract relative path: .../BucketName/path/to/file
                        // We need 'path/to/file'
                        if (str_contains($currentPesUrl, $bucketName . '/')) {
                            $parts = explode($bucketName . '/', $currentPesUrl, 2);
                            if (isset($parts[1])) {
                                $relativePath = urldecode($parts[1]); // Decode in case of spaces
                                \Illuminate\Support\Facades\Storage::disk('b2')->delete($relativePath);
                                Log::info('Deleted old B2 PES file', [
                                    'path' => $relativePath,
                                    'old_url' => $currentPesUrl
                                ]);
                            }
                        }
                    } catch (\Exception $e) {
                        Log::warning('Failed to delete old B2 PES file', ['error' => $e->getMessage()]);
                    }
                }

                $finalPesUrl = $urlPes;

                // Check if Google Drive URL OR needs renaming (direct upload)
                $shouldRename = str_contains($urlPes, 'drive.google.com') ||
                    (str_contains($urlPes, 'backblazeb2.com') && !str_contains($urlPes, "{$order->id}_{$orderItem->id}_{$key}_"));

                if ($shouldRename) {
                    try {
                        // Get variant for filename
                        $variant = ProductVariant::where('variant_id', $orderItem->variant_id)->first();
                        $sStyle = $variant ? preg_replace('/[^a-zA-Z0-9]/', '', $variant->style ?? 'Unknown') : 'Unknown';
                        $sSize = $variant ? preg_replace('/[^a-zA-Z0-9]/', '', $variant->size ?? 'Unknown') : 'Unknown';
                        $sColor = $variant ? preg_replace('/[^a-zA-Z0-9]/', '', $variant->color ?? 'Unknown') : 'Unknown';

                        $fileName = "{$order->id}_{$orderItem->id}_{$key}_{$sStyle}_{$sSize}_{$sColor}.pes";
                        $result = $pushService->pushPesToBlaze(
                            $urlPes,
                            $fileName,
                            env('B2_BUCKET', 'Lemiex-Fulfillment')
                        );
                        $finalPesUrl = $result['fileName'];

                        Log::info('PES file renamed/uploaded to B2', [
                            'order_id' => $order->id,
                            'item_id' => $orderItem->id,
                            'key' => $key,
                            'original_url' => $urlPes,
                            'new_url' => $finalPesUrl,
                            'file_name' => $fileName
                        ]);

                        // Cleanup: If it was a temp B2 file, delete it after rename
                        if (str_contains($urlPes, env('B2_BUCKET', 'Lemiex-Fulfillment')) && $urlPes !== $finalPesUrl) {
                            try {
                                $tempPath = parse_url($urlPes, PHP_URL_PATH);
                                $tempPath = str_replace('/' . env('B2_BUCKET', 'Lemiex-Fulfillment') . '/', '', $tempPath);
                                \Illuminate\Support\Facades\Storage::disk('b2')->delete($tempPath);
                                Log::info('Deleted temp file after rename (update)', ['path' => $tempPath]);
                            } catch (\Exception $ex) {
                                // Ignore cleanup error
                            }
                        }
                    } catch (\App\Exceptions\InvalidPesFileException $e) {
                        // Not a real PES file (e.g. an EMB in the PES field) — the edit must
                        // fail loudly. Falling back would store the bad file and price the
                        // order on a garbage stitch count (see order 7748).
                        throw $e;
                    } catch (Exception $e) {
                        Log::error('Failed to upload/rename PES in update', [
                            'order_id' => $order->id,
                            'item_id' => $orderItem->id,
                            'key' => $key,
                            'url' => $urlPes,
                            'error' => $e->getMessage(),
                        ]);
                        // Fallback to original URL
                    }
                }

                // Save/Update PES URL to order_item_metas
                $savedMeta = OrderItemMeta::updateOrCreate(
                    [
                        'order_item_id' => $orderItem->id,
                        'meta_key' => $key,
                    ],
                    [
                        'meta_value' => $finalPesUrl,
                    ]
                );

                // Preserve the seller's original PES link (e.g. Google Drive) when it was re-hosted to B2,
                // for display only via API (pes_original_url). The `$key` meta above keeps the production
                // B2 link. When an edit resends the existing B2 link, this is skipped so the original
                // captured at creation is left intact.
                if (str_contains($urlPes, 'drive.google.com') && $urlPes !== $finalPesUrl) {
                    OrderItemMeta::updateOrCreate(
                        [
                            'order_item_id' => $orderItem->id,
                            'meta_key' => $key . '_pes_original',
                        ],
                        [
                            'meta_value' => $urlPes,
                        ]
                    );
                }

                // Debug: Verify the saved value
                Log::info('PES URL saved to order_item_metas', [
                    'order_id' => $order->id,
                    'item_id' => $orderItem->id,
                    'meta_id' => $savedMeta->id,
                    'key' => $key,
                    'intended_url' => $finalPesUrl,
                    'actual_saved_url' => $savedMeta->meta_value,
                    'wasRecentlyCreated' => $savedMeta->wasRecentlyCreated,
                ]);
            }

            // Process url_emb
            if ($urlEmb) {
                // Get existing meta to check for old file
                $existingEmbMeta = OrderItemMeta::where('order_item_id', $orderItem->id)
                    ->where('meta_key', $key . '_emb')
                    ->first();

                $currentEmbUrl = $existingEmbMeta?->meta_value;

                // Delete old file if URL changed and is a B2 link
                if ($currentEmbUrl && $currentEmbUrl !== $urlEmb && str_contains($currentEmbUrl, 'backblazeb2.com')) {
                    try {
                        if (str_contains($currentEmbUrl, $bucketName . '/')) {
                            $parts = explode($bucketName . '/', $currentEmbUrl, 2);
                            if (isset($parts[1])) {
                                $relativePath = urldecode($parts[1]);
                                \Illuminate\Support\Facades\Storage::disk('b2')->delete($relativePath);
                                Log::info('Deleted old B2 EMB file', [
                                    'path' => $relativePath,
                                    'old_url' => $currentEmbUrl
                                ]);
                            }
                        }
                    } catch (\Exception $e) {
                        Log::warning('Failed to delete old B2 EMB file', ['error' => $e->getMessage()]);
                    }
                }

                OrderItemMeta::updateOrCreate(
                    [
                        'order_item_id' => $orderItem->id,
                        'meta_key' => $key . '_emb',
                    ],
                    [
                        'meta_value' => $urlEmb,
                    ]
                );
            }

            // Persist the selected print size (khổ) onto every meta of this position, so both the
            // surcharge lookup and the edit form read the updated value. Only when explicitly sent.
            if (array_key_exists('size', $file)) {
                $printSize = ($file['size'] === '' ? null : $file['size']);
                $posKeys = [$key];
                foreach (['emb', 'pes', 'pes_original', 'dst', 'pdf', 'json', 'image'] as $suffix) {
                    $posKeys[] = $key . '_' . $suffix;
                }
                OrderItemMeta::where('order_item_id', $orderItem->id)
                    ->whereIn('meta_key', $posKeys)
                    ->update(['print_size' => $printSize]);
            }
        }
    }

    /**
     * Regenerate merge_image metas for updated Tumbler items.
     */
    protected function regenerateTumblerMergeImages(Order $order, array $changedItems): void
    {
        foreach ($changedItems as $itemChange) {
            if (empty($itemChange['print_files']) && empty($itemChange['_regenerate_merge'])) {
                continue;
            }

            $itemId = $itemChange['item_id'] ?? null;
            if (!$itemId) {
                continue;
            }

            $orderItem = OrderItem::where('order_id', $order->id)
                ->where('id', $itemId)
                ->first();

            if (!$orderItem) {
                Log::warning('Tumbler merge regeneration skipped: order item not found', [
                    'order_id' => $order->id,
                    'item_id' => $itemId,
                ]);
                continue;
            }

            $this->regenerateSingleTumblerMergeImage($order, $orderItem);
        }
    }

    /**
     * Delete old merge_image metas and recreate them from current design + QR metas.
     */
    protected function regenerateSingleTumblerMergeImage(Order $order, OrderItem $item): void
    {
        Log::info('Regenerating Tumbler merge images', [
            'order_id' => $order->id,
            'item_id' => $item->id,
        ]);

        $designMeta = OrderItemMeta::where('order_item_id', $item->id)
            ->whereIn('meta_key', ['front_image', 'wrap_image'])
            ->first();

        if (!$designMeta) {
            $designMeta = OrderItemMeta::where('order_item_id', $item->id)
                ->where('meta_key', 'like', '%_image')
                ->where('meta_key', '!=', 'merge_image')
                ->first();
        }

        if (!$designMeta) {
            Log::warning('No design image found for Tumbler merge regeneration', [
                'order_id' => $order->id,
                'item_id' => $item->id,
            ]);
            return;
        }

        $qrUrls = OrderItemMeta::where('order_item_id', $item->id)
            ->where('meta_key', 'special_design_qr')
            ->pluck('meta_value')
            ->filter()
            ->values()
            ->toArray();

        if (empty($qrUrls)) {
            Log::warning('No QR codes found for Tumbler merge regeneration', [
                'order_id' => $order->id,
                'item_id' => $item->id,
            ]);
            return;
        }

        OrderItemMeta::where('order_item_id', $item->id)
            ->where('meta_key', 'merge_image')
            ->delete();

        try {
            $mergeUrl = env('MERGE_IMAGE_SERVICE_URL', 'https://manage.lemiex.us/pes-api/merge-image');
            $payload = [
                'url_image' => $designMeta->meta_value,
                'url_qr' => $qrUrls,
            ];

            Log::info('Calling Merge Image Service for update', [
                'order_id' => $order->id,
                'item_id' => $item->id,
                'qr_count' => count($qrUrls),
                'url' => $mergeUrl,
            ]);

            $response = Http::timeout(120)
                ->withOptions(['verify' => config('app.http_verify_ssl', true)])
                ->post($mergeUrl, $payload);

            if (!$response->successful()) {
                Log::error('Merge Image Service failed during update', [
                    'order_id' => $order->id,
                    'item_id' => $item->id,
                    'status' => $response->status(),
                    'body' => $response->body(),
                ]);
                return;
            }

            $mergedUrls = $response->json('urls') ?? [];

            foreach ($mergedUrls as $url) {
                OrderItemMeta::create([
                    'order_item_id' => $item->id,
                    'meta_key' => 'merge_image',
                    'meta_value' => $url,
                    'switch' => 0,
                    'status' => false,
                ]);
            }

            Log::info('Tumbler merge images regenerated successfully', [
                'order_id' => $order->id,
                'item_id' => $item->id,
                'merged_count' => count($mergedUrls),
            ]);
        } catch (Exception $e) {
            Log::error('Exception regenerating Tumbler merge images', [
                'order_id' => $order->id,
                'item_id' => $item->id,
                'error' => $e->getMessage(),
            ]);
        }
    }

    /**
     * Check if line_items changes contain print_files changes
     */
    protected function hasPrintFilesChange(array $changedItems): bool
    {
        foreach ($changedItems as $item) {
            if (isset($item['print_files']) && !empty($item['print_files'])) {
                return true;
            }
        }
        return false;
    }

    /**
     * Check if changed items require merge_image regeneration even without design URL changes.
     */
    protected function needsTumblerMergeRegeneration(array $changedItems): bool
    {
        foreach ($changedItems as $item) {
            if (!empty($item['_regenerate_merge'])) {
                return true;
            }
        }

        return false;
    }

    /**
     * Process PES conversion after update
     * - Convert PES to JSON
     * - Convert PES to DST
     * - Calculate extra_fee, refund_fee
     */
    protected function processPesConversion(Order $order): void
    {
        try {
            Log::info('Starting PES conversion for order update', [
                'order_id' => $order->id,
            ]);

            // Get tier from order's seller
            $tier = $order->seller?->profile?->private_seller ?? 0;

            // Use OrderProcessingService
            $processingService = app(\App\Services\OrderProcessingService::class);
            $feeService = app(\App\Services\FeeCalculationService::class);

            $result = $processingService->processConvert($order, $feeService, $tier);

            if ($result > 0) {
                Log::info('PES conversion completed for order update', [
                    'order_id' => $order->id,
                    'extra_fee' => $order->extra_fee,
                    'refund_fee' => $order->refund_fee,
                ]);
            } else {
                Log::info('PES conversion skipped (no PES files)', [
                    'order_id' => $order->id,
                ]);
            }
        } catch (Exception $e) {
            Log::error('Failed to process PES conversion for update', [
                'order_id' => $order->id,
                'error' => $e->getMessage(),
            ]);
            // Không throw exception - để update vẫn thành công
        }
    }
}
