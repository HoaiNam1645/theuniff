<?php

namespace App\Services;

use App\Models\Order;
use App\Enums\ProductCategoryType;
use App\Models\OrderItem;
use App\Models\OrderItemMeta;
use App\Models\OrderPanel;
use App\Models\ProductVariant;
use App\Models\SellerPanel;
use App\Services\FeeCalculationService;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Exception;

class OrderProcessingService
{
    /**
     * Create QR codes for order items
     */
    public function createQRCodes(Order $order): void
    {
        try {
            $items = OrderItem::where('order_id', $order->id)->get();
            $totalQuantity = $items->sum('quantity');
            $stt = 1;
            $itemIndex = 1; // Sequential item number (1, 2, 3, ...)

            foreach ($items as $item) {
                $variant = ProductVariant::where('variant_id', $item->variant_id)->first();

                for ($i = 0; $i < $item->quantity; $i++) {
                    try {
                        $this->createSingleQR($order, $item, $variant, $stt, $totalQuantity, $itemIndex);
                        $stt++;
                    } catch (Exception $e) {
                        Log::error('Failed to create QR for item unit', [
                            'order_id' => $order->id,
                            'item_id' => $item->id,
                            'stt' => $stt,
                            'error' => $e->getMessage()
                        ]);
                    }
                }
                $itemIndex++; // Increment after each item
            }
        } catch (Exception $e) {
            Log::error('Failed to create QR codes', [
                'order_id' => $order->id,
                'error' => $e->getMessage()
            ]);
        }
    }

    /**
     * Re-create QR codes for specific items
     */
    public function createQRCodesForItems(Order $order, array $itemIds): array
    {
        $log = [];
        try {
            $items = OrderItem::where('order_id', $order->id)->get();
            $totalQuantity = $items->sum('quantity');
            $stt = 1;
            $itemIndex = 1; // Sequential item number (1, 2, 3, ...)

            foreach ($items as $item) {
                // If this item is in the rework list, clear existing QRs first
                if (in_array($item->id, $itemIds)) {
                    $existingMetas = OrderItemMeta::where('order_item_id', $item->id)
                        ->where('meta_key', 'special_design_qr')
                        ->get();

                    foreach ($existingMetas as $meta) {
                        $this->deleteOldQrFile($meta->meta_value);
                        $meta->delete();
                    }
                }

                $variant = ProductVariant::where('variant_id', $item->variant_id)->first();

                for ($i = 0; $i < $item->quantity; $i++) {
                    // Only generate if it's in the list
                    if (in_array($item->id, $itemIds)) {
                        try {
                            $this->createSingleQR($order, $item, $variant, $stt, $totalQuantity, $itemIndex);
                            $log[] = ['status' => true, 'stt' => $stt, 'item_id' => $item->id];
                        } catch (Exception $e) {
                            $log[] = ['status' => false, 'stt' => $stt, 'item_id' => $item->id, 'error' => $e->getMessage()];
                        }
                    }
                    $stt++;
                }
                $itemIndex++; // Increment after each item
            }
        } catch (Exception $e) {
            Log::error('Failed to recreate QR codes', [
                'order_id' => $order->id,
                'error' => $e->getMessage()
            ]);
            throw $e;
        }
        return $log;
    }

    /**
     * Doc bang mau chi cua mot item tu cac file JSON da convert.
     *
     * Quy uoc CHOT voi khach (27/08/2026): ca hai so tren tem deu KHONG tinh
     * trang/den (hai mau do luon ga san tren may):
     *  - total color = so MA MAU CHI phai chuan bi;
     *  - code = day MA MAU (truong `code` trong bang chi cua file theu,
     *    KHONG phai so thu tu kim), sap TANG DAN.
     * Vi du: ma 8,28,70,101 -> total color : 4 · code: 8_28_70_101.
     * (color_count o staff report van dem het moi mau — hai muc dich khac nhau.)
     * Chua convert thi tra [0, ''] va tem in nhu cu (5 dong). Cache theo item
     * trong vong doi request vi moi don vi so luong (stt) deu goi lai.
     */
    protected array $cacheMauChi = [];

    protected function docMauChiCuaItem(int $itemId): array
    {
        if (isset($this->cacheMauChi[$itemId])) {
            return $this->cacheMauChi[$itemId];
        }

        // Doc tu DB truoc — dong _dst da luu san day ma (tem cu / backfill /
        // lan doc truoc). Item nhieu vi tri: gop moi dong.
        $daLuu = OrderItemMeta::where('order_item_id', $itemId)
            ->where('meta_key', 'like', '%\_dst')
            ->whereNotNull('color_codes')
            ->pluck('color_codes');
        if ($daLuu->isNotEmpty()) {
            $gop = [];
            foreach ($daLuu as $day) {
                foreach (explode(' ', $day) as $ma) {
                    if ($ma !== '' && !in_array($ma, $gop, true)) {
                        $gop[] = $ma;
                    }
                }
            }
            usort($gop, fn ($a, $b) => (is_numeric($a) && is_numeric($b)) ? ((int) $a <=> (int) $b) : strcmp($a, $b));
            return $this->cacheMauChi[$itemId] = [count($gop), implode(' ', $gop)];
        }

        $tong = [];
        $kim = [];
        $theoViTri = [];   // vi_tri => [ma...] de luu nguoc xuong dong _dst
        try {
            $jsonMetas = OrderItemMeta::where('order_item_id', $itemId)
                ->where('meta_key', 'like', '%\_json')
                ->pluck('meta_value', 'meta_key');

            foreach ($jsonMetas as $metaKey => $url) {
                if (empty($url)) {
                    continue;
                }
                $res = Http::timeout(6)->get($url);
                if (!$res->successful()) {
                    continue;
                }
                foreach (($res->json()['colors'] ?? []) as $mau) {
                    $dinhDanh = trim((string) ($mau['code'] ?? '')) ?: trim((string) ($mau['name'] ?? ''));
                    if ($dinhDanh !== '' && !in_array($dinhDanh, $tong, true)) {
                        $tong[] = $dinhDanh;
                    }

                    $ten = strtolower(trim((string) ($mau['name'] ?? '')));
                    if (in_array($ten, ['white', 'black'], true)) {
                        continue; // trang/den co san tren may — khong liet ke
                    }

                    // MA MAU trong bang chi (khong phai so thu tu kim)
                    $so = trim((string) ($mau['code'] ?? ''));
                    if ($so !== '') {
                        if (!in_array($so, $kim, true)) {
                            $kim[] = $so;
                        }
                        $viTri = str_replace('_json', '', $metaKey);
                        $theoViTri[$viTri][] = $so;
                    }
                }
            }

            // Luu nguoc xuong dong _dst de lan sau (va man Xep chuyen theu)
            // doc thang tu DB, khoi fetch JSON.
            foreach ($theoViTri as $viTri => $dsMa) {
                $dsMa = array_values(array_unique($dsMa));
                usort($dsMa, fn ($a, $b) => (is_numeric($a) && is_numeric($b)) ? ((int) $a <=> (int) $b) : strcmp($a, $b));
                OrderItemMeta::where('order_item_id', $itemId)
                    ->where('meta_key', $viTri . '_dst')
                    ->update(['color_codes' => mb_substr(implode(' ', $dsMa), 0, 500)]);
            }
        } catch (Exception $e) {
            Log::warning('Khong doc duoc bang mau chi cho tem', [
                'item_id' => $itemId,
                'error' => $e->getMessage(),
            ]);
        }

        // Sap tang dan theo SO (ma 101 dung sau ma 28, khong xep alphabet)
        usort($kim, fn ($a, $b) => (is_numeric($a) && is_numeric($b)) ? ((int) $a <=> (int) $b) : strcmp($a, $b));

        return $this->cacheMauChi[$itemId] = [count($kim), implode(' ', $kim)];
    }

    /**
     * Sinh LAI tem QR sau khi convert xong — luc nay moi co bang mau chi de in
     * "Colors (N): so kim..." cho nguoi phu gom cuon chi. Tem de len file cu
     * (cung ten), meta URL khong doi. Loi o day khong duoc lam hong ca job:
     * tem thieu mau van dung duoc, chi kem tien.
     */
    public function taoLaiTemSauConvert(Order $order): void
    {
        try {
            $coJson = OrderItemMeta::whereIn(
                    'order_item_id',
                    OrderItem::where('order_id', $order->id)->pluck('id')
                )
                ->where('meta_key', 'like', '%\_json')
                ->pluck('order_item_id')
                ->unique()
                ->values()
                ->all();

            if (empty($coJson)) {
                return;
            }

            $this->createQRCodesForItems($order, $coJson);
            Log::info('Da sinh lai tem QR kem so kim mau chi', [
                'order_id' => $order->id,
                'items' => $coJson,
            ]);
        } catch (Exception $e) {
            Log::warning('Sinh lai tem sau convert that bai (tem cu van dung duoc)', [
                'order_id' => $order->id,
                'error' => $e->getMessage(),
            ]);
        }
    }

    /**
     * Delete old QR file from storage
     */
    protected function deleteOldQrFile(?string $url): void
    {
        if (empty($url)) return;

        try {
            // Check if file is stored in our B2 convert_qr folder
            if (str_contains($url, 'convert_qr/')) {
                // Extract relative path: convert_qr/filename.png
                $parts = explode('convert_qr/', $url);
                if (count($parts) > 1) {
                    $filePath = 'convert_qr/' . $parts[1];

                    // Delete from B2
                    if (Storage::disk('b2')->exists($filePath)) {
                        Storage::disk('b2')->delete($filePath);
                        Log::info('Deleted old QR file', ['path' => $filePath]);
                    }
                }
            }
        } catch (Exception $e) {
            Log::warning('Failed to delete old QR file', ['url' => $url, 'error' => $e->getMessage()]);
        }
    }

    /**
     * Create single QR code
     */
    protected function createSingleQR(Order $order, OrderItem $item, $variant, int $stt, int $total, int $itemIndex = 1): void
    {
        // Normalize color name: convert to PascalCase (no spaces) for QR service
        $color = $variant->color ?? 'Unknown';
        $color = str_replace(['_', ' '], ' ', $color); // Normalize separators to space
        $color = ucwords(strtolower($color)); // Title Case first
        $color = str_replace(' ', '', $color); // Remove all spaces → "ForestGreen"

        // Sanitize style and size for filename
        $style = $variant->style ?? 'Unknown';
        $sStyle = preg_replace('/[^a-zA-Z0-9]/', '', $style);
        $size = $variant->size ?? 'Unknown';
        $sSize = preg_replace('/[^a-zA-Z0-9]/', '', $size);
        $sColor = preg_replace('/[^a-zA-Z0-9]/', '', $color);

        $qrData = [
            'order_item_id' => $item->id,
            'order_id' => $order->id,
            'ref_id' => $order->ref_id ?? '',
            'stt' => $stt,
            'total' => $total,
            'style' => $variant->style ?? 'Unknown',
            'color' => $color,
            'size' => $variant->size ?? 'Unknown',
            // Ngay TAO don (khong phai ngay in): remake QR bao nhieu lan thi
            // nhan van ghi dung ngay don vao he thong. Dang ngan d/m.
            'date' => optional($order->created_at)->format('d/m') ?? '',
            // Bang mau chi (chi co sau convert — lan sinh dau rong, lan sinh
            // lai o taoLaiTemSauConvert() moi in duoc len tem)
            'colors_total' => ($mauChi = $this->docMauChiCuaItem($item->id))[0],
            'color_codes' => $mauChi[1],
            // stt = quantity index, item_id = database ID, item_stt = page index
            'pageqr' => env('FRONTEND_TRACKING_URL', config('app.url')) . "/track/{$order->id}?stt={$stt}&item_id={$item->id}&item_stt={$itemIndex}"
        ];
        Log::info('QR pageqr generated', [
            'pageqr' => $qrData['pageqr'],
            'itemIndex' => $itemIndex
        ]);
        // Call external QR service with retry
        $attempts = 0;
        $maxAttempts = 3;
        $qrImage = null;

        while ($attempts < $maxAttempts && !$qrImage) {
            try {
                $attempts++;
                $qrStorageUrl = env('QR_STORAGE_URL', 'https://s3.us-east-005.backblazeb2.com/Lemiex-Fulfillment/convert_qr');
                $qrData['dst_url'] = "{$qrStorageUrl}/{$order->id}_{$item->id}_{$sStyle}_{$sSize}_{$sColor}_{$stt}_{$total}.png";

                $qrServiceUrl = env('QR_SERVICE_URL', 'https://manage.lemiex.us/pes-api/qr/generate');
                Log::info('Calling QR service', [
                    'order_id' => $order->id,
                    'stt' => $stt,
                    'url' => $qrServiceUrl,
                    'params' => $qrData
                ]);

                $response = Http::timeout(15)
                    ->withOptions([
                        'verify' => config('app.http_verify_ssl', true),
                        'allow_redirects' => true,
                        'connect_timeout' => 10,
                    ])
                    ->withHeaders([
                        'User-Agent' => 'Laravel-OrderSystem/1.0',
                        'Accept' => '*/*',
                    ])
                    ->get($qrServiceUrl, $qrData);

                Log::info('QR service response', [
                    'order_id' => $order->id,
                    'stt' => $stt,
                    'status' => $response->status(),
                    'successful' => $response->successful(),
                    'body_length' => strlen($response->body())
                ]);

                if ($response->successful()) {
                    $body = $response->body();
                    $json = json_decode($body, true);

                    if (json_last_error() === JSON_ERROR_NONE && isset($json['url'])) {
                        $qrImage = ['type' => 'url', 'data' => $json['url']];
                    } else {
                        $qrImage = ['type' => 'binary', 'data' => $body];
                    }
                    break;
                }
            } catch (Exception $e) {
                Log::warning('Failed to generate QR code', [
                    'order_id' => $order->id,
                    'stt' => $stt,
                    'attempt' => $attempts,
                    'error' => $e->getMessage()
                ]);

                if ($attempts < $maxAttempts) {
                    sleep(2);
                }
            }
        }

        if (!$qrImage) {
            Log::warning('Failed to generate QR, creating placeholder', [
                'order_id' => $order->id,
                'stt' => $stt
            ]);

            DB::transaction(function () use ($item, $order, $stt) {
                OrderItemMeta::create([
                    'order_item_id' => $item->id,
                    'meta_key' => 'special_design_qr',
                    'meta_value' => "placeholder_qr_{$order->id}_{$stt}",
                    'switch' => 0,
                    'status' => false
                ]);
            });
            return;
        }

        // Handle QR image
        if ($qrImage['type'] === 'url') {
            $qrUrl = $qrImage['data'];
        } else {
            $fileName = "convert_qr/{$order->id}_{$item->id}_{$sStyle}_{$sSize}_{$sColor}_{$stt}_{$total}_qr.png";
            Storage::disk('b2')->put($fileName, $qrImage['data'], 'public');
            $qrUrl = Storage::disk('b2')->url($fileName);
        }

        // Save to OrderItemMeta
        DB::transaction(function () use ($item, $qrUrl) {
            OrderItemMeta::create([
                'order_item_id' => $item->id,
                'meta_key' => 'special_design_qr',
                'meta_value' => $qrUrl,
                'switch' => 0,
                'status' => false
            ]);
        });

        Log::info('Created QR code', [
            'order_id' => $order->id,
            'stt' => $stt,
            'url' => $qrUrl
        ]);
    }

    /**
     * Process PES conversion to JSON and DST
     */
    public function processConvert(Order $order, FeeCalculationService $feeService, int $tier): int
    {
        try {
            $urls = [];
            $checkedPES = 0;
            $itemOnePrice = [];

            // Collect PES files
            $items = OrderItem::with(['metas', 'productVariant:id,variant_id,product_id'])
                ->where('order_id', $order->id)
                ->get();
            $pushService = app(\App\Services\PushFileJsonToBackblazeService::class);

            foreach ($items as $item) {
                // Hang IN khong di qua day: file cua no la anh, khong phai file
                // may theu. Day anh len dich vu dem mui PES se hong, hoac te hon
                // la tra ve so mui rac — ma so mui quyet dinh extra_fee.
                if ($item->method === ProductCategoryType::PRINT) {
                    continue;
                }

                $itemMetas = $item->metas->whereIn('meta_key', ['front', 'back', 'sleeve_left', 'sleeve_right', 'neck']);

                if ($itemMetas->count() == 1) {
                    $itemOnePrice[] = $item->id;
                }

                foreach ($itemMetas as $meta) {
                    $pesUrl = $meta->meta_value;

                    // Convert Google Drive URL to B2 if needed
                    if (str_contains($pesUrl, 'drive.google.com')) {
                        try {
                            // Get variant for filename
                            $variant = ProductVariant::where('variant_id', $item->variant_id)->first();
                            $sStyle = preg_replace('/[^a-zA-Z0-9]/', '', $variant->style ?? 'Unknown');
                            $sSize = preg_replace('/[^a-zA-Z0-9]/', '', $variant->size ?? 'Unknown');
                            $sColor = preg_replace('/[^a-zA-Z0-9]/', '', $variant->color ?? 'Unknown');

                            $fileName = "{$order->id}_{$item->id}_{$meta->meta_key}_{$sStyle}_{$sSize}_{$sColor}.pes";
                            $result = $pushService->pushPesToBlaze(
                                $pesUrl,
                                $fileName,
                                env('B2_BUCKET', 'Lemiex-Fulfillment')
                            );
                            $pesUrl = $result['fileName'];

                            // Update meta value in DB
                            $meta->update(['meta_value' => $pesUrl]);

                            Log::info('processConvert: Converted Google Drive to B2', [
                                'order_id' => $order->id,
                                'item_id' => $item->id,
                                'meta_key' => $meta->meta_key,
                                'b2_url' => $pesUrl
                            ]);
                        } catch (Exception $e) {
                            Log::error('processConvert: Failed to convert Google Drive URL', [
                                'order_id' => $order->id,
                                'item_id' => $item->id,
                                'url' => $pesUrl,
                                'error' => $e->getMessage()
                            ]);
                            continue; // Skip this file
                        }
                    }

                    // Convert PES to JSON first
                    $this->convertPesToJson($pesUrl, $item->id, $meta->meta_key);

                    $urls[] = [
                        'side' => $meta->meta_key,
                        'item_id' => $item->id,
                        'url' => $pesUrl
                    ];

                    if (preg_match('/\.pes$/i', $pesUrl)) {
                        $checkedPES = 1;
                    }
                }
            }

            if ($checkedPES == 0) {
                Log::info('No PES files found, skipping conversion', ['order_id' => $order->id]);
                return 0;
            }

            // Convert PES to DST
            $jsonData = json_encode([
                'urls' => $urls,
                'order_id' => $order->id,
                'include_dst' => true
            ]);

            $rs = $this->convertPesToDst($jsonData);

            if (isset($rs->error)) {
                Log::error('Error from conversion service', [
                    'order_id' => $order->id,
                    'error' => $rs->error
                ]);
                return 0;
            }

            // Process conversion results
            $extraFee = 0;
            $refundFee = 0;
            $embroideryFee = 0;

            // Collect embroidery types from the embroidery_type COLUMN on PES/EMB meta records
            $embroideryTypes = [];
            foreach ($items as $item) {
                foreach (
                    $item->metas->whereIn('meta_key', [
                        'front',
                        'back',
                        'sleeve_left',
                        'sleeve_right',
                        'neck',
                        'front_emb',
                        'back_emb',
                        'sleeve_left_emb',
                        'sleeve_right_emb',
                        'neck_emb'
                    ]) as $meta
                ) {
                    if (!empty($meta->embroidery_type)) {
                        // Extract side name: 'front_emb' -> 'front', 'front' -> 'front'
                        $side = str_replace('_emb', '', $meta->meta_key);
                        $embroideryTypes[$item->id][$side] = $meta->embroidery_type;
                    }
                }
            }

            Log::info('Collected embroidery types for fee calculation', [
                'order_id' => $order->id,
                'embroidery_types' => $embroideryTypes
            ]);

            foreach ($rs->files as $file) {
                $itemId = $file->item_id;
                $side = $file->side;
                $stitchCount = $file->metadata->stitch_count ?? 0;
                $colorCount = $file->metadata->color_count ?? null;

                Log::info("Order ID: {$order->id} - Item ID: {$itemId} - Side: {$side} - Stitch Count: {$stitchCount}");

                // Save DST URL with stitch count
                OrderItemMeta::updateOrCreate(
                    [
                        'order_item_id' => $itemId,
                        'meta_key' => $side . '_dst',
                    ],
                    [
                        'meta_value' => $file->dst_url,
                        'switch' => $stitchCount,
                        'color_count' => $colorCount,
                    ]
                );

                // Save info image
                OrderItemMeta::updateOrCreate(
                    [
                        'order_item_id' => $itemId,
                        'meta_key' => $side . '_pdf',
                    ],
                    [
                        'meta_value' => $file->info_image_url ?? '',
                        'switch' => 0
                    ]
                );

                // Product-specific stitch/color fees take precedence over tier defaults.
                $productId = $items->firstWhere('id', $itemId)?->productVariant?->product_id;
                $stitchFee = $feeService->calExtraFee($tier, $stitchCount, $side, $productId);
                $colorFee = $colorCount === null
                    ? 0.00
                    : $feeService->calColorFee($tier, (int) $colorCount, $side, $productId);
                $extraFee += $stitchFee + $colorFee;

                // Calculate embroidery fee based on embroidery type from the meta column
                $embType = $embroideryTypes[$itemId][$side] ?? 'standard';
                $sideEmbroideryFee = $feeService->calEmbroideryFee($tier, $embType, $stitchCount, $productId);
                $embroideryFee += $sideEmbroideryFee;

                Log::info('Embroidery fee for side', [
                    'order_id' => $order->id,
                    'item_id' => $itemId,
                    'side' => $side,
                    'embroidery_type' => $embType,
                    'stitch_count' => $stitchCount,
                    'fee' => $sideEmbroideryFee
                ]);
            }

            // Calculate refund fee for items with only 1 side
            foreach ($itemOnePrice as $itemId) {
                // Get stitch count for this item (use first side's stitch count)
                $itemMeta = OrderItemMeta::where('order_item_id', $itemId)
                    ->whereIn('meta_key', ['front_dst', 'back_dst', 'sleeve_left_dst', 'sleeve_right_dst', 'neck_dst'])
                    ->first();

                $stitchCount = $itemMeta ? $itemMeta->switch : 0;
                $productId = $items->firstWhere('id', $itemId)?->productVariant?->product_id;
                $refundFee += $feeService->calRefundFee($tier, $stitchCount, $productId);
            }

            // Update order with fees (including embroidery_fee)
            DB::transaction(function () use ($order, $extraFee, $refundFee, $embroideryFee) {
                $order->update([
                    'extra_fee' => $extraFee,
                    'refund_fee' => $refundFee,
                    'embroidery_fee' => $embroideryFee,
                ]);

                // Calculate total_cost: print + shipping + extra + embroidery + no-design - refund + priority.
                // no_design_fee and priority_fee were computed at stage-1 and are preserved across PES
                // conversion. priority_fee is 0 for non-priority orders, so this is a no-op for them.
                $order->refresh();
                $totalCost = $order->print_cost + $order->shipping_cost + $extraFee + $embroideryFee + (float) $order->no_design_fee - $refundFee + (float) $order->priority_fee;
                $order->update(['total_cost' => $totalCost]);
            });

            Log::info('Updated order with conversion fees', [
                'order_id' => $order->id,
                'extra_fee' => $extraFee,
                'refund_fee' => $refundFee,
                'embroidery_fee' => $embroideryFee,
                'total_cost' => $order->total_cost
            ]);

            return 1;
        } catch (Exception $e) {
            Log::error('Failed to process PES conversion', [
                'order_id' => $order->id,
                'error' => $e->getMessage(),
                'trace' => $e->getTraceAsString()
            ]);
            return 0;
        }
    }

    /**
     * Mirror the post-PES fees onto the order's panel pricing flow.
     *
     * Must be called AFTER processConvert(), which already ran the (expensive) PES→DST
     * conversion and saved each side's stitch count into the `{side}_dst` meta `switch`
     * column. This method only RE-COMPUTES the tier-dependent fees (extra / embroidery /
     * refund) at the seller's panel tier from those saved values — it never reconverts
     * files. It then refreshes order_panels using the same total formula as the base flow:
     *   total = print + shipping + extra + embroidery - refund
     *
     * No-op when the seller has no active panel or when no order_panel row exists.
     */
    public function applyPanelConvertFees(Order $order, FeeCalculationService $feeService): void
    {
        $sellerPanel = SellerPanel::where('seller_id', $order->seller_id)
            ->where('active', true)
            ->first();

        if (!$sellerPanel) {
            return;
        }

        $orderPanel = OrderPanel::where('order_id', $order->id)->first();
        if (!$orderPanel) {
            // Stage-1 build (buildOrderPanel) should have created this; nothing to mirror onto.
            return;
        }

        $tier = $sellerPanel->panel_tier_id;
        $items = OrderItem::with(['metas', 'productVariant:id,variant_id,product_id'])
            ->where('order_id', $order->id)
            ->get();

        // Embroidery types per item/side — same source columns as processConvert.
        $embroideryTypes = [];
        foreach ($items as $item) {
            foreach (
                $item->metas->whereIn('meta_key', [
                    'front', 'back', 'sleeve_left', 'sleeve_right', 'neck',
                    'front_emb', 'back_emb', 'sleeve_left_emb', 'sleeve_right_emb', 'neck_emb'
                ]) as $meta
            ) {
                if (!empty($meta->embroidery_type)) {
                    $side = str_replace('_emb', '', $meta->meta_key);
                    $embroideryTypes[$item->id][$side] = $meta->embroidery_type;
                }
            }
        }

        $extraFee = 0;
        $refundFee = 0;
        $embroideryFee = 0;
        $hasConversion = false;

        foreach ($items as $item) {
            // Each converted side has a `{side}_dst` meta carrying the stitch count in `switch`.
            $dstMetas = $item->metas->filter(fn($m) => preg_match('/_dst$/', $m->meta_key));

            foreach ($dstMetas as $meta) {
                $hasConversion = true;
                $stitchCount = $meta->switch ?? 0;
                $side = preg_replace('/_dst$/', '', $meta->meta_key);
                $productId = $item->productVariant?->product_id;

                $stitchFee = $feeService->calExtraFee($tier, $stitchCount, $side, $productId);
                $colorFee = $meta->color_count === null
                    ? 0.00
                    : $feeService->calColorFee($tier, (int) $meta->color_count, $side, $productId);
                $extraFee += $stitchFee + $colorFee;
                $embType = $embroideryTypes[$item->id][$side] ?? 'standard';
                $embroideryFee += $feeService->calEmbroideryFee($tier, $embType, $stitchCount, $productId);
            }

            // Refund fee for single-side items (mirror processConvert's $itemOnePrice).
            $sideCount = $item->metas
                ->whereIn('meta_key', ['front', 'back', 'sleeve_left', 'sleeve_right', 'neck'])
                ->count();

            if ($sideCount == 1) {
                $firstDst = $dstMetas->first();
                $stitchCount = $firstDst ? ($firstDst->switch ?? 0) : 0;
                $refundFee += $feeService->calRefundFee(
                    $tier,
                    $stitchCount,
                    $item->productVariant?->product_id
                );
            }
        }

        // Mirror base processConvert's gating: it only rewrites total_cost when a PES
        // conversion actually happened. With no converted sides it early-returns and the
        // order keeps its stage-1 total (which INCLUDES priority). So only switch to the
        // post-PES formula (which drops priority) when a conversion occurred.
        // no_design_fee (panel tier) was computed at stage-1 by buildOrderPanel and is kept in the total.
        $noDesignFee = (float) $orderPanel->no_design_fee;

        if ($hasConversion) {
            $totalCost = $orderPanel->print_cost + $orderPanel->shipping_cost
                + $extraFee + $embroideryFee + $noDesignFee - $refundFee
                + (float) $orderPanel->priority_fee;
        } else {
            $totalCost = $orderPanel->print_cost + $orderPanel->shipping_cost
                + $orderPanel->priority_fee + $noDesignFee;
        }

        $orderPanel->update([
            'extra_fee' => $extraFee,
            'refund_fee' => $refundFee,
            'embroidery_fee' => $embroideryFee,
            'total_cost' => $totalCost,
        ]);

        Log::info('Applied panel convert fees', [
            'order_id' => $order->id,
            'panel_tier' => $tier,
            'extra_fee' => $extraFee,
            'refund_fee' => $refundFee,
            'embroidery_fee' => $embroideryFee,
            'total_cost' => $totalCost,
        ]);
    }

    /**
     * Convert PES to DST
     */
    public function convertPesToDst(string $json): object
    {
        try {
            $pesDstUrl = env('PES_TO_DST_SERVICE_URL', 'https://manage.lemiex.us/pes-api/convert-pes-to-dst');

            // Log request details for debugging
            $requestData = json_decode($json, true);
            Log::info('Converting PES to DST', [
                'service_url' => $pesDstUrl,
                'order_id' => $requestData['order_id'] ?? 'missing',
                'urls_count' => isset($requestData['urls']) ? count($requestData['urls']) : 0,
                'urls' => isset($requestData['urls']) ? array_map(fn($u) => [
                    'side' => $u['side'] ?? 'missing',
                    'item_id' => $u['item_id'] ?? 'missing',
                    'url' => $u['url'] ?? 'missing'
                ], $requestData['urls']) : [],
            ]);

            $response = Http::timeout(300)
                ->withHeaders(['Content-Type' => 'application/json'])
                ->withBody($json, 'application/json')
                ->post($pesDstUrl);

            if ($response->failed()) {
                $errorMsg = "HTTP request failed with status: " . $response->status();
                Log::error("Convert PES to DST Error: " . $errorMsg, [
                    'status_code' => $response->status(),
                    'response_body' => substr($response->body(), 0, 2000), // Limit to 2000 chars
                    'service_url' => $pesDstUrl,
                    'request_url' => $requestData['url'] ?? 'missing',
                ]);
                return (object)['error' => $errorMsg];
            }

            $result = json_decode($response->body());

            Log::info('PES to DST conversion successful', [
                'dst_url' => $result->dst_url ?? 'missing',
                'pes_url' => $requestData['url'] ?? 'missing',
            ]);

            return $result;
        } catch (Exception $e) {
            Log::error("Convert PES to DST Error: " . $e->getMessage(), [
                'exception_class' => get_class($e),
                'trace' => substr($e->getTraceAsString(), 0, 1000),
            ]);
            return (object)['error' => $e->getMessage()];
        }
    }

    /**
     * Convert PES to JSON
     */
    public function convertPesToJson(string $url, int $orderItemId, string $side): void
    {
        try {
            $pesJsonUrl = env('PES_TO_JSON_SERVICE_URL', 'https://manage.lemiex.us/pes-api/convert-pes-to-json');
            $response = Http::timeout(30)->post($pesJsonUrl, [
                'url' => $url,
            ]);

            if ($response->successful()) {
                $data = $response->json();
                $jsonUrl = $data['url'] ?? '';

                if ($jsonUrl) {
                    OrderItemMeta::updateOrCreate(
                        [
                            'order_item_id' => $orderItemId,
                            'meta_key' => $side . '_json',
                        ],
                        [
                            'meta_value' => $jsonUrl,
                            'switch' => 0
                        ]
                    );
                }
            }
        } catch (Exception $e) {
            Log::error('Failed to convert PES to JSON', [
                'order_item_id' => $orderItemId,
                'side' => $side,
                'error' => $e->getMessage()
            ]);
        }
    }

    /**
     * Process PES conversion for specific metas (used by remake feature)
     */
    public function processConvertForMetas($metas, Order $order, FeeCalculationService $feeService, int $tier): array
    {
        try {
            $urls = [];
            $hasPes = false;

            foreach ($metas as $meta) {
                $pesUrl = $meta->meta_value;

                // Check if PES file needs to be renamed (doesn't match expected format)
                if (preg_match('/\.pes$/i', $pesUrl)) {
                    $hasPes = true;

                    // Get variant for filename
                    $orderItem = OrderItem::find($meta->order_item_id);
                    $variant = ProductVariant::where('variant_id', $orderItem->variant_id)->first();
                    $sStyle = preg_replace('/[^a-zA-Z0-9]/', '', $variant->style ?? 'Unknown');
                    $sSize = preg_replace('/[^a-zA-Z0-9]/', '', $variant->size ?? 'Unknown');
                    $sColor = preg_replace('/[^a-zA-Z0-9]/', '', $variant->color ?? 'Unknown');

                    $expectedFileName = "{$order->id}_{$meta->order_item_id}_{$meta->meta_key}_{$sStyle}_{$sSize}_{$sColor}.pes";

                    // Check if current URL doesn't contain expected filename
                    if (!str_contains($pesUrl, $expectedFileName)) {
                        try {
                            $pushService = app(\App\Services\PushFileJsonToBackblazeService::class);
                            $bucketName = env('B2_BUCKET', 'Lemiex-Fulfillment');

                            $result = $pushService->pushPesToBlaze(
                                $pesUrl,
                                $expectedFileName,
                                $bucketName
                            );

                            // Delete old file if it's on B2
                            if (str_contains($pesUrl, 'backblazeb2.com') && str_contains($pesUrl, $bucketName . '/')) {
                                $parts = explode($bucketName . '/', $pesUrl, 2);
                                if (isset($parts[1])) {
                                    $oldPath = urldecode($parts[1]);
                                    Storage::disk('b2')->delete($oldPath);
                                    Log::info('Remake: Deleted old B2 file', ['path' => $oldPath]);
                                }
                            }

                            $pesUrl = $result['fileName'];

                            // Update meta value in DB with new URL
                            $meta->update(['meta_value' => $pesUrl]);

                            Log::info('Remake: Re-uploaded PES with new format', [
                                'order_id' => $order->id,
                                'item_id' => $meta->order_item_id,
                                'old_url' => $meta->getOriginal('meta_value'),
                                'new_url' => $pesUrl,
                                'expected_filename' => $expectedFileName
                            ]);
                        } catch (Exception $e) {
                            Log::error('Remake: Failed to re-upload PES', [
                                'url' => $pesUrl,
                                'expected_filename' => $expectedFileName,
                                'error' => $e->getMessage()
                            ]);
                            // Continue with original URL
                        }
                    }
                }

                $this->convertPesToJson($pesUrl, $meta->order_item_id, $meta->meta_key);

                $urls[] = [
                    'side' => $meta->meta_key,
                    'item_id' => $meta->order_item_id,
                    'url' => $pesUrl,
                    'meta_id' => $meta->id
                ];
            }

            if (!$hasPes) {
                return ['success' => false, 'message' => 'No PES files to convert'];
            }

            $jsonData = json_encode([
                'urls' => $urls,
                'order_id' => $order->id,
                'include_dst' => true
            ]);

            $result = $this->convertPesToDst($jsonData);

            if (isset($result->error)) {
                Log::error('Conversion service error', ['order_id' => $order->id, 'error' => $result->error]);
                return ['success' => false, 'message' => 'Conversion service error: ' . $result->error];
            }

            $processedMetas = [];

            foreach ($result->files as $file) {
                OrderItemMeta::updateOrCreate(
                    ['order_item_id' => $file->item_id, 'meta_key' => $file->side . '_dst'],
                    ['meta_value' => $file->dst_url, 'switch' => $file->metadata->stitch_count ?? 0]
                );

                if (isset($file->info_image_url)) {
                    OrderItemMeta::updateOrCreate(
                        ['order_item_id' => $file->item_id, 'meta_key' => $file->side . '_pdf'],
                        ['meta_value' => $file->info_image_url, 'switch' => 0]
                    );
                }

                $processedMetas[] = [
                    'item_id' => $file->item_id,
                    'side' => $file->side,
                    'stitch_count' => $file->metadata->stitch_count ?? 0,
                    'dst_url' => $file->dst_url
                ];
            }

            $this->recalculateOrderFees($order, $feeService, $tier);
            Log::info('Data remake file pes success', [
                'data' => $processedMetas,
            ]);
            return ['success' => true, 'processed_metas' => $processedMetas];
        } catch (Exception $e) {
            Log::error('PES conversion failed', ['order_id' => $order->id, 'error' => $e->getMessage()]);
            return ['success' => false, 'message' => $e->getMessage()];
        }
    }

    /**
     * Recalculate order fees after remake
     */
    public function recalculateOrderFees(Order $order, FeeCalculationService $feeService, int $tier): void
    {
        $extraFee = 0;
        $refundFee = 0;
        $embroideryFee = 0;

        $items = OrderItem::with(['metas', 'productVariant:id,variant_id,product_id'])
            ->where('order_id', $order->id)
            ->get();

        // Collect embroidery types from the embroidery_type COLUMN on PES/EMB meta records
        $embroideryTypes = [];
        foreach ($items as $item) {
            foreach (
                $item->metas->whereIn('meta_key', [
                    'front',
                    'back',
                    'sleeve_left',
                    'sleeve_right',
                    'neck',
                    'front_emb',
                    'back_emb',
                    'sleeve_left_emb',
                    'sleeve_right_emb',
                    'neck_emb'
                ]) as $meta
            ) {
                if (!empty($meta->embroidery_type)) {
                    $side = str_replace('_emb', '', $meta->meta_key);
                    $embroideryTypes[$item->id][$side] = $meta->embroidery_type;
                }
            }
        }

        foreach ($items as $item) {
            // Stitch-based fees (extra / embroidery / refund) are embroidery-only. A printed
            // item has no DST files today, but skip explicitly so a stray one can never
            // charge stitch fees on a print job.
            if ($item->method === \App\Enums\ProductCategoryType::PRINT) {
                continue;
            }

            $dstMetas = $item->metas->filter(fn($meta) => str_ends_with($meta->meta_key, '_dst'));
            $sideCount = $dstMetas->count();

            foreach ($dstMetas as $meta) {
                $stitchCount = $meta->switch ?? 0;
                $side = str_replace('_dst', '', $meta->meta_key);
                $productId = $item->productVariant?->product_id;
                $stitchFee = $feeService->calExtraFee($tier, $stitchCount, $side, $productId);
                $colorFee = $meta->color_count === null
                    ? 0.00
                    : $feeService->calColorFee($tier, (int) $meta->color_count, $side, $productId);
                $extraFee += $stitchFee + $colorFee;

                if ($sideCount == 1) {
                    $refundFee += $feeService->calRefundFee($tier, $stitchCount, $productId);
                }

                $embType = $embroideryTypes[$item->id][$side] ?? 'standard';
                $embroideryFee += $feeService->calEmbroideryFee($tier, $embType, $stitchCount, $productId);
            }
        }

        DB::transaction(function () use ($order, $extraFee, $refundFee, $embroideryFee) {
            $order->extra_fee = $extraFee;
            $order->refund_fee = $refundFee;
            $order->embroidery_fee = $embroideryFee;
            // no_design_fee and priority_fee are preserved (not recomputed here) and kept in the total.
            // priority_fee is 0 for all non-priority orders, so this is a no-op except for priority ones.
            $order->total_cost = $order->print_cost + $order->shipping_cost + $extraFee + $embroideryFee + (float) $order->no_design_fee - $refundFee + (float) $order->priority_fee;
            $order->save();
        });

        Log::info('Recalculated order fees', [
            'order_id' => $order->id,
            'extra_fee' => $extraFee,
            'refund_fee' => $refundFee,
            'embroidery_fee' => $embroideryFee,
            'total_cost' => $order->total_cost
        ]);
    }
}
