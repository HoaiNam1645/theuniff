<?php

namespace App\Http\Controllers;

use App\Constants\HttpCode;
use App\Constants\MsgCode;
use App\Constants\OrderConstants;
use App\Constants\OrderStatus;
use App\Constants\ResponseMessage;
use App\Enums\OrderFulfillStatus;
use App\Enums\OrderPaymentStatus;
use App\Enums\OrderType;
use App\Enums\ProductCategoryType;
use App\Enums\ProductionStatus;
use App\Enums\ShippingService;
use App\Enums\UserRole;
use App\Http\Requests\CreateOrderLabelShipRequest;
use App\Http\Requests\UpdateOrderLabelShipRequest;
use App\Jobs\NotifyNewOrderTelegram;
use App\Jobs\ProcessOrderLabelShip;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\OrderItemRemake;
use App\Models\OrderItemMeta;
use App\Models\ProductDecorationMethod;
use App\Models\ProductSellerAccess;
use App\Models\Store;
use App\Models\Support;
use App\Models\Timeline;
use App\Models\User;
use App\Services\OrderService;
use App\Services\EmbroideryTimeEstimator;
use App\Services\SupportService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Http;

class OrderController extends Controller
{
    protected $orderService;

    public function __construct(OrderService $orderService)
    {
        $this->orderService = $orderService;
    }

    /**
     * Duplicate an order: create a brand-new order from an existing one's data,
     * reset to new_order / pending payment. Source order id comes from the route.
     */
    /**
     * Xem truoc khi Duplicate. Don Label Ship khong co dia chi: OCR label cu de lay
     * dia chi nguoi nhan + anh label, cho nguoi dung so sanh/sua roi xac nhan.
     */
    public function duplicatePreview($id): JsonResponse
    {
        $user = Auth::user();
        if (!$user || !$this->canDuplicateOrder($user)) {
            return response()->json([
                'code' => HttpCode::FORBIDDEN,
                'status' => false,
                'message' => ResponseMessage::ORDER_PERMISSION_DENIED,
            ], HttpCode::FORBIDDEN);
        }

        $source = Order::find($id);
        if (!$source) {
            return response()->json([
                'code' => HttpCode::NOT_FOUND,
                'status' => false,
                'message' => ResponseMessage::ORDER_NOT_FOUND,
            ], HttpCode::NOT_FOUND);
        }

        $base = [
            'order_id' => $source->id,
            'ref_id' => $source->ref_id,
            'label_url' => $source->shipping_label,
        ];

        // Don da co dia chi (system ship): nhan ban nhu cu, khong can so sanh.
        if (!empty($source->address_1)) {
            return response()->json(['code' => HttpCode::SUCCESS, 'status' => true, 'data' => $base + ['needs_address' => false]]);
        }

        $boc = empty($source->shipping_label)
            ? ['ok' => false, 'address' => null, 'raw_text' => '', 'image' => null, 'error' => 'Đơn không có label để đọc địa chỉ']
            : app(\App\Services\LabelAddressService::class)->boc((string) $source->shipping_label);

        return response()->json([
            'code' => HttpCode::SUCCESS,
            'status' => true,
            'data' => $base + [
                'needs_address' => true,
                'ocr_ok' => $boc['ok'],
                'ocr_error' => $boc['error'],
                'address' => $boc['address'] ?? ['name' => '', 'street1' => '', 'street2' => '', 'city' => '', 'state' => '', 'zip' => '', 'country' => 'US', 'found' => false],
                'raw_text' => $boc['raw_text'],
                'image' => $boc['image'],
            ],
        ]);
    }

    public function duplicateOrder(Request $request, $id): JsonResponse
    {
        try {
            $user = Auth::user();

            $source = Order::find($id);
            if (!$source) {
                return response()->json([
                    'code' => HttpCode::NOT_FOUND,
                    'status' => false,
                    'message' => ResponseMessage::ORDER_NOT_FOUND,
                ], HttpCode::NOT_FOUND);
            }

            if (!$this->canDuplicateOrder($user)) {
                return response()->json([
                    'code' => HttpCode::FORBIDDEN,
                    'status' => false,
                    'message' => ResponseMessage::ORDER_PERMISSION_DENIED,
                ], HttpCode::FORBIDDEN);
            }

            // Dia chi da xac nhan tu man so sanh (don Label Ship). Khong gui = nhan ban nhu cu.
            $address = null;
            if ($request->filled('address')) {
                $v = \Illuminate\Support\Facades\Validator::make($request->all(), [
                    'address' => 'array',
                    'address.name' => 'required|string|max:255',
                    'address.street1' => 'required|string|max:255',
                    'address.street2' => 'nullable|string|max:255',
                    'address.city' => 'required|string|max:100',
                    'address.state' => ['required', 'string', 'regex:/^[A-Za-z]{2}$/'],
                    'address.zip' => ['required', 'string', 'regex:/^\d{5}(-\d{4})?$/'],
                    'address.phone' => 'nullable|string|max:50',
                ], [
                    'address.name.required' => 'Thiếu tên người nhận',
                    'address.street1.required' => 'Thiếu địa chỉ 1',
                    'address.city.required' => 'Thiếu thành phố',
                    'address.state.required' => 'Thiếu bang',
                    'address.zip.required' => 'Thiếu ZIP',
                    'address.state.regex' => 'Bang phải là 2 chữ cái (vd NY)',
                    'address.zip.regex' => 'ZIP phải dạng 12345 hoặc 12345-6789',
                ]);
                if ($v->fails()) {
                    return response()->json([
                        'code' => HttpCode::VALIDATION_ERROR,
                        'status' => false,
                        'message' => $v->errors()->first(),
                        'errors' => $v->errors(),
                    ], HttpCode::VALIDATION_ERROR);
                }
                $address = $v->validated()['address'];
            }

            $result = $this->orderService->duplicateOrder((int) $id, $address);

            if (!($result['success'] ?? false)) {
                $code = $result['code'] ?? HttpCode::SERVER_ERROR;
                return response()->json([
                    'code' => $code,
                    'status' => false,
                    'message' => $result['message'] ?? ResponseMessage::ORDER_CREATION_FAILED,
                    'error' => $result['error'] ?? null,
                ], $code);
            }

            $order = $result['order'];

            return response()->json([
                'code' => HttpCode::CREATED,
                'status' => true,
                'message' => ResponseMessage::ORDER_CREATED,
                'data' => [
                    'id' => $order->id,
                    'order_stt' => $order->order_stt,
                    'ref_id' => $order->ref_id,
                    'fulfill_status' => $order->fulfill_status,
                    'payment_status' => $order->payment_status,
                    'source_id' => $result['source_id'] ?? (int) $id,
                ],
            ], HttpCode::CREATED);
        } catch (\Exception $e) {
            return response()->json([
                'code' => HttpCode::SERVER_ERROR,
                'status' => false,
                'message' => ResponseMessage::ORDER_CREATION_FAILED,
                'error' => config('app.debug') ? $e->getMessage() : null,
            ], HttpCode::SERVER_ERROR);
        }
    }

    /** Admin and HR managers may clone an order into a new unpaid order. */
    protected function canDuplicateOrder(object $user): bool
    {
        $roleId = (int) ($user->role_id ?? 0);
        $roleName = $user->role->name ?? null;

        return in_array($roleId, [UserRole::ADMIN, UserRole::HR], true)
            || in_array($roleName, ['Admin', 'HR', 'HR Manager'], true);
    }

    /**
     * Create order - route to specific type handler
     */
    public function createOrder(Request $request): JsonResponse
    {
        $orderType = $request->input('order_type');

        // Chi con HAI luong, va ca hai deu phan biet o dung mot diem: AI LO
        // VAN CHUYEN. Hinh thuc trang tri (in / theu) khong con o day nua —
        // no thuoc ve TUNG ITEM qua `line_items[].method`.
        //
        // Da bo:
        //   no_design  — dat hang khong kem thiet ke. Viec do nay dien bang co
        //                `print_files[].is_no_design` tren tung MAT, linh hoat
        //                hon vi mot don co the vua co mat co file vua co mat nho
        //                team dung.
        //   tumbler_*  — von chi la cach cu de noi "don nay la in".
        $response = match ($orderType) {
            OrderConstants::ORDER_TYPE_SELLER_SHIP => $this->createOrderSellerShop($request),
            OrderConstants::ORDER_TYPE_LABEL_SHIP => $this->createOrderLabelShip($request),
            default => response()->json([
                'code' => HttpCode::BAD_REQUEST,
                'status' => false,
                'message' => ResponseMessage::INVALID_ORDER_TYPE,
                'errors' => [
                    'order_type' => [
                        'Chỉ nhận: '
                        . OrderConstants::ORDER_TYPE_SELLER_SHIP . ', '
                        . OrderConstants::ORDER_TYPE_LABEL_SHIP,
                    ],
                ],
            ], HttpCode::BAD_REQUEST)
        };

        // Notify watched sellers' new orders to Telegram (async, non-blocking).
        $this->notifyNewOrderToTelegram($response);

        return $response;
    }

    /** Create an order from the admin UI and bind it to the selected seller's store. */
    public function createAdminOrder(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'seller_id' => 'required|integer|exists:users,id',
            'api_key' => 'required|string|max:255',
        ]);

        $seller = User::with('role')->find($validated['seller_id']);
        if (!$seller || !in_array($seller->role?->name, UserRole::sellerRoleNames(), true)) {
            return response()->json([
                'code' => HttpCode::VALIDATION_ERROR,
                'status' => false,
                'message' => 'Người dùng được chọn không phải Seller.',
                'errors' => ['seller_id' => ['Người dùng được chọn không phải Seller.']],
            ], HttpCode::VALIDATION_ERROR);
        }

        $storeBelongsToSeller = Store::query()
            ->where('api_key', $validated['api_key'])
            ->where('user_id', $seller->id)
            ->exists();

        if (!$storeBelongsToSeller) {
            return response()->json([
                'code' => HttpCode::VALIDATION_ERROR,
                'status' => false,
                'message' => 'Cửa hàng không thuộc Seller đã chọn.',
                'errors' => ['api_key' => ['Cửa hàng không thuộc Seller đã chọn.']],
            ], HttpCode::VALIDATION_ERROR);
        }

        return $this->createOrder($request);
    }

    /**
     * Log the full design info of a freshly created order: per line item, every
     * mockup (front/back/sleeve_left/sleeve_right) and every print file mapped by
     * side, so we know which link belongs to which side WITHOUT re-running the job.
     *
     * @param array $lineItems The validated line_items payload.
     */
    private function logOrderDesignFiles(int $orderId, ?string $refId, array $lineItems): void
    {
        try {
            $items = [];

            foreach ($lineItems as $index => $item) {
                // Mockups keyed by side (null when not provided).
                $mockups = [
                    'front'        => $item['mockup'] ?? null,
                    'back'         => $item['mockup_back'] ?? null,
                    'sleeve_left'  => $item['mockup_sleeve_left'] ?? null,
                    'sleeve_right' => $item['mockup_sleeve_right'] ?? null,
                ];

                // Print files keyed by side (front/back/sleeve_left/sleeve_right/special_design).
                $printFiles = [];
                foreach (($item['print_files'] ?? []) as $pf) {
                    $key = $pf['key'] ?? 'unknown';
                    $printFiles[$key] = [
                        'url'             => $pf['url'] ?? null,
                        'url_emb'         => $pf['url_emb'] ?? null,
                        'url_pes'         => $pf['url_pes'] ?? null,
                        'embroidery_type' => $pf['embroidery_type'] ?? null,
                        'embroidery_color' => $pf['embroidery_color'] ?? null,
                    ];
                }

                $items[] = [
                    'index'             => $index,
                    'variant_id'        => $item['variant_id'] ?? null,
                    'external_item_id'  => $item['external_item_id'] ?? null,
                    'product_name'      => $item['product_name'] ?? null,
                    'quantity'          => $item['quantity'] ?? null,
                    'mockups'           => $mockups,
                    'print_files'       => $printFiles,
                ];
            }

            Log::info('Order design files', [
                'order_id'   => $orderId,
                'ref_id'     => $refId,
                'item_count' => count($items),
                'items'      => $items,
            ]);
        } catch (\Throwable $e) {
            Log::warning('Failed to log order design files', [
                'order_id' => $orderId,
                'error'    => $e->getMessage(),
            ]);
        }
    }

    /**
     * Dispatch a Telegram notification for a newly created order. The job
     * self-filters by seller (e.g. IDs 42, 43), so we only need to fire it
     * when an order was actually created (status = true with an order_id).
     */
    private function notifyNewOrderToTelegram(JsonResponse $response): void
    {
        try {
            $payload = $response->getData(true);

            if (($payload['status'] ?? false) !== true || empty($payload['data']['order_id'])) {
                return;
            }

            NotifyNewOrderTelegram::dispatch((int) $payload['data']['order_id']);
        } catch (\Throwable $e) {
            Log::warning('Failed to dispatch new-order Telegram notification', [
                'error' => $e->getMessage(),
            ]);
        }
    }


    /**
     * Guard: the product behind every line-item variant must carry the label for the
     * decoration channel being ordered — you cannot print on an embroidery-only garment.
     *
     * Rejects the WHOLE order rather than dropping the offending item: an order is one
     * shipment paid once, so accepting half of it would short the customer and mis-charge
     * the wallet. Runs before anything is written, so ref_id stays reusable.
     *
     * @throws \Illuminate\Http\Exceptions\HttpResponseException 422 when any product lacks the label
     */
    /**
     * Giai hinh thuc trang tri cho TUNG line item.
     *
     * Truoc day ca don dung MOT kenh suy tu order_type (Shirt => theu,
     * Tumbler => in). Nay method thuoc ve tung item:
     *
     *   1. Payload gui `method` cho item do  -> dung luon (nguoi dung tu chon)
     *   2. San pham chi mang MOT nhan        -> ep ve nhan do, du payload noi khac
     *   3. San pham mang HAI nhan            -> lui ve kenh mac dinh cua don
     *
     * Buoc 2 quan trong: no dam bao khong the dat in cho san pham chi theu duoc,
     * ke ca khi payload co ghi sai.
     *
     * @return array<int,string> method theo dung thu tu cua $lineItems
     */
    private function resolveItemMethods(array $lineItems, string $defaultMethod): array
    {
        $variantIds = collect($lineItems)
            ->pluck('variant_id')
            ->filter(fn($v) => $v !== null && $v !== '')
            ->map(fn($v) => (string) $v)
            ->unique()
            ->values();

        $labels = $variantIds->isEmpty()
            ? []
            : ProductDecorationMethod::labelsByVariant($variantIds->all());

        $out = [];
        foreach ($lineItems as $i => $item) {
            $vid = (string) ($item['variant_id'] ?? '');
            $ofItem = $labels[$vid] ?? [];

            // San pham mot nhan: nhan do la su that, bo qua payload.
            if (count($ofItem) === 1) {
                $out[$i] = $ofItem[0];
                continue;
            }

            $asked = $item['method'] ?? null;
            $out[$i] = in_array($asked, ProductCategoryType::all(), true)
                ? $asked
                : $defaultMethod;
        }

        return $out;
    }

    private function assertSellerCanAccessVariants(array $lineItems, int $sellerId): void
    {
        $variantIds = collect($lineItems)
            ->pluck('variant_id')
            ->filter(fn($v) => $v !== null && $v !== '')
            ->map(fn($v) => (string) $v)
            ->unique()
            ->values();

        if ($variantIds->isEmpty()) {
            return;
        }

        $allowedVariantIds = ProductSellerAccess::query()
            ->join('product_variants as pv', 'pv.product_id', '=', 'product_seller_access.product_id')
            ->where('product_seller_access.seller_id', $sellerId)
            ->whereIn('pv.variant_id', $variantIds->all())
            ->pluck('pv.variant_id')
            ->map(fn($v) => (string) $v)
            ->all();

        $blockedIds = $variantIds->reject(fn($id) => in_array($id, $allowedVariantIds, true))->values();

        if ($blockedIds->isEmpty()) {
            return;
        }

        Log::warning('Order rejected: seller cannot access product variants', [
            'seller_id' => $sellerId,
            'variant_ids' => $blockedIds->all(),
        ]);

        throw new \Illuminate\Http\Exceptions\HttpResponseException(
            response()->json([
                'code' => HttpCode::VALIDATION_ERROR,
                'status' => false,
                'message' => 'Seller chưa được gán quyền xem sản phẩm: ' . implode(', ', $blockedIds->all()),
                'errors' => $blockedIds->map(fn($id) => [
                    'variant_id' => $id,
                    'reason' => 'seller_product_access_denied',
                ])->all(),
            ], HttpCode::VALIDATION_ERROR)
        );
    }

    /**
     * Guard: moi item phai duoc dat dung hinh thuc ma san pham lam duoc.
     *
     * @param  array<int,string>|string  $method  method chung, hoac mang method theo item
     */
    private function assertVariantsSupportMethod(array $lineItems, $method): void
    {
        // Method theo tung item: kiem tra rieng tung dong roi gop loi lai.
        if (is_array($method)) {
            $loi = [];
            foreach ($lineItems as $i => $item) {
                $vid = (string) ($item['variant_id'] ?? '');
                if ($vid === '') {
                    continue;
                }
                $m = $method[$i] ?? ProductCategoryType::EMBROIDERY;
                $labels = ProductDecorationMethod::labelsByVariant([$vid])[$vid] ?? [];
                if (!in_array($m, $labels, true)) {
                    $loi[] = ['variant_id' => $vid, 'reason' => 'unsupported_method', 'method' => $m];
                }
            }

            if (empty($loi)) {
                return;
            }

            Log::warning('Order rejected: product does not support the ordered decoration method', [
                'unsupported' => $loi,
            ]);

            throw new \Illuminate\Http\Exceptions\HttpResponseException(
                response()->json([
                    'code' => HttpCode::VALIDATION_ERROR,
                    'status' => false,
                    'message' => 'Sản phẩm không hỗ trợ hình thức đã chọn: '
                        . implode(', ', array_column($loi, 'variant_id')),
                    'errors' => $loi,
                ], HttpCode::VALIDATION_ERROR)
            );
        }

        $variantIds = collect($lineItems)
            ->pluck('variant_id')
            ->filter(fn($v) => $v !== null && $v !== '')
            ->map(fn($v) => (string) $v)
            ->unique()
            ->values();

        if ($variantIds->isEmpty()) {
            return;
        }

        $labels = ProductDecorationMethod::labelsByVariant($variantIds->all());

        $unsupported = $variantIds
            ->reject(fn($id) => in_array($method, $labels[$id] ?? [], true))
            ->values();

        if ($unsupported->isEmpty()) {
            return;
        }

        Log::warning('Order rejected: product does not support the ordered decoration method', [
            'method' => $method,
            'unsupported_variant_ids' => $unsupported->all(),
        ]);

        throw new \Illuminate\Http\Exceptions\HttpResponseException(
            response()->json([
                'code' => HttpCode::VALIDATION_ERROR,
                'status' => false,
                'message' => "Sản phẩm không hỗ trợ hình thức '{$method}': " . implode(', ', $unsupported->all()),
                'errors' => $unsupported->map(fn($id) => [
                    'variant_id' => $id,
                    'reason' => 'unsupported_method',
                    'method' => $method,
                ])->all(),
            ], HttpCode::VALIDATION_ERROR)
        );
    }

    /**
     * Guard: every line-item variant must have a base_cost price for the seller's tier
     * IN THE DECORATION CHANNEL being ordered.
     *
     * A variant with no base_cost row at this tier+channel would otherwise be priced at 0 by
     * OrderPricingService::getBaseCostByTier() (silent free order). Instead we reject the
     * WHOLE order up-front and report the offending sizes as "stopped production".
     * Applies to embroidery SELLER SHIP / LABEL SHIP creates only.
     *
     * @param  string  $method  Decoration channel the order is placed in.
     * @throws \Illuminate\Http\Exceptions\HttpResponseException 422 when any variant is unpriced
     */
    private function assertVariantsPricedForTier(
        array $lineItems,
        int $tier,
        $method = ProductCategoryType::EMBROIDERY
    ): void {
        // Method theo tung item: gom item theo kenh roi kiem tra tung nhom,
        // vi bang gia khoa theo (variant, tier, type, method).
        if (is_array($method)) {
            $theoKenh = [];
            foreach ($lineItems as $i => $item) {
                $theoKenh[$method[$i] ?? ProductCategoryType::EMBROIDERY][] = $item;
            }
            foreach ($theoKenh as $kenh => $nhom) {
                $this->assertVariantsPricedForTier($nhom, $tier, $kenh);
            }
            return;
        }

        $variantIds = collect($lineItems)
            ->pluck('variant_id')
            ->filter(fn($v) => $v !== null && $v !== '')
            ->map(fn($v) => (string) $v)
            ->unique()
            ->values();

        if ($variantIds->isEmpty()) {
            return;
        }

        // San pham nam trong danh sach mien kiem (per-deployment, xem
        // config services.skip_price_guard_product_ids) thi bo qua guard —
        // theuniff ban ao theu ke thua he cu chua co bang gia base_cost.
        $mienKiem = array_values(array_filter(array_map(
            'intval',
            explode(',', (string) config('services.skip_price_guard_product_ids', ''))
        )));
        if (!empty($mienKiem)) {
            $boQua = DB::table('product_variants')
                ->whereIn('variant_id', $variantIds->all())
                ->whereIn('product_id', $mienKiem)
                ->pluck('variant_id')
                ->map(fn ($v) => (string) $v)
                ->all();
            $variantIds = $variantIds->reject(fn ($id) => in_array($id, $boQua, true))->values();
            if ($variantIds->isEmpty()) {
                return;
            }
        }

        // Variants that DO have a base_cost price for this tier + channel
        // (must mirror OrderPricingService::priceRow(), or the guard lets through
        // orders the pricing code then values at 0).
        $pricedIds = DB::table('product_price_variants')
            ->whereIn('product_variant_id', $variantIds->all())
            ->where('tier_id', $tier)
            ->where('type', 'base_cost')
            ->where('method', $method)
            ->distinct()
            ->pluck('product_variant_id')
            ->map(fn($v) => (string) $v)
            ->all();

        $missingIds = $variantIds->reject(fn($id) => in_array($id, $pricedIds, true))->values();

        if ($missingIds->isEmpty()) {
            return;
        }

        // Enrich with style/color/size so the message is readable in the import report.
        $rows = DB::table('product_variants')
            ->whereIn('variant_id', $missingIds->all())
            ->get(['variant_id', 'style', 'color', 'size'])
            ->keyBy('variant_id');

        $labels = $missingIds->map(function ($id) use ($rows) {
            $r = $rows->get($id);
            if (!$r) {
                return (string) $id;
            }
            $desc = trim(implode(' - ', array_filter([$r->style ?? null, $r->color ?? null, $r->size ?? null])));
            return $desc !== '' ? "{$desc} ({$id})" : (string) $id;
        })->all();

        Log::warning('Order rejected: variant(s) not priced for seller tier', [
            'tier' => $tier,
            'missing_variant_ids' => $missingIds->all(),
        ]);

        throw new \Illuminate\Http\Exceptions\HttpResponseException(
            response()->json([
                'code' => HttpCode::VALIDATION_ERROR,
                'status' => false,
                'message' => 'Size đã dừng sản xuất (chưa được set giá cho hạng của bạn): ' . implode(', ', $labels),
                'errors' => [
                    'stopped_variants' => $missingIds->all(),
                ],
            ], HttpCode::VALIDATION_ERROR)
        );
    }

    /**
     * Guard: sellers listed in SELLER_REQUIRE_PRINT_SIZE (e.g. 45 = seller_vananh) MUST pick a
     * print size (khổ) on every real design side. Rejects the whole order when any side is missing
     * its size. Applies to embroidery SELLER SHIP / LABEL SHIP creates.
     *
     * @throws \Illuminate\Http\Exceptions\HttpResponseException 422 when a design side has no size
     */
    private function assertPrintSizeSelectedForSeller(
        array $lineItems,
        int $sellerId,
        ?array $itemMethods = null
    ): void {
        if (!in_array($sellerId, \App\Constants\OrderConstants::SELLER_REQUIRE_PRINT_SIZE, true)) {
            return;
        }

        // Khổ is an embroidery concept, so printed items are never asked for one.
        $variantLabels = ProductDecorationMethod::labelsByVariant(array_column($lineItems, 'variant_id'));

        $missing = [];
        foreach ($lineItems as $idx => $li) {
            $variant = $li['variant_id'] ?? '?';

            // Uu tien method da giai san cho tung item; khong co thi lui ve
            // cach cu (suy tu nhan san pham, mac dinh theu).
            $itemMethod = $itemMethods[$idx]
                ?? ProductDecorationMethod::resolveForVariant(
                    $li['variant_id'] ?? null,
                    ProductCategoryType::EMBROIDERY,
                    $variantLabels[(string) ($li['variant_id'] ?? '')] ?? null
                );
            if ($itemMethod === ProductCategoryType::PRINT) {
                continue;
            }

            foreach (($li['print_files'] ?? []) as $pf) {
                // Only real design sides (carrying at least one file url) require a size.
                $hasUrl = !empty($pf['url']) || !empty($pf['url_emb']) || !empty($pf['url_pes']);
                if (!$hasUrl) {
                    continue;
                }
                if (empty($pf['size'])) {
                    $missing[] = $variant . ' · ' . ($pf['key'] ?? 'unknown');
                }
            }
        }

        if (empty($missing)) {
            return;
        }

        Log::warning('Order rejected: print size (khổ) not selected for required seller', [
            'seller_id' => $sellerId,
            'missing_sides' => $missing,
        ]);

        throw new \Illuminate\Http\Exceptions\HttpResponseException(
            response()->json([
                'code' => HttpCode::VALIDATION_ERROR,
                'status' => false,
                'message' => 'Bắt buộc chọn khổ (print size) cho mỗi mặt thiết kế. Thiếu: ' . implode(', ', $missing),
                'errors' => [
                    'missing_print_size' => $missing,
                ],
            ], HttpCode::VALIDATION_ERROR)
        );
    }

    /**
     * Create LABEL SHIP order
     */
    public function createOrderLabelShip(Request $request): JsonResponse
    {
        try {
            // Validate request
            $validated = app(CreateOrderLabelShipRequest::class)->validated();

            // Step 2: Authenticate store and check seller role
            $authResult = $this->orderService->authenticateStore($validated['api_key']);

            if (!$authResult['success']) {
                $this->trackFailedAuth($validated['api_key']);

                return response()->json([
                    'code' => $authResult['code'],
                    'status' => false,
                    'message' => $authResult['message']
                ], $authResult['code']);
            }

            $store = $authResult['store'];
            $user = $authResult['user'];
            $tier = $authResult['tier'];

            // These flows always create Shirt orders, i.e. the embroidery channel.
            // Kenh mac dinh cua don; tung item van co the mang kenh rieng.
            $orderMethod = OrderType::decorationMethod(OrderType::SHIRT);

            // Hinh thuc trang tri cho TUNG item: payload > nhan san pham > kenh don.
            $itemMethods = $this->resolveItemMethods($validated['line_items'], $orderMethod);

            // Seller can only order products explicitly assigned to them.
            $this->assertSellerCanAccessVariants($validated['line_items'], (int) $user->id);

            // Reject up-front if a product cannot be decorated the way it was ordered.
            $this->assertVariantsSupportMethod($validated['line_items'], $itemMethods);

            // Reject up-front if any variant has no price for this seller's tier (would price at 0).
            $this->assertVariantsPricedForTier($validated['line_items'], (int) $tier, $itemMethods);

            // Reject if this seller must pick a print size (khổ) on every design side.
            $this->assertPrintSizeSelectedForSeller($validated['line_items'], (int) $user->id, $itemMethods);

            // Calculate priority fee based on tier
            $fulfillmentPriority = $validated['fulfillment_priority'] ?? 'normal';
            $priorityFee = \App\Models\FulfillmentPriority::getPriceForTier($fulfillmentPriority, $tier);

            // Step 3: Prepare order data (NO address for LABEL SHIP)
            $orderData = [
                'ref_id' => $validated['ref_id'],
                'seller_id' => $user->id,
                'store_id' => $store->id,
                'fulfill_status' => $this->orderService->convertOrderStatus($validated['order_status']),
                'fulfillment_priority' => $fulfillmentPriority,
                'priority_fee' => $priorityFee,
                'shipping_method' => $validated['shipping_method'],
                'shipping_service' => ShippingService::USPS, // Luôn USPS — giá trị client/API gửi lên bị bỏ qua
                'shipping_label' => $validated['shipping_label'], // Required for LABEL SHIP
                'shipping_flow' => Order::FLOW_SELLER_PROVIDED,
                'note' => $validated['note'] ?? null,
                // Cot nay khong con y nghia phan loai: hinh thuc in/theu da chuyen
                // xuong tung item qua order_items.method. Giu gia tri co dinh de
                // du lieu cu doc duoc, KHONG nhan tu payload nua (truong
                // `product_type` da go khoi API vi no chua bao gio duoc doc).
                'order_type' => OrderType::SHIRT,
                'payment_status' => OrderPaymentStatus::PENDING,
                'extra_fee' => OrderConstants::DEFAULT_EXTRA_FEE,
                'refund_fee' => OrderConstants::DEFAULT_REFUND_FEE,
                // No address for LABEL SHIP
                'first_name' => null,
                'last_name' => null,
                'phone' => null,
                'address_1' => null,
                'address_2' => null,
                'city' => null,
                'state' => null,
                'postcode' => null,
                'country' => null,
            ];

            // Step 4: Create order with transaction
            $createResult = $this->orderService->createOrder($orderData, $request->all());

            if (!$createResult['success']) {
                return response()->json([
                    'code' => $createResult['code'] ?? HttpCode::SERVER_ERROR,
                    'status' => false,
                    'message' => $createResult['message'],
                    'error' => $createResult['error'] ?? null
                ], $createResult['code'] ?? 500);
            }

            // Check if idempotent response (order already exists)
            if (isset($createResult['idempotent'])) {
                // Get the existing order to check its status
                $existingOrder = Order::find($createResult['order_id']);

                // Always return 409 Conflict when order already exists
                return response()->json([
                    'code' => HttpCode::CONFLICT,
                    'status' => false,
                    'message' => ResponseMessage::ORDER_ALREADY_EXISTS,
                    'data' => [
                        'order_id' => $createResult['order_id'],
                        'ref_id' => $existingOrder->ref_id ?? null,
                        'fulfill_status' => $existingOrder->fulfill_status ?? 'unknown',
                        'created_at' => $existingOrder->created_at ?? null
                    ]
                ], HttpCode::CONFLICT);
            }

            $order = $createResult['order'];

            // Log full design info (mockups + print files per side) at creation time.
            $this->logOrderDesignFiles($order->id, $order->ref_id, $validated['line_items']);

            // Step 5: Dispatch background jobs
            \App\Jobs\ProcessOrderLabelShip::dispatch(
                $order->id,
                $validated['line_items'],
                $tier,
                $store
            );


            Log::info('LABEL SHIP order created successfully', [
                'order_id' => $order->id,
                'ref_id' => $order->ref_id,
                'seller_id' => $user->id
            ]);

            // Return response immediately
            return response()->json([
                'code' => HttpCode::SUCCESS,
                'status' => true,
                'message' => ResponseMessage::SUCCESS,
                'data' => [
                    'order_id' => $order->id
                ]
            ], HttpCode::SUCCESS);
        } catch (\Illuminate\Http\Exceptions\HttpResponseException $e) {
            // Re-throw validation response
            throw $e;
        } catch (\Exception $e) {
            Log::error('Failed to create LABEL SHIP order', [
                'error' => $e->getMessage(),
                'trace' => $e->getTraceAsString()
            ]);

            return response()->json([
                'code' => HttpCode::SERVER_ERROR,
                'status' => false,
                'message' => ResponseMessage::ORDER_CREATION_FAILED,
                'error' => config('app.debug') ? $e->getMessage() : null
            ], HttpCode::SERVER_ERROR);
        }
    }

    /**
     * Create SELLER SHOP order
     */
    public function createOrderSellerShop(Request $request): JsonResponse
    {
        try {
            // Validate request
            $validated = app(\App\Http\Requests\CreateOrderSellerShopRequest::class)->validated();

            // Step 2: Authenticate store and check seller role
            $authResult = $this->orderService->authenticateStore($validated['api_key']);

            if (!$authResult['success']) {
                $this->trackFailedAuth($validated['api_key']);

                return response()->json([
                    'code' => $authResult['code'],
                    'status' => false,
                    'message' => $authResult['message']
                ], $authResult['code']);
            }

            $store = $authResult['store'];
            $user = $authResult['user'];
            $tier = $authResult['tier'];

            // These flows always create Shirt orders, i.e. the embroidery channel.
            // Kenh mac dinh cua don; tung item van co the mang kenh rieng.
            $orderMethod = OrderType::decorationMethod(OrderType::SHIRT);

            // Hinh thuc trang tri cho TUNG item: payload > nhan san pham > kenh don.
            $itemMethods = $this->resolveItemMethods($validated['line_items'], $orderMethod);

            // Seller can only order products explicitly assigned to them.
            $this->assertSellerCanAccessVariants($validated['line_items'], (int) $user->id);

            // Reject up-front if a product cannot be decorated the way it was ordered.
            $this->assertVariantsSupportMethod($validated['line_items'], $itemMethods);

            // Reject up-front if any variant has no price for this seller's tier (would price at 0).
            $this->assertVariantsPricedForTier($validated['line_items'], (int) $tier, $itemMethods);

            // Reject if this seller must pick a print size (khổ) on every design side.
            $this->assertPrintSizeSelectedForSeller($validated['line_items'], (int) $user->id, $itemMethods);

            // Step 3: Prepare order data with address
            $address = $validated['address'];

            // Parse name into first_name and last_name
            $nameParts = explode(' ', $address['name'], 2);
            $firstName = $nameParts[0] ?? null;
            $lastName = $nameParts[1] ?? null;

            // Check for placeholder character
            $hasPlaceholder = false;
            $addressFields = ['name', 'street1', 'street2', 'city', 'state', 'zip', 'country'];

            foreach ($addressFields as $field) {
                $value = $address[$field] ?? '';
                if (str_contains($value, OrderConstants::ADDRESS_PLACEHOLDER)) {
                    $hasPlaceholder = true;
                    break;
                }
            }

            // If has placeholder, set all address fields to null
            if ($hasPlaceholder) {
                Log::warning('Address contains placeholder character', [
                    'ref_id' => $validated['ref_id'],
                    'address' => $address
                ]);

                $firstName = null;
                $lastName = null;
                $phone = null;
                $street1 = null;
                $street2 = null;
                $city = null;
                $state = null;
                $zip = null;
                $country = null;
            } else {
                $phone = $address['phone'] ?? null;
                $street1 = $address['street1'];
                $street2 = $address['street2'] ?? null;
                $city = $address['city'];
                $state = $address['state'];
                $zip = $address['zip'];
                $country = $address['country'];
            }

            // Calculate priority fee based on tier
            $fulfillmentPriority = $validated['fulfillment_priority'] ?? 'normal';
            $priorityFee = \App\Models\FulfillmentPriority::getPriceForTier($fulfillmentPriority, $tier);

            $orderData = [
                'ref_id' => $validated['ref_id'],
                'seller_id' => $user->id,
                'store_id' => $store->id,
                'fulfill_status' => $this->orderService->convertOrderStatus($validated['order_status']),
                'fulfillment_priority' => $fulfillmentPriority,
                'priority_fee' => $priorityFee,
                'shipping_method' => $validated['shipping_method'],
                'shipping_service' => ShippingService::USPS, // Luôn USPS — giá trị client/API gửi lên bị bỏ qua
                'shipping_label' => null, // No shipping label for SELLER SHOP
                'shipping_flow' => Order::FLOW_SYSTEM_SHIP,
                'note' => $validated['note'] ?? null,
                // Cot nay khong con y nghia phan loai: hinh thuc in/theu da chuyen
                // xuong tung item qua order_items.method. Giu gia tri co dinh de
                // du lieu cu doc duoc, KHONG nhan tu payload nua (truong
                // `product_type` da go khoi API vi no chua bao gio duoc doc).
                'order_type' => OrderType::SHIRT,
                'payment_status' => OrderPaymentStatus::PENDING,
                'extra_fee' => OrderConstants::DEFAULT_EXTRA_FEE,
                'refund_fee' => OrderConstants::DEFAULT_REFUND_FEE,
                // Address information
                'first_name' => $firstName,
                'last_name' => $lastName,
                'phone' => $phone,
                'address_1' => $street1,
                'address_2' => $street2,
                'city' => $city,
                'state' => $state,
                'postcode' => $zip,
                'country' => $country,
            ];

            // Step 4: Create order with transaction
            $createResult = $this->orderService->createOrder($orderData, $request->all());

            if (!$createResult['success']) {
                return response()->json([
                    'code' => $createResult['code'] ?? HttpCode::SERVER_ERROR,
                    'status' => false,
                    'message' => $createResult['message'],
                    'error' => $createResult['error'] ?? null
                ], $createResult['code'] ?? 500);
            }

            // Check if idempotent response (order already exists)
            if (isset($createResult['idempotent'])) {
                // Get the existing order to check its status
                $existingOrder = Order::find($createResult['order_id']);

                // Always return 409 Conflict when order already exists
                return response()->json([
                    'code' => HttpCode::CONFLICT,
                    'status' => false,
                    'message' => ResponseMessage::ORDER_ALREADY_EXISTS,
                    'data' => [
                        'order_id' => $createResult['order_id'],
                        'ref_id' => $existingOrder->ref_id ?? null,
                        'fulfill_status' => $existingOrder->fulfill_status ?? 'unknown',
                        'created_at' => $existingOrder->created_at ?? null
                    ]
                ], HttpCode::CONFLICT);
            }

            $order = $createResult['order'];

            // Log full design info (mockups + print files per side) at creation time.
            $this->logOrderDesignFiles($order->id, $order->ref_id, $validated['line_items']);

            // Step 5: Dispatch background jobs
            \App\Jobs\ProcessOrderSellerShip::dispatch(
                $order->id,
                $validated['line_items'],
                $tier,
                $store
            );


            Log::info('SELLER SHOP order created successfully', [
                'order_id' => $order->id,
                'ref_id' => $order->ref_id,
                'seller_id' => $user->id,
                'has_address' => !$hasPlaceholder
            ]);

            // Return response immediately
            return response()->json([
                'code' => HttpCode::SUCCESS,
                'status' => true,
                'message' => ResponseMessage::SUCCESS,
                'data' => [
                    'order_id' => $order->id
                ]
            ], HttpCode::SUCCESS);
        } catch (\Illuminate\Http\Exceptions\HttpResponseException $e) {
            // Re-throw validation response
            throw $e;
        } catch (\Exception $e) {
            Log::error('Failed to create SELLER SHOP order', [
                'error' => $e->getMessage(),
                'trace' => $e->getTraceAsString()
            ]);

            return response()->json([
                'code' => HttpCode::SERVER_ERROR,
                'status' => false,
                'message' => ResponseMessage::ORDER_CREATION_FAILED,
                'error' => config('app.debug') ? $e->getMessage() : null
            ], HttpCode::SERVER_ERROR);
        }
    }



    /**
     * Track failed authentication attempts
     */
    protected function trackFailedAuth(string $apiKey): void
    {
        $key = "api_key_failed_auth:{$apiKey}";
        $attempts = Cache::get($key, 0) + 1;

        Cache::put($key, $attempts, OrderConstants::FAILED_AUTH_CACHE_TTL);

        // Lock API key after max failed attempts
        if ($attempts >= OrderConstants::MAX_FAILED_AUTH_ATTEMPTS) {
            Cache::put("api_key_locked:{$apiKey}", OrderConstants::API_KEY_LOCK_TTL, OrderConstants::API_KEY_LOCK_TTL);

            Log::warning('API key locked due to failed authentication', [
                'api_key' => substr($apiKey, 0, 8) . '...',
                'attempts' => $attempts
            ]);
        }
    }

    /**
     * Get orders list with filters and pagination
     */
    public function getOrders(Request $request): JsonResponse
    {
        try {
            $perPage = $request->input('per_page', OrderConstants::DEFAULT_PER_PAGE);
            $page = $request->input('page', OrderConstants::DEFAULT_PAGE);

            // Get current user
            $user = Auth::user();
            // Check user role
            $userRole = $user->role->name ?? null;

            // Build optimized query with eager loading
            $query = Order::query()
                ->with([
                    'seller:id,username,email,role_id',
                    'seller.role:id,name',
                    'seller.profile:user_id,private_seller,first_name,last_name,wallet_balance',
                    'seller.profile.tier:id,tier_id,name',
                    'store:id,name,api_key',
                    'items:id,order_id,variant_id,method,external_item_id,product_name,quantity,price,mockup,mockup_back,note,status,sides',
                    // Nap san bien the: giao dien hien size/mau o moi dong item.
                    // Khong nap thi $item->productVariant tra tung item mot (N+1) —
                    // mot trang 50 don la hang tram truy van thua.
                    'items.productVariant:id,variant_id,style,color,size,sku',
                    'items.metas:id,order_item_id,meta_key,meta_value,switch,color_count,manual_stitch_count,embroidery_type,embroidery_color,print_size',
                    'items.workflows:id,order_item_id,position,stage,completed',
                    'items.productions:id,order_item_id,status,quantity',
                    'tracking:id,order_id,tracking_id,status,service,method,total_day,update_time',
                    'tickets:id,order_id',
                    'orderPanel:id,order_id,print_cost,shipping_cost,priority_fee,extra_fee,refund_fee,embroidery_fee,no_design_fee,total_cost',
                ])
                ->select([
                    'id',
                    'ref_id',
                    'seller_id',
                    'store_id',
                    'order_stt',
                    'fulfill_status',
                    'processing_status',
                    'payment_status',
                    'fulfillment_priority',
                    'shipping_method',
                    'shipping_service',
                    'shipping_label',
                    'convert_label',
                    'tracking_id',
                    'tracking_link',
                    'total_cost',
                    'paid_cost',
                    'print_cost',
                    'shipping_cost',
                    'priority_fee',
                    'extra_fee',
                    'no_design_fee',
                    'refund_fee',
                    'note',
                    'order_type',
                    'first_name',
                    'last_name',
                    'phone',
                    'address_1',
                    'city',
                    'state',
                    'postcode',
                    'country',
                    'created_at',
                    'updated_at',
                    'process_time',
                    'complete_time',
                ])
                ->withCount([
                    'items',
                    'items as total_quantity' => function ($query) {
                        $query->select(DB::raw('SUM(quantity)'));
                    },
                    'tickets'
                ]);

            // Apply role-based filtering.
            // Seller: only their own orders. SellerPartner (panel leader): all sellers in their
            // panel. Admin/Staff: everything (visibleSellerIds === null = no restriction).
            $visibleSellerIds = \App\Models\Panel::visibleSellerIdsFor($user);
            if ($visibleSellerIds !== null) {
                $query->whereIn('seller_id', $visibleSellerIds);
            }

            // Apply filters
            $this->applyOrderFilters($query, $request);

            // Apply sorting
            // Priority orders should appear first, then sort by user's criteria
            $sortBy = $request->input('sort_by', OrderConstants::DEFAULT_SORT_BY);
            $sortOrder = $request->input('sort_order', OrderConstants::DEFAULT_SORT_ORDER);

            // First, prioritize by fulfillment_priority (priority orders first)
            $query->orderByRaw("CASE WHEN fulfillment_priority = 'priority' THEN 0 ELSE 1 END ASC");
            // Then apply the user's sorting preference
            $query->orderBy($sortBy, $sortOrder);

            // Paginate
            $orders = $query->paginate($perPage, ['*'], 'page', $page);

            // Calculate summary - use total_cost from orders table (more accurate)
            // Build a fresh query for total calculation
            $summaryQuery = Order::query()
                ->whereNotIn('fulfill_status', ['new_order']);

            // Apply same filters as main query for consistency
            if ($visibleSellerIds !== null) {
                $summaryQuery->whereIn('seller_id', $visibleSellerIds);
            }
            if ($request->filled('fulfill_status')) {
                $statuses = is_array($request->input('fulfill_status'))
                    ? $request->input('fulfill_status')
                    : explode(',', $request->input('fulfill_status'));
                $summaryQuery->whereIn('fulfill_status', $statuses);
            }
            if ($request->filled('payment_status')) {
                $statuses = is_array($request->input('payment_status'))
                    ? $request->input('payment_status')
                    : explode(',', $request->input('payment_status'));
                $summaryQuery->whereIn('payment_status', $statuses);
            }
            if ($request->filled('fulfillment_priority')) {
                $priorities = is_array($request->input('fulfillment_priority'))
                    ? $request->input('fulfillment_priority')
                    : explode(',', $request->input('fulfillment_priority'));
                $summaryQuery->whereIn('fulfillment_priority', array_values(array_filter(array_map('trim', $priorities))));
            }
            $this->applyCreatedAtRange($summaryQuery, $request);

            // Only a panel leader (SellerPartner) sees the PANEL total per row, so only their
            // summary sums the panel total where a panel row exists (COALESCE), base otherwise.
            // Regular Sellers and Admin/Staff sum the base orders.total_cost.
            // A correlated subquery is used (instead of a join) to avoid ambiguous-column issues.
            $isPanelLeader = ($user->role->name ?? null) === \App\Models\Panel::partnerRoleName();
            $totalExpr = $isPanelLeader
                ? DB::raw('COALESCE((SELECT op.total_cost FROM order_panels op WHERE op.order_id = orders.id), orders.total_cost)')
                : DB::raw('orders.total_cost');

            // Sum total_cost across all filtered orders
            $totalAmountAll = $summaryQuery->sum($totalExpr);

            // Calculate current page total using the same per-row source
            $currentPageOrderIds = collect($orders->items())->pluck('id');
            $currentPageTotal = Order::whereIn('id', $currentPageOrderIds)->sum($totalExpr);

            // Transform data for frontend
            $orders->getCollection()->transform(function ($order) {
                return $this->transformOrderForList($order);
            });

            return response()->json([
                'code' => HttpCode::SUCCESS,
                'success' => true,
                'data' => [
                    'orders' => $orders->items(),
                    'pagination' => [
                        'current_page' => $orders->currentPage(),
                        'per_page' => $orders->perPage(),
                        'total' => $orders->total(),
                        'last_page' => $orders->lastPage(),
                        'from' => $orders->firstItem(),
                        'to' => $orders->lastItem(),
                    ],
                    'summary' => [
                        'total_amount_all' => round($totalAmountAll ?? 0, 2),
                        'total_amount_page' => round($currentPageTotal ?? 0, 2),
                        'orders_count' => $orders->total(),
                    ],
                    'filters' => [
                        'status' => $request->input('fulfill_status', 'all'),
                        'order_type' => $request->input('order_type', 'all'),
                        'date_range' => $this->getDateRangeLabel($request),
                    ],
                ],
                'message' => ResponseMessage::ORDERS_RETRIEVED
            ], HttpCode::SUCCESS);
        } catch (\Exception $e) {
            Log::error('Failed to get orders', [
                'error' => $e->getMessage(),
                'trace' => $e->getTraceAsString()
            ]);

            return response()->json([
                'code' => HttpCode::SERVER_ERROR,
                'status' => false,
                'message' => ResponseMessage::ORDERS_RETRIEVED_FAILED,
                'error' => config('app.debug') ? $e->getMessage() : null
            ], HttpCode::SERVER_ERROR);
        }
    }

    /**
     * Get distinct embroidery types from embroidery_fee (for filter dropdown)
     */
    public function getEmbroideryTypes(Request $request): JsonResponse
    {
        try {
            // Seller chi thay loai theu cua HANG minh — xem TierResolver.
            $hang = \App\Services\TierResolver::hangCuaNguoiGoi($request);

            $configuredTypes = DB::table('embroidery_fee')
                ->whereNotNull('embroidery_type')
                ->where('embroidery_type', '!=', '')
                ->when($hang !== null, fn ($q) => $q->where('tier_id', $hang))
                ->distinct()
                ->pluck('embroidery_type')
                ->toArray();

            // Always include 'standard' as it's the default and might not be in fees table
            $types = array_unique(array_merge(['standard'], $configuredTypes));
            sort($types); // Alphabetical sort

            return response()->json([
                'code'    => 200,
                'success' => true,
                'data'    => array_values($types),
            ]);
        } catch (\Exception $e) {
            return response()->json([
                'code'    => 500,
                'success' => false,
                'message' => 'Failed to fetch embroidery types: ' . $e->getMessage(),
            ], 500);
        }
    }

    /**
     * Get all order IDs matching the filters (for bulk actions or ID export)
     */
    public function getOrderIds(Request $request): JsonResponse
    {
        try {
            // Get current user
            $user = Auth::user();
            // Check user role
            $userRole = $user->role->name ?? null;

            $query = Order::query();

            // Seller: own only. SellerPartner: panel members. Admin/Staff: all.
            $visibleSellerIds = \App\Models\Panel::visibleSellerIdsFor($user);
            if ($visibleSellerIds !== null) {
                $query->whereIn('seller_id', $visibleSellerIds);
            }

            // Apply filters (reuses the same filter logic as getOrders)
            $this->applyOrderFilters($query, $request);

            // Get only IDs
            // Note: pluck returns a Collection, toArray converts it to array
            $ids = $query->pluck('id')->toArray();

            return response()->json([
                'code' => HttpCode::SUCCESS,
                'success' => true,
                'data' => $ids,
                'count' => count($ids),
                'message' => 'Order IDs retrieved successfully'
            ], HttpCode::SUCCESS);
        } catch (\Exception $e) {
            Log::error('Failed to get order IDs', [
                'error' => $e->getMessage(),
                'trace' => $e->getTraceAsString()
            ]);

            return response()->json([
                'code' => HttpCode::SERVER_ERROR,
                'status' => false,
                'message' => 'Failed to retrieve order IDs',
                'error' => config('app.debug') ? $e->getMessage() : null
            ], HttpCode::SERVER_ERROR);
        }
    }

    /**
     * Export all orders matching the current Orders-screen filters.
     * Visibility is applied before request filters so a seller cannot export
     * another seller's data by changing seller_id in the request.
     */
    public function exportOrdersCsv(Request $request)
    {
        $user = Auth::user();
        $query = Order::query()->with([
            'seller:id,username',
            'items:id,order_id,variant_id,product_name,quantity',
            'items.productVariant:id,variant_id,style,color,size,sku',
        ]);

        $visibleSellerIds = \App\Models\Panel::visibleSellerIdsFor($user);
        if ($visibleSellerIds !== null) {
            $query->whereIn('seller_id', $visibleSellerIds);
        }

        $this->applyOrderFilters($query, $request);

        $allowedSorts = ['id', 'created_at', 'updated_at', 'ref_id', 'fulfill_status', 'payment_status', 'total_cost'];
        $sortBy = in_array($request->input('sort_by'), $allowedSorts, true)
            ? $request->input('sort_by')
            : OrderConstants::DEFAULT_SORT_BY;
        $sortOrder = strtolower((string) $request->input('sort_order')) === 'desc' ? 'desc' : 'asc';

        $query->orderByRaw("CASE WHEN fulfillment_priority = 'priority' THEN 0 ELSE 1 END ASC")
            ->orderBy($sortBy, $sortOrder)
            ->orderBy('id', 'asc');

        $isSellerView = in_array(
            $user->role->name ?? null,
            [UserRole::all()[UserRole::SELLER], UserRole::all()[UserRole::SELLER_PARTNER]],
            true
        );
        $isPanelLeader = ($user->role->name ?? null) === \App\Models\Panel::partnerRoleName();
        if ($isPanelLeader) {
            $query->with('orderPanel:id,order_id,total_cost');
        }

        $filename = 'orders-export-' . now()->format('Y-m-d-His') . '.csv';

        return response()->streamDownload(function () use ($query, $isSellerView, $isPanelLeader) {
            $output = fopen('php://output', 'w');
            fwrite($output, "\xEF\xBB\xBF");
            fputcsv($output, [
                'Mã đơn',
                'Mã Ref',
                'Seller',
                'Ngày tạo',
                'Trạng thái',
                'Thanh toán',
                'Ưu tiên',
                'Vận chuyển',
                'Tracking',
                'Số item',
                'Tổng số lượng',
                'Sản phẩm',
                'SKU / Variant',
                'Style / Color / Size',
                'Tổng tiền',
            ]);

            $query->chunk(500, function ($orders) use ($output, $isSellerView, $isPanelLeader) {
                foreach ($orders as $order) {
                    $status = $order->fulfill_status;
                    if ($isSellerView) {
                        $status = match ($status) {
                            'pending_stock' => 'confirm',
                            'in_stock', 'qc_pass' => 'producing',
                            'packed' => 'shipped',
                            default => $status,
                        };
                    }

                    $items = $order->items;
                    $products = $items->pluck('product_name')->filter()->unique()->implode(' | ');
                    $variants = $items->map(function ($item) {
                        return $item->productVariant?->sku ?: $item->variant_id;
                    })->filter()->unique()->implode(' | ');
                    $attributes = $items->map(function ($item) {
                        $variant = $item->productVariant;
                        return $variant
                            ? implode(' / ', array_filter([$variant->style, $variant->color, $variant->size]))
                            : null;
                    })->filter()->unique()->implode(' | ');
                    $totalCost = $isPanelLeader && $order->orderPanel
                        ? $order->orderPanel->total_cost
                        : $order->total_cost;

                    fputcsv($output, [
                        $order->id,
                        $order->ref_id,
                        $order->seller?->username,
                        $order->created_at?->format('Y-m-d H:i:s'),
                        $status,
                        $order->payment_status,
                        $order->fulfillment_priority ?? 'normal',
                        $order->shipping_method,
                        $order->tracking_id,
                        $items->count(),
                        $items->sum(fn ($item) => (float) $item->quantity),
                        $products,
                        $variants,
                        $attributes,
                        number_format((float) ($totalCost ?? 0), 2, '.', ''),
                    ]);
                }
            });

            fclose($output);
        }, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Cache-Control' => 'no-store, no-cache',
        ]);
    }

    /**
     * Export URLs (PES, EMB, QR) for specific orders
     */
    public function exportOrderUrls(Request $request): JsonResponse
    {
        try {
            $ids = $request->input('ids');

            if (empty($ids) || !is_array($ids)) {
                return response()->json([
                    'code' => HttpCode::BAD_REQUEST,
                    'status' => false,
                    'message' => 'Invalid or missing ids'
                ], HttpCode::BAD_REQUEST);
            }

            $orders = Order::with(['items', 'items.metas' => function ($query) {
                $query->select('id', 'order_item_id', 'meta_key', 'meta_value');
            }])
                ->whereIn('id', $ids)
                ->select('id', 'ref_id', 'order_stt')
                ->get();

            $data = $orders->map(function ($order) {
                // Flatten items
                $itemsData = $order->items->map(function ($item) {
                    $metas = $item->metas;

                    // Group urls. PES chi con tra cho don cu co san PES (luong EMB khong tao PES).
                    $pesUrls = $metas->filter(function ($m) {
                        return !str_ends_with($m->meta_key, '_emb')
                            && $m->meta_key !== 'special_design_qr'
                            && str_ends_with(strtolower((string) $m->meta_value), '.pes');
                    })->pluck('meta_value')->values()->all();

                    $embUrls = $metas->filter(function ($m) {
                        return str_ends_with($m->meta_key, '_emb');
                    })->pluck('meta_value')->values()->all();

                    $qrUrls = $metas->where('meta_key', 'special_design_qr')
                        ->pluck('meta_value')->values()->all();

                    return $pesUrls
                        // has_pes_dst: AnFilePesDst giu nguyen pes_urls cua item nay
                        ? ['pes_urls' => $pesUrls, 'qr_urls' => $qrUrls, 'emb_urls' => $embUrls, 'has_pes_dst' => true]
                        : ['qr_urls' => $qrUrls, 'emb_urls' => $embUrls];
                });

                return [
                    'order_id' => $order->id,
                    'items' => $itemsData
                ];
            });

            return response()->json([
                'code' => HttpCode::SUCCESS,
                'status' => true,
                'data' => $data
            ], HttpCode::SUCCESS);
        } catch (\Exception $e) {
            Log::error('Failed to export order URLs', [
                'error' => $e->getMessage(),
                'trace' => $e->getTraceAsString()
            ]);

            return response()->json([
                'code' => HttpCode::SERVER_ERROR,
                'status' => false,
                'message' => 'Failed to export URLs',
                'error' => config('app.debug') ? $e->getMessage() : null
            ], HttpCode::SERVER_ERROR);
        }
    }

    /**
     * Apply filters to order query
     */
    /**
     * Loc created_at theo ngay + gio (time_from / time_to dang HH:MM) nhap theo
     * gio America/Chicago — cung mui gio man hinh hien thi (DISPLAY_TZ o frontend).
     * Khong nhap gio: time_from = 00:00, time_to = het ngay (23:59:59).
     * created_at luu UTC nen doi moc sang UTC truoc khi so sanh.
     */
    protected function applyCreatedAtRange($query, Request $request): void
    {
        $tz = 'America/Chicago';
        $gio = fn (string $key) => preg_match('/^([01]\\d|2[0-3]):[0-5]\\d$/', (string) $request->input($key))
            ? $request->input($key)
            : null;
        $moc = function (string $dateKey, ?string $time, string $macDinh) use ($request, $tz) {
            try {
                return \Carbon\Carbon::createFromFormat(
                    'Y-m-d H:i:s',
                    $request->input($dateKey) . ' ' . ($time ? "{$time}:" . ($macDinh === '23:59:59' ? '59' : '00') : $macDinh),
                    $tz
                )->utc()->format('Y-m-d H:i:s');
            } catch (\Throwable) {
                return null; // ngay sai dinh dang -> bo qua
            }
        };

        if ($request->filled('date_from') && ($tu = $moc('date_from', $gio('time_from'), '00:00:00'))) {
            $query->where('created_at', '>=', $tu);
        }

        if ($request->filled('date_to') && ($den = $moc('date_to', $gio('time_to'), '23:59:59'))) {
            $query->where('created_at', '<=', $den);
        }
    }

    protected function applyOrderFilters($query, Request $request): void
    {
        // Filter by ref_id (search)
        if ($request->filled('ref_id')) {
            // Nhan NHIEU ma ref, ngan bang dau phay hoac khoang trang — dan ca
            // danh sach tu file/chat vao la tim duoc mot luot. Mot ma thi van
            // tim gan dung nhu truoc (go mot doan cung ra).
            $dsRef = array_values(array_filter(array_map(
                'trim',
                preg_split('/[\s,]+/', (string) $request->input('ref_id'))
            ), fn ($v) => $v !== ''));

            if (count($dsRef) > 1) {
                $query->where(function ($q) use ($dsRef) {
                    foreach ($dsRef as $ref) {
                        $q->orWhere('ref_id', 'like', '%' . $ref . '%');
                    }
                });
            } elseif (count($dsRef) === 1) {
                $query->where('ref_id', 'like', '%' . $dsRef[0] . '%');
            }
        }

        // Filter by tracking_number
        if ($request->filled('tracking_number')) {
            $trackingNumber = $request->input('tracking_number');
            $query->where(function ($q) use ($trackingNumber) {
                $q->where('tracking_id', 'like', "%{$trackingNumber}%")
                    ->orWhereHas('tracking', function ($q2) use ($trackingNumber) {
                        $q2->where('tracking_id', 'like', "%{$trackingNumber}%");
                    });
            });
        }

        // Filter by Order ID (Primary Key) - supports multiple IDs separated by space/comma
        // Uses EXACT MATCH - searching "46 56" will only return orders with ID 46 and 56
        if ($request->filled('order_id')) {
            $orderIdInput = $request->input('order_id');
            // Split by space, comma, or both and filter empty values
            $orderIds = array_filter(
                preg_split('/[\s,]+/', $orderIdInput),
                fn($id) => !empty(trim($id))
            );

            // Convert to integers since ID is integer
            $orderIds = array_map(fn($id) => (int) trim($id), $orderIds);

            if (count($orderIds) === 1) {
                // Single ID - exact match
                $query->where('id', $orderIds[0]);
            } elseif (count($orderIds) > 1) {
                // Multiple IDs - use whereIn for exact match
                $query->whereIn('id', $orderIds);
            }
        }

        // Filter by fulfill_status
        if ($request->filled('fulfill_status')) {
            $inputStatus = $request->input('fulfill_status');

            if (is_array($inputStatus)) {
                $statuses = $inputStatus;
            } elseif (is_string($inputStatus) && str_contains($inputStatus, ',')) {
                $statuses = array_map('trim', explode(',', $inputStatus));
            } else {
                $statuses = [$inputStatus];
            }

            // Security: If Seller tries to filter by 'pending_stock', convert to 'confirm'
            // This prevents Sellers from discovering stock shortage info via API
            $user = Auth::user();
            $userRole = $user->role->name ?? null;
            $roleMap = UserRole::all();
            if (in_array($userRole, [$roleMap[UserRole::SELLER], $roleMap[UserRole::SELLER_PARTNER]])) {
                // Expand status groups for Seller:
                // - 'confirm' includes: confirm, pending_stock
                // - 'producing' includes: in_stock, producing, qc_pass
                // - 'shipped' includes: packed, shipped
                $expandedStatuses = [];
                foreach ($statuses as $status) {
                    switch ($status) {
                        case 'confirm':
                            $expandedStatuses = array_merge($expandedStatuses, ['confirm', 'pending_stock']);
                            break;
                        case 'producing':
                            $expandedStatuses = array_merge($expandedStatuses, ['in_stock', 'producing', 'qc_pass']);
                            break;
                        case 'shipped':
                            $expandedStatuses = array_merge($expandedStatuses, ['packed', 'shipped']);
                            break;
                        default:
                            $expandedStatuses[] = $status;
                            break;
                    }
                }
                $statuses = array_unique($expandedStatuses);
            }

            $query->whereIn('fulfill_status', $statuses);
        }

        // Exclude certain statuses (used for default view to hide cancelled/shipped orders)
        if ($request->filled('exclude_status')) {
            $excludeInput = $request->input('exclude_status');
            if (is_array($excludeInput)) {
                $excludeStatuses = $excludeInput;
            } elseif (is_string($excludeInput) && str_contains($excludeInput, ',')) {
                // Handle comma-separated string
                $excludeStatuses = array_map('trim', explode(',', $excludeInput));
            } else {
                $excludeStatuses = [$excludeInput];
            }
            $query->whereNotIn('fulfill_status', $excludeStatuses);
        }

        // Filter by payment_status
        if ($request->filled('payment_status')) {
            $statuses = is_array($request->input('payment_status'))
                ? $request->input('payment_status')
                : [$request->input('payment_status')];
            $query->whereIn('payment_status', $statuses);
        }

        // Filter by processing_status
        if ($request->filled('processing_status')) {
            $query->where('processing_status', $request->input('processing_status'));
        }

        // Filter by production/fulfillment priority (normal / priority).
        if ($request->filled('fulfillment_priority')) {
            $priorities = is_array($request->input('fulfillment_priority'))
                ? $request->input('fulfillment_priority')
                : explode(',', $request->input('fulfillment_priority'));
            $priorities = array_values(array_filter(array_map('trim', $priorities)));
            if (!empty($priorities)) {
                $query->whereIn('fulfillment_priority', $priorities);
            }
        }

        // Filter by shipping method (standard / express / priority)
        if ($request->filled('shipping_method')) {
            $methods = is_array($request->input('shipping_method'))
                ? $request->input('shipping_method')
                : explode(',', $request->input('shipping_method'));
            $methods = array_values(array_filter(array_map('trim', $methods)));
            if (!empty($methods)) {
                $query->whereIn('shipping_method', $methods);
            }
        }

        // Filter by seller_id
        if ($request->filled('seller_id')) {
            $query->where('seller_id', $request->input('seller_id'));
        }

        // Filter by store_id
        if ($request->filled('store_id')) {
            $query->where('store_id', $request->input('store_id'));
        }

        // Filter by date range (+ optional time)
        $this->applyCreatedAtRange($query, $request);

        // Filter by total cost range
        if ($request->filled('cost_min')) {
            $query->where('total_cost', '>=', $request->input('cost_min'));
        }

        if ($request->filled('cost_max')) {
            $query->where('total_cost', '<=', $request->input('cost_max'));
        }

        // Search across multiple fields
        if ($request->filled('search')) {
            $search = $request->input('search');
            $query->where(function ($q) use ($search) {
                $q->where('ref_id', 'like', "%{$search}%")
                    ->orWhere('order_stt', 'like', "%{$search}%")
                    ->orWhere('tracking_id', 'like', "%{$search}%");
            });
        }

        // Filter by Product Name
        if ($request->filled('product_name')) {
            $productName = $request->input('product_name');
            $query->whereHas('items', function ($q) use ($productName) {
                $q->where('product_name', 'like', "%{$productName}%");
            });
        }

        // Filter by Style
        if ($request->filled('style')) {
            $style = $request->input('style');
            $query->whereHas('items.productVariant', function ($q) use ($style) {
                $q->where('style', 'like', "%{$style}%");
            });
        }

        // Filter by Color
        if ($request->filled('color')) {
            $color = $request->input('color');
            $query->whereHas('items.productVariant', function ($q) use ($color) {
                $q->where('color', 'like', "%{$color}%");
            });
        }

        // Filter by Size
        if ($request->filled('size')) {
            $size = $request->input('size');
            $query->whereHas('items.productVariant', function ($q) use ($size) {
                $q->where('size', 'like', "%{$size}%");
            });
        }

        // Filter by Variant ID
        if ($request->filled('variant_id')) {
            $variantId = $request->input('variant_id');
            $query->whereHas('items', function ($q) use ($variantId) {
                $q->where('variant_id', 'like', "%{$variantId}%");
            });
        }

        // Filter by Category (embroidery/print)
        // This groups order types: 
        // - embroidery: Shirt, Poster, Cotton tote bag, Jute Tote Bag
        // - print: Tumbler
        if ($request->filled('category')) {
            $category = $request->input('category');
            if ($category === 'embroidery') {
                $query->whereIn('order_type', OrderType::embroideryTypes());
            } elseif ($category === 'print') {
                $query->whereIn('order_type', OrderType::printTypes());
            }
        }

        // Filter by order_type (specific type like 'Shirt', 'Tumbler', etc.)
        if ($request->filled('order_type')) {
            $query->where('order_type', $request->input('order_type'));
        }

        // Filter by Missing Shipping Info (Label, Tracking, or Convert Label)
        if ($request->boolean('missing_shipping_info')) {
            $query->where(function ($q) {
                $q->where(function ($sub) {
                    $sub->whereNull('shipping_label')
                        ->orWhere('shipping_label', '')
                        ->orWhereRaw("TRIM(shipping_label) = ''");
                })
                    ->orWhere(function ($sub) {
                        $sub->whereNull('tracking_id')
                            ->orWhere('tracking_id', '')
                            ->orWhereRaw("TRIM(tracking_id) = ''");
                    })
                    ->orWhere(function ($sub) {
                        $sub->whereNull('convert_label')
                            ->orWhere('convert_label', '')
                            ->orWhereRaw("TRIM(convert_label) = ''");
                    });
            });
        }

        // Filter by Embroidery Type (from order_item_metas.embroidery_type column)
        if ($request->filled('embroidery_type')) {
            $embType = $request->input('embroidery_type');
            $query->whereHas('items.metas', function ($q) use ($embType) {
                $q->whereIn('meta_key', ['front', 'back', 'sleeve_left', 'sleeve_right', 'neck'])
                    ->where('embroidery_type', $embType);
            });
        }
    }

    /**
     * Transform order data for list view based on user role
     */
    protected function transformOrderForList($order): array
    {
        $user = Auth::user();
        $userRole = $user->role->name ?? null;

        // Calculate production status
        $productionStatuses = $order->items->flatMap(function ($item) {
            return $item->productions->pluck('status');
        })->unique()->values()->toArray();

        // Base order data (common for all roles)
        $baseData = [
            'id' => $order->id,
            'ref_id' => $order->ref_id,
            'order_stt' => $order->order_stt,
            'order_type' => $order->order_type,
            'status' => $order->fulfill_status, // For compatibility
            'fulfill_status' => $order->fulfill_status,
            'payment_status' => $order->payment_status,
            'has_ticket' => ($order->tickets_count ?? 0) > 0,
            'support_ticket' => $order->tickets->isNotEmpty() ? [
                'id' => $order->tickets->first()->id
            ] : null,
        ];

        // Role-specific data transformation
        $roleMap = UserRole::all();
        switch ($userRole) {
            case $roleMap[UserRole::ADMIN]:
            case $roleMap[UserRole::HR]:
                return $this->transformForAdmin($order, $baseData, $productionStatuses);

            case $roleMap[UserRole::STAFF]:
                return $this->transformForStaff($order, $baseData, $productionStatuses);

            case $roleMap[UserRole::SELLER]:
                return $this->transformForSeller($order, $baseData, $productionStatuses);

            default:
                // Fallback to seller view for unknown roles
                return $this->transformForSeller($order, $baseData, $productionStatuses);
        }
    }

    /**
     * Transform order data for Admin role - FULL ACCESS
     */
    /**
     * Attach the original (as-submitted) PES link per design side, for display only.
     * Reads `{position}_pes_original` metas saved at creation (before B2 re-host) and
     * exposes them as `pes_original_url`, falling back to `pes_url` when none was captured.
     * Does NOT modify `pes_url`, so the production/edit flows keep the stored B2 link.
     */
    protected function attachPesOriginal(array $designsByPosition, $item): array
    {
        $originals = [];
        $dstSources = [];
        $dstSourceNames = [];
        $soMui = [];
        $soMau = [];
        $embGoc = [];
        $embLoi = [];
        $matNoDesign = [];
        $staffWorkflows = $item->workflows
            ->where('stage', 'staff')
            ->keyBy('position');

        foreach ($item->metas as $meta) {
            if (preg_match('/^(front|back|sleeve_left|sleeve_right|neck)_pes_original$/', $meta->meta_key, $m)) {
                $originals[$m[1]] = $meta->meta_value;
            } elseif (preg_match('/^(front|back|sleeve_left|sleeve_right|neck)_dst_source$/', $meta->meta_key, $m)) {
                $dstSources[$m[1]] = $meta->meta_value;
            } elseif (preg_match('/^(front|back|sleeve_left|sleeve_right|neck)_dst_source_name$/', $meta->meta_key, $m)) {
                $dstSourceNames[$m[1]] = $meta->meta_value;
            } elseif (preg_match('/^(front|back|sleeve_left|sleeve_right|neck)_emb_original$/', $meta->meta_key, $m)) {
                $embGoc[$m[1]] = $meta->meta_value; // link Google Drive goc (file da dua len B2)
            } elseif (preg_match('/^(front|back|sleeve_left|sleeve_right|neck)_emb_loi$/', $meta->meta_key, $m)) {
                $embLoi[$m[1]] = $meta->meta_value; // vi tri chua co file EMB doc duoc (don On Hold)
            } elseif (preg_match('/^(front|back|sleeve_left|sleeve_right|neck)_no_design$/', $meta->meta_key, $m)) {
                if (!empty($meta->meta_value)) {
                    $matNoDesign[$m[1]] = true; // mat seller chon No Design (xuong lam thiet ke)
                }
            } elseif (preg_match('/^(front|back|sleeve_left|sleeve_right|neck)_(dst|emb)$/', $meta->meta_key, $m)) {
                // So mui / so mau: DST (luong PES) hoac doc thang tu EMB (luong embconv).
                if ((int) $meta->switch > 0) {
                    $soMui[$m[1]][$m[2]] = (int) $meta->switch;
                }
                if ($meta->color_count !== null) {
                    $soMau[$m[1]][$m[2]] = (int) $meta->color_count;
                }
            }
        }
        foreach (array_keys($embLoi + $matNoDesign) as $pos) {
            if (!isset($designsByPosition[$pos])) {
                $designsByPosition[$pos] = ['position' => $pos, 'emb_url' => null];
            }
        }
        foreach ($designsByPosition as $pos => $d) {
            // DST uu tien; mat chua co DST thi lay so doc tu EMB.
            if (empty($d['stitch_count']) && isset($soMui[$pos]['emb'])) {
                $designsByPosition[$pos]['stitch_count'] = $soMui[$pos]['emb'];
            }
            $designsByPosition[$pos]['stitch_source'] = isset($soMui[$pos]['dst']) ? 'dst'
                : (isset($soMui[$pos]['emb']) ? 'emb' : null);
            $designsByPosition[$pos]['color_count'] = $soMau[$pos]['dst'] ?? $soMau[$pos]['emb'] ?? null;
            $designsByPosition[$pos]['emb_original_url'] = $embGoc[$pos] ?? ($d['emb_url'] ?? null);
            // Ly do vi tri nay chua co file EMB doc duoc (null = binh thuong). Xem processEmb.
            $designsByPosition[$pos]['emb_error'] = $embLoi[$pos] ?? null;
            // Mat No Design: file (neu co) la anh mau, xuong lam thiet ke; chua co file theu thi chua san xuat.
            $designsByPosition[$pos]['no_design'] = isset($matNoDesign[$pos]);

            // Fall back to the production pes_url whenever the original is missing OR empty,
            // so the field is never blank in the view.
            $original = $originals[$pos] ?? null;
            $designsByPosition[$pos]['pes_original_url'] = ($original !== null && $original !== '')
                ? $original
                : ($d['pes_url'] ?? null);
            $designsByPosition[$pos]['dst_source_url'] = $dstSources[$pos] ?? null;
            $designsByPosition[$pos]['dst_source_name'] = $dstSourceNames[$pos] ?? null;
            $designsByPosition[$pos]['production_completed'] = (bool) (
                $staffWorkflows->get($pos)?->completed ?? $item->status
            );
        }

        // Luong EMB: API don hang (danh sach / chi tiet / Edit Order) khong tra anh xem truoc
        // (`pdf_url` tu dong `{mat}_pdf`) va so mau cho item THEU. Hang IN giu `pdf_url` — do la
        // anh thiet ke in (dong `_image`). Man Track (xuong) va bao cao nhan vien van co du lieu nay.
        if (\App\Services\EmbConvService::dungLuongEmb($item->order_id) && $item->method !== \App\Enums\ProductCategoryType::PRINT) {
            foreach ($designsByPosition as $pos => $d) {
                // Anh xem truoc EMB (embconv ve, `{mat}_pdf`) tra rieng cho man Edit Order — khong
                // hien thanh nut PDF. `?v=` theo file EMB: doi file thi anh moi cung duong dan,
                // trinh duyet khong duoc dung anh cu trong cache.
                $anh = $d['pdf_url'] ?? null;
                $designsByPosition[$pos]['emb_preview_url'] = $anh
                    ? $anh . (str_contains($anh, '?') ? '&' : '?') . 'v=' . substr(md5((string) ($d['emb_url'] ?? '')), 0, 8)
                    : null;
                unset($designsByPosition[$pos]['pdf_url'], $designsByPosition[$pos]['color_count']);
            }
        }

        return $designsByPosition;
    }

    protected function transformForAdmin($order, $baseData, $productionStatuses): array
    {
        return array_merge($baseData, [
            'processing_status' => $order->processing_status,
            'production_statuses' => $productionStatuses,
            'priority_level' => OrderConstants::DEFAULT_PRIORITY_LEVEL,
            'fulfillment_priority' => $order->fulfillment_priority ?? 'normal',

            // Hoan label Shippo — nut "Refund label" o chi tiet don doc 2 truong nay.
            // label_id chi co o label mua qua he thong; "se-" la ShipEngine cu, bo qua.
            'label_refund' => (static function () use ($order) {
                $j = json_decode($order->shipping_json ?? '', true) ?: [];
                return $j['label_refund'] ?? null;
            })(),
            'can_refund_label' => (static function () use ($order) {
                $j = json_decode($order->shipping_json ?? '', true) ?: [];
                $id = $j['label_id'] ?? null;
                return is_string($id) && $id !== '' && !str_starts_with($id, 'se-');
            })(),

            // Fields needed for Edit Order
            'convert_label' => $order->convert_label,
            'note' => $order->note,
            'mockup_product' => $order->items->first()?->productVariant?->product?->mockup,

            // Full seller information
            'seller' => [
                'id' => $order->seller?->id,
                'username' => $order->seller?->username,
                'email' => $order->seller?->email,
                'tier' => $order->seller?->profile?->tier?->name ?? 'Unknown',
                'store_name' => $order->store?->name,
            ],

            // Store info with api_key for edit
            'store' => [
                'id' => $order->store?->id,
                'name' => $order->store?->name,
                'api_key' => $order->store?->api_key,
            ],

            // Full shipping information
            'shipping' => [
                'method' => $order->shipping_method,
                'service' => $order->shipping_service,
                'label_url' => $order->shipping_label,
                'tracking_id' => $order->tracking_id,
                'address' => [
                    'first_name' => $order->first_name,
                    'last_name' => $order->last_name,
                    'phone' => $order->phone,
                    'street1' => $order->address_1,
                    'street2' => $order->address_2,
                    'city' => $order->city,
                    'state' => $order->state,
                    'zip' => $order->postcode,
                    'country' => $order->country,
                ],
            ],

            // Full items information with design files
            'items' => $order->items->map(function ($item) {
                // Group design files by position
                $designsByPosition = [];

                foreach ($item->metas as $meta) {
                    $metaKey = $meta->meta_key;

                    if (in_array($metaKey, ['front_image', 'wrap_image'])) {
                        $position = str_replace('_image', '', $metaKey);
                        if (!isset($designsByPosition[$position])) {
                            $designsByPosition[$position] = [
                                'position' => $position,
                                'meta_id' => null,
                                'pdf_url' => null,
                                'dst_url' => null,
                                'emb_url' => null,
                                'pes_url' => null,
                                'stitch_count' => null,
                                'manual_stitch_count' => null,
                            ];
                        }

                        $designsByPosition[$position]['pdf_url'] = $meta->meta_value;
                        $designsByPosition[$position]['meta_id'] = $meta->id;
                        if ($meta->manual_stitch_count !== null) {
                            $designsByPosition[$position]['manual_stitch_count'] = (int) $meta->manual_stitch_count;
                        }
                        continue;
                    }

                    // Handle PES files (stored as 'front', 'back', 'sleeve_left', 'sleeve_right', 'neck')
                    if (in_array($metaKey, ['front', 'back', 'sleeve_left', 'sleeve_right', 'neck'])) {
                        $position = $metaKey;
                        if (!isset($designsByPosition[$position])) {
                            $designsByPosition[$position] = [
                                'position' => $position,
                                'meta_id' => null,
                                'pdf_url' => null,
                                'dst_url' => null,
                                'emb_url' => null,
                                'pes_url' => null,
                                'stitch_count' => null,
                                'manual_stitch_count' => null,
                                'embroidery_type' => 'standard',
                            ];
                        }
                        $designsByPosition[$position]['pes_url'] = $meta->meta_value;
                        $designsByPosition[$position]['meta_id'] = $meta->id;
                        if ($meta->manual_stitch_count !== null) {
                            $designsByPosition[$position]['manual_stitch_count'] = (int) $meta->manual_stitch_count;
                        }
                        $designsByPosition[$position]['embroidery_type'] = $meta->embroidery_type ?? 'standard';
                        continue;
                    }

                    // Handle other files (pdf/dst/emb/json)
                    if (preg_match('/^(front|back|sleeve_left|sleeve_right|neck)_(pdf|dst|emb|json)$/', $metaKey, $matches)) {
                        $position = $matches[1];
                        $type = $matches[2];

                        if (!isset($designsByPosition[$position])) {
                            $designsByPosition[$position] = [
                                'position' => $position,
                                'meta_id' => null,
                                'pdf_url' => null,
                                'dst_url' => null,
                                'emb_url' => null,
                                'pes_url' => null,
                                'stitch_count' => null,
                                'manual_stitch_count' => null,
                            ];
                        }

                        $designsByPosition[$position]["{$type}_url"] = $meta->meta_value;

                        if ($type === 'emb') {
                            $designsByPosition[$position]['emb_meta_id'] = $meta->id; // Remake Des theo mat (luong EMB)
                        }

                        if ($type === 'dst' && $meta->switch > 0) {
                            $designsByPosition[$position]['stitch_count'] = (int) $meta->switch;
                        }
                        if ($meta->manual_stitch_count !== null) {
                            $designsByPosition[$position]['manual_stitch_count'] = (int) $meta->manual_stitch_count;
                        }
                    }
                }

                // Attach the selected print size (khổ) per position from whichever meta carries it.
                foreach ($item->metas as $meta) {
                    if (empty($meta->print_size)) {
                        continue;
                    }
                    $psPos = preg_replace('/_(image|pdf|dst|emb|pes|json)$/', '', $meta->meta_key);
                    if (isset($designsByPosition[$psPos])) {
                        $designsByPosition[$psPos]['print_size'] = $meta->print_size;
                    }
                }

                // Get all QR codes for this item
                $qrCodes = $item->metas
                    ->where('meta_key', 'special_design_qr')
                    ->pluck('meta_value')
                    ->filter()
                    ->values()
                    ->toArray();

                // Get all merge images for this item (for Tumbler/Print orders)
                $mergeImages = $item->metas
                    ->where('meta_key', 'merge_image')
                    ->pluck('meta_value')
                    ->filter()
                    ->values()
                    ->toArray();

                return [
                    'id' => $item->id,
                    'variant_id' => $item->variant_id,
                    // Hinh thuc trang tri cua rieng item — giao dien dua vao day
                    // de quyet dinh hien o file thiet ke kieu nao.
                    'method' => $item->method,
                    'external_item_id' => $item->external_item_id,
                    'note' => $item->note,
                    'product_name' => $item->product_name,
                    'quantity' => (int) $item->quantity,
                    'status' => (bool) $item->status,
                    'is_no_design' => (bool) $item->is_no_design,
                    'mockup' => $item->mockup,
                    'mockup_back' => $item->mockup_back,
                    'designs' => array_values($this->attachPesOriginal($designsByPosition, $item)),
                    'qr_codes' => $qrCodes,
                    'merge_images' => $mergeImages,
                    'variant' => $item->productVariant ? [
                        'style' => $item->productVariant->style,
                        'color' => $item->productVariant->color,
                        'size' => $item->productVariant->size,
                        'sku' => $item->productVariant->sku,
                    ] : null,
                ];
            }),

            // Full pricing information with profit margins
            'pricing' => [
                'print_cost' => (float) ($order->print_cost ?? 0),
                'shipping_cost' => (float) ($order->shipping_cost ?? 0),
                'extra_fee' => (float) ($order->extra_fee ?? 0),
                'no_design_fee' => (float) ($order->no_design_fee ?? 0),
                // Phi theo loai theu (3D/Glitter...). Truoc day khong tra ve nen
                // man chi tiet don khong hien dong nay, tong tien lai da cong —
                // nhin vao thay tong lech ma khong biet lech o dau.
                'embroidery_fee' => (float) ($order->embroidery_fee ?? 0),
                'refund_fee' => (float) ($order->refund_fee ?? 0),
                'priority_fee' => 0.00, // Not available in current schema
                'total_cost' => (float) ($order->total_cost ?? 0),
                'profit_margin' => $this->calculateProfitMargin($order),
                'cost_breakdown' => [
                    'base_cost' => (float) ($order->print_cost ?? 0),
                    'two_side_cost' => 0.00, // Can be calculated from items
                    'sleeve_cost' => 0.00, // Not available
                    'special_design_cost' => 0.00, // Not available
                ],
                // Panel pricing flow (present only when the seller belongs to a panel).
                // Admin keeps seeing the base flow above; this exposes the seller's flow + margin.
                'panel' => $order->orderPanel ? [
                    'print_cost' => (float) ($order->orderPanel->print_cost ?? 0),
                    'shipping_cost' => (float) ($order->orderPanel->shipping_cost ?? 0),
                    'extra_fee' => (float) ($order->orderPanel->extra_fee ?? 0),
                    'no_design_fee' => (float) ($order->orderPanel->no_design_fee ?? 0),
                    'refund_fee' => (float) ($order->orderPanel->refund_fee ?? 0),
                    'priority_fee' => (float) ($order->orderPanel->priority_fee ?? 0),
                    'total_cost' => (float) ($order->orderPanel->total_cost ?? 0),
                    'margin' => (float) (($order->orderPanel->total_cost ?? 0) - ($order->total_cost ?? 0)),
                ] : null,
            ],



            // Financial information
            'financial' => [
                'seller_payout' => $this->calculateSellerPayout($order),
                'platform_fee' => $this->calculatePlatformFee($order),
            ],

            // Timestamps - No calculated deadlines
            // Don nay theo luong nao: false = don cu (truoc moc EMBCONV_SINCE) hoac co san PES/DST ->
            // giao dien hien + sua PES/DST nhu luong PES; AnFilePesDst giu nguyen file PES/DST.
            'emb_flow' => \App\Services\EmbConvService::dungLuongEmb($order) && !\App\Services\EmbConvService::donCoPesDst($order),
            'timestamps' => [
                'created_at' => $order->created_at?->toIso8601String(),
                'updated_at' => $order->updated_at?->toIso8601String(),
            ],

            // Note
            'note' => $order->note,
        ]);
    }

    /**
     * Transform order data for Staff role - OPERATIONAL ACCESS
     */
    protected function transformForStaff($order, $baseData, $productionStatuses): array
    {
        return array_merge($baseData, [
            'processing_status' => $order->processing_status,
            'production_statuses' => $productionStatuses,
            'priority_level' => OrderConstants::DEFAULT_PRIORITY_LEVEL,
            'fulfillment_priority' => $order->fulfillment_priority ?? 'normal',

            // Fields needed for Edit Order
            'convert_label' => $order->convert_label,
            'note' => $order->note,
            'mockup_product' => $order->items->first()?->productVariant?->product?->mockup,

            // Basic seller information
            'seller' => [
                'id' => $order->seller?->id,
                'username' => $order->seller?->username,
                'tier' => $order->seller?->profile?->tier?->name ?? 'Unknown',
                'store_name' => $order->store?->name,
            ],

            // Store info with api_key for edit
            'store' => [
                'id' => $order->store?->id,
                'name' => $order->store?->name,
                'api_key' => $order->store?->api_key,
            ],

            // Full shipping information for operations
            'shipping' => [
                'method' => $order->shipping_method,
                'service' => $order->shipping_service,
                'label_url' => $order->shipping_label,
                'tracking_id' => $order->tracking_id,
                'address' => [
                    'first_name' => $order->first_name,
                    'last_name' => $order->last_name,
                    'phone' => $order->phone,
                    'street1' => $order->address_1,
                    'street2' => $order->address_2,
                    'city' => $order->city,
                    'state' => $order->state,
                    'zip' => $order->postcode,
                    'country' => $order->country,
                ],
            ],

            // Items with production details and design files
            'items' => $order->items->map(function ($item) {
                // Group design files by position
                $designsByPosition = [];

                foreach ($item->metas as $meta) {
                    $metaKey = $meta->meta_key;

                    if (in_array($metaKey, ['front_image', 'wrap_image'])) {
                        $position = str_replace('_image', '', $metaKey);
                        if (!isset($designsByPosition[$position])) {
                            $designsByPosition[$position] = [
                                'position' => $position,
                                'meta_id' => null,
                                'pdf_url' => null,
                                'dst_url' => null,
                                'emb_url' => null,
                                'pes_url' => null,
                                'stitch_count' => null,
                                'manual_stitch_count' => null,
                            ];
                        }

                        $designsByPosition[$position]['pdf_url'] = $meta->meta_value;
                        $designsByPosition[$position]['meta_id'] = $meta->id;
                        if ($meta->manual_stitch_count !== null) {
                            $designsByPosition[$position]['manual_stitch_count'] = (int) $meta->manual_stitch_count;
                        }
                        continue;
                    }

                    // Handle PES files (stored as 'front', 'back', 'sleeve_left', 'sleeve_right', 'neck')
                    if (in_array($metaKey, ['front', 'back', 'sleeve_left', 'sleeve_right', 'neck'])) {
                        $position = $metaKey;
                        if (!isset($designsByPosition[$position])) {
                            $designsByPosition[$position] = [
                                'position' => $position,
                                'meta_id' => null,
                                'pdf_url' => null,
                                'dst_url' => null,
                                'emb_url' => null,
                                'pes_url' => null,
                                'stitch_count' => null,
                                'manual_stitch_count' => null,
                                'embroidery_type' => 'standard',
                            ];
                        }
                        $designsByPosition[$position]['pes_url'] = $meta->meta_value;
                        $designsByPosition[$position]['meta_id'] = $meta->id;
                        if ($meta->manual_stitch_count !== null) {
                            $designsByPosition[$position]['manual_stitch_count'] = (int) $meta->manual_stitch_count;
                        }
                        $designsByPosition[$position]['embroidery_type'] = $meta->embroidery_type ?? 'standard';
                        continue;
                    }

                    // Handle other files (pdf/dst/emb)
                    if (preg_match('/^(front|back|sleeve_left|sleeve_right|neck)_(pdf|dst|emb|json)$/', $metaKey, $matches)) {
                        $position = $matches[1];
                        $type = $matches[2];

                        if (!isset($designsByPosition[$position])) {
                            $designsByPosition[$position] = [
                                'position' => $position,
                                'meta_id' => null,
                                'pdf_url' => null,
                                'dst_url' => null,
                                'emb_url' => null,
                                'pes_url' => null,
                                'stitch_count' => null,
                                'manual_stitch_count' => null,
                            ];
                        }

                        $designsByPosition[$position]["{$type}_url"] = $meta->meta_value;

                        if ($type === 'emb') {
                            $designsByPosition[$position]['emb_meta_id'] = $meta->id; // Remake Des theo mat (luong EMB)
                        }

                        if ($type === 'dst' && $meta->switch > 0) {
                            $designsByPosition[$position]['stitch_count'] = (int) $meta->switch;
                        }
                        if ($meta->manual_stitch_count !== null) {
                            $designsByPosition[$position]['manual_stitch_count'] = (int) $meta->manual_stitch_count;
                        }
                    }
                }

                // Attach the selected print size (khổ) per position from whichever meta carries it.
                foreach ($item->metas as $meta) {
                    if (empty($meta->print_size)) {
                        continue;
                    }
                    $psPos = preg_replace('/_(image|pdf|dst|emb|pes|json)$/', '', $meta->meta_key);
                    if (isset($designsByPosition[$psPos])) {
                        $designsByPosition[$psPos]['print_size'] = $meta->print_size;
                    }
                }

                // Get all QR codes for this item
                $qrCodes = $item->metas
                    ->where('meta_key', 'special_design_qr')
                    ->pluck('meta_value')
                    ->filter()
                    ->values()
                    ->toArray();

                // Get all merge images for this item (for Tumbler/Print orders)
                $mergeImages = $item->metas
                    ->where('meta_key', 'merge_image')
                    ->pluck('meta_value')
                    ->filter()
                    ->values()
                    ->toArray();

                return [
                    'id' => $item->id,
                    'variant_id' => $item->variant_id,
                    // Hinh thuc trang tri cua rieng item — giao dien dua vao day
                    // de quyet dinh hien o file thiet ke kieu nao.
                    'method' => $item->method,
                    'external_item_id' => $item->external_item_id,
                    'note' => $item->note,
                    'product_name' => $item->product_name,
                    'quantity' => (int) $item->quantity,
                    'status' => (bool) $item->status,
                    'is_no_design' => (bool) $item->is_no_design,
                    'mockup' => $item->mockup,
                    'mockup_back' => $item->mockup_back,
                    'designs' => array_values($this->attachPesOriginal($designsByPosition, $item)),
                    'qr_codes' => $qrCodes,
                    'merge_images' => $mergeImages,
                    'variant' => $item->productVariant ? [
                        'style' => $item->productVariant->style,
                        'color' => $item->productVariant->color,
                        'size' => $item->productVariant->size,
                        'sku' => $item->productVariant->sku,
                    ] : null,
                ];
            }),

            // Pricing information
            'pricing' => [
                'print_cost' => (float) ($order->print_cost ?? 0),
                'shipping_cost' => (float) ($order->shipping_cost ?? 0),
                'extra_fee' => (float) ($order->extra_fee ?? 0),
                'no_design_fee' => (float) ($order->no_design_fee ?? 0),
                'embroidery_fee' => (float) ($order->embroidery_fee ?? 0),
                'refund_fee' => (float) ($order->refund_fee ?? 0),
                'total_cost' => (float) ($order->total_cost ?? 0),
            ],

            // Production details
            'production' => [
                'status' => $productionStatuses[0] ?? 'pending',
                'assigned_to' => null,
                'estimated_completion' => null,
                'actual_completion' => $order->complete_time?->toIso8601String(),
                'notes' => $order->note,
                'machine_requirements' => ['embroidery', 'cutting'], // Default values
                'material_requirements' => $this->getMaterialRequirements($order),
            ],

            // Timestamps
            // Don nay theo luong nao: false = don cu (truoc moc EMBCONV_SINCE) hoac co san PES/DST ->
            // giao dien hien + sua PES/DST nhu luong PES; AnFilePesDst giu nguyen file PES/DST.
            'emb_flow' => \App\Services\EmbConvService::dungLuongEmb($order) && !\App\Services\EmbConvService::donCoPesDst($order),
            'timestamps' => [
                'created_at' => $order->created_at?->toIso8601String(),
                'updated_at' => $order->updated_at?->toIso8601String(),
                'production_deadline' => $order->created_at?->addDays(3)->toIso8601String(),
            ],
        ]);
    }

    /**
     * Transform order data for Seller role - LIMITED ACCESS
     * Same JSON structure as Admin, but sensitive fields are null/empty
     */
    protected function transformForSeller($order, $baseData, $productionStatuses): array
    {
        // Transform internal statuses to grouped display statuses for Seller:
        // - pending_stock -> confirm
        // - in_stock, qc_pass -> producing
        // - packed -> shipped
        $displayFulfillStatus = match ($order->fulfill_status) {
            'pending_stock' => 'confirm',
            'in_stock', 'qc_pass' => 'producing',
            'packed' => 'shipped',
            default => $order->fulfill_status,
        };

        // Override fulfill_status in baseData for Seller view
        $baseData['status'] = $displayFulfillStatus;
        $baseData['fulfill_status'] = $displayFulfillStatus;

        return array_merge($baseData, [
            // Hidden from seller - set to null
            'processing_status' => null,
            'production_statuses' => [],
            'priority_level' => null,
            'fulfillment_priority' => $order->fulfillment_priority ?? 'normal',

            // Basic fields for order tracking
            'convert_label' => $order->convert_label,
            'note' => $order->note,
            'mockup_product' => $order->items->first()?->productVariant?->product?->mockup,

            // Seller info - hidden (they know who they are)
            'seller' => null,

            // Store info WITHOUT api_key (sensitive)
            'store' => [
                'id' => $order->store?->id,
                'name' => $order->store?->name,
                'api_key' => null, // Hidden from seller
            ],

            // Shipping information (address visible for seller to verify)
            'shipping' => [
                'method' => $order->shipping_method,
                'service' => $order->shipping_service,
                'label_url' => $order->shipping_label,
                'tracking_id' => $order->tracking_id,
                'address' => [
                    'first_name' => $order->first_name,
                    'last_name' => $order->last_name,
                    'phone' => $order->phone,
                    'street1' => $order->address_1,
                    'street2' => $order->address_2,
                    'city' => $order->city,
                    'state' => $order->state,
                    'zip' => $order->postcode,
                    'country' => $order->country,
                ],
            ],

            // Items with full design info (same as Admin)
            'items' => $order->items->map(function ($item) {
                // Group design files by position - same structure as Admin
                $designsByPosition = [];

                foreach ($item->metas as $meta) {
                    $metaKey = $meta->meta_key;

                    if (in_array($metaKey, ['front_image', 'wrap_image'])) {
                        $position = str_replace('_image', '', $metaKey);
                        if (!isset($designsByPosition[$position])) {
                            $designsByPosition[$position] = [
                                'position' => $position,
                                'meta_id' => null,
                                'pdf_url' => null,
                                'dst_url' => null,
                                'emb_url' => null,
                                'pes_url' => null,
                                'stitch_count' => null,
                                'manual_stitch_count' => null,
                            ];
                        }

                        $designsByPosition[$position]['pdf_url'] = $meta->meta_value;
                        $designsByPosition[$position]['meta_id'] = $meta->id;
                        if ($meta->manual_stitch_count !== null) {
                            $designsByPosition[$position]['manual_stitch_count'] = (int) $meta->manual_stitch_count;
                        }
                        continue;
                    }

                    // Handle PES files (stored as 'front', 'back', 'sleeve_left', 'sleeve_right', 'neck')
                    if (in_array($metaKey, ['front', 'back', 'sleeve_left', 'sleeve_right', 'neck'])) {
                        $position = $metaKey;
                        if (!isset($designsByPosition[$position])) {
                            $designsByPosition[$position] = [
                                'position' => $position,
                                'meta_id' => null,
                                'pdf_url' => null,
                                'dst_url' => null,
                                'emb_url' => null,
                                'pes_url' => null,
                                'json_url' => null,
                                'stitch_count' => null,
                                'manual_stitch_count' => null,
                                'embroidery_type' => 'standard',
                            ];
                        }
                        $designsByPosition[$position]['pes_url'] = $meta->meta_value;
                        $designsByPosition[$position]['meta_id'] = $meta->id;
                        if ($meta->manual_stitch_count !== null) {
                            $designsByPosition[$position]['manual_stitch_count'] = (int) $meta->manual_stitch_count;
                        }
                        $designsByPosition[$position]['embroidery_type'] = $meta->embroidery_type ?? 'standard';
                        continue;
                    }

                    // Handle other files (pdf/dst/emb/json)
                    if (preg_match('/^(front|back|sleeve_left|sleeve_right|neck)_(pdf|dst|emb|json)$/', $metaKey, $matches)) {
                        $position = $matches[1];
                        $type = $matches[2];

                        if (!isset($designsByPosition[$position])) {
                            $designsByPosition[$position] = [
                                'position' => $position,
                                'meta_id' => null,
                                'pdf_url' => null,
                                'dst_url' => null,
                                'emb_url' => null,
                                'pes_url' => null,
                                'json_url' => null,
                                'stitch_count' => null,
                                'manual_stitch_count' => null,
                            ];
                        }

                        $designsByPosition[$position]["{$type}_url"] = $meta->meta_value;

                        if ($type === 'emb') {
                            $designsByPosition[$position]['emb_meta_id'] = $meta->id; // Remake Des theo mat (luong EMB)
                        }

                        if ($type === 'dst' && $meta->switch > 0) {
                            $designsByPosition[$position]['stitch_count'] = (int) $meta->switch;
                        }
                        if ($meta->manual_stitch_count !== null) {
                            $designsByPosition[$position]['manual_stitch_count'] = (int) $meta->manual_stitch_count;
                        }
                    }
                }

                // Attach the selected print size (khổ) per position from whichever meta carries it.
                foreach ($item->metas as $meta) {
                    if (empty($meta->print_size)) {
                        continue;
                    }
                    $psPos = preg_replace('/_(image|pdf|dst|emb|pes|json)$/', '', $meta->meta_key);
                    if (isset($designsByPosition[$psPos])) {
                        $designsByPosition[$psPos]['print_size'] = $meta->print_size;
                    }
                }

                // Get all QR codes for this item
                $qrCodes = $item->metas
                    ->where('meta_key', 'special_design_qr')
                    ->pluck('meta_value')
                    ->filter()
                    ->values()
                    ->toArray();

                // Get all merge images for this item (for Tumbler/Print orders)
                $mergeImages = $item->metas
                    ->where('meta_key', 'merge_image')
                    ->pluck('meta_value')
                    ->filter()
                    ->values()
                    ->toArray();

                return [
                    'id' => $item->id,
                    'variant_id' => $item->variant_id,
                    // Hinh thuc trang tri cua rieng item — giao dien dua vao day
                    // de quyet dinh hien o file thiet ke kieu nao.
                    'method' => $item->method,
                    'external_item_id' => $item->external_item_id,
                    'note' => $item->note,
                    'product_name' => $item->product_name,
                    'quantity' => (int) $item->quantity,
                    'status' => (bool) $item->status,
                    'is_no_design' => (bool) $item->is_no_design,
                    'mockup' => $item->mockup,
                    'mockup_back' => $item->mockup_back,
                    'designs' => array_values($this->attachPesOriginal($designsByPosition, $item)),
                    'qr_codes' => $qrCodes,
                    'merge_images' => $mergeImages,
                    'variant' => $item->productVariant ? [
                        'style' => $item->productVariant->style,
                        'color' => $item->productVariant->color,
                        'size' => $item->productVariant->size,
                        'sku' => $item->productVariant->sku,
                    ] : null,
                ];
            }),

            // Pricing - same structure, but internal fields hidden.
            // Only a panel leader (SellerPartner) sees the PANEL flow (totals from order_panels).
            // A regular Seller views the order like any other seller — at the BASE price.
            'pricing' => (function () use ($order) {
                $panel = $order->orderPanel; // present only when the order belongs to a panel
                $isPanelLeader = (Auth::user()?->role->name ?? null) === \App\Models\Panel::partnerRoleName();
                $src = ($isPanelLeader && $panel) ? $panel : $order;
                return [
                    'print_cost' => (float) ($src->print_cost ?? 0),
                    'shipping_cost' => (float) ($src->shipping_cost ?? 0),
                    'extra_fee' => (float) ($src->extra_fee ?? 0),
                    'no_design_fee' => (float) ($src->no_design_fee ?? 0),
                    'refund_fee' => (float) ($src->refund_fee ?? 0),
                    'priority_fee' => (float) ($src->priority_fee ?? 0),
                    'total_cost' => (float) ($src->total_cost ?? 0),
                    'profit_margin' => null, // Hidden from seller
                    'cost_breakdown' => null, // Hidden from seller
                    'is_panel' => (bool) ($isPanelLeader && $panel),
                ];
            })(),

            // Financial - hidden from seller
            'financial' => null,

            // Timestamps - same structure
            // Don nay theo luong nao: false = don cu (truoc moc EMBCONV_SINCE) hoac co san PES/DST ->
            // giao dien hien + sua PES/DST nhu luong PES; AnFilePesDst giu nguyen file PES/DST.
            'emb_flow' => \App\Services\EmbConvService::dungLuongEmb($order) && !\App\Services\EmbConvService::donCoPesDst($order),
            'timestamps' => [
                'created_at' => $order->created_at?->toIso8601String(),
                'updated_at' => $order->updated_at?->toIso8601String(),
            ],
        ]);
    }

    /**
     * Format full address
     */
    protected function formatFullAddress($order): ?string
    {
        if (empty($order->address_1)) {
            return null;
        }

        $parts = array_filter([
            $order->address_1,
            $order->city,
            $order->state,
            $order->postcode,
            $order->country,
        ]);

        return implode(', ', $parts);
    }

    /**
     * Calculate profit margin for admin view
     */
    protected function calculateProfitMargin($order): float
    {
        if ($order->total_cost <= 0) {
            return 0.0;
        }

        // Simplified calculation - can be enhanced with actual cost data
        $estimatedCost = $order->print_cost * OrderConstants::ESTIMATED_COST_PERCENTAGE;
        $profit = $order->total_cost - $estimatedCost;

        return round(($profit / $order->total_cost) * 100, 1);
    }

    /**
     * Calculate seller payout for admin view
     */
    protected function calculateSellerPayout($order): float
    {
        return round($order->total_cost * OrderConstants::SELLER_PAYOUT_PERCENTAGE, 2);
    }

    /**
     * Calculate platform fee for admin view
     */
    protected function calculatePlatformFee($order): float
    {
        return round($order->total_cost * OrderConstants::PLATFORM_FEE_PERCENTAGE, 2);
    }

    /**
     * Calculate seller profit for seller view
     */
    protected function calculateSellerProfit($order): float
    {
        return round($order->total_cost * OrderConstants::SELLER_PROFIT_PERCENTAGE, 2);
    }

    /**
     * Get order tags for admin view
     */
    protected function getOrderTags($order): array
    {
        $tags = [];

        // Add tags based on order characteristics
        if ($order->fulfill_status === OrderFulfillStatus::EXPRESS) {
            $tags[] = 'rush';
        }

        if ($order->total_cost > OrderConstants::HIGH_VALUE_THRESHOLD) {
            $tags[] = 'high_value';
        }

        if ($order->seller?->profile?->tier?->name === 'Diamond') {
            $tags[] = 'vip_customer';
        }

        return $tags;
    }

    /**
     * Get material requirements for staff view
     */
    protected function getMaterialRequirements($order): array
    {
        $materials = [];

        foreach ($order->items as $item) {
            // Extract material info from product name (simplified)
            if (str_contains(strtolower($item->product_name), 'black')) {
                $materials[] = 'black_tshirt_' . strtolower(substr($item->variant_id, -1));
            }

            $materials[] = 'thread_white'; // Default thread color
        }

        return array_unique($materials);
    }

    /**
     * Mask customer name for seller view
     */
    protected function maskCustomerName(?string $name): ?string
    {
        if (empty($name)) {
            return null;
        }

        $parts = explode(' ', trim($name));
        if (count($parts) === 1) {
            return substr($parts[0], 0, 1) . str_repeat('*', max(1, strlen($parts[0]) - 1));
        }

        // Show first name initial and last name initial
        $firstName = $parts[0];
        $lastName = end($parts);

        return substr($firstName, 0, 1) . str_repeat('*', max(1, strlen($firstName) - 1)) . ' ' .
            substr($lastName, 0, 1) . '.';
    }

    /**
     * Mask phone number for seller view
     */
    protected function maskPhoneNumber(?string $phone): ?string
    {
        if (empty($phone)) {
            return null;
        }

        // Show first 3 and last 4 digits, mask the middle
        if (strlen($phone) >= 7) {
            return substr($phone, 0, 3) . str_repeat('*', strlen($phone) - 7) . substr($phone, -4);
        }

        return substr($phone, 0, 1) . str_repeat('*', max(1, strlen($phone) - 2)) . substr($phone, -1);
    }

    /**
     * Get orders by tier for admin summary
     */
    protected function getOrdersByTier(): array
    {
        return [
            'diamond' => Order::whereHas('seller.profile.tier', function ($query) {
                $query->where('name', 'Diamond');
            })->count(),
            'platinum' => Order::whereHas('seller.profile.tier', function ($query) {
                $query->where('name', 'Platinum');
            })->count(),
            'gold' => Order::whereHas('seller.profile.tier', function ($query) {
                $query->where('name', 'Gold');
            })->count(),
            'silver' => Order::whereHas('seller.profile.tier', function ($query) {
                $query->where('name', 'Silver');
            })->count(),
        ];
    }

    /**
     * Get revenue by time period
     */
    protected function getRevenueByPeriod(string $period): float
    {
        $query = Order::query();

        switch ($period) {
            case OrderConstants::PERIOD_TODAY:
                $query->whereDate('created_at', today());
                break;
            case OrderConstants::PERIOD_WEEK:
                $query->whereBetween('created_at', [now()->startOfWeek(), now()->endOfWeek()]);
                break;
            case OrderConstants::PERIOD_MONTH:
                $query->whereMonth('created_at', now()->month)
                    ->whereYear('created_at', now()->year);
                break;
        }

        return round($query->sum('total_cost'), 2);
    }

    /**
     * Get seller earnings by period
     */
    protected function getSellerEarningsByPeriod(int $sellerId, string $period): float
    {
        $query = Order::where('seller_id', $sellerId);

        switch ($period) {
            case OrderConstants::PERIOD_MONTH:
                $query->whereMonth('created_at', now()->month)
                    ->whereYear('created_at', now()->year);
                break;
            case OrderConstants::PERIOD_LAST_MONTH:
                $query->whereMonth('created_at', now()->subMonth()->month)
                    ->whereYear('created_at', now()->subMonth()->year);
                break;
        }

        return $query->sum('total_cost') * OrderConstants::SELLER_PROFIT_PERCENTAGE;
    }

    /**
     * Calculate growth rate for admin summary
     */
    protected function calculateGrowthRate(): float
    {
        $thisMonth = $this->getRevenueByPeriod(OrderConstants::PERIOD_MONTH);
        $lastMonth = Order::whereMonth('created_at', now()->subMonth()->month)
            ->whereYear('created_at', now()->subMonth()->year)
            ->sum('total_cost');

        if ($lastMonth <= 0) {
            return 0.0;
        }

        return round((($thisMonth - $lastMonth) / $lastMonth) * 100, 1);
    }

    /**
     * Get date range label for filters
     */
    protected function getDateRangeLabel(Request $request): string
    {
        if ($request->filled('date_from') && $request->filled('date_to')) {
            return OrderConstants::DATE_RANGE_CUSTOM;
        }

        if ($request->filled('date_from')) {
            $dateFrom = $request->input('date_from');
            if ($dateFrom === today()->format('Y-m-d')) {
                return OrderConstants::DATE_RANGE_TODAY;
            }
            if ($dateFrom === today()->subDays(7)->format('Y-m-d')) {
                return OrderConstants::DATE_RANGE_LAST_7_DAYS;
            }
            if ($dateFrom === today()->subDays(30)->format('Y-m-d')) {
                return OrderConstants::DATE_RANGE_LAST_30_DAYS;
            }
        }

        return OrderConstants::DATE_RANGE_ALL;
    }

    /**
     * Track order via QR code (public endpoint)
     * Supports: /track/{orderId}?stt=X&item_id=Y
     */
    public function trackOrder(int $orderId, Request $request): JsonResponse
    {
        try {
            $stt = $request->query('stt') ? (int) $request->query('stt') : null;
            $itemId = $request->query('item_id') ? (int) $request->query('item_id') : null;
            $itemStt = $request->query('item_stt') ? (int) $request->query('item_stt') : null;

            // Resolve the requested item using a lightweight list first. The expensive
            // product, workflow and PES JSON data is then built for one item only.
            $itemIndex = OrderItem::where('order_id', $orderId)
                ->orderBy('id')
                ->get(['id', 'quantity']);
            $totalItems = $itemIndex->count();

            if ($totalItems === 0) {
                return response()->json([
                    'code' => HttpCode::NOT_FOUND,
                    'status' => false,
                    'message' => ResponseMessage::ITEM_NOT_FOUND,
                ], HttpCode::NOT_FOUND);
            }

            $requestedPage = max(1, (int) $request->query('page', 0));
            if (!$request->query('page')) {
                if ($itemStt) {
                    $requestedPage = $itemStt;
                } elseif ($itemId) {
                    $foundIndex = $itemIndex->search(fn ($item) => (int) $item->id === $itemId);
                    $requestedPage = $foundIndex === false ? 1 : $foundIndex + 1;
                } elseif ($stt) {
                    $quantityCursor = 0;
                    foreach ($itemIndex as $index => $indexedItem) {
                        $quantityCursor += max(1, (int) $indexedItem->quantity);
                        if ($stt <= $quantityCursor) {
                            $requestedPage = $index + 1;
                            break;
                        }
                    }
                }
            }

            $currentPage = min($requestedPage, $totalItems);
            $selectedItemId = (int) $itemIndex[$currentPage - 1]->id;
            $cacheKey = "track_v3_{$orderId}?page={$currentPage}";

            $data = Cache::remember($cacheKey, 600, function () use (
                $currentPage,
                $orderId,
                $selectedItemId,
                $totalItems
            ) {
                $order = Order::with([
                    'seller:id,username,email',
                    'supports' => fn ($query) => $query
                        ->where('order_item_id', $selectedItemId)
                        ->select('id', 'order_id', 'order_item_id', 'subject', 'status'),
                    'items' => fn ($query) => $query
                        ->where('id', $selectedItemId)
                        ->select('id', 'order_id', 'variant_id', 'method', 'product_name', 'quantity', 'price', 'status', 'mockup', 'mockup_back', 'note'),
                    'items.metas'
                ])->findOrFail($orderId);

                $targetItem = $order->items->first();

	                $orderData = [
	                    'id' => $order->id,
	                    'ref_id' => $order->ref_id,
                        'order_type' => $order->order_type,
	                    'tracking_id' => $order->tracking_id,
	                    'fulfill_status' => $order->fulfill_status,
                    'fulfill_status_text' => $this->getStatusText($order->fulfill_status),
                    'shipping_label' => $order->shipping_label,
                    'convert_label' => $order->convert_label,
                    'note' => $order->note,
                    'created_at' => $order->created_at?->format('Y-m-d H:i:s'),
                    'customer' => [
                        'id' => $order->seller?->id,
                        'name' => $order->seller?->username,
                        'username' => $order->seller?->username
                    ],
                    'supports' => $order->supports->map(function ($support) {
                        return [
                            'id' => $support->id,
                            'subject' => $support->subject
                        ];
                    })->toArray()
                ];

	                $itemsData = $order->items->map(function ($item) use ($order) {
	                    $variant = \App\Models\ProductVariant::with('product')->where('variant_id', $item->variant_id)->first();

	                    $designsByPosition = [];
                        $trackablePositions = $this->getTrackableTrackPositionsFromMetas($item->metas);

	                    // Load all workflow statuses for this item (all stages)
                        $allWorkflows = collect();
                        if (!empty($trackablePositions)) {
	                        $allWorkflows = \App\Models\OrderItemWorkflow::where('order_item_id', $item->id)
	                            ->whereIn('position', $trackablePositions)
	                            ->get();
                        }

                    // Group workflows by position and stage
                    $workflowsByPosition = [];
                    foreach ($allWorkflows as $wf) {
                        if (!isset($workflowsByPosition[$wf->position])) {
                            $workflowsByPosition[$wf->position] = [];
                        }
                        $workflowsByPosition[$wf->position][$wf->stage] = $wf->completed ? 1 : 0;
                    }

                    foreach ($item->metas as $meta) {
                        $metaKey = $meta->meta_key;

	                        // Embroidery base metas keep the original position names directly.
	                        if (in_array($metaKey, ['front', 'back', 'sleeve_left', 'sleeve_right', 'neck', 'wrap'])) {
	                            $position = $metaKey;
                                if (!isset($designsByPosition[$position])) {
                                    $designsByPosition[$position] = $this->makeTrackDesignPositionPayload(
                                        $position,
                                        $workflowsByPosition[$position] ?? []
                                    );
                                }

	                            $designsByPosition[$position]['embroidery_type'] = $meta->embroidery_type ?? 'standard';
	                            continue;
	                        }

                            // Tumbler/print image metas are stored as front_image / wrap_image.
                            if (in_array($metaKey, ['front_image', 'wrap_image'])) {
                                $position = str_replace('_image', '', $metaKey);

                                if (!isset($designsByPosition[$position])) {
                                    $designsByPosition[$position] = $this->makeTrackDesignPositionPayload(
                                        $position,
                                        $workflowsByPosition[$position] ?? []
                                    );
                                }

                                $designsByPosition[$position]['pdf_url'] = $meta->meta_value;
                                continue;
                            }

	                        // Check if this is a related file meta - only process json for stitch data
	                        // Pattern: (front|back|sleeve_left|sleeve_right|neck|wrap)_json
	                        if (preg_match('/^(front|back|sleeve_left|sleeve_right|neck|wrap)_json$/', $metaKey, $matches)) {
	                            $position = $matches[1];

	                            if (!isset($designsByPosition[$position])) {
                                    $designsByPosition[$position] = $this->makeTrackDesignPositionPayload(
                                        $position,
                                        $workflowsByPosition[$position] ?? []
                                    );
	                            }

                            $designsByPosition[$position]['json_url'] = $meta->meta_value;

                            // Fetch PES JSON data from URL
                            try {
                                $jsonResponse = \Illuminate\Support\Facades\Http::timeout(3)->get($meta->meta_value);
                                if ($jsonResponse->successful()) {
                                    $pesData = $jsonResponse->json();
                                    if (isset($pesData['file_info'])) {
                                        $designsByPosition[$position]['stitch_count'] = $pesData['file_info']['stitch_count'] ?? null;
                                        // Ten file thiet ke goc (EMB o luong EMB) — man Track hien o tieu de vi tri.
                                        $designsByPosition[$position]['design_filename'] = $pesData['file_info']['filename'] ?? null;
                                        $designsByPosition[$position]['width_mm'] = $pesData['file_info']['width_mm'] ?? null;
                                        $designsByPosition[$position]['height_mm'] = $pesData['file_info']['height_mm'] ?? null;
                                        $designsByPosition[$position]['color_count'] = $pesData['file_info']['color_count'] ?? null;
                                    }
                                    if (isset($pesData['needle_assignment']['assignments'])) {
                                        $designsByPosition[$position]['needle_assignment'] = $pesData['needle_assignment']['assignments'];
                                    }
                                    if (isset($pesData['colors'])) {
                                        $designsByPosition[$position]['colors'] = $pesData['colors'];
                                    }
                                }
                            } catch (\Exception $e) {
                                \Illuminate\Support\Facades\Log::warning('Failed to fetch PES JSON', [
                                    'url' => $meta->meta_value,
                                    'error' => $e->getMessage()
                                ]);
                            }
                        }

	                        // Handle PDF files: (front|back|sleeve_left|sleeve_right|neck|wrap)_pdf
	                        if (preg_match('/^(front|back|sleeve_left|sleeve_right|neck|wrap)_pdf$/', $metaKey, $matches)) {
	                            $position = $matches[1];

	                            if (!isset($designsByPosition[$position])) {
                                    $designsByPosition[$position] = $this->makeTrackDesignPositionPayload(
                                        $position,
                                        $workflowsByPosition[$position] ?? []
                                    );
	                            }

	                            $designsByPosition[$position]['pdf_url'] = $meta->meta_value;
	                        }
	                    }

	                    // Generate color image URLs with multiple naming variants for fallback
                        $variantStyle = $variant?->style ?? $variant?->product?->style;
	                    $styleShort = $this->getStyleShortCode($variantStyle);
	                    $color = $variant?->color;
                    $colorImages = [];

                    if ($styleShort && $color) {
                        $baseUrl = "https://lemiex-fulfillment.s3.us-east-005.backblazeb2.com/mockup_product/{$styleShort}";

                        // Generate multiple variants for color naming
                        $colorVariants = [
                            str_replace(' ', '+', ucwords(strtolower($color))),     // Forest+Green
                            str_replace(' ', '+', strtolower($color)),               // forest+green
                            str_replace(' ', '+', ucfirst(strtolower($color))),      // Forest+green
                            str_replace(' ', '+', $color),                           // Original case
                        ];

                        // Remove duplicates and create URLs
                        $colorVariants = array_unique($colorVariants);
                        foreach ($colorVariants as $colorName) {
                            $colorImages[] = "{$baseUrl}/{$colorName}.jpg";
                        }
                    }

                    // Primary color image (first variant)
                    $colorImage = !empty($colorImages) ? $colorImages[0] : null;

                    return [
                        'id' => $item->id,
                        'quantity' => (int) $item->quantity,
                        'price' => (float) ($item->price ?? 0),
                        'status' => (bool) $item->status,
                        'note' => $item->note,
                        'mockup' => $item->mockup,
                        'mockup_back' => $item->mockup_back,
                        'product' => [
	                            'variant_id' => $item->variant_id,
                    // Hinh thuc trang tri cua rieng item — giao dien dua vao day
                    // de quyet dinh hien o file thiet ke kieu nao.
                    'method' => $item->method,
	                            'product_name' => $item->product_name,
	                            'size' => $variant?->size ?? 'Unknown',
	                            'color' => $variant?->color ?? 'Unknown',
	                            'style' => $variantStyle ?? 'Unknown',
	                            'stock' => $variant?->stock ?? 0,
	                            'sku' => $variant?->sku ?? 'Unknown',
	                            // Anh cua RIENG bien the (product_variants.url_mockup).
	                            // Uu tien hon color_image — color_image la anh suy ra
	                            // tu style+mau nen ca chuc bien the dung chung mot tam.
	                            'url_mockup' => $variant?->url_mockup ?: null,
	                            'color_image' => $colorImage,
                            'color_images' => $colorImages,  // Array of fallback URLs
                        ],
                        'designs' => array_values($designsByPosition),
                        'track_report_ticket' => $this->formatTrackReportTicket(
                            $order->supports->firstWhere('order_item_id', $item->id)
                        ),
                    ];
                })->toArray();

                $availableStatuses = $this->getAvailableStatuses();
                $totalQuantity = (int) OrderItem::where('order_id', $orderId)->sum('quantity');

                $result = [
                    'order' => $orderData,
                    'items' => $itemsData,
                    'available_statuses' => $availableStatuses,
                    'total_quantity' => $totalQuantity,
                    'pagination' => [
                        'current_page' => $currentPage,
                        'per_page' => 1,
                        'total' => $totalItems,
                        'last_page' => $totalItems,
                    ],
                ];

                // Add current_item info when item is found
                if ($targetItem) {
                    $result['current_item'] = [
                        'order_stt' => $order->order_stt,
                        'item_id' => $targetItem->id,
                        'item_stt' => $currentPage,
                        'product_name' => $targetItem->product_name,
                        'estimated_delivery' => $order->created_at?->addDays(7)->format('Y-m-d'),
                        'qr_code' => $targetItem->metas()->where('meta_key', 'special_design_qr')->first()?->meta_value,
                        'mockup' => $targetItem->mockup,
                        'mockup_back' => $targetItem->mockup_back
                    ];
                }

                return $result;
            });

            if ($data === null) {
                return response()->json([
                    'code' => HttpCode::NOT_FOUND,
                    'status' => false,
                    'message' => ResponseMessage::ITEM_NOT_FOUND
                ], HttpCode::NOT_FOUND);
            }

            $trackReportTickets = Support::query()
                ->select(['id', 'user_id', 'order_id', 'order_item_id', 'type', 'subject', 'status'])
                ->where('order_id', $orderId)
                ->where('order_item_id', $selectedItemId)
                ->whereNotNull('order_item_id')
                ->where('type', 'track_report')
                ->latest('id')
                ->get()
                ->unique('order_item_id')
                ->keyBy('order_item_id');

            $currentUser = $request->user();
            $currentUser?->loadMissing('role');
            $canSeeAllTrackReports = ($currentUser?->role?->name ?? null) === UserRole::all()[UserRole::ADMIN];

            $data['items'] = collect($data['items'] ?? [])
                ->map(function ($item) use ($trackReportTickets, $currentUser, $canSeeAllTrackReports) {
                    $ticket = $trackReportTickets->get($item['id'] ?? null);
                    if (
                        $ticket
                        && !$canSeeAllTrackReports
                        && (!$currentUser || (int) $ticket->user_id !== (int) $currentUser->id)
                    ) {
                        $ticket = null;
                    }

                    $item['track_report_ticket'] = $this->formatTrackReportTicket($ticket);
                    return $item;
                })
                ->values()
                ->all();

            $remakesByItem = OrderItemRemake::with(['operator:id,username', 'reporter:id,username'])
                ->where('order_id', $orderId)
                ->where('order_item_id', $selectedItemId)
                ->latest('id')
                ->get()
                ->groupBy('order_item_id');

            $data['items'] = collect($data['items'])
                ->map(function ($item) use ($remakesByItem) {
                    $item['remakes'] = $remakesByItem
                        ->get($item['id'], collect())
                        ->map(fn ($remake) => OrderItemRemakeController::formatRemake($remake))
                        ->values()
                        ->all();
                    return $item;
                })
                ->values()
                ->all();

            return response()->json([
                'success' => true,
                'data' => $data
            ], 200);
        } catch (\Illuminate\Database\Eloquent\ModelNotFoundException $e) {
            return response()->json([
                'code' => HttpCode::NOT_FOUND,
                'status' => false,
                'message' => ResponseMessage::ORDER_NOT_FOUND
            ], HttpCode::NOT_FOUND);
        } catch (\Exception $e) {
            Log::error('Failed to track order', [
                'order_id' => $orderId,
                'error' => $e->getMessage()
            ]);

            return response()->json([
                'code' => HttpCode::SERVER_ERROR,
                'status' => false,
                'message' => ResponseMessage::ORDER_TRACK_FAILED
            ], HttpCode::SERVER_ERROR);
        }
    }

    private function makeTrackDesignPositionPayload(string $position, array $positionWorkflows = []): array
    {
        return [
            'position' => $position,
            'pdf_url' => null,
            'json_url' => null,
            'status' => $positionWorkflows['staff'] ?? 0,
            'qc_status' => $positionWorkflows['qc'] ?? 0,
            'packing_status' => $positionWorkflows['packing'] ?? 0,
            'shipout_status' => $positionWorkflows['shipout'] ?? 0,
            'stitch_count' => null,
            'width_mm' => null,
            'height_mm' => null,
            'color_count' => null,
            'needle_assignment' => null,
            'colors' => null,
            'embroidery_type' => 'standard',
        ];
    }

    private function formatTrackReportTicket($ticket): ?array
    {
        if (!$ticket) {
            return null;
        }

        return [
            'id' => $ticket->id,
            'subject' => $ticket->subject,
            'type' => $ticket->type ?? 'track_report',
            'status' => (int) $ticket->status,
            'order_item_id' => $ticket->order_item_id,
        ];
    }

    private function getTrackableTrackPositionsFromMetas($metas): array
    {
        return collect($metas)
            ->map(fn($meta) => $this->extractTrackableTrackPosition($meta->meta_key))
            ->filter()
            ->unique()
            ->values()
            ->all();
    }

    private function extractTrackableTrackPosition(string $metaKey): ?string
    {
        if (in_array($metaKey, ['front', 'back', 'sleeve_left', 'sleeve_right', 'neck', 'wrap'])) {
            return $metaKey;
        }

        if (in_array($metaKey, ['front_image', 'wrap_image'])) {
            return str_replace('_image', '', $metaKey);
        }

        if (preg_match('/^(front|back|sleeve_left|sleeve_right|neck|wrap)_(pdf|json|dst|emb)$/', $metaKey, $matches)) {
            return $matches[1];
        }

        return null;
    }

    /**
     * Get status text from number or string
     */
    protected function getStatusText($status): string
    {
        // If already a string, return as is
        if (is_string($status)) {
            return $status;
        }

        // Convert number to string
        return match ((int)$status) {
            0 => 'new_order',
            1 => 'producing',
            2 => 'quality_check',
            3 => 'ready_to_ship',
            8 => 'shipped',
            9 => 'return_to_support',
            10 => 'cancelled',
            11 => 'delivered',
            default => 'unknown'
        };
    }

    /**
     * Get style short code from full style name
     * Maps: T-Shirt -> TS, Sweatshirt -> SW, Hoodie -> HD, Tank Top -> TC
     */
    protected function getStyleShortCode(?string $style): ?string
    {
        if (!$style) {
            return null;
        }

        $styleMap = [
            // Distinct cuts that share a base garment but need their own mockup folder.
            // Must stay ABOVE the generic 'Tank'/'tee' fallbacks so they win the match.
            'Baby Tee' => 'BT',
            'Racer Tank' => 'RT',
            'Spaghetti Tank' => 'ST',
            'Quarter Zip' => 'QZ',
            'Quarter-Zip' => 'QZ',

            'T-Shirt' => 'TS',
            'Tshirt' => 'TS',
            'T Shirt' => 'TS',
            'Sweatshirt' => 'SW',
            'Sweat Shirt' => 'SW',
            'Hoodie' => 'HD',
            'Tank Top' => 'TC',
            'Tanktop' => 'TC',
            'Tank' => 'TC',
            'Comfort Color' => 'CC',
            'Comfort Colors' => 'CC',
            'CC' => 'CC',
        ];

        // Try exact match first
        if (isset($styleMap[$style])) {
            return $styleMap[$style];
        }

        // Try case-insensitive match
        $styleLower = strtolower($style);
        foreach ($styleMap as $key => $value) {
            if (strtolower($key) === $styleLower) {
                return $value;
            }
        }

        // Try partial match
        if (stripos($style, 'shirt') !== false && stripos($style, 'sweat') !== false) {
            return 'SW';
        }
        if (stripos($style, 'hoodie') !== false || stripos($style, 'hood') !== false) {
            return 'HD';
        }
        if (stripos($style, 'tank') !== false) {
            return 'TC';
        }
        if (stripos($style, 'shirt') !== false || stripos($style, 'tee') !== false) {
            return 'TS';
        }

        return null;
    }

    /**
     * Get available statuses
     */
    protected function getAvailableStatuses(): array
    {
        return [
            "0" => "new_order",
            "1" => "producing",
            "8" => "shipped",
            "9" => "return_to_support",
            "10" => "cancelled",
            "11" => "delivered"
        ];
    }

    /**
     * Generate DST filename from meta key
     */
    protected function generateDstFileName(string $metaKey): string
    {
        $position = str_replace(['_pdf', '_emb'], '', $metaKey);
        return $position . '_design.dst';
    }

    /**
     * Get order by ID with full details
     */
    public function getOrderById($id): JsonResponse
    {
        try {
            // Get current user
            $user = Auth::user();
            $userRole = $user->role->name ?? null;

            // Build query with full relationships
            $order = Order::with([
                'seller:id,username,email,role_id',
                'seller.role:id,name',
                'seller.profile:user_id,private_seller,first_name,last_name,wallet_balance',
                'seller.profile.tier:id,tier_id,name',
                'store:id,name,api_key',
                'items:id,order_id,variant_id,method,external_item_id,product_name,quantity,price,mockup,mockup_back,note,status,sides',
                'items.metas:id,order_item_id,meta_key,meta_value,switch,color_count,manual_stitch_count,embroidery_type,embroidery_color,print_size',
                'items.productions:id,order_item_id,status,quantity',
                'items.productVariant:id,variant_id,product_id,style,color,size,sku',
                'items.productVariant.product:id,mockup,name',
                'tracking:id,order_id,tracking_id,status,service,method,total_day,update_time',
                'orderPanel:id,order_id,print_cost,shipping_cost,priority_fee,extra_fee,refund_fee,embroidery_fee,no_design_fee,total_cost',
            ])
                ->withCount(['items', 'items as total_quantity' => function ($query) {
                    $query->select(DB::raw('SUM(quantity)'));
                }])
                ->findOrFail($id);

            // Check permission: Seller sees own; SellerPartner sees panel members; others see all
            $roleMap = UserRole::all();
            $visibleSellerIds = \App\Models\Panel::visibleSellerIdsFor($user);
            if ($visibleSellerIds !== null && !in_array($order->seller_id, $visibleSellerIds)) {
                return response()->json([
                    'code' => HttpCode::FORBIDDEN,
                    'status' => false,
                    'message' => ResponseMessage::ORDER_PERMISSION_DENIED
                ], HttpCode::FORBIDDEN);
            }

            // Transform order data based on role (reuse transform logic from list)
            $productionStatuses = $order->items->flatMap(function ($item) {
                return $item->productions->pluck('status');
            })->unique()->values()->toArray();

            $baseData = [
                'id' => $order->id,
                'ref_id' => $order->ref_id,
                'order_stt' => $order->order_stt,
                'order_type' => $order->order_type,
                'status' => $order->fulfill_status,
                'fulfill_status' => $order->fulfill_status,
                'payment_status' => $order->payment_status,
            ];

            // Transform based on role
            $roleMap = UserRole::all();
            $transformedOrder = match ($userRole) {
                $roleMap[UserRole::ADMIN] => $this->transformForAdmin($order, $baseData, $productionStatuses),
                $roleMap[UserRole::HR] => $this->transformForAdmin($order, $baseData, $productionStatuses),
                $roleMap[UserRole::STAFF] => $this->transformForStaff($order, $baseData, $productionStatuses),
                $roleMap[UserRole::SELLER] => $this->transformForSeller($order, $baseData, $productionStatuses),
                default => $this->transformForSeller($order, $baseData, $productionStatuses)
            };

            return response()->json([
                'code' => HttpCode::SUCCESS,
                'status' => true,
                'message' => ResponseMessage::SUCCESS,
                'data' => $transformedOrder
            ], HttpCode::SUCCESS);
        } catch (\Illuminate\Database\Eloquent\ModelNotFoundException $e) {
            Log::error('Order not found', [
                'order_id' => $id,
                'error' => $e->getMessage()
            ]);
            return response()->json([
                'code' => HttpCode::NOT_FOUND,
                'status' => false,
                'message' => ResponseMessage::ORDER_NOT_FOUND
            ], HttpCode::NOT_FOUND);
        } catch (\Exception $e) {
            Log::error('Failed to get order by ID', [
                'order_id' => $id,
                'error' => $e->getMessage()
            ]);

            return response()->json([
                'code' => HttpCode::SERVER_ERROR,
                'status' => false,
                'message' => ResponseMessage::ORDER_RETRIEVED_FAILED,
                'error' => config('app.debug') ? $e->getMessage() : null
            ], HttpCode::SERVER_ERROR);
        }
    }

    /**
     * Get order timeline
     */
    public function getOrderTimeline($id): JsonResponse
    {
        try {
            // Get current user
            $user = Auth::user();
            $userRole = $user->role->name ?? null;

            // Find order
            $order = Order::findOrFail($id);

            // Check permission: Seller sees own; SellerPartner sees panel members; others see all
            $roleMap = UserRole::all();
            $visibleSellerIds = \App\Models\Panel::visibleSellerIdsFor($user);
            if ($visibleSellerIds !== null && !in_array($order->seller_id, $visibleSellerIds)) {
                return response()->json([
                    'code' => HttpCode::FORBIDDEN,
                    'status' => false,
                    'message' => ResponseMessage::ORDER_TIMELINE_PERMISSION_DENIED
                ], HttpCode::FORBIDDEN);
            }

            // Get timeline events
            $timeline = Timeline::where('object', 'order')
                ->where('object_id', $id)
                ->orderBy('created_at', 'desc')
                ->get()
                ->map(function ($event) {
                    return [
                        'id' => $event->id,
                        'action' => $event->action,
                        'note' => $event->note,
                        'created_at' => $event->created_at?->toIso8601String(),
                        'created_at_formatted' => $event->created_at?->format('M d, Y H:i:s'),
                        'updated_at' => $event->updated_at?->toIso8601String(),
                        'updated_at_formatted' => $event->updated_at?->format('M d, Y H:i:s'),
                    ];
                });

            return response()->json([
                'code' => HttpCode::SUCCESS,
                'status' => true,
                'message' => ResponseMessage::SUCCESS,
                'data' => [
                    'order_id' => $id,
                    'order_stt' => $order->order_stt,
                    'timeline' => $timeline
                ]
            ], HttpCode::SUCCESS);
        } catch (\Illuminate\Database\Eloquent\ModelNotFoundException $e) {
            return response()->json([
                'code' => HttpCode::NOT_FOUND,
                'status' => false,
                'message' => ResponseMessage::ORDER_NOT_FOUND
            ], HttpCode::NOT_FOUND);
        } catch (\Exception $e) {
            Log::error('Failed to get order timeline', [
                'order_id' => $id,
                'error' => $e->getMessage()
            ]);

            return response()->json([
                'code' => HttpCode::SERVER_ERROR,
                'status' => false,
                'message' => ResponseMessage::ORDER_TIMELINE_RETRIEVED_FAILED,
                'error' => config('app.debug') ? $e->getMessage() : null
            ], HttpCode::SERVER_ERROR);
        }
    }

    /**
     * Update label for order (from external service)
     * Carrier types: 0 = USPS, 1 = FedEx, 2 = UPS
     */
    public function updateLabel(Request $request): JsonResponse
    {
        Log::info('[updateLabel] Incoming request', [
            'id' => $request->id ?? null,
            'status' => $request->status ?? null,
            'fedex' => $request->fedex ?? null,
        ]);

        $orderId = $request->id;

        try {
            Log::info('[updateLabel] Start validation', [
                'order_id' => $request->id,
            ]);

            $validated = $request->validate([
                'id' => 'required|integer|exists:orders,id',
                'link' => 'required|url',
                'status' => 'required|in:success,failed,error',
                'tracking_id' => 'required|string|max:255',
                'fedex' => 'required|integer|in:0,1,2',
            ]);

            // $validated['tracking_id'] = (int)$validated['tracking_id'];

            Log::info('[updateLabel] Validation passed', $validated);

            Log::info('[updateLabel] Finding order', [
                'order_id' => $validated['id'],
            ]);

            $order = Order::findOrFail($validated['id']);

            Log::info('[updateLabel] Order found', [
                'order_id' => $order->id,
                'current_note' => $order->note,
            ]);

            if ($validated['status'] === 'error') {
                Log::warning('[updateLabel] Status error - no update', [
                    'order_id' => $order->id,
                ]);

                return response()->json([
                    'code' => HttpCode::SUCCESS,
                    'status' => true,
                    'message' => ResponseMessage::LABEL_NO_CHANGES,
                ], HttpCode::SUCCESS);
            }

            if ($validated['fedex'] > 0 && empty($order->note)) {
                Log::info('[updateLabel] Non-USPS carrier', [
                    'order_id' => $order->id,
                    'carrier' => $this->getCarrierName($validated['fedex']),
                ]);

                $this->handleNonUspsCarrier($order, $validated);

                Log::info('[updateLabel] Non-USPS handled', [
                    'order_id' => $order->id,
                ]);

                return response()->json([
                    'code' => HttpCode::SUCCESS,
                    'status' => true,
                    'message' => ResponseMessage::LABEL_UPDATED,
                    'data' => $order->fresh(),
                ], HttpCode::SUCCESS);
            }

            Log::info('[updateLabel] Standard update', [
                'order_id' => $order->id,
                'convert_label' => $validated['link'],
                'tracking_id' => $validated['tracking_id'],
            ]);

            $order->update([
                'convert_label' => $validated['link'],
                'tracking_id' => $validated['tracking_id'],
            ]);

            // Create timeline for update label
            Timeline::create([
                'object' => 'order',
                'object_id' => $order->id,
                'owner_id' => null,
                'action' => 'update label',
                'note' => "Label updated for order #{$order->order_stt} - Tracking: {$validated['tracking_id']}",
            ]);

            Log::info('[updateLabel] Update success', [
                'order_id' => $order->id,
                'carrier' => $this->getCarrierName($validated['fedex']),
            ]);

            return response()->json([
                'code' => HttpCode::SUCCESS,
                'status' => true,
                'message' => ResponseMessage::LABEL_UPDATED,
                'data' => $order->fresh(),
            ], HttpCode::SUCCESS);
        } catch (\Illuminate\Validation\ValidationException $e) {
            Log::warning('[updateLabel] Validation failed', [
                'order_id' => $orderId,
                'errors' => $e->errors(),
            ]);

            return response()->json([
                'code' => HttpCode::VALIDATION_ERROR,
                'status' => false,
                'message' => ResponseMessage::VALIDATION_FAILED,
                'errors' => $e->errors(),
            ], HttpCode::VALIDATION_ERROR);
        } catch (\Exception $e) {
            Log::error('[updateLabel] Exception', [
                'order_id' => $orderId,
                'message' => $e->getMessage(),
                'trace' => config('app.debug') ? $e->getTraceAsString() : null,
            ]);

            return response()->json([
                'code' => HttpCode::SERVER_ERROR,
                'status' => false,
                'message' => ResponseMessage::LABEL_UPDATE_FAILED,
                'error' => config('app.debug') ? $e->getMessage() : null,
            ], HttpCode::SERVER_ERROR);
        }
    }

    /**
     * Handle non-USPS carriers (FedEx/UPS) - put order on hold and create ticket
     */
    private function handleNonUspsCarrier(Order $order, array $data): void
    {
        $carrierName = $this->getCarrierName($data['fedex']);
        $noteMessage = "Label is {$carrierName}";

        $order->update([
            'convert_label' => $data['link'],
            'fulfill_status' => OrderFulfillStatus::ON_HOLD,
            'note' => $noteMessage,
            'tracking_id' => $data['tracking_id'],
        ]);

        // Create timeline for update label (non-USPS)
        Timeline::create([
            'object' => 'order',
            'object_id' => $order->id,
            'owner_id' => null,
            'action' => 'update label',
            'note' => "Label updated ({$carrierName}) for order #{$order->order_stt} - Tracking: {$data['tracking_id']} - On Hold",
        ]);

        // Create support ticket for non-USPS carrier
        $ticketData = [
            'order_id' => $order->id,
            'subject' => $noteMessage,
            'status' => 0,
        ];

        $systemUser = User::find(1);
        $supportService = new SupportService();
        $supportService->createTicket($ticketData, $systemUser, null);

        Log::info('Non-USPS carrier detected, ticket created', [
            'order_id' => $order->id,
            'carrier' => $carrierName,
        ]);
    }

    /**
     * Get carrier name from fedex code
     */
    private function getCarrierName(int $code): string
    {
        return match ($code) {
            1 => 'FedEx',
            2 => 'UPS',
            default => 'USPS',
        };
    }

    /**
     * Post label to conversion service
     */
    public function postLabel(Request $request): JsonResponse
    {
        try {
            $request->validate([
                'id' => 'required|integer|exists:orders,id',
            ]);

            $order = Order::findOrFail($request->input('id'));
            $result = ProcessOrderLabelShip::postLabelConvert($order);

            if ($result->status() !== HttpCode::SUCCESS) {
                Log::error('Label post failed', [
                    'order_id' => $order->id,
                    'response_status' => $result->status(),
                ]);

                return response()->json([
                    'code' => HttpCode::SERVER_ERROR,
                    'status' => false,
                    'message' => ResponseMessage::LABEL_POST_FAILED,
                ], HttpCode::SERVER_ERROR);
            }

            return response()->json([
                'code' => HttpCode::SUCCESS,
                'status' => true,
                'message' => ResponseMessage::LABEL_POST_SUCCESS,
            ], HttpCode::SUCCESS);
        } catch (\Exception $e) {
            Log::error('Failed to post label', [
                'order_id' => $request->input('id'),
                'error' => $e->getMessage(),
            ]);

            return response()->json([
                'code' => HttpCode::SERVER_ERROR,
                'status' => false,
                'message' => ResponseMessage::LABEL_POST_FAILED,
                'error' => config('app.debug') ? $e->getMessage() : null,
            ], HttpCode::SERVER_ERROR);
        }
    }

    /**
     * Update order items - compare and update only changed items
     */
    protected function updateOrderItems(Order $order, array $lineItems, $user): void
    {
        try {
            $existingItems = $order->items->keyBy('id');
            $updatedItemIds = [];

            foreach ($lineItems as $itemData) {
                // If item has ID, update existing item
                if (isset($itemData['id']) && $existingItems->has($itemData['id'])) {
                    $item = $existingItems->get($itemData['id']);
                    $itemChanges = [];

                    // Check quantity change
                    if (isset($itemData['quantity']) && $itemData['quantity'] != $item->quantity) {
                        $itemChanges['quantity'] = [
                            'old' => $item->quantity,
                            'new' => $itemData['quantity']
                        ];
                        $item->quantity = $itemData['quantity'];
                    }

                    // Hinh thuc trang tri: giai lai theo dung quy tac luc tao don.
                    // Quan trong khi seller doi bien the sang san pham khac kenh —
                    // truoc day item giu nguyen method cu, dan den dinh gia sai
                    // kenh va dieu sai xuong xuong san xuat.
                    $variantMoi = $itemData['variant_id'] ?? $item->variant_id;
                    $nhan = ProductDecorationMethod::labelsByVariant([$variantMoi])[(string) $variantMoi] ?? [];
                    if (count($nhan) === 1) {
                        $methodMoi = $nhan[0];                       // san pham mot nhan: nhan do la su that
                    } elseif (in_array($itemData['method'] ?? null, ProductCategoryType::all(), true)) {
                        $methodMoi = $itemData['method'];            // san pham hai nhan: theo payload
                    } else {
                        $methodMoi = $item->method;                  // khong noi gi thi giu nguyen
                    }
                    if ($methodMoi !== $item->method) {
                        $itemChanges['method'] = ['old' => $item->method, 'new' => $methodMoi];
                        $item->method = $methodMoi;
                    }

                    // Check product change
                    if (isset($itemData['variant_id']) && $itemData['variant_id'] != $item->variant_id) {
                        $itemChanges['variant_id'] = [
                            'old' => $item->variant_id,
                            'new' => $itemData['variant_id']
                        ];
                        $item->variant_id = $itemData['variant_id'];
                    }

                    // Save if changed
                    if (!empty($itemChanges)) {
                        $item->save();

                        Log::info('Order item updated', [
                            'order_id' => $order->id,
                            'item_id' => $item->id,
                            'changes' => $itemChanges
                        ]);
                    }

                    $updatedItemIds[] = $item->id;
                } else {
                    // New item - create it
                    // Note: This is simplified, you may want to add full item creation logic
                    Log::info('New item detected in update', [
                        'order_id' => $order->id,
                        'item_data' => $itemData
                    ]);
                }
            }

            // Optional: Delete items that are not in the update request
            // $itemsToDelete = $existingItems->keys()->diff($updatedItemIds);
            // OrderItem::whereIn('id', $itemsToDelete)->delete();

        } catch (\Exception $e) {
            Log::error('Failed to update order items', [
                'order_id' => $order->id,
                'error' => $e->getMessage()
            ]);
        }
    }

    /**
     * Proxy download for images/files to avoid CORS issues
     * Supports QR codes, images from external domains
     */
    public function proxyDownload(Request $request)
    {
        try {
            $url = $request->query('url');
            $filename = $request->query('filename', 'download.png');

            if (!$url) {
                return response()->json([
                    'success' => false,
                    'message' => 'URL is required'
                ], 400);
            }

            // Validate URL is from allowed domains
            $allowedDomains = [
                'job3.pressify.us',
                'backblazeb2.com', // Matches all subdomains like s3.us-east-005.backblazeb2.com
                'lemiex.us',
                'manage.lemiex.us',
                'pressify.us',
            ];

            $parsedUrl = parse_url($url);
            $host = $parsedUrl['host'] ?? '';

            $isAllowed = false;
            foreach ($allowedDomains as $domain) {
                if (str_contains($host, $domain)) {
                    $isAllowed = true;
                    break;
                }
            }

            if (!$isAllowed) {
                return response()->json([
                    'success' => false,
                    'message' => 'Domain not allowed: ' . $host
                ], 403);
            }

            // Fetch the file
            $client = new \GuzzleHttp\Client();
            $response = $client->get($url, [
                'timeout' => 30,
                'headers' => [
                    'Accept' => 'image/*,*/*',
                    'User-Agent' => 'Laravel-OrderSystem/1.0',
                ]
            ]);

            $contentType = $response->getHeaderLine('Content-Type') ?: 'application/octet-stream';
            $body = $response->getBody()->getContents();

            return response($body, 200)
                ->header('Content-Type', $contentType)
                ->header('Content-Disposition', 'attachment; filename="' . $filename . '"')
                ->header('Access-Control-Allow-Origin', '*')
                ->header('Cache-Control', 'public, max-age=86400');
        } catch (\Exception $e) {
            Log::error('Failed to proxy download', [
                'url' => $url ?? 'N/A',
                'error' => $e->getMessage()
            ]);

            return response()->json([
                'success' => false,
                'message' => 'Failed to download file'
            ], 500);
        }
    }

    /**
     * Proxy shipping label PDF to avoid CORS issues
     */
    public function proxyShippingLabel(Request $request)
    {
        try {
            $url = $request->query('url');

            if (!$url) {
                return response()->json([
                    'success' => false,
                    'message' => 'URL is required'
                ], 400);
            }

            // Validate URL is from allowed domains
            $allowedDomains = [
                'api.shipengine.com',
                'shipengine.com',
            ];

            $parsedUrl = parse_url($url);
            $host = $parsedUrl['host'] ?? '';

            $isAllowed = false;
            foreach ($allowedDomains as $domain) {
                if (str_contains($host, $domain)) {
                    $isAllowed = true;
                    break;
                }
            }

            if (!$isAllowed) {
                return response()->json([
                    'success' => false,
                    'message' => 'Domain not allowed'
                ], 403);
            }

            // Fetch the PDF
            $client = new \GuzzleHttp\Client();
            $response = $client->get($url, [
                'timeout' => 30,
                'headers' => [
                    'Accept' => 'application/pdf',
                ]
            ]);

            $contentType = $response->getHeaderLine('Content-Type') ?: 'application/pdf';
            $body = $response->getBody()->getContents();

            return response($body, 200)
                ->header('Content-Type', $contentType)
                ->header('Content-Disposition', 'inline; filename="shipping-label.pdf"')
                ->header('Access-Control-Allow-Origin', '*');
        } catch (\Exception $e) {
            Log::error('Failed to proxy shipping label', [
                'url' => $url ?? 'N/A',
                'error' => $e->getMessage()
            ]);

            return response()->json([
                'success' => false,
                'message' => 'Failed to fetch shipping label'
            ], 500);
        }
    }

    /**
     * Them san pham cho don RONG (tao loi, chua co item) ngay tren form sua don.
     * Dung lai dung luong tao don: cung quy tac line_items cua seller ship, cung
     * 4 lop kiem tra (quyen san pham, hinh thuc, gia theo hang, kho in), roi
     * day job tao item / tinh gia / convert PES nhu luc tao don moi.
     */
    public function addItemsToEmptyOrder(Request $request, $id): JsonResponse
    {
        $loi = fn (string $msg, int $code) => response()->json([
            'code' => $code,
            'status' => false,
            'message' => $msg,
        ], $code);

        $order = Order::with('store.user.profile')->find($id);
        if (!$order) {
            return $loi('Order not found', HttpCode::NOT_FOUND);
        }

        $user = auth('jwt')->user();
        $role = $user?->role?->name;
        $laSeller = in_array($role, UserRole::sellerRoleNames(), true);
        if (!$laSeller && !in_array($role, ['Admin', 'Staff', 'HR'], true)) {
            return $loi('You are not allowed to edit this order', HttpCode::FORBIDDEN);
        }
        if ($laSeller && (int) $order->seller_id !== (int) $user->id) {
            return $loi('You can only edit your own orders', HttpCode::FORBIDDEN);
        }

        if ($order->items()->exists()) {
            return $loi('Order already has items. Edit the existing items instead.', HttpCode::BAD_REQUEST);
        }
        if ($order->payment_status === OrderPaymentStatus::PAID) {
            return $loi('Order is already paid', HttpCode::BAD_REQUEST);
        }
        if ($order->processing_status === 'processing') {
            return $loi('Order is being processed, please wait', HttpCode::CONFLICT);
        }
        if (!in_array($order->fulfill_status, [OrderFulfillStatus::NEW_ORDER, OrderFulfillStatus::ON_HOLD], true)) {
            return $loi('Items can only be added to new_order / on_hold orders. Current: ' . $order->fulfill_status, HttpCode::BAD_REQUEST);
        }
        if ($order->order_type !== OrderType::SHIRT) {
            return $loi('Adding items is only supported for shirt orders', HttpCode::BAD_REQUEST);
        }
        $laLabelShip = $order->shipping_flow === Order::FLOW_SELLER_PROVIDED;
        if ($laLabelShip && empty($order->shipping_label)) {
            return $loi('Order has no shipping label. Add the label first.', HttpCode::BAD_REQUEST);
        }
        if (!$order->store || !$order->store->user) {
            return $loi('Order store / seller not found', HttpCode::BAD_REQUEST);
        }

        // Cung quy tac line_items + kiem tra mockup/vi tri nhu khi tao don seller ship
        $mau = \App\Http\Requests\CreateOrderSellerShopRequest::create('/', 'POST', [
            'line_items' => $request->input('line_items', []),
        ]);
        $mau->chuanHoaTruongDon(); // kieu theu / kho ve gia tri chuan nhu khi tao don
        $rules = array_filter(
            $mau->rules(),
            fn ($key) => str_starts_with($key, 'line_items'),
            ARRAY_FILTER_USE_KEY
        );
        $messages = array_filter(
            $mau->messages(),
            fn ($key) => str_starts_with($key, 'line_items'),
            ARRAY_FILTER_USE_KEY
        );
        $validator = \Illuminate\Support\Facades\Validator::make($mau->all(), $rules, $messages);
        $mau->withValidator($validator);
        if ($validator->fails()) {
            return response()->json([
                'code' => HttpCode::BAD_REQUEST,
                'status' => false,
                'message' => 'Validation failed',
                'errors' => $validator->errors(),
            ], HttpCode::BAD_REQUEST);
        }
        $lineItems = $validator->validated()['line_items'];

        $tier = (int) ($order->store->user->profile->private_seller ?? 0);
        $itemMethods = $this->resolveItemMethods($lineItems, OrderType::decorationMethod($order->order_type));
        $this->assertSellerCanAccessVariants($lineItems, (int) $order->seller_id);
        $this->assertVariantsSupportMethod($lineItems, $itemMethods);
        $this->assertVariantsPricedForTier($lineItems, $tier, $itemMethods);
        $this->assertPrintSizeSelectedForSeller($lineItems, (int) $order->seller_id, $itemMethods);

        $order->update([
            'processing_status' => 'processing',
            // on_hold chi do lan tao truoc bi loi -> tra ve new_order de chay lai luong binh thuong
            'fulfill_status' => OrderFulfillStatus::NEW_ORDER,
        ]);

        $this->orderService->createTimeline(
            $order,
            'add items',
            ($user->username ?? 'Unknown') . ' added ' . count($lineItems) . ' item(s) to empty order and re-processed it'
        );
        $this->logOrderDesignFiles($order->id, $order->ref_id, $lineItems);

        $job = $laLabelShip ? \App\Jobs\ProcessOrderLabelShip::class : \App\Jobs\ProcessOrderSellerShip::class;
        $job::dispatch($order->id, $lineItems, $tier, $order->store);

        Log::info('Items added to empty order', [
            'order_id' => $order->id,
            'items' => count($lineItems),
            'flow' => $laLabelShip ? 'label_ship' : 'seller_ship',
            'by' => $user->id,
        ]);

        return response()->json([
            'code' => HttpCode::SUCCESS,
            'status' => true,
            'message' => 'Items added. The order is being processed.',
            'data' => ['order_id' => $order->id],
        ], HttpCode::SUCCESS);
    }

    public function updateOrder(UpdateOrderLabelShipRequest $request): JsonResponse
    {
        try {
            $order = $request->getExistingOrder();
            $changedFields = $request->getChangedFields();

            if (!$request->hasChanges()) {
                return response()->json([
                    'code' => HttpCode::SUCCESS,
                    'status' => true,
                    'message' => 'No changes detected',
                    'data' => ['order_id' => $order->id]
                ]);
            }

            // Cung ba lop kiem tra nhu luc TAO don. Truoc day cap nhat khong co
            // lop nao, nen doi bien the sang san pham khac kenh (hoac sang bien
            // the chua co gia o hang cua seller) van lot, roi dinh gia = 0.
            $lineItems = $request->input('line_items');
            if (!$request->boolean('partial_update') && is_array($lineItems) && $lineItems !== []) {
                // Cung nguon voi cho tinh lai gia (dong ~4497)
                $tier = $order->seller?->profile?->private_seller ?? 0;
                $itemMethods = $this->resolveItemMethods(
                    $lineItems,
                    OrderType::decorationMethod($order->order_type)
                );

                $this->assertVariantsSupportMethod($lineItems, $itemMethods);
                $this->assertSellerCanAccessVariants($lineItems, (int) $order->seller_id);
                $this->assertVariantsPricedForTier($lineItems, (int) $tier, $itemMethods);
                $this->assertPrintSizeSelectedForSeller($lineItems, (int) $order->seller_id, $itemMethods);
            }

            $result = $this->orderService->updateOrder($order, $changedFields);

            if (!$result['success']) {
                return response()->json([
                    'code' => HttpCode::SERVER_ERROR,
                    'status' => false,
                    'message' => $result['message'],
                    'error' => $result['error'] ?? null
                ], HttpCode::SERVER_ERROR);
            }

            // Clear tracking cache
            $this->clearTrackOrderCache($order->id);

            return response()->json([
                'code' => HttpCode::SUCCESS,
                'status' => true,
                'message' => $result['message'],
                'data' => $result['data']
            ]);
        } catch (\Illuminate\Http\Exceptions\HttpResponseException $e) {
            // Surface settle/validation errors (e.g. insufficient wallet on a price-raising edit).
            throw $e;
        } catch (\Exception $e) {
            Log::error('Failed to update order', [
                'error' => $e->getMessage()
            ]);

            return response()->json([
                'code' => HttpCode::SERVER_ERROR,
                'status' => false,
                'message' => 'Failed to update order',
                'error' => config('app.debug') ? $e->getMessage() : null
            ], HttpCode::SERVER_ERROR);
        }
    }

    /**
     * Remake PES files for specific order item metas that failed during creation
     */
    public function remakeFile(Request $request): JsonResponse
    {
        $validator = \Illuminate\Support\Facades\Validator::make($request->all(), [
            'order_item_meta_ids' => 'required|array|min:1',
            'order_item_meta_ids.*' => 'required|integer|exists:order_item_metas,id',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'code' => HttpCode::BAD_REQUEST,
                'status' => false,
                'message' => ResponseMessage::VALIDATION_FAILED,
                'errors' => $validator->errors()
            ], HttpCode::BAD_REQUEST);
        }

        try {
            $metaIds = $request->order_item_meta_ids;
            $designPositions = ['front', 'back', 'sleeve_left', 'sleeve_right', 'neck'];

            // Luong EMB: o tick theo mat gui id dong `{mat}_emb` -> doc lai EMB, khong convert PES.
            $embMetas = OrderItemMeta::with('orderItem')
                ->whereIn('id', $metaIds)
                ->whereIn('meta_key', array_map(fn ($p) => $p . '_emb', $designPositions))
                ->get();
            if ($embMetas->isNotEmpty()) {
                if ($embMetas->count() !== count(array_unique($metaIds))) {
                    return response()->json([
                        'code' => HttpCode::BAD_REQUEST,
                        'status' => false,
                        'message' => ResponseMessage::REMAKE_EMB_MIXED
                    ], HttpCode::BAD_REQUEST);
                }

                return $this->remakeEmbTheoMat($embMetas);
            }

            $metas = OrderItemMeta::with('orderItem')
                ->whereIn('id', $metaIds)
                ->whereIn('meta_key', $designPositions)
                ->get();

            if ($metas->isEmpty()) {
                return response()->json([
                    'code' => HttpCode::BAD_REQUEST,
                    'status' => false,
                    'message' => ResponseMessage::REMAKE_NO_DESIGN_FILES
                ], HttpCode::BAD_REQUEST);
            }

            // Check if any meta has PES file (either .pes extension OR Google Drive URL)
            $hasValidFiles = $metas->some(
                fn($meta) =>
                preg_match('/\.pes$/i', $meta->meta_value) ||
                    str_contains($meta->meta_value, 'drive.google.com')
            );

            if (!$hasValidFiles) {
                return response()->json([
                    'code' => HttpCode::BAD_REQUEST,
                    'status' => false,
                    'message' => ResponseMessage::REMAKE_NO_PES_FILES
                ], HttpCode::BAD_REQUEST);
            }

            // Convert URLs to new format before processing
            $pushService = app(\App\Services\PushFileJsonToBackblazeService::class);
            $bucketName = env('B2_BUCKET', 'Lemiex-Fulfillment');

            foreach ($metas as $meta) {
                $orderItem = $meta->orderItem;

                // Get variant details for filename
                $variant = \App\Models\ProductVariant::where('variant_id', $orderItem->variant_id)->first();
                $sStyle = preg_replace('/[^a-zA-Z0-9]/', '', $variant->style ?? 'Unknown');
                $sSize = preg_replace('/[^a-zA-Z0-9]/', '', $variant->size ?? 'Unknown');
                $sColor = preg_replace('/[^a-zA-Z0-9]/', '', $variant->color ?? 'Unknown');

                $newFileName = "{$orderItem->order_id}_{$orderItem->id}_{$meta->meta_key}_{$sStyle}_{$sSize}_{$sColor}.pes";
                $expectedNewUrl = "https://s3.us-east-005.backblazeb2.com/{$bucketName}/pes_files/{$newFileName}";

                // Skip if already has new format
                if (str_contains($meta->meta_value, $newFileName)) {
                    continue;
                }

                try {
                    if (str_contains($meta->meta_value, 'drive.google.com')) {
                        // Google Drive: Upload to B2 with new name
                        $result = $pushService->pushPesToBlaze(
                            $meta->meta_value,
                            $newFileName,
                            $bucketName
                        );
                        $newUrl = $result['fileName'];

                        Log::info('Remake: Converted Google Drive to B2 with new format', [
                            'meta_id' => $meta->id,
                            'old_url' => $meta->meta_value,
                            'new_url' => $newUrl
                        ]);
                    } elseif (str_contains($meta->meta_value, 'backblazeb2.com')) {
                        // B2 with old format: Copy to new name, delete old
                        $result = $pushService->pushPesToBlaze(
                            $meta->meta_value,
                            $newFileName,
                            $bucketName
                        );
                        $newUrl = $result['fileName'];

                        // Delete old file
                        if (str_contains($meta->meta_value, $bucketName . '/')) {
                            $parts = explode($bucketName . '/', $meta->meta_value, 2);
                            if (isset($parts[1])) {
                                $oldPath = urldecode($parts[1]);
                                \Illuminate\Support\Facades\Storage::disk('b2')->delete($oldPath);
                                Log::info('Remake: Deleted old B2 file', ['path' => $oldPath]);
                            }
                        }

                        Log::info('Remake: Renamed B2 file to new format', [
                            'meta_id' => $meta->id,
                            'old_url' => $meta->meta_value,
                            'new_url' => $newUrl
                        ]);
                    } else {
                        // Other URL (HTTP): Upload to B2 with new name
                        $result = $pushService->pushPesToBlaze(
                            $meta->meta_value,
                            $newFileName,
                            $bucketName
                        );
                        $newUrl = $result['fileName'];

                        Log::info('Remake: Uploaded external URL to B2 with new format', [
                            'meta_id' => $meta->id,
                            'old_url' => $meta->meta_value,
                            'new_url' => $newUrl
                        ]);
                    }

                    // Update meta with new URL
                    $meta->update(['meta_value' => $newUrl]);
                } catch (\Exception $e) {
                    Log::error('Remake: Failed to process file', [
                        'meta_id' => $meta->id,
                        'url' => $meta->meta_value,
                        'error' => $e->getMessage()
                    ]);
                    return response()->json([
                        'code' => HttpCode::BAD_REQUEST,
                        'status' => false,
                        'message' => 'Failed to process file: ' . $e->getMessage()
                    ], HttpCode::BAD_REQUEST);
                }
            }

            // Refresh metas to get updated URLs
            $metas = OrderItemMeta::with('orderItem')
                ->whereIn('id', $metaIds)
                ->whereIn('meta_key', $designPositions)
                ->get();

            $firstOrderItem = $metas->first()->orderItem;
            $order = Order::with(['seller.profile.tier'])->find($firstOrderItem->order_id);

            if (!$order) {
                return response()->json([
                    'code' => HttpCode::BAD_REQUEST,
                    'status' => false,
                    'message' => ResponseMessage::ORDER_NOT_FOUND
                ], HttpCode::BAD_REQUEST);
            }

            $tier = $order->seller->profile->tier->tier_id ?? 1;
            $feeService = app(\App\Services\FeeCalculationService::class);
            $orderProcessingService = app(\App\Services\OrderProcessingService::class);

            $convertResult = $orderProcessingService->processConvertForMetas($metas, $order, $feeService, $tier, \App\Services\OrderProcessingService::tinhLaiPhiKhiDoiPes($order)); // Don da paid: thay PES khong doi gia
            $order->refresh();

            Log::info('Remake PES file completed', [
                'order_id' => $order->id,
                'meta_ids' => $metaIds,
                'success' => $convertResult['success']
            ]);

            if ($convertResult['success']) {
                // Clear tracking cache
                $this->clearTrackOrderCache($order->id);

                return response()->json([
                    'code' => HttpCode::SUCCESS,
                    'status' => true,
                    'message' => ResponseMessage::REMAKE_SUCCESS,
                    'data' => [
                        'order_id' => $order->id,
                        'processed_metas' => $convertResult['processed_metas'],
                        'extra_fee' => $order->extra_fee,
                        'refund_fee' => $order->refund_fee,
                        'total_cost' => $order->total_cost
                    ]
                ], HttpCode::SUCCESS);
            }

            return response()->json([
                'code' => HttpCode::BAD_REQUEST,
                'status' => false,
                'message' => $convertResult['message'] ?? ResponseMessage::REMAKE_FAILED
            ], HttpCode::BAD_REQUEST);
        } catch (\Exception $e) {
            Log::error('Failed to remake file', [
                'meta_ids' => $request->order_item_meta_ids,
                'error' => $e->getMessage()
            ]);

            return response()->json([
                'code' => HttpCode::SERVER_ERROR,
                'status' => false,
                'message' => ResponseMessage::REMAKE_FAILED,
                'error' => config('app.debug') ? $e->getMessage() : null
            ], HttpCode::SERVER_ERROR);
        }
    }
    /**
     * Remake Des theo mat cho don luong EMB: dua file EMB len B2 ten chuan (neu chua, giu link goc
     * o `{mat}_emb_original`), doc lai so mui/mau, JSON, anh xem truoc, in lai tem cac item do.
     * Don chua thanh toan tinh lai gia; don da thanh toan giu gia (giong Remake Des hang loat).
     */
    private function remakeEmbTheoMat(\Illuminate\Support\Collection $embMetas): JsonResponse
    {
        $orderIds = $embMetas->map(fn ($m) => $m->orderItem?->order_id)->filter()->unique();
        if ($orderIds->count() !== 1) {
            return response()->json([
                'code' => HttpCode::BAD_REQUEST,
                'status' => false,
                'message' => ResponseMessage::REMAKE_EMB_ONE_ORDER
            ], HttpCode::BAD_REQUEST);
        }

        $order = Order::with(['seller.profile'])->find($orderIds->first());
        if (!$order) {
            return response()->json([
                'code' => HttpCode::BAD_REQUEST,
                'status' => false,
                'message' => ResponseMessage::ORDER_NOT_FOUND
            ], HttpCode::BAD_REQUEST);
        }
        if (!\App\Services\EmbConvService::dungLuongEmb($order)) {
            return response()->json([
                'code' => HttpCode::BAD_REQUEST,
                'status' => false,
                'message' => ResponseMessage::REMAKE_EMB_PES_ORDER
            ], HttpCode::BAD_REQUEST);
        }

        $orderService = app(\App\Services\OrderService::class);
        foreach ($embMetas as $meta) {
            $mat = substr($meta->meta_key, 0, -strlen('_emb'));
            $url = (string) $meta->meta_value;
            $b2 = $orderService->luuEmbLenB2($order, $meta->orderItem, $mat, $url, $meta->orderItem->variant_id);
            if ($b2 !== $url) {
                OrderItemMeta::firstOrCreate(
                    ['order_item_id' => $meta->order_item_id, 'meta_key' => $mat . '_emb_original'],
                    ['meta_value' => $url]
                );
                $meta->update(['meta_value' => $b2]);
            }
        }

        $processing = app(\App\Services\OrderProcessingService::class);
        $feeService = app(\App\Services\FeeCalculationService::class);
        $tier = (int) ($order->seller?->profile?->private_seller ?? 0);
        $tinhPhi = \App\Services\OrderProcessingService::tinhLaiPhiKhiDoiPes($order);
        $itemIds = $embMetas->pluck('order_item_id')->unique()->values()->all();

        $soMat = $processing->processEmb($order, $feeService, $tier, $itemIds, $tinhPhi, $embMetas->pluck('id')->all());
        if ($tinhPhi) {
            $order->refresh();
            $processing->applyPanelConvertFees($order, $feeService);
            app(\App\Services\PanelOrderChargeService::class)->buildForOrder($order);
        }
        if ($soMat > 0) {
            $processing->createQRCodesForItems($order, $itemIds);
        }
        $this->clearTrackOrderCache($order->id);
        $order->refresh();

        Log::info('Remake EMB theo mat', [
            'order_id' => $order->id,
            'meta_ids' => $embMetas->pluck('id')->all(),
            'sides_read' => $soMat,
            'repriced' => $tinhPhi,
        ]);

        if ($soMat === 0) {
            return response()->json([
                'code' => HttpCode::BAD_REQUEST,
                'status' => false,
                'message' => ResponseMessage::REMAKE_EMB_NO_FILES
            ], HttpCode::BAD_REQUEST);
        }

        return response()->json([
            'code' => HttpCode::SUCCESS,
            'status' => true,
            'message' => ResponseMessage::REMAKE_EMB_SUCCESS,
            'data' => [
                'order_id' => $order->id,
                'processed_metas' => $soMat,
                'extra_fee' => $order->extra_fee,
                'refund_fee' => $order->refund_fee,
                'total_cost' => $order->total_cost
            ]
        ], HttpCode::SUCCESS);
    }

    // Remake QR codes for specific order items
    public function markItemNoDesign(OrderItem $item): JsonResponse
    {
        try {
            $result = DB::transaction(function () use ($item) {
                $item = OrderItem::with(['order.seller.profile', 'productVariant'])->lockForUpdate()->findOrFail($item->id);
                $order = $item->order;
                $order->refresh();

                if ($item->is_no_design) {
                    return [
                        'charged' => false,
                        'fee' => 0.00,
                        'new_total' => (float) $order->total_cost,
                        'new_paid' => (float) $order->paid_cost,
                    ];
                }

                $tier = (int) ($order->seller?->profile?->private_seller ?? 0);
                $fee = round(app(\App\Services\FeeCalculationService::class)->calNoDesignFee(
                    $tier,
                    $item->productVariant?->product_id ? (int) $item->productVariant->product_id : null
                ), 2);
                $oldTotal = (float) $order->total_cost;
                $oldPaid = (float) $order->paid_cost;

                $item->update(['is_no_design' => true]);
                \App\Models\DesignLog::ghi($item, \App\Models\DesignLog::NO_DESIGN_MARKED, ['to_value' => 'pending']);
                try {
                    app(\App\Services\EmbPreviewService::class)->ensurePreviewsForItem($item);
                } catch (\Throwable $e) {
                    Log::warning('Failed to pre-generate EMB previews after marking no-design', [
                        'item_id' => $item->id,
                        'error' => $e->getMessage(),
                    ]);
                }

                $order->no_design_fee = round((float) $order->no_design_fee + $fee, 2);
                $order->total_cost = round((float) $order->total_cost + $fee, 2);

                $transactionId = null;
                $newBalance = null;
                if ($order->payment_status === OrderStatus::PAYMENT_PAID && $fee > 0) {
                    $seller = $order->seller;
                    $profile = $seller?->profile;
                    $currentBalance = (float) ($profile?->wallet_balance ?? 0);
                    $newBalance = round($currentBalance - $fee, 2);

                    $transaction = \App\Models\Transaction::create([
                        'seller_id' => $order->seller_id,
                        'order_id' => $order->id,
                        'amount' => -$fee,
                        'remaining_balance' => $newBalance,
                        'type' => 'payment',
                        'status' => 'approved',
                        'approved_by' => Auth::id(),
                        'note' => sprintf(
                            'No Design fee for item #%d on order #%d (Ref: %s): charge $%.2f. Paid $%.2f -> $%.2f',
                            $item->id,
                            $order->id,
                            $order->ref_id,
                            $fee,
                            $oldPaid,
                            $oldPaid + $fee
                        ),
                    ]);
                    $transactionId = $transaction->id;

                    if ($profile) {
                        $profile->update(['wallet_balance' => $newBalance]);
                    }
                    $order->paid_cost = round((float) $order->paid_cost + $fee, 2);
                }

                $order->save();

                Timeline::create([
                    'object' => 'order',
                    'object_id' => $item->order_id,
                    'owner_id' => Auth::id(),
                    'action' => 'mark_item_no_design',
                    'note' => sprintf(
                        '%s marked item #%d as No Design. Charged $%.2f. Total $%.2f -> $%.2f%s',
                        Auth::user()?->username ?? 'System',
                        $item->id,
                        $fee,
                        $oldTotal,
                        (float) $order->total_cost,
                        $transactionId ? " (transaction #{$transactionId})" : ''
                    ),
                ]);

                return [
                    'charged' => $fee > 0,
                    'fee' => $fee,
                    'transaction_id' => $transactionId,
                    'new_total' => (float) $order->total_cost,
                    'new_paid' => (float) $order->paid_cost,
                    'new_balance' => $newBalance,
                ];
            });

            return response()->json([
                'code' => HttpCode::SUCCESS,
                'status' => true,
                'message' => 'Item added to Designs queue',
                'data' => [
                    'order_id' => $item->order_id,
                    'item_id' => $item->id,
                    'is_no_design' => true,
                    ...$result,
                ],
            ], HttpCode::SUCCESS);
        } catch (\Exception $e) {
            Log::error('Failed to mark item as no-design', [
                'item_id' => $item->id,
                'error' => $e->getMessage(),
            ]);

            return response()->json([
                'code' => HttpCode::SERVER_ERROR,
                'status' => false,
                'message' => 'Failed to add item to Designs queue',
                'error' => config('app.debug') ? $e->getMessage() : null,
            ], HttpCode::SERVER_ERROR);
        }
    }

    public function remakeQr(Request $request): JsonResponse
    {
        try {
            $request->validate([
                'order_item_ids' => 'required|array',
                'order_item_ids.*' => 'integer|exists:order_items,id'
            ]);

            $itemIds = $request->order_item_ids;
            $firstItem = OrderItem::find($itemIds[0]);

            if (!$firstItem) {
                return response()->json([
                    'code' => HttpCode::BAD_REQUEST,
                    'status' => false,
                    'message' => ResponseMessage::ITEM_NOT_FOUND
                ], HttpCode::BAD_REQUEST);
            }

            $order = Order::find($firstItem->order_id);

            if (!$order) {
                return response()->json([
                    'code' => HttpCode::BAD_REQUEST,
                    'status' => false,
                    'message' => ResponseMessage::ORDER_NOT_FOUND
                ], HttpCode::BAD_REQUEST);
            }

            // check all items belong to same order
            $validCount = OrderItem::whereIn('id', $itemIds)
                ->where('order_id', $order->id)
                ->count();

            if ($validCount != count(array_unique($itemIds))) {
                return response()->json([
                    'code' => HttpCode::BAD_REQUEST,
                    'status' => false,
                    'message' => 'All items must belong to the same order'
                ], HttpCode::BAD_REQUEST);
            }

            $service = app(\App\Services\OrderProcessingService::class);
            $results = $service->createQRCodesForItems($order, $itemIds);

            return response()->json([
                'code' => HttpCode::SUCCESS,
                'status' => true,
                'message' => ResponseMessage::REMAKE_QR_SUCCESS,
                'data' => $results
            ], HttpCode::SUCCESS);
        } catch (\Exception $e) {
            Log::error('Failed to remake QR', [
                'item_ids' => $request->order_item_ids ?? [],
                'error' => $e->getMessage()
            ]);

            return response()->json([
                'code' => HttpCode::SERVER_ERROR,
                'status' => false,
                'message' => ResponseMessage::REMAKE_QR_FAILED,
                'error' => config('app.debug') ? $e->getMessage() : null
            ], HttpCode::SERVER_ERROR);
        }
    }

    /**
     * Upload video for order item
     * Stores video in B2 'video_order' folder
     * Saves video URLs as JSON array in order_item_metas (meta_key = 'videos')
     */
    public function uploadVideo(Request $request): JsonResponse
    {
        try {
            $validated = $request->validate([
                'order_id' => 'required|integer|exists:orders,id',
                'order_item_id' => 'required|integer|exists:order_items,id',
                'video' => 'required|file|mimes:mp4,mov,avi,webm|max:102400', // Max 100MB
            ]);

            $orderId = $validated['order_id'];
            $orderItemId = $validated['order_item_id'];
            $video = $request->file('video');

            // Generate unique filename: {order_id}_{order_item_id}_{timestamp}.{ext}
            $timestamp = now()->format('YmdHis');
            $extension = $video->getClientOriginalExtension();
            $filename = "video_order/{$orderId}_{$orderItemId}_{$timestamp}.{$extension}";

            // Upload to B2
            $videoContent = file_get_contents($video->getRealPath());
            \Illuminate\Support\Facades\Storage::disk('b2')->put($filename, $videoContent, 'public');
            $videoUrl = \Illuminate\Support\Facades\Storage::disk('b2')->url($filename);

            Log::info('Video uploaded to B2', [
                'order_id' => $orderId,
                'order_item_id' => $orderItemId,
                'filename' => $filename,
                'url' => $videoUrl
            ]);

            // Get order item and update pdf column with videos array
            $orderItem = OrderItem::findOrFail($orderItemId);

            // Parse existing videos from pdf column or create new array
            $videos = [];
            if ($orderItem->pdf) {
                $decoded = json_decode($orderItem->pdf, true);
                if (is_array($decoded)) {
                    $videos = $decoded;
                }
            }

            // Push new video to array
            $videos[] = [
                'url' => $videoUrl,
                'filename' => basename($filename),
                'uploaded_at' => now()->toIso8601String(),
            ];

            // Save to pdf column as JSON (unescaped slashes for clean URLs)
            $orderItem->pdf = json_encode($videos, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
            $orderItem->save();

            // Clear cache for track order
            Cache::forget("track_order_{$orderId}");
            Cache::forget("track_order_{$orderId}_{$orderItemId}");

            return response()->json([
                'code' => HttpCode::SUCCESS,
                'status' => true,
                'message' => 'Video uploaded successfully',
                'data' => [
                    'order_id' => $orderId,
                    'order_item_id' => $orderItemId,
                    'video_url' => $videoUrl,
                    'filename' => basename($filename),
                ]
            ], HttpCode::SUCCESS);
        } catch (\Illuminate\Validation\ValidationException $e) {
            return response()->json([
                'code' => HttpCode::BAD_REQUEST,
                'status' => false,
                'message' => 'Validation failed',
                'errors' => $e->errors()
            ], HttpCode::BAD_REQUEST);
        } catch (\Exception $e) {
            Log::error('Failed to upload video', [
                'order_id' => $request->order_id ?? null,
                'order_item_id' => $request->order_item_id ?? null,
                'error' => $e->getMessage()
            ]);

            return response()->json([
                'code' => HttpCode::SERVER_ERROR,
                'status' => false,
                'message' => 'Failed to upload video',
                'error' => config('app.debug') ? $e->getMessage() : null
            ], HttpCode::SERVER_ERROR);
        }
    }

    /**
     * Get videos for order item
     * Retrieves video URLs from pdf column in order_items table
     */
    public function getVideos(int $orderItemId): JsonResponse
    {
        try {
            $orderItem = OrderItem::with('order:id,order_stt')->find($orderItemId);

            if (!$orderItem) {
                return response()->json([
                    'code' => HttpCode::NOT_FOUND,
                    'status' => false,
                    'message' => 'Order item not found'
                ], HttpCode::NOT_FOUND);
            }

            // Parse videos from pdf column
            $videos = [];
            if ($orderItem->pdf) {
                $decoded = json_decode($orderItem->pdf, true);
                if (is_array($decoded)) {
                    $videos = $decoded;
                }
            }

            return response()->json([
                'code' => HttpCode::SUCCESS,
                'status' => true,
                'message' => 'Videos retrieved successfully',
                'data' => [
                    'order_item_id' => $orderItemId,
                    'order_id' => $orderItem->order_id,
                    'order_stt' => $orderItem->order?->order_stt,
                    'product_name' => $orderItem->product_name,
                    'videos' => $videos,
                    'video_count' => count($videos),
                ]
            ], HttpCode::SUCCESS);
        } catch (\Exception $e) {
            Log::error('Failed to get videos', [
                'order_item_id' => $orderItemId,
                'error' => $e->getMessage()
            ]);

            return response()->json([
                'code' => HttpCode::SERVER_ERROR,
                'status' => false,
                'message' => 'Failed to get videos',
                'error' => config('app.debug') ? $e->getMessage() : null
            ], HttpCode::SERVER_ERROR);
        }
    }

    /**
     * Get all videos with pagination
     * Retrieves all order items that have videos (pdf column is not null/empty)
     */
    public function getAllVideos(Request $request): JsonResponse
    {
        try {
            $perPage = min($request->input('per_page', 20), 100);
            $orderId = $request->input('order_id');
            $orderItemId = $request->input('order_item_id');

            $query = OrderItem::with(['order:id,order_stt,ref_id,created_at'])
                ->whereNotNull('pdf')
                ->where('pdf', '!=', '')
                ->where('pdf', '!=', '[]');

            // Filter by order_id if provided
            if ($orderId) {
                $query->where('order_id', $orderId);
            }

            // Filter by order_item_id if provided
            if ($orderItemId) {
                $query->where('id', $orderItemId);
            }

            $items = $query->orderBy('created_at', 'desc')
                ->paginate($perPage);

            $data = $items->map(function ($item) {
                $videos = [];
                if ($item->pdf) {
                    $decoded = json_decode($item->pdf, true);
                    if (is_array($decoded)) {
                        $videos = $decoded;
                    }
                }

                return [
                    'order_item_id' => $item->id,
                    'order_id' => $item->order_id,
                    'order_stt' => $item->order?->order_stt,
                    'ref_id' => $item->order?->ref_id,
                    'product_name' => $item->product_name,
                    'color' => $item->color ?? null,
                    'size' => $item->size ?? null,
                    'videos' => $videos,
                    'video_count' => count($videos),
                    'created_at' => $item->created_at?->format('Y-m-d H:i:s'),
                ];
            });

            return response()->json([
                'code' => HttpCode::SUCCESS,
                'status' => true,
                'message' => 'Videos retrieved successfully',
                'data' => $data,
                'pagination' => [
                    'current_page' => $items->currentPage(),
                    'per_page' => $items->perPage(),
                    'total' => $items->total(),
                    'last_page' => $items->lastPage(),
                ],
            ], HttpCode::SUCCESS);
        } catch (\Exception $e) {
            Log::error('Failed to get all videos', [
                'error' => $e->getMessage()
            ]);

            return response()->json([
                'code' => HttpCode::SERVER_ERROR,
                'status' => false,
                'message' => 'Failed to get videos',
                'error' => config('app.debug') ? $e->getMessage() : null
            ], HttpCode::SERVER_ERROR);
        }
    }

    /**
     * Batch remake QR codes for multiple orders
     * Accepts array of order_ids and processes all items in those orders
     */
    public function batchRemakeQr(Request $request): JsonResponse
    {
        try {
            $request->validate([
                'order_ids' => 'required|array|min:1',
                'order_ids.*' => 'integer|exists:orders,id'
            ]);

            $orderIds = $request->order_ids;

            // 26/08/2026: chuyen sang QUEUE. Truoc day vong lap dong bo goi
            // dich vu QR tung tem trong request — vai chuc tem la qua 60s,
            // nginx tra 504 (du PHP van chay not phia sau, nguoi dung tuong
            // hong). Gio moi don mot RemakeQrJob, request tra ve ngay.
            $totalItems = \App\Models\OrderItem::whereIn('order_id', $orderIds)->count();

            foreach ($orderIds as $orderId) {
                \App\Jobs\RemakeQrJob::dispatch((int) $orderId);
            }

            Log::info('Batch remake QR: da xep hang', [
                'orders' => count($orderIds),
                'items' => $totalItems,
            ]);

            return response()->json([
                'code' => HttpCode::SUCCESS,
                'status' => true,
                'message' => 'Đã xếp hàng ' . count($orderIds) . ' đơn (' . $totalItems . ' item) — tem sinh nền trong ít phút, không cần giữ trang.',
                'data' => [
                    'total_orders' => count($orderIds),
                    'success_orders' => count($orderIds),
                    'total_items' => $totalItems,
                    'failed_orders' => [],
                    'queued' => true,
                ],
            ]);
        } catch (\Illuminate\Validation\ValidationException $e) {
            throw $e;
        } catch (\Exception $e) {
            Log::error('Batch remake QR failed', ['error' => $e->getMessage()]);

            return response()->json([
                'code' => HttpCode::SERVER_ERROR,
                'status' => false,
                'message' => 'Failed to queue batch remake QR',
            ], HttpCode::SERVER_ERROR);
        }
    }

    /**
     * Batch remake design files for multiple orders
     * Accepts array of order_ids and processes all design metas in those orders
     */
    public function batchRemakeDes(Request $request): JsonResponse
    {
        try {
            $request->validate([
                'order_ids' => 'required|array|min:1',
                'order_ids.*' => 'integer|exists:orders,id'
            ]);

            $orderIds = $request->order_ids;
            $designPositions = ['front', 'back', 'sleeve_left', 'sleeve_right', 'neck'];

            $feeService = app(\App\Services\FeeCalculationService::class);
            $orderProcessingService = app(\App\Services\OrderProcessingService::class);

            $results = [];
            $totalMetas = 0;
            $successCount = 0;
            $failedOrders = [];

            foreach ($orderIds as $orderId) {
                try {
                    $order = Order::with(['seller.profile.tier', 'items.metas'])->find($orderId);

                    if (!$order || $order->items->isEmpty()) {
                        $failedOrders[] = [
                            'order_id' => $orderId,
                            'error' => 'Order not found or has no items'
                        ];
                        continue;
                    }

                    // Luong EMB: "Remake Des" = doc lai EMB (so mui/mau, JSON, anh, tem).
                    // Don chua thanh toan tinh lai gia; don da thanh toan giu gia.
                    // Don cu (truoc moc chuyen luong): Remake Des theo luong PES nhu cu.
                    if (\App\Services\EmbConvService::dungLuongEmb($order)) {
                        $tierEmb = (int) ($order->seller?->profile?->private_seller ?? 0);
                        $tinhPhi = \App\Services\OrderProcessingService::tinhLaiPhiKhiDoiPes($order);
                        $soMat = $orderProcessingService->processEmb($order, $feeService, $tierEmb, null, $tinhPhi);
                        if ($tinhPhi) {
                            $orderProcessingService->applyPanelConvertFees($order->fresh(), $feeService);
                            app(\App\Services\PanelOrderChargeService::class)->buildForOrder($order->fresh());
                        }
                        if ($soMat > 0) {
                            $orderProcessingService->taoLaiTemSauConvert($order);
                        }
                        $totalMetas += $soMat;
                        $results[] = [
                            'order_id' => $orderId,
                            'metas_count' => $soMat,
                            'success' => true,
                            'message' => $soMat > 0 ? 'EMB re-read' : 'No EMB files to read',
                        ];
                        $successCount++;
                        continue;
                    }

                    // Get all design metas with PES files
                    $metas = OrderItemMeta::whereIn('order_item_id', $order->items->pluck('id'))
                        ->whereIn('meta_key', $designPositions)
                        ->where('meta_value', 'like', '%.pes')
                        ->get();

                    if ($metas->isEmpty()) {
                        $results[] = [
                            'order_id' => $orderId,
                            'metas_count' => 0,
                            'success' => true,
                            'message' => 'No PES files to remake'
                        ];
                        continue;
                    }

                    $totalMetas += $metas->count();
                    $tier = $order->seller->profile->tier->tier_id ?? 1;

                    $convertResult = $orderProcessingService->processConvertForMetas($metas, $order, $feeService, $tier, \App\Services\OrderProcessingService::tinhLaiPhiKhiDoiPes($order)); // Don da paid: thay PES khong doi gia

                    $results[] = [
                        'order_id' => $orderId,
                        'metas_count' => $metas->count(),
                        'success' => $convertResult['success'],
                        'processed_metas' => $convertResult['processed_metas'] ?? []
                    ];

                    if ($convertResult['success']) {
                        $successCount++;
                    } else {
                        $failedOrders[] = [
                            'order_id' => $orderId,
                            'error' => $convertResult['message'] ?? 'Unknown error'
                        ];
                    }
                } catch (\Exception $e) {
                    $failedOrders[] = [
                        'order_id' => $orderId,
                        'error' => $e->getMessage()
                    ];
                    Log::error('Batch remake Des failed for order', [
                        'order_id' => $orderId,
                        'error' => $e->getMessage()
                    ]);
                }
            }

            return response()->json([
                'code' => HttpCode::SUCCESS,
                'status' => true,
                'message' => "Batch remake Des completed. Success: {$successCount}/" . count($orderIds) . " orders, {$totalMetas} metas processed",
                'data' => [
                    'total_orders' => count($orderIds),
                    'success_orders' => $successCount,
                    'total_metas' => $totalMetas,
                    'results' => $results,
                    'failed_orders' => $failedOrders
                ]
            ], HttpCode::SUCCESS);
        } catch (\Exception $e) {
            Log::error('Batch remake Des failed', [
                'order_ids' => $request->order_ids ?? [],
                'error' => $e->getMessage()
            ]);

            return response()->json([
                'code' => HttpCode::SERVER_ERROR,
                'status' => false,
                'message' => 'Batch remake Des failed',
                'error' => config('app.debug') ? $e->getMessage() : null
            ], HttpCode::SERVER_ERROR);
        }
    }

    /**
     * Batch convert labels for multiple orders
     * Calls /label/convert API for each order and updates tracking_id from barcode
     */
    public function batchConvertLabel(Request $request): JsonResponse
    {
        try {
            $request->validate([
                'order_ids' => 'required|array|min:1',
                'order_ids.*' => 'integer|exists:orders,id'
            ]);

            $orderIds = $request->order_ids;

            $results = [];
            $successCount = 0;
            $failedOrders = [];

            foreach ($orderIds as $orderId) {
                try {
                    $order = Order::with(['items.productVariant'])->find($orderId);

                    if (!$order) {
                        $failedOrders[] = [
                            'order_id' => $orderId,
                            'error' => 'Order not found'
                        ];
                        continue;
                    }

                    if (empty($order->shipping_label)) {
                        $failedOrders[] = [
                            'order_id' => $orderId,
                            'error' => 'No shipping label'
                        ];
                        continue;
                    }

                    $oldTracking = $order->tracking_id;
                    $response = ProcessOrderLabelShip::postLabelConvert($order);

                    // Reload order to get updated values
                    $order->refresh();

                    $results[] = [
                        'order_id' => $orderId,
                        'success' => true,
                        'old_tracking' => $oldTracking,
                        'new_tracking' => $order->tracking_id,
                        'tracking_updated' => $oldTracking !== $order->tracking_id,
                        'convert_label' => $order->convert_label ? true : false,
                    ];
                    $successCount++;
                } catch (\Exception $e) {
                    $failedOrders[] = [
                        'order_id' => $orderId,
                        'error' => $e->getMessage()
                    ];
                    Log::error('Batch convert label failed for order', [
                        'order_id' => $orderId,
                        'error' => $e->getMessage()
                    ]);
                }
            }

            return response()->json([
                'code' => HttpCode::SUCCESS,
                'status' => true,
                'message' => "Batch Convert Label completed. Success: {$successCount}/" . count($orderIds) . " orders",
                'data' => [
                    'total_orders' => count($orderIds),
                    'success_orders' => $successCount,
                    'results' => $results,
                    'failed_orders' => $failedOrders
                ]
            ], HttpCode::SUCCESS);
        } catch (\Exception $e) {
            Log::error('Batch convert label failed', [
                'order_ids' => $request->order_ids ?? [],
                'error' => $e->getMessage()
            ]);

            return response()->json([
                'code' => HttpCode::SERVER_ERROR,
                'status' => false,
                'message' => 'Batch convert label failed',
                'error' => config('app.debug') ? $e->getMessage() : null
            ], HttpCode::SERVER_ERROR);
        }
    }

    /**
     * Admin: pay a single order immediately (FORCED).
     *
     * Runs the same PayOrderJob the 30-minute autopay uses, synchronously, but in FORCE
     * mode: it bypasses every eligibility gate (production flag, order status, required
     * files, credit/limit) and pays regardless. Only the already-paid idempotency check
     * remains. Autopay still runs the job WITHOUT force, so its guards are untouched.
     */
    public function payOrderNow($id): JsonResponse
    {
        try {
            $order = Order::find($id);

            if (!$order) {
                return response()->json([
                    'code' => HttpCode::NOT_FOUND,
                    'status' => false,
                    'message' => 'Order not found',
                ], HttpCode::NOT_FOUND);
            }

            if ($order->payment_status === \App\Constants\OrderStatus::PAYMENT_PAID) {
                return response()->json([
                    'code' => HttpCode::SUCCESS,
                    'status' => true,
                    'message' => 'Order is already paid',
                    'data' => ['payment_status' => $order->payment_status],
                ], HttpCode::SUCCESS);
            }

            // Print-size gate: required sellers cannot be paid (even manual force-pay) while a design
            // side is missing its khổ. Return a clear 422 instead of a silent "not paid".
            if (
                $order->order_type !== OrderType::TUMBLER
                && in_array((int) $order->seller_id, OrderConstants::SELLER_REQUIRE_PRINT_SIZE_ON_PAY, true)
            ) {
                $missingSizes = $this->orderService->getMissingPrintSizePositions($order);
                if (!empty($missingSizes)) {
                    return response()->json([
                        'code' => HttpCode::VALIDATION_ERROR,
                        'status' => false,
                        'message' => 'Đơn thiếu khổ (print size) nên không thể thanh toán. Bổ sung khổ cho: ' . implode(', ', $missingSizes),
                        'errors' => ['missing_print_size' => $missingSizes],
                    ], HttpCode::VALIDATION_ERROR);
                }
            }

            // File EMB sai (anh / link khac / khong doc duoc so mui): khong cho thanh toan, ke ca ep.
            $embSai = \App\Services\EmbConvService::viTriEmbSai($order);
            $chuaThietKe = \App\Services\EmbConvService::matNoDesignChuaCoFile($order);
            if (!empty($embSai) || !empty($chuaThietKe)) {
                return response()->json([
                    'code' => HttpCode::VALIDATION_ERROR,
                    'status' => false,
                    'message' => 'Đơn chưa đủ file thêu nên không thể thanh toán / sản xuất: ' . implode('; ', array_merge($embSai, $chuaThietKe)),
                    'errors' => array_filter(['invalid_emb' => $embSai, 'no_design_pending' => $chuaThietKe]),
                ], HttpCode::VALIDATION_ERROR);
            }

            // Run the pay job inline, forced — bypasses all eligibility gates for instant admin pay
            \App\Jobs\PayOrderJob::dispatchSync($order->id, true);

            $order->refresh();
            $paid = $order->payment_status === \App\Constants\OrderStatus::PAYMENT_PAID;

            return response()->json([
                'code' => HttpCode::SUCCESS,
                'status' => $paid,
                'message' => $paid
                    ? 'Order paid successfully'
                    : 'Order was not paid. See logs for the exact reason.',
                'data' => [
                    'order_id' => $order->id,
                    'payment_status' => $order->payment_status,
                    'paid_cost' => (float) $order->paid_cost,
                    'total_cost' => (float) $order->total_cost,
                ],
            ], HttpCode::SUCCESS);
        } catch (\Exception $e) {
            Log::error('payOrderNow failed', ['order_id' => $id, 'error' => $e->getMessage()]);
            return response()->json([
                'code' => HttpCode::SERVER_ERROR,
                'status' => false,
                'message' => 'Failed to pay order',
                'error' => config('app.debug') ? $e->getMessage() : null,
            ], HttpCode::SERVER_ERROR);
        }
    }

    /**
     * Batch recalculate pricing for multiple orders
     * Use this to fix orders that were created with incorrect pricing (e.g., missing variant prices)
     * Accepts array of order_ids and recalculates print_cost, shipping_cost, total_cost
     */
    public function batchRecalculatePricing(Request $request): JsonResponse
    {
        try {
            $request->validate([
                'order_ids' => 'required|array|min:1',
                'order_ids.*' => 'integer|exists:orders,id'
            ]);

            $orderIds = $request->order_ids;
            $pricingService = app(\App\Services\OrderPricingService::class);

            $results = [];
            $successCount = 0;
            $failedOrders = [];

            foreach ($orderIds as $orderId) {
                try {
                    $order = Order::with(['items', 'seller.profile'])->find($orderId);

                    if (!$order) {
                        $failedOrders[] = [
                            'order_id' => $orderId,
                            'error' => 'Order not found'
                        ];
                        continue;
                    }

                    // Get tier from seller's profile (private_seller field)
                    $tier = $order->seller?->profile?->private_seller ?? 0;

                    // Store old values for comparison
                    $oldValues = [
                        'print_cost' => (float) $order->print_cost,
                        'shipping_cost' => (float) $order->shipping_cost,
                        'total_cost' => (float) $order->total_cost,
                    ];

                    // Recalculate pricing
                    $result = $pricingService->calculateOrderPricing($order, $tier);

                    if ($result['success']) {
                        // Refresh the panel pricing flow too (no-op unless seller has an active panel).
                        // Mirrors base stage-1 recalc; post-PES fees are not re-derived here, same as base.
                        $pricingService->buildOrderPanel($order);
                        // Rebuild the itemized charge breakdown to match the recalculated pricing
                        app(\App\Services\PanelOrderChargeService::class)->buildForOrder($order);

                        // Reload order to get updated values
                        $order->refresh();

                        $newValues = [
                            'print_cost' => (float) $order->print_cost,
                            'shipping_cost' => (float) $order->shipping_cost,
                            'total_cost' => (float) $order->total_cost,
                        ];

                        $results[] = [
                            'order_id' => $orderId,
                            'success' => true,
                            'old_values' => $oldValues,
                            'new_values' => $newValues,
                            'changes' => [
                                'print_cost' => $newValues['print_cost'] - $oldValues['print_cost'],
                                'shipping_cost' => $newValues['shipping_cost'] - $oldValues['shipping_cost'],
                                'total_cost' => $newValues['total_cost'] - $oldValues['total_cost'],
                            ]
                        ];
                        $successCount++;

                        // Add timeline entry
                        Timeline::create([
                            'object' => 'order',
                            'object_id' => $orderId,
                            'owner_id' => Auth::id(),
                            'action' => 'pricing_recalculated',
                            'note' => sprintf(
                                'Pricing recalculated. Old: $%.2f → New: $%.2f (Change: %+.2f)',
                                $oldValues['total_cost'],
                                $newValues['total_cost'],
                                $newValues['total_cost'] - $oldValues['total_cost']
                            ),
                        ]);

                        Log::info('Order pricing recalculated', [
                            'order_id' => $orderId,
                            'old_values' => $oldValues,
                            'new_values' => $newValues
                        ]);
                    } else {
                        $failedOrders[] = [
                            'order_id' => $orderId,
                            'error' => $result['error'] ?? 'Unknown error'
                        ];
                    }
                } catch (\Exception $e) {
                    $failedOrders[] = [
                        'order_id' => $orderId,
                        'error' => $e->getMessage()
                    ];
                    Log::error('Batch recalculate pricing failed for order', [
                        'order_id' => $orderId,
                        'error' => $e->getMessage()
                    ]);
                }
            }

            return response()->json([
                'code' => HttpCode::SUCCESS,
                'status' => true,
                'message' => "Batch recalculate pricing completed. Success: {$successCount}/" . count($orderIds) . " orders",
                'data' => [
                    'total_orders' => count($orderIds),
                    'success_orders' => $successCount,
                    'results' => $results,
                    'failed_orders' => $failedOrders
                ]
            ], HttpCode::SUCCESS);
        } catch (\Exception $e) {
            Log::error('Batch recalculate pricing failed', [
                'order_ids' => $request->order_ids ?? [],
                'error' => $e->getMessage()
            ]);

            return response()->json([
                'code' => HttpCode::SERVER_ERROR,
                'status' => false,
                'message' => 'Batch recalculate pricing failed',
                'error' => config('app.debug') ? $e->getMessage() : null
            ], HttpCode::SERVER_ERROR);
        }
    }

    /**
     * Recalculate FULL pricing for design orders (label-ship / seller-ship) exactly like creation,
     * using each seller's CURRENT tier and the design data already stored on the order
     * (base + sides + sleeve + print-size + shipping + stitch-based fees).
     *
     * Use this to fix orders whose tier prices were set wrong: re-prices to the corrected tier.
     * Pricing/order only — it does NOT adjust wallet/paid_cost/transactions.
     */
    public function batchRecalculatePricingWithDesign(Request $request): JsonResponse
    {
        try {
            $request->validate([
                'order_ids' => 'required|array|min:1',
                'order_ids.*' => 'integer|exists:orders,id'
            ]);

            $orderIds = $request->order_ids;
            $pricingService = app(\App\Services\OrderPricingService::class);

            $results = [];
            $successCount = 0;
            $failedOrders = [];

            foreach ($orderIds as $orderId) {
                try {
                    $order = Order::with(['items', 'seller.profile'])->find($orderId);

                    if (!$order) {
                        $failedOrders[] = ['order_id' => $orderId, 'error' => 'Order not found'];
                        continue;
                    }

                    // Current tier of the seller (private_seller holds tier_id).
                    $tier = $order->seller?->profile?->private_seller ?? 0;

                    $oldValues = [
                        'print_cost' => (float) $order->print_cost,
                        'shipping_cost' => (float) $order->shipping_cost,
                        'total_cost' => (float) $order->total_cost,
                    ];

                    $result = $pricingService->recalculatePricingWithDesignFromState($order, $tier);

                    if ($result['success']) {
                        // Keep the panel pricing flow + itemized charge breakdown in sync.
                        $pricingService->buildOrderPanel($order);
                        app(\App\Services\PanelOrderChargeService::class)->buildForOrder($order);
                        $order->refresh();

                        $newValues = [
                            'print_cost' => (float) $order->print_cost,
                            'shipping_cost' => (float) $order->shipping_cost,
                            'total_cost' => (float) $order->total_cost,
                        ];

                        $results[] = [
                            'order_id' => $orderId,
                            'success' => true,
                            'tier' => $tier,
                            'old_values' => $oldValues,
                            'new_values' => $newValues,
                            'changes' => [
                                'print_cost' => $newValues['print_cost'] - $oldValues['print_cost'],
                                'shipping_cost' => $newValues['shipping_cost'] - $oldValues['shipping_cost'],
                                'total_cost' => $newValues['total_cost'] - $oldValues['total_cost'],
                            ]
                        ];
                        $successCount++;

                        Timeline::create([
                            'object' => 'order',
                            'object_id' => $orderId,
                            'owner_id' => Auth::id(),
                            'action' => 'pricing_recalculated',
                            'note' => sprintf(
                                'Full pricing recalculated (tier %d). Old: $%.2f -> New: $%.2f (Change: %+.2f)',
                                $tier,
                                $oldValues['total_cost'],
                                $newValues['total_cost'],
                                $newValues['total_cost'] - $oldValues['total_cost']
                            ),
                        ]);

                        Log::info('Order full pricing recalculated', [
                            'order_id' => $orderId,
                            'tier' => $tier,
                            'old_values' => $oldValues,
                            'new_values' => $newValues
                        ]);
                    } else {
                        $failedOrders[] = ['order_id' => $orderId, 'error' => $result['error'] ?? 'Unknown error'];
                    }
                } catch (\Exception $e) {
                    $failedOrders[] = ['order_id' => $orderId, 'error' => $e->getMessage()];
                    Log::error('Batch recalculate design pricing failed for order', [
                        'order_id' => $orderId,
                        'error' => $e->getMessage()
                    ]);
                }
            }

            return response()->json([
                'code' => HttpCode::SUCCESS,
                'status' => true,
                'message' => "Batch recalculate (design) completed. Success: {$successCount}/" . count($orderIds) . " orders",
                'data' => [
                    'total_orders' => count($orderIds),
                    'success_orders' => $successCount,
                    'results' => $results,
                    'failed_orders' => $failedOrders
                ]
            ], HttpCode::SUCCESS);
        } catch (\Exception $e) {
            Log::error('Batch recalculate design pricing failed', [
                'order_ids' => $request->order_ids ?? [],
                'error' => $e->getMessage()
            ]);

            return response()->json([
                'code' => HttpCode::SERVER_ERROR,
                'status' => false,
                'message' => 'Batch recalculate design pricing failed',
                'error' => config('app.debug') ? $e->getMessage() : null
            ], HttpCode::SERVER_ERROR);
        }
    }

    /**
     * Get process order status for multiple orders
     * Returns workflow flow status (staff, qc, packing, shipout) for each order
     * 
     * @param Request $request
     * @return JsonResponse
     */
    public function getProcessOrderStatus(Request $request): JsonResponse
    {
        try {
            $idsParam = $request->query('ids');

            if (empty($idsParam)) {
                return response()->json([
                    'status' => 'error',
                    'count' => 0,
                    'message' => 'Order IDs are required',
                    'data' => []
                ], HttpCode::BAD_REQUEST);
            }

            // Parse order IDs
            $orderIds = array_map('intval', explode(',', $idsParam));
            $orderIds = array_filter($orderIds, fn($id) => $id > 0);

            if (empty($orderIds)) {
                return response()->json([
                    'status' => 'error',
                    'count' => 0,
                    'message' => 'No valid order IDs provided',
                    'data' => []
                ], HttpCode::BAD_REQUEST);
            }

            // Limit to prevent abuse
            if (count($orderIds) > 100) {
                return response()->json([
                    'status' => 'error',
                    'count' => 0,
                    'message' => 'Maximum 100 orders per request',
                    'data' => []
                ], HttpCode::BAD_REQUEST);
            }

            $timeEstimator = new EmbroideryTimeEstimator();

            // Get orders with items, metas, product style, and workflows.
            $orders = Order::with([
                'items' => function ($query) {
                    $query->select('id', 'order_id', 'variant_id', 'quantity', 'status');
                },
                'items.metas' => function ($query) {
                    $query->where(function ($metaQuery) {
                        $metaQuery->whereIn('meta_key', ['front_pdf', 'back_pdf', 'sleeve_left_pdf', 'sleeve_right_pdf', 'neck_pdf'])
                            ->orWhere('meta_key', 'like', '%\\_dst');
                    })->select(
                        'id', 'order_item_id', 'meta_key', 'meta_value', 'switch',
                        'manual_stitch_count', 'color_count', 'color_codes', 'all_color_codes'
                    );
                },
                'items.workflows' => function ($query) {
                    $query->where('stage', 'staff');
                },
                'items.productVariant:variant_id,style,size,color',
            ])
                ->whereIn('id', $orderIds)
                ->select('id', 'ref_id', 'fulfill_status')
                ->get();

            $result = [];

            foreach ($orders as $order) {
                $orderData = [
                    'id' => $order->id,
                    'ref_id' => $order->ref_id,
                    'fulfill_status' => $order->fulfill_status,
                    'items' => []
                ];

                foreach ($order->items as $item) {
                    $pdfMetas = $item->metas->filter(
                        fn ($meta) => str_ends_with($meta->meta_key, '_pdf')
                    );
                    $dstMetas = $item->metas->filter(
                        fn ($meta) => str_ends_with($meta->meta_key, '_dst')
                    );
                    $threadColors = $dstMetas
                        ->flatMap(fn ($meta) => [$meta->color_codes, $meta->all_color_codes])
                        ->flatMap(fn ($codes) => preg_split('/[\s,_|;]+/', trim((string) $codes)) ?: [])
                        ->filter(fn ($code) => $code !== '')
                        ->reject(fn ($code) => in_array((string) $code, ['135', '137'], true))
                        ->unique()
                        ->sort(fn ($a, $b) => (is_numeric($a) && is_numeric($b))
                            ? ((int) $a <=> (int) $b)
                            : strcmp((string) $a, (string) $b))
                        ->values()
                        ->all();
                    $itemData = [
                        'id' => $item->id,
                        'order_id' => $item->order_id,
                        'status' => $item->status ? 1 : 0,
                        'quantity' => max(1, (int) $item->quantity),
                        'style' => $item->productVariant?->style,
                        'size' => $item->productVariant?->size,
                        'color' => $item->productVariant?->color,
                        'thread_colors' => $threadColors,
                        'order_item_metas' => [],
                        'embroidery_time' => $timeEstimator->estimate(
                            $item->productVariant?->style,
                            $dstMetas
                        ),
                    ];

                    // Map workflows by position for easy lookup
                    $workflowStatus = [];
                    foreach ($item->workflows as $workflow) {
                        $workflowStatus[$workflow->position] = $workflow->completed;
                    }

                    foreach ($pdfMetas as $meta) {
                        // Extract position from meta_key (front_pdf -> front)
                        $position = str_replace('_pdf', '', $meta->meta_key);

                        // Get status from workflow (default to 0 if not found)
                        $status = isset($workflowStatus[$position]) && $workflowStatus[$position] ? 1 : 0;

                        $itemData['order_item_metas'][] = [
                            'id' => $meta->id,
                            'order_item_id' => $meta->order_item_id,
                            'meta_key' => $meta->meta_key,
                            'meta_value' => $meta->meta_value,
                            'status' => $status
                        ];
                    }

                    $orderData['items'][] = $itemData;
                }

                $result[] = $orderData;
            }

            return response()->json([
                'status' => 'success',
                'count' => count($result),
                'data' => $result
            ], HttpCode::SUCCESS);
        } catch (\Exception $e) {
            Log::error('Get process order status failed', [
                'ids' => $request->query('ids'),
                'error' => $e->getMessage()
            ]);

            return response()->json([
                'status' => 'error',
                'count' => 0,
                'message' => 'Failed to get process order status',
                'error' => config('app.debug') ? $e->getMessage() : null
            ], HttpCode::SERVER_ERROR);
        }
    }

    /**
     * Clear track order cache for an order
     * Cache keys match URL format: track_{order_id}?stt={stt}&item_id={item_id}&item_stt={item_stt}
     */
    protected function clearTrackOrderCache(int $orderId): void
    {
        try {
            // Get all items for this order with their quantities
            $items = OrderItem::where('order_id', $orderId)
                ->select('id', 'quantity')
                ->get();

            $clearedKeys = [];

            $trackPrefixes = ["track_{$orderId}", "track_v2_{$orderId}"];
            foreach ($trackPrefixes as $baseKey) {
                Cache::forget($baseKey);
                $clearedKeys[] = $baseKey;
            }

            // Track cumulative stt and item_stt (page index)
            $cumulativeStt = 0;
            $itemStt = 0;

            foreach ($items as $item) {
                $itemStt++;
                $itemId = $item->id;
                $quantity = $item->quantity ?? 1;
                Cache::forget("track_v3_{$orderId}?page={$itemStt}");
                $clearedKeys[] = "track_v3_{$orderId}?page={$itemStt}";

                foreach ($trackPrefixes as $prefix) {
                    Cache::forget("{$prefix}?item_stt={$itemStt}");
                    Cache::forget("{$prefix}?item_id={$itemId}");
                    Cache::forget("{$prefix}?item_id={$itemId}&item_stt={$itemStt}");
                }

                // Clear cache for each quantity of this item
                for ($q = 1; $q <= $quantity; $q++) {
                    $cumulativeStt++;

                    foreach ($trackPrefixes as $prefix) {
                        $combinations = [
                            "{$prefix}?stt={$cumulativeStt}",
                            "{$prefix}?stt={$cumulativeStt}&item_id={$itemId}",
                            "{$prefix}?stt={$cumulativeStt}&item_stt={$itemStt}",
                            "{$prefix}?stt={$cumulativeStt}&item_id={$itemId}&item_stt={$itemStt}",
                        ];

                        foreach ($combinations as $key) {
                            Cache::forget($key);
                            $clearedKeys[] = $key;
                        }
                    }
                }
            }

            Log::info('Cleared track order cache (from OrderController)', [
                'order_id' => $orderId,
                'keys_count' => count($clearedKeys)
            ]);
        } catch (\Exception $e) {
            Log::error('Failed to clear track order cache', [
                'order_id' => $orderId,
                'error' => $e->getMessage()
            ]);
        }
    }
}
