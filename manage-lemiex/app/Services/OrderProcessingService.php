<?php

namespace App\Services;

use App\Models\Order;
use App\Enums\ProductCategoryType;
use App\Models\OrderItem;
use App\Models\OrderItemMeta;
use App\Models\OrderMeta;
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
    private const EMBROIDERY_SIDE_KEYS = ['front', 'back', 'sleeve_left', 'sleeve_right', 'neck'];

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
        // Luong EMB: ma chi luu o dong `{mat}_emb` (processEmb).
        $daLuu = OrderItemMeta::where('order_item_id', $itemId)
            ->where(fn ($q) => $q->where('meta_key', 'like', '%\_dst')->orWhere('meta_key', 'like', '%\_emb'))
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
            'stt' => $stt,
            'total' => $total,
            'style' => QrStyleService::shortName($variant->style),
            'color' => $color,
            'size' => $variant->size ?? 'Unknown',
            'positions' => QrItemPositionService::labels((int) $item->id),
            // Ngay TAO don (khong phai ngay in): remake QR bao nhieu lan thi
            // nhan van ghi dung ngay don vao he thong. Dang ngan d/m.
            'date' => $this->ngayVaSoThuTu($order),
            'shipping_method' => $order->shipping_method ?? 'standard',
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
            $items = OrderItem::with('metas')->where('order_id', $order->id)->get();
            $productTheoItem = $feeService->productIdTheoItem($items);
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
                'include_dst' => true,
                'source_domain' => parse_url(config('app.url'), PHP_URL_HOST),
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

                // Calculate extra fee
                $productId = $productTheoItem[$itemId] ?? null;
                $stitchFee = $feeService->calExtraFee($tier, $stitchCount, $side, $productId);
                $colorFee = $colorCount === null
                    ? 0.00
                    : $feeService->calColorFee($tier, (int) $colorCount, $side, $productId);
                $sideExtraFee = $stitchFee + $colorFee;
                $extraFee += $sideExtraFee;
                $this->luuPhiMat($itemId, $side, $sideExtraFee);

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
                $refundFee += $feeService->calRefundFee($tier, $stitchCount, $productTheoItem[$itemId] ?? null);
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

    /** Meta danh dau vi tri item theu chua co file EMB doc duoc (gia tri = ly do). */
    public const META_LOI_EMB = '_emb_loi';

    /**
     * Luong EMB: sau khi doc file, danh dau vi tri nao KHONG co file EMB doc duoc.
     *
     * Tu 24/12/2026 he thong khong chan seller gui anh / link khac thay cho EMB nua. Thay vao do:
     *   - meta `{mat}_emb_loi` = ly do (anh/link khong phai EMB, khong doc duoc, thieu file);
     *   - co it nhat 1 vi tri loi trong don -> don chuyen On Hold ngay + ghi lich su;
     *   - vi tri da thay bang EMB doc duoc -> xoa danh dau (KHONG tu doi trang thai don:
     *     nhan vien kiem tra roi tu chuyen tiep).
     * Hang IN va item No Design bo qua. Don da Shipped / Cancelled / Closed / Test khong doi trang thai.
     *
     * @param \Illuminate\Support\Collection<int, OrderItem> $items cac item vua xu ly
     */
    public function danhDauFileKhongPhaiEmb(Order $order, $items): void
    {
        if (!EmbConvService::enabled()) {
            return;
        }

        $moi = []; // "Item #id · mat: ly do"
        foreach ($items as $item) {
            if ($item->method === ProductCategoryType::PRINT) {
                continue;
            }
            $metas = OrderItemMeta::where('order_item_id', $item->id)->get();
            // Mat No Design: anh seller gui la anh mau, khong danh dau (chan thanh toan rieng, xem
            // EmbConvService::matNoDesignChuaCoFile). Don cu chi co co cap item -> bo qua ca item.
            $coCoTheoMat = $metas->contains(fn ($m) => str_ends_with((string) $m->meta_key, OrderService::META_NO_DESIGN));
            if ($item->is_no_design && !$coCoTheoMat) {
                continue;
            }
            $embs = $metas->filter(fn ($m) => preg_match('/^(front|back|sleeve_left|sleeve_right|neck)_emb$/', $m->meta_key));

            $loiTheoMat = [];
            foreach ($embs as $m) {
                $mat = substr($m->meta_key, 0, -strlen('_emb'));
                if (EmbConvService::laMatNoDesign($metas, $mat)) {
                    continue;
                }
                $url = trim((string) $m->meta_value);
                if ($url === '') {
                    $loiTheoMat[$mat] = 'Thiếu file EMB';
                } elseif (EmbConvService::laThuMucDrive($url)) {
                    $loiTheoMat[$mat] = 'Link thư mục Google Drive, không phải file EMB';
                } elseif (!EmbConvService::laNguonEmb($url)) {
                    $loiTheoMat[$mat] = 'Không phải file EMB (ảnh hoặc link khác)';
                } elseif ((int) $m->switch <= 0) {
                    $loiTheoMat[$mat] = 'Không đọc được file EMB';
                }
            }
            // Item theu khong co vi tri nao mang file (mat No Design khong tinh la thieu)
            if ($embs->isEmpty() && !$coCoTheoMat) {
                $loiTheoMat['front'] = 'Thiếu file EMB';
            }

            $daCo = $metas->filter(fn ($m) => str_ends_with($m->meta_key, self::META_LOI_EMB))->keyBy('meta_key');
            foreach ($loiTheoMat as $mat => $lyDo) {
                $k = $mat . self::META_LOI_EMB;
                if (($daCo[$k]->meta_value ?? null) !== $lyDo) {
                    OrderItemMeta::updateOrCreate(['order_item_id' => $item->id, 'meta_key' => $k], ['meta_value' => $lyDo, 'switch' => 0]);
                    $moi[] = "Item #{$item->id} · {$mat}: {$lyDo}";
                }
            }
            // Vi tri da hop le -> go danh dau
            foreach ($daCo as $k => $m) {
                $mat = substr($k, 0, -strlen(self::META_LOI_EMB));
                if (!isset($loiTheoMat[$mat])) {
                    $m->delete();
                }
            }
        }

        if (empty($moi)) {
            return;
        }

        $order->refresh();
        $giuNguyen = [
            \App\Enums\OrderFulfillStatus::ON_HOLD,
            \App\Enums\OrderFulfillStatus::SHIPPED,
            \App\Enums\OrderFulfillStatus::CANCELLED,
            \App\Enums\OrderFulfillStatus::CANCELLED_REFUND_SHIPPING,
            \App\Enums\OrderFulfillStatus::CLOSED,
            \App\Enums\OrderFulfillStatus::TEST_ORDER,
        ];
        $doiTrangThai = !in_array($order->fulfill_status, $giuNguyen, true);
        if ($doiTrangThai) {
            $order->update(['fulfill_status' => \App\Enums\OrderFulfillStatus::ON_HOLD]);
        }

        try {
            app(OrderService::class)->createTimeline(
                $order,
                'non emb file',
                ($doiTrangThai ? 'Chuyển On Hold — ' : '') . 'file thiết kế không phải EMB: ' . implode('; ', array_slice($moi, 0, 10))
                    . (count($moi) > 10 ? ' (+' . (count($moi) - 10) . ')' : '')
            );
        } catch (\Throwable $e) {
            Log::warning('danhDauFileKhongPhaiEmb: khong ghi duoc timeline', ['order_id' => $order->id, 'error' => $e->getMessage()]);
        }

        Log::info('danhDauFileKhongPhaiEmb', ['order_id' => $order->id, 'on_hold' => $doiTrangThai, 'sides' => $moi]);
    }

    /**
     * LUONG EMB (thu nghiem, bat bang EMBCONV_ENABLED): doc thang file EMB seller gui
     * (`{mat}_emb`) bang embconv de lay so mui + so mau, ghi vao chinh dong `{mat}_emb`
     * (cot switch / color_count), roi tinh phi bang recalculateOrderFees() — cung cong
     * thuc voi luong PES. Khong chuyen PES -> DST/JSON, khong cho PES.
     *
     * @param  int[]|null  $itemIds  chi xu ly cac item nay (job chia lo don lon); null = ca don
     * @param  bool  $tinhPhi  false khi job chia lo (FinalizeOrderBatchJob se tinh phi mot lan)
     * @param  int[]|null  $chiMetaIds  chi doc lai cac dong `{mat}_emb` nay (Remake Des theo mat); null = moi mat
     * @return int so mat EMB doc duoc
     */
    public function processEmb(
        Order $order,
        FeeCalculationService $feeService,
        int $tier,
        ?array $itemIds = null,
        bool $tinhPhi = true,
        ?array $chiMetaIds = null
    ): int {
        $embConv = app(EmbConvService::class);
        $embKeys = array_map(fn ($s) => $s . '_emb', self::EMBROIDERY_SIDE_KEYS);

        $items = OrderItem::with('metas')
            ->where('order_id', $order->id)
            ->when($itemIds !== null, fn ($q) => $q->whereIn('id', $itemIds))
            ->get();

        // Cung mot file EMB thuong lap lai o nhieu item (don tach theo so luong) — doc 1 lan.
        $daDoc = [];
        $docDuoc = 0;

        foreach ($items as $item) {
            if ($item->method === ProductCategoryType::PRINT) {
                continue;
            }

            foreach ($item->metas->whereIn('meta_key', $embKeys) as $meta) {
                if ($chiMetaIds !== null && !in_array($meta->id, $chiMetaIds)) {
                    continue;
                }
                $url = (string) $meta->meta_value;
                if (!EmbConvService::laNguonEmb($url)) {
                    continue; // anh PNG / link thu muc...: khong phai file may theu
                }

                try {
                    $daDoc[$url] ??= $embConv->docTuUrl($url, true);
                    $info = $daDoc[$url]['info'];
                    $mat = substr($meta->meta_key, 0, -strlen('_emb'));

                    // So mau theo DUNG quy tac luong PES: bo White/Black (xem mauChiTuDanhSach).
                    $mau = self::mauChiTuDanhSach($daDoc[$url]['colors']);

                    $meta->update([
                        'switch' => (int) ($info['stitch_count'] ?? 0),
                        'color_count' => count($mau['change']),
                        'color_codes' => mb_substr(implode(' ', $mau['change']), 0, 500),
                        'all_color_codes' => mb_substr(implode(' ', $mau['all']), 0, 500),
                    ]);
                    $docDuoc++;

                    // JSON DUNG DINH DANG pes-api (file_info / preview / colors / needle_assignment /
                    // metadata), len B2 converted_json/..., link o dong `{mat}_json` nhu luong PES —
                    // man Track, tem QR, Xep chuyen doc thang. Luu hong khong chan don.
                    try {
                        $json = json_encode(
                            $this->jsonDinhDangPes($daDoc[$url], $url),
                            JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT | JSON_THROW_ON_ERROR
                        );
                        $jsonUrl = $this->luuFileEmbLenB2('converted_json', $order, $item, $mat, 'json', $json);
                        OrderItemMeta::updateOrCreate(
                            ['order_item_id' => $item->id, 'meta_key' => $mat . '_json'],
                            ['meta_value' => $jsonUrl, 'switch' => 0]
                        );
                    } catch (\Throwable $e) {
                        Log::warning('processEmb: khong luu duoc JSON EMB len B2', [
                            'order_id' => $order->id,
                            'item_id' => $item->id,
                            'side' => $mat,
                            'error' => $e->getMessage(),
                        ]);
                    }

                    // Anh xem truoc: nhu luong PES (pes-api luu info_images/... vao dong `{mat}_pdf`,
                    // giao dien hien o nut PDF). Ve loi thi bo qua — khong anh huong tinh tien.
                    if (!empty($daDoc[$url]['png'])) {
                        try {
                            $anhUrl = $this->luuFileEmbLenB2('info_images', $order, $item, $mat, 'png', $daDoc[$url]['png']);
                            OrderItemMeta::updateOrCreate(
                                ['order_item_id' => $item->id, 'meta_key' => $mat . '_pdf'],
                                ['meta_value' => $anhUrl, 'switch' => 0]
                            );
                        } catch (\Throwable $e) {
                            Log::warning('processEmb: khong luu duoc anh xem truoc len B2', [
                                'order_id' => $order->id,
                                'item_id' => $item->id,
                                'side' => $mat,
                                'error' => $e->getMessage(),
                            ]);
                        }
                    }

                    Log::info('processEmb: doc EMB', [
                        'order_id' => $order->id,
                        'item_id' => $item->id,
                        'side' => $meta->meta_key,
                        'stitch_count' => $meta->switch,
                        'color_count' => $meta->color_count,
                    ]);
                } catch (\Throwable $e) {
                    // Doc loi: de switch trong -> cong thanh toan se chan don nay lai.
                    Log::warning('processEmb: khong doc duoc EMB', [
                        'order_id' => $order->id,
                        'item_id' => $item->id,
                        'meta_key' => $meta->meta_key,
                        'error' => $e->getMessage(),
                    ]);
                }
            }
        }

        // Vi tri khong phai file EMB doc duoc -> danh dau + dua don sang On Hold (khong chan luc len don).
        $this->danhDauFileKhongPhaiEmb($order, $items);

        if ($tinhPhi) {
            $this->recalculateOrderFees($order, $feeService, $tier);
        }

        Log::info('processEmb: xong', [
            'order_id' => $order->id,
            'sides_read' => $docDuoc,
            'total_cost' => $order->total_cost,
        ]);

        return $docDuoc;
    }

    /**
     * Dung JSON tu ket qua embconv theo DUNG dinh dang pes-api (pes_converter.py):
     *   file_info{filename, filepath, hash8, stitch_count, width_mm, height_mm, color_count,
     *             area_mm2, color_changes, stops, trims, appliques}
     *   preview{image_data(base64), format, encoding}
     *   colors[{id, sequence, needle_number, code, original_code, color_way, name, chart,
     *           rgb_int, rgb_hex, stitch_count, stop_funshion}]
     *   needle_assignment{assignments{"1".."12"}, defaults{black_needle 5, white_needle 8}}
     *   metadata{generated_by, version, ...}
     */
    public function jsonDinhDangPes(array $doc, string $embUrl): array
    {
        $info = $doc['info'] ?? [];
        $colors = [];
        foreach (array_values($doc['colors'] ?? []) as $i => $c) {
            $hex = strtoupper((string) ($c['rgb_hex'] ?? '#000000'));
            $goc = (string) ($c['original_code'] ?? $c['code'] ?? '');
            $colors[] = [
                'id' => $i + 1,
                'sequence' => (int) ($c['sequence'] ?? $i + 1),
                'needle_number' => null,
                'code' => (string) ($c['code'] ?? ''),
                'original_code' => $goc,
                'color_way' => str_contains($goc, '-') ? explode('-', $goc, 2)[1] : $goc,
                'name' => (string) ($c['name'] ?? ''),
                'chart' => (string) ($c['chart'] ?? ''),
                // pes-api: 0xAARRGGBB (vd 4291744976 = #CED4D0)
                'rgb_int' => 0xFF000000 | (int) hexdec(ltrim($hex, '#')),
                'rgb_hex' => $hex,
                'stitch_count' => (int) ($c['stitch_count'] ?? 0),
                'stop_funshion' => false,
            ];
        }

        $assignments = self::ganKim($colors);
        $width = (float) ($info['width_mm'] ?? 0);
        $height = (float) ($info['height_mm'] ?? 0);

        return [
            'file_info' => [
                'filename' => basename(urldecode((string) parse_url($embUrl, PHP_URL_PATH))),
                'filepath' => $embUrl,
                'hash8' => (string) ($doc['hash8'] ?? ''),
                'stitch_count' => (int) ($info['stitch_count'] ?? 0),
                'width_mm' => round($width, 1),
                'height_mm' => round($height, 1),
                // pes-api: so mau RGB khac nhau trong bang chi (tinh ca trang/den)
                'color_count' => count(array_unique(array_column($colors, 'rgb_hex'))),
                'area_mm2' => round($width * $height, 1),
                'color_changes' => max(0, count($colors) - 1),
                'stops' => count($colors),
                'trims' => (int) ($info['trims'] ?? 0),
                'appliques' => 0,
            ],
            'preview' => [
                'image_data' => !empty($doc['preview_png']) ? base64_encode($doc['preview_png']) : '',
                'format' => 'png',
                'encoding' => 'base64',
            ],
            'colors' => $colors,
            'needle_assignment' => [
                'assignments' => $assignments,
                'defaults' => ['black_needle' => 5, 'white_needle' => 8],
            ],
            'metadata' => [
                'generated_by' => 'embconv',
                'version' => '1.0',
                'source' => 'emb',
                'machine' => $info['machine'] ?? null,
            ],
        ];
    }

    /**
     * Gan mau vao 12 kim — cung luat assign_colors_to_needles() cua pes-api:
     *   den (ma 137 hoac RGB rat toi) -> kim 5, trang (ma 135 hoac RGB rat sang) -> kim 8,
     *   mau khac: moi cap (ma, rgb) mot kim trong so kim con lai, xao tron co dinh theo bo mau
     *   (cung bo mau -> cung cach gan). Ghi needle_number vao tung mau.
     *
     * @return array<string, array{code: string, name: string, rgb_hex: string}|null>
     */
    public static function ganKim(array &$colors): array
    {
        $kim = array_fill_keys(array_map('strval', range(1, 12)), null);
        $daGan = [];

        $nhom = ['den' => [], 'trang' => [], 'khac' => []];
        foreach ($colors as $i => $c) {
            $rgb = (int) $c['rgb_int'];
            [$r, $g, $b] = [($rgb >> 16) & 0xFF, ($rgb >> 8) & 0xFF, $rgb & 0xFF];
            if ($c['code'] === '137' || ($r < 50 && $g < 50 && $b < 50)) {
                $nhom['den'][] = $i;
            } elseif ($c['code'] === '135' || ($r > 200 && $g > 200 && $b > 200)) {
                $nhom['trang'][] = $i;
            } else {
                $nhom['khac'][] = $i;
            }
        }

        foreach (['den' => 5, 'trang' => 8] as $loai => $soKim) {
            if (empty($nhom[$loai])) {
                continue;
            }
            $dau = $colors[$nhom[$loai][0]];
            $kim[(string) $soKim] = ['code' => $dau['code'], 'name' => $dau['name'], 'rgb_hex' => $dau['rgb_hex']];
            foreach ($nhom[$loai] as $i) {
                $colors[$i]['needle_number'] = $soKim;
            }
            $daGan[] = $soKim;
        }

        // Gop cac mau con lai theo ma + rgb (mau lap lai dung chung mot kim).
        $theoMa = [];
        foreach ($nhom['khac'] as $i) {
            $theoMa[$colors[$i]['code'] . '_' . $colors[$i]['rgb_hex']][] = $i;
        }

        $kimTrong = array_values(array_diff(range(1, 12), $daGan));
        $khoa = array_keys($theoMa);
        $sapXep = $khoa;
        sort($sapXep);
        $tron = new \Random\Randomizer(new \Random\Engine\Mt19937(crc32(implode('', $sapXep))));
        $kimTrong = $tron->shuffleArray($kimTrong);

        foreach ($khoa as $n => $k) {
            $soKim = $kimTrong[$n] ?? null; // het kim -> null nhu pes-api
            if ($soKim !== null) {
                $dau = $colors[$theoMa[$k][0]];
                $kim[(string) $soKim] = ['code' => $dau['code'], 'name' => $dau['name'], 'rgb_hex' => $dau['rgb_hex']];
            }
            foreach ($theoMa[$k] as $i) {
                $colors[$i]['needle_number'] = $soKim;
            }
        }

        return $kim;
    }

    /**
     * Dua file sinh tu EMB len B2, dat ten theo mau cua luong PES (pes-api):
     *   converted_json/{don}_{item}_{mat}_{style}_{size}_{mau}_emb.json   (JSON)
     *   info_images/{don}_{item}_{mat}_{style}_{size}_{mau}_emb.png       (anh xem truoc)
     * Them `_emb` de khong de len file cua pes-api neu sau nay mat do co PES.
     */
    private function luuFileEmbLenB2(string $thuMuc, Order $order, OrderItem $item, string $mat, string $duoi, string $noiDung): string
    {
        $variant = ProductVariant::where('variant_id', $item->variant_id)->first();
        $sach = fn ($v) => preg_replace('/[^a-zA-Z0-9]/', '', (string) ($v ?? 'Unknown'));
        $path = "{$thuMuc}/{$order->id}_{$item->id}_{$mat}_{$sach($variant->style ?? null)}_"
            . "{$sach($variant->size ?? null)}_{$sach($variant->color ?? null)}_emb.{$duoi}";

        $ok = Storage::disk('b2')->put($path, $noiDung, 'public');
        if (!$ok) {
            throw new \RuntimeException('B2 put tra ve false');
        }

        return rtrim(env('B2_URL', 'https://s3.us-east-005.backblazeb2.com'), '/')
            . '/' . env('B2_BUCKET', 'Lemiex-Fulfillment') . '/' . $path;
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
        $items = OrderItem::with('metas')->where('order_id', $order->id)->get();
        $productTheoItem = $feeService->productIdTheoItem($items);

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
        $hasStitchPricing = false;

        foreach ($items as $item) {
            if ($item->method === ProductCategoryType::PRINT) {
                continue;
            }

            $stitchesBySide = $this->effectiveStitchesBySide($item);
            $colorsBySide = $this->effectiveColorsBySide($item);
            $productId = $productTheoItem[$item->id] ?? null;
            if (!empty($stitchesBySide)) {
                $hasStitchPricing = true;
            }

            foreach ($stitchesBySide as $side => $stitchCount) {
                $stitchFee = $feeService->calExtraFee($tier, $stitchCount, $side, $productId);
                $colorFee = array_key_exists($side, $colorsBySide)
                    ? $feeService->calColorFee($tier, $colorsBySide[$side], $side, $productId)
                    : 0.00;
                $sideExtraFee = $stitchFee + $colorFee;
                $extraFee += $sideExtraFee;
                $this->luuPhiMat($item->id, $side, $sideExtraFee);
                $embType = $embroideryTypes[$item->id][$side] ?? 'standard';
                $embroideryFee += $feeService->calEmbroideryFee($tier, $embType, $stitchCount, $productId);
            }

            // Refund fee for single-side items (mirror processConvert's $itemOnePrice).
            if (count($stitchesBySide) === 1) {
                $stitchCount = reset($stitchesBySide);
                $refundFee += $feeService->calRefundFee($tier, $stitchCount, $productId);
            }
        }

        // Mirror base processConvert's gating: it only rewrites total_cost when a PES
        // conversion actually happened. With no converted sides it early-returns and the
        // order keeps its stage-1 total (which INCLUDES priority). So only switch to the
        // post-PES formula (which drops priority) when a conversion occurred.
        // no_design_fee (panel tier) was computed at stage-1 by buildOrderPanel and is kept in the total.
        $noDesignFee = (float) $orderPanel->no_design_fee;

        if ($hasStitchPricing) {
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

    private function effectiveStitchesBySide(OrderItem $item): array
    {
        $bySide = [];

        foreach ($item->metas as $meta) {
            $side = $this->metaSide($meta->meta_key);
            if ($side === null) {
                continue;
            }

            if (!isset($bySide[$side])) {
                $bySide[$side] = [
                    'dst' => null,
                    'emb' => null,
                    'manual' => null,
                ];
            }

            $dstCount = (int) ($meta->switch ?? 0);
            if (str_ends_with($meta->meta_key, '_dst') && $dstCount > 0) {
                $bySide[$side]['dst'] = $dstCount;
            }
            // Luong EMB: so mui embconv doc tu file EMB, ghi o dong `{mat}_emb`.
            if (str_ends_with($meta->meta_key, '_emb') && $dstCount > 0) {
                $bySide[$side]['emb'] = $dstCount;
            }

            if ($meta->manual_stitch_count !== null && $meta->manual_stitch_count !== '') {
                $bySide[$side]['manual'] = (int) $meta->manual_stitch_count;
            }
        }

        $effective = [];
        foreach ($bySide as $side => $counts) {
            if ($counts['dst'] !== null) {
                $effective[$side] = $counts['dst'];
            } elseif ($counts['emb'] !== null) {
                $effective[$side] = $counts['emb'];
            } elseif ($counts['manual'] !== null) {
                $effective[$side] = $counts['manual'];
            }
        }

        return $effective;
    }

    /** Return the converted PES color count for each embroidery side. */
    private function effectiveColorsBySide(OrderItem $item): array
    {
        $colors = [];
        $tuEmb = [];

        foreach ($item->metas as $meta) {
            if ($meta->color_count === null) {
                continue;
            }
            $side = $this->metaSide($meta->meta_key);
            if ($side === null) {
                continue;
            }

            if (str_ends_with($meta->meta_key, '_dst')) {
                $colors[$side] = max(0, (int) $meta->color_count);
            } elseif (str_ends_with($meta->meta_key, '_emb')) {
                // Luong EMB: so mau embconv doc tu EMB — chi dung khi mat do chua co DST.
                $tuEmb[$side] = max(0, (int) $meta->color_count);
            }
        }

        return $colors + $tuEmb;
    }

    private function metaSide(string $metaKey): ?string
    {
        foreach (self::EMBROIDERY_SIDE_KEYS as $side) {
            if ($metaKey === $side || str_starts_with($metaKey, $side . '_')) {
                return $side;
            }
        }

        return null;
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

                    $threadColors = $this->extractThreadColorsFromJson($jsonUrl);
                    if (!empty($threadColors['all'])) {
                        OrderItemMeta::where('order_item_id', $orderItemId)
                            ->where('meta_key', $side . '_dst')
                            ->update([
                                'color_codes' => mb_substr(implode(' ', $threadColors['change']), 0, 500),
                                'all_color_codes' => mb_substr(implode(' ', $threadColors['all']), 0, 500),
                                'color_count' => count($threadColors['change']),
                            ]);
                    }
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
     * Ma chi tu danh sach `colors` (JSON cua pes-api hoac cua embconv — cung dang
     * {code, name, ...}). Dung chung cho luong PES va luong EMB de so mau giong het:
     *   all    = moi ma chi khac nhau
     *   change = bo White/Black (chi luon co san tren may) — color_count = count(change)
     *
     * @return array{change: string[], all: string[]}
     */
    public static function mauChiTuDanhSach(array $danhSach): array
    {
        $colors = [];
        $allColors = [];
        foreach ($danhSach as $color) {
            $name = strtolower(trim((string) ($color['name'] ?? '')));
            $code = trim((string) ($color['code'] ?? ''));
            if ($code === '') {
                continue;
            }
            if (!in_array($code, $allColors, true)) {
                $allColors[] = $code;
            }
            if (!in_array($name, ['white', 'black'], true) && !in_array($code, $colors, true)) {
                $colors[] = $code;
            }
        }

        $sx = fn ($a, $b) => (is_numeric($a) && is_numeric($b)) ? ((int) $a <=> (int) $b) : strcmp($a, $b);
        usort($colors, $sx);
        usort($allColors, $sx);

        return ['change' => $colors, 'all' => $allColors];
    }

    private function extractThreadColorsFromJson(string $jsonUrl): array
    {
        try {
            $response = Http::timeout(10)->get($jsonUrl);
            if (!$response->successful()) {
                return ['change' => [], 'all' => []];
            }

            return self::mauChiTuDanhSach($response->json('colors') ?? []);
        } catch (\Throwable $e) {
            Log::warning('Khong doc duoc mau chi tu JSON sau khi convert PES', [
                'json_url' => $jsonUrl,
                'error' => $e->getMessage(),
            ]);

            return ['change' => [], 'all' => []];
        }
    }

    /**
     * Thay file PES co duoc tinh lai phi mui (doi gia don) khong.
     * Don DA THANH TOAN: khong (giu nguyen gia da thu). Don chua thanh toan: co, nhu binh thuong.
     * Doc trang thai moi nhat tu DB vi job/convert co the chay sau khi don vua duoc pay.
     */
    public static function tinhLaiPhiKhiDoiPes(Order $order): bool
    {
        $status = Order::whereKey($order->getKey())->value('payment_status') ?? $order->payment_status;

        return $status !== \App\Constants\OrderStatus::PAYMENT_PAID;
    }

    /**
     * Process PES conversion for specific metas (used by remake feature)
     */
    public function processConvertForMetas(
        $metas,
        Order $order,
        FeeCalculationService $feeService,
        int $tier,
        bool $recalculateFees = true
    ): array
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

                    $fromDirectDst = OrderItemMeta::where('order_item_id', $meta->order_item_id)
                        ->where('meta_key', $meta->meta_key . '_dst_source')
                        ->exists();

                    // DST uploads deliberately preserve their source basename through PES/JSON/DST.
                    if (!$fromDirectDst && !str_contains($pesUrl, $expectedFileName)) {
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
                            throw $e;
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
                'include_dst' => true,
                'source_domain' => parse_url(config('app.url'), PHP_URL_HOST),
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
                    [
                        'meta_value' => $file->dst_url,
                        'switch' => $file->metadata->stitch_count ?? 0,
                        'color_count' => $file->metadata->color_count ?? null,
                    ]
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

            if ($recalculateFees) {
                $this->recalculateOrderFees($order, $feeService, $tier);
            }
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

        $items = OrderItem::with('metas')->where('order_id', $order->id)->get();
        $productTheoItem = $feeService->productIdTheoItem($items);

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

            $stitchesBySide = $this->effectiveStitchesBySide($item);
            $colorsBySide = $this->effectiveColorsBySide($item);
            $productId = $productTheoItem[$item->id] ?? null;
            $sideCount = count($stitchesBySide);

            foreach ($stitchesBySide as $side => $stitchCount) {
                $stitchFee = $feeService->calExtraFee($tier, $stitchCount, $side, $productId);
                $colorFee = array_key_exists($side, $colorsBySide)
                    ? $feeService->calColorFee($tier, $colorsBySide[$side], $side, $productId)
                    : 0.00;
                $sideExtraFee = $stitchFee + $colorFee;
                $extraFee += $sideExtraFee;
                $this->luuPhiMat($item->id, $side, $sideExtraFee);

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

    /**
     * Nhan ngay tren tem: `25/09_3` — ngay tao don kem SO THU TU cua don trong
     * ngay hom do.
     *
     * Tho xuong xep tem thanh chong theo ngay; hai don cung ngay truoc day nhin
     * y het nhau nen phai doi chieu ma don 11 chu so moi biet dang cam don nao.
     * So thu tu nho, doc luot la phan biet duoc.
     *
     * So duoc cap MOT LAN roi luu lai (order_metas.qr_so_thu_tu). Neu tinh lai
     * moi lan sinh tem thi in lai sau khi mot don trong ngay bi xoa se ra so
     * khac — hai mieng tem cua cung mot don mang hai so, dung dieu minh dang
     * muon tranh.
     */
    private function ngayVaSoThuTu(Order $order): string
    {
        $ngay = optional($order->created_at)->format('d/m');
        if (!$ngay) {
            return '';
        }

        return $ngay . '_' . $this->soThuTuTrongNgay($order);
    }

    /** Cap (hoac doc lai) so thu tu cua don trong ngay tao don. */
    private function soThuTuTrongNgay(Order $order): int
    {
        $daCo = OrderMeta::where('object_id', $order->id)
            ->where('meta_key', 'qr_so_thu_tu')
            ->value('meta_value');

        if ($daCo !== null && $daCo !== '') {
            return (int) $daCo;
        }

        $ngay = $order->created_at->toDateString();

        // So lon nhat da cap cho cac don CUNG NGAY, + 1. Dem theo so da cap chu
        // khong dem so don trong ngay: don chua tung sinh tem thi chua co so.
        $max = (int) OrderMeta::where('meta_key', 'qr_so_thu_tu')
            ->whereIn('object_id', Order::withTrashed()
                ->whereDate('created_at', $ngay)
                ->select('id'))
            ->max(DB::raw('CAST(meta_value AS UNSIGNED)'));

        $so = $max + 1;

        OrderMeta::updateOrCreate(
            ['object_id' => $order->id, 'meta_key' => 'qr_so_thu_tu'],
            ['meta_value' => (string) $so]
        );

        return $so;
    }

    /**
     * Ghi phi mui may cua RIENG mat nay vao dong meta `{mat}_dst`.
     *
     * Truoc day phi chi cong don vao orders.extra_fee nen khong lan ra duoc mat
     * nao gop bao nhieu — seller hoi la chiu. Ghi hong thi bo qua: doi soat
     * quan trong nhung khong duoc phep lam hong viec convert.
     */
    private function luuPhiMat(?int $itemId, string $viTri, float $phi): void
    {
        if (!$itemId) {
            return;
        }

        try {
            $soDong = OrderItemMeta::where('order_item_id', $itemId)
                ->where('meta_key', $viTri . '_dst')
                ->update(['extra_fee' => $phi]);

            // Luong EMB: mat chua co DST thi ghi phi vao dong `{mat}_emb`.
            if ($soDong === 0) {
                OrderItemMeta::where('order_item_id', $itemId)
                    ->where('meta_key', $viTri . '_emb')
                    ->update(['extra_fee' => $phi]);
            }
        } catch (\Throwable $e) {
            Log::warning('Khong luu duoc phi mui may theo mat', [
                'item_id' => $itemId, 'vi_tri' => $viTri, 'error' => $e->getMessage(),
            ]);
        }
    }
}
