<?php

namespace App\Http\Requests;

use App\Constants\HttpCode;
use App\Enums\OrderType;
use App\Enums\OrderFulfillStatus;
use App\Enums\UserRole;
use App\Models\Order;
use App\Models\OrderItem;
use Illuminate\Contracts\Validation\Validator;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Http\Exceptions\HttpResponseException;

class UpdateOrderLabelShipRequest extends FormRequest
{
    use \App\Http\Requests\Concerns\KiemTraFileEmb;
    use \App\Http\Requests\Concerns\ChuanHoaTruongDon;

    use \App\Http\Requests\Concerns\ChanFilePesTheoSeller;

    protected ?Order $existingOrder = null;
    protected array $changedFields = [];

    public function authorize(): bool
    {
        return true;
    }

    /** Vi tri in duoc phep cho item IN. Theu dung danh sach rieng o rules(). */
    public const PRINT_POSITIONS = ['front', 'back'];

    /** Chuan hoa kieu theu / kho / bang truoc khi validate (xem ChuanHoaTruongDon). */
    protected function prepareForValidation(): void
    {
        $this->chuanHoaTruongDon();
    }

    public function rules(): array
    {
        $partial = $this->boolean('partial_update');

        return [
            'id' => 'required|integer|exists:orders,id',
            'partial_update' => 'nullable|boolean',
            'order_type' => 'required|in:label_ship,seller_ship',
            'ref_id' => 'required|string|max:255',
            'api_key' => 'nullable|string|max:255',
            // `order_status` la trang thai HIEN TAI cua don (frontend gui len
            // chinh fulfill_status), khong phai trang thai muon chuyen sang.
            // 01/10/2026 mo cho `producing`: don dang san xuat van con sua duoc
            // ghi chu, dia chi, nhan van chuyen. `closed` van chan vi don da
            // hoan tien, sua lai la lech so sach.
            'order_status' => 'required|not_in:closed',
            'shipping_method' => 'required|in:standard,priority',
            'fulfillment_priority' => 'nullable|in:normal,priority',
            // shipping_label: required for label_ship, nullable for seller_ship
            'shipping_label' => 'nullable|url|max:1000',
            'shipping_service' => 'nullable|in:USPS,FedEx,UPS',
            'note' => 'nullable|string|max:1000',
            // address: required for seller_ship, nullable for label_ship
            'address' => 'nullable|array',
            'address.name' => 'nullable|string|max:255',
            'address.phone' => 'nullable|string|max:50',
            'address.street1' => 'nullable|string|max:500',
            'address.street2' => 'nullable|string|max:500',
            'address.city' => 'nullable|string|max:255',
            'address.state' => 'nullable|string|max:100',
            'address.zip' => 'nullable|string|max:20',
            'address.country' => 'nullable|string|max:10',
            'line_items' => $partial ? 'nullable|array|min:1' : 'required|array|min:1',
            'line_items.*.item_id' => $partial ? 'required|integer' : 'nullable|integer',
            'line_items.*.variant_id' => 'required|string|max:255',
            // Hinh thuc trang tri cua RIENG item nay. TUY CHON — khong gui thi
            // giu nguyen method dang co tren item, hoac suy tu nhan san pham
            // neu bien the vua bi doi sang san pham khac kenh.
            'line_items.*.method' => 'nullable|string|in:embroidery,print',
            'line_items.*.external_item_id' => 'nullable|string|max:255',
            'line_items.*.note' => 'nullable|string|max:1000',
            'line_items.*.product_name' => $partial ? 'nullable|string|max:500' : 'required|string|max:500',
            'line_items.*.quantity' => $partial ? 'nullable|integer|min:1' : 'required|integer|min:1',
            'line_items.*.mockup' => 'nullable|url|max:1000',
            'line_items.*.mockup_back' => 'nullable|url|max:1000',
            'line_items.*.mockup_sleeve_left' => 'nullable|url|max:1000',
            'line_items.*.mockup_sleeve_right' => 'nullable|url|max:1000',
            'line_items.*.print_files' => $partial ? 'nullable|array|min:1' : 'required|array|min:1',
            'line_items.*.print_files.*.key' => 'required|in:front,back,sleeve_left,sleeve_right,special_design,neck,wrap',
            'line_items.*.print_files.*.url' => 'nullable|url|max:1000',
            'line_items.*.print_files.*.url_emb' => 'nullable|url|max:1000',
            'line_items.*.print_files.*.url_pes' => 'nullable|url|max:1000',
            'line_items.*.print_files.*.url_dst' => 'nullable|url|max:1000',
            'line_items.*.print_files.*.dst_filename' => 'nullable|string|max:255',
            'line_items.*.print_files.*.size' => 'nullable|string|max:100',
            'line_items.*.print_files.*.manual_stitch_count' => 'nullable|integer|min:0|max:999999999',
        ];
    }

    public function withValidator($validator): void
    {
        $validator->after(function ($validator) {
            // Luong EMB: sua don cung khong nhan file PES/DST (giong luc tao don). Don cu (tao truoc
            // moc EMBCONV_SINCE) van theo luong PES: nhan PES, convert DST/JSON nhu cu.
            if (\App\Services\EmbConvService::dungLuongEmb((int) $this->input('id'))) {
                $this->chanFilePesNeuCan($validator);
                if ($validator->errors()->isNotEmpty()) {
                    return;
                }
            }

            // Find order by id
            $this->existingOrder = Order::find($this->input('id'));

            if (!$this->existingOrder) {
                $validator->errors()->add('id', 'Order not found');
                return;
            }

            // Verify ref_id matches
            if ($this->existingOrder->ref_id !== $this->input('ref_id')) {
                $validator->errors()->add('ref_id', 'ref_id does not match order');
                return;
            }

            // Validate order_type specific requirements
            $orderType = $this->input('order_type');

            // label_ship requires shipping_label
            if ($orderType === 'label_ship' && empty($this->input('shipping_label'))) {
                $validator->errors()->add('shipping_label', 'shipping_label is required for label_ship orders');
                return;
            }

            // Role-based edit permission
            $user = auth('jwt')->user();
            $userRoleId = $user->role_id ?? null;

            // Admin and Staff can edit ALL statuses
            // Seller can only edit orders with status: new_order or on_hold
            if (in_array($userRoleId, UserRole::sellerRoleIds())) {
                $sellerEditableStatuses = [
                    OrderFulfillStatus::NEW_ORDER,
                    OrderFulfillStatus::ON_HOLD,
                ];

                if (!in_array($this->existingOrder->fulfill_status, $sellerEditableStatuses)) {
                    $validator->errors()->add('order', 'Seller can only edit orders with status: new_order or on_hold. Current status: ' . $this->existingOrder->fulfill_status);
                    return;
                }
            }

            // Filter changed fields only
            $this->filterChangedFields();
        });

        // Luong EMB: doc thu file EMB — chay SAU CUNG, bo qua neu request da co loi.
        $validator->after(fn ($v) => $this->kiemTraFileEmb($v, true));
        $validator->after(fn ($v) => $this->kiemTraTruongDon($v));
    }

    /**
     * Compare and keep only changed fields
     */
    protected function filterChangedFields(): void
    {
        $order = $this->existingOrder;
        $orderType = $this->input('order_type');

        // Shipping label - for both label_ship and seller_ship
        if ($this->isLabelChanged()) {
            $this->changedFields['shipping_label'] = $this->input('shipping_label');
        }

        if ($this->input('shipping_method') !== $order->shipping_method) {
            $this->changedFields['shipping_method'] = $this->input('shipping_method');
        }

        // Hãng vận chuyển luôn là USPS: bỏ qua giá trị gửi lên, chỉ sửa đơn cũ lệch về USPS.
        if ($order->shipping_service !== \App\Enums\ShippingService::USPS) {
            $this->changedFields['shipping_service'] = \App\Enums\ShippingService::USPS;
        }

        // Fulfillment priority (normal/priority) — only when provided and actually changed.
        if ($this->has('fulfillment_priority')
            && $this->input('fulfillment_priority') !== $order->fulfillment_priority) {
            $this->changedFields['fulfillment_priority'] = $this->input('fulfillment_priority');
        }

        if ($this->input('note') !== $order->note) {
            $this->changedFields['note'] = $this->input('note');
        }

        // Address - for both label_ship and seller_ship
        $addressChanges = $this->compareAddress();
        if (!empty($addressChanges)) {
            $this->changedFields['address'] = $addressChanges;
        }

        // Line items - compare field by field
        $lineItemChanges = $this->compareLineItems();
        if (!empty($lineItemChanges)) {
            $this->changedFields['line_items'] = $lineItemChanges;
        }
    }

    /**
     * Compare address fields for both order types
     */
    protected function compareAddress(): array
    {
        $order = $this->existingOrder;
        $inputAddress = $this->input('address', []);
        $changedAddress = [];

        // Map input address fields to DB fields
        $addressMapping = [
            'name' => ['first_name', 'last_name'], // Special: name splits into first_name + last_name
            'phone' => 'phone',
            'street1' => 'address_1',
            'street2' => 'address_2',
            'city' => 'city',
            'state' => 'state',
            'zip' => 'postcode',
            'country' => 'country',
        ];

        // Compare name (special handling)
        if (isset($inputAddress['name'])) {
            $inputName = $inputAddress['name'];
            $dbName = trim(($order->first_name ?? '') . ' ' . ($order->last_name ?? ''));
            if ($inputName !== $dbName) {
                $changedAddress['name'] = $inputName;
            }
        }

        // Compare other fields
        foreach ($addressMapping as $inputKey => $dbKey) {
            if ($inputKey === 'name') continue; // Already handled
            // Chi so sanh truong co gui len; truong khong gui = giu nguyen (khong hieu la xoa)
            if (!array_key_exists($inputKey, $inputAddress)) continue;

            $inputValue = $inputAddress[$inputKey] ?? null;
            $dbValue = $order->{$dbKey} ?? null;

            if ($inputValue !== $dbValue) {
                $changedAddress[$inputKey] = $inputValue;
            }
        }

        return $changedAddress;
    }

    /**
     * Check if shipping label has changed (only for label_ship)
     * Handles 3 cases:
     * 1. Non-TikTok link (pdf) - stored as-is, compare directly
     * 2. TikTok link - converted to B2 jpg, compare with expected B2 URL
     * 3. Non-TikTok after convert - stored as B2 jpg
     */
    protected function isLabelChanged(): bool
    {
        $inputLabel = $this->input('shipping_label');
        $dbLabel = $this->existingOrder->shipping_label;

        // seller_ship doesn't have shipping_label
        if (empty($inputLabel)) {
            return false;
        }

        // Case 1: Giống nhau hoàn toàn (non-TikTok pdf)
        if ($inputLabel === $dbLabel) {
            return false;
        }

        // Case 2: Input là TikTok → chuyển thành expected B2 URL rồi so sánh
        if (str_contains($inputLabel ?? '', 'tiktokshops')) {
            $orderId = $this->existingOrder->id;
            $expectedB2Url = \Illuminate\Support\Facades\Storage::disk('b2')->url("label/original_{$orderId}_label.jpg");
            // Also accept the legacy hand-built form stored before this fix.
            $legacyB2Url = rtrim((string) config('filesystems.disks.b2.endpoint'), '/') . "/label/original_{$orderId}_label.jpg";
            return $expectedB2Url !== $dbLabel && $legacyB2Url !== $dbLabel;
        }

        // Case 3: Non-TikTok khác → so sánh trực tiếp
        return $inputLabel !== $dbLabel;
    }

    /**
     * Check if this is a seller_ship order (convert_label is null in DB)
     */
    public function isSellerShip(): bool
    {
        return $this->existingOrder && empty($this->existingOrder->convert_label);
    }

    /**
     * Compare line items field by field
     * Returns changed items in same format as body input
     */
    protected function compareLineItems(): array
    {
        $partial = $this->boolean('partial_update');
        // Get existing items preserving order (do NOT use keyBy as it overwrites duplicates)
        $existingItems = OrderItem::with('metas')
            ->where('order_id', $this->existingOrder->id)
            ->orderBy('id') // Preserve original order
            ->get();

        $inputItems = collect($this->input('line_items', []));
        $changedItems = [];

        $printFileKeys = ['front', 'back', 'sleeve_left', 'sleeve_right', 'special', 'special_design', 'neck', 'wrap'];

        // Match items by index (position in the list)
        // This assumes input items are in the same order as existing items
        foreach ($inputItems as $index => $inputItem) {
            $variantId = $inputItem['variant_id'] ?? '';

            // Try to find matching existing item by index first (same position)
            // If variant_id matches at same index, it's the correct item
            $existingItem = null;

            if ($partial && !empty($inputItem['item_id'])) {
                $existingItem = $existingItems->firstWhere('id', (int) $inputItem['item_id']);
            } elseif (isset($existingItems[$index]) && $existingItems[$index]->variant_id === $variantId) {
                $existingItem = $existingItems[$index];
            } else {
                // Fallback: Find first unprocessed item with matching variant_id
                // This handles cases where items may have been reordered
                foreach ($existingItems as $key => $item) {
                    if ($item->variant_id === $variantId && !isset($item->_processed)) {
                        $existingItem = $item;
                        $existingItems[$key]->_processed = true;
                        break;
                    }
                }
            }

            // New item - include all data
            if (!$existingItem) {
                $inputItem['_is_new'] = true;
                $changedItems[] = $inputItem;
                continue;
            }

            // Mark as processed to avoid matching same item twice
            $existingItem->_processed = true;

            // IMPORTANT: Include item_id for exact identification in backend
            $itemChanges = [
                'item_id' => $existingItem->id,
                'variant_id' => $variantId,
            ];
            $hasChanges = false;

            // Note: variant_id, product_name, quantity are NOT updatable (like ref_id)
            // Only compare mockup fields and print_files

            if (array_key_exists('mockup', $inputItem) && ($inputItem['mockup'] ?? null) !== $existingItem->mockup) {
                $itemChanges['mockup'] = $inputItem['mockup'] ?? null;
                $hasChanges = true;
            }

            if (array_key_exists('mockup_back', $inputItem) && ($inputItem['mockup_back'] ?? null) !== $existingItem->mockup_back) {
                $itemChanges['mockup_back'] = $inputItem['mockup_back'] ?? null;
                $hasChanges = true;
            }

            // Per-item note (editable in the Edit Order form). Normalize empty string to null.
            if (array_key_exists('note', $inputItem)) {
                $inputNote = ($inputItem['note'] ?? '') === '' ? null : $inputItem['note'];
                if ($inputNote !== ($existingItem->note ?: null)) {
                    $itemChanges['note'] = $inputNote;
                    $hasChanges = true;
                }
            }

            // Compare print_files
            $existingMetas = $existingItem->metas->keyBy('meta_key');
            $inputPrintFiles = collect($inputItem['print_files'] ?? [])->keyBy('key');
            $changedPrintFiles = [];

            foreach ($printFileKeys as $key) {
                $inputFile = $inputPrintFiles->get($key);
                if (!$inputFile) continue;

                $isPrintOrder = $this->existingOrder?->order_type === OrderType::TUMBLER;
                $existingImage = $existingMetas->get($key . '_image')?->meta_value;
                $existingPes = $existingMetas->get($key)?->meta_value;
                $existingEmb = $existingMetas->get($key . '_emb')?->meta_value;
                $existingDst = $existingMetas->get($key . '_dst_source')?->meta_value
                    ?? $existingMetas->get($key . '_dst')?->meta_value;

                $fileChanges = ['key' => $key];
                $fileHasChanges = false;

                if ($isPrintOrder) {
                    if (array_key_exists('url', $inputFile) && ($inputFile['url'] ?? null) !== $existingImage) {
                        $inputImage = $inputFile['url'] ?? null;
                        $fileChanges['url'] = $inputImage;
                        $fileHasChanges = true;
                    }
                } else {
                    if (array_key_exists('url_pes', $inputFile) && ($inputFile['url_pes'] ?? null) !== $existingPes) {
                        $inputPes = $inputFile['url_pes'] ?? null;
                        $fileChanges['url_pes'] = $inputPes;
                        $fileHasChanges = true;
                    }

                    // Gui lai link goc dang luu (`{mat}_emb_original`) = khong doi file EMB.
                    $existingEmbGoc = $existingMetas->get($key . '_emb_original')?->meta_value;
                    if (array_key_exists('url_emb', $inputFile) && ($inputFile['url_emb'] ?? null) !== $existingEmb
                        && ($existingEmbGoc === null || ($inputFile['url_emb'] ?? null) !== $existingEmbGoc)) {
                        $inputEmb = $inputFile['url_emb'] ?? null;
                        $fileChanges['url_emb'] = $inputEmb;
                        $fileHasChanges = true;
                    }

                    if (array_key_exists('url_dst', $inputFile) && ($inputFile['url_dst'] ?? null) !== $existingDst) {
                        $inputDst = $inputFile['url_dst'] ?? null;
                        $fileChanges['url_dst'] = $inputDst;
                        if (!empty($inputFile['dst_filename'])) {
                            $fileChanges['dst_filename'] = $inputFile['dst_filename'];
                        }
                        $fileHasChanges = true;
                    }
                }

                // Compare print size (khổ). Stored on the position's metas (key / key_emb / key_pes).
                $existingSize = $existingMetas->get($key)?->print_size
                    ?? $existingMetas->get($key . '_emb')?->print_size
                    ?? $existingMetas->get($key . '_pes')?->print_size;
                $inputSize = $inputFile['size'] ?? null;
                $normExistingSize = ($existingSize === '' ? null : $existingSize);
                $normInputSize = ($inputSize === '' ? null : $inputSize);
                if (array_key_exists('size', $inputFile) && $normInputSize !== $normExistingSize) {
                    $fileChanges['size'] = $normInputSize;
                    $fileHasChanges = true;
                }

                // Compare manually entered stitch count. This is separate from the legacy `switch`
                // value populated by conversion/reporting flows.
                $existingStitchCount = $existingMetas->get($key)?->manual_stitch_count
                    ?? $existingMetas->get($key . '_emb')?->manual_stitch_count
                    ?? $existingMetas->get($key . '_dst')?->manual_stitch_count
                    ?? $existingMetas->get($key . '_pdf')?->manual_stitch_count
                    ?? $existingMetas->get($key . '_json')?->manual_stitch_count
                    ?? $existingMetas->get($key . '_image')?->manual_stitch_count;
                $inputStitchCount = $inputFile['manual_stitch_count'] ?? null;
                $normExistingStitchCount = ($existingStitchCount === null || $existingStitchCount === '') ? null : (int) $existingStitchCount;
                $normInputStitchCount = ($inputStitchCount === null || $inputStitchCount === '') ? null : (int) $inputStitchCount;
                if (array_key_exists('manual_stitch_count', $inputFile) && $normInputStitchCount !== $normExistingStitchCount) {
                    $fileChanges['manual_stitch_count'] = $normInputStitchCount;
                    $fileHasChanges = true;
                }

                if ($fileHasChanges) {
                    $changedPrintFiles[] = $fileChanges;
                    $hasChanges = true;
                }
            }

            if (!empty($changedPrintFiles)) {
                $itemChanges['print_files'] = $changedPrintFiles;
            }

            if (($this->existingOrder?->order_type === OrderType::TUMBLER) && !$hasChanges) {
                $hasDesignImage = $existingMetas->has('front_image') || $existingMetas->has('wrap_image');
                $hasQr = $existingMetas->has('special_design_qr');
                $hasMergeImage = $existingMetas->has('merge_image');

                if ($hasDesignImage && $hasQr && !$hasMergeImage) {
                    $itemChanges['_regenerate_merge'] = true;
                    $hasChanges = true;
                }
            }

            if ($hasChanges) {
                $changedItems[] = $itemChanges;
            }
        }

        // Check for deleted items
        if (!$partial) {
            foreach ($existingItems as $existingItem) {
                if (!isset($existingItem->_processed)) {
                    $changedItems[] = [
                        'item_id' => $existingItem->id,
                        'variant_id' => $existingItem->variant_id,
                        '_is_deleted' => true,
                    ];
                }
            }
        }

        return $changedItems;
    }

    // Getter 
    public function getExistingOrder(): ?Order
    {
        return $this->existingOrder;
    }

    public function getChangedFields(): array
    {
        return $this->changedFields;
    }

    public function hasChanges(): bool
    {
        return !empty($this->changedFields);
    }

    protected function failedValidation(Validator $validator): void
    {
        throw new HttpResponseException(
            response()->json([
                'code' => HttpCode::VALIDATION_ERROR,
                'status' => false,
                'message' => 'Validation failed',
                'errors' => $validator->errors()
            ], HttpCode::VALIDATION_ERROR)
        );
    }
}
