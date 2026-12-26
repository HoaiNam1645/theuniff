<?php

namespace App\Swagger\Seller\Docs;

/**
 * ==================== CREATE ORDER ====================
 * @OA\Post(
 *     path="/api/orders/create",
 *     operationId="createOrder",
 *     tags={"Create Order"},
 *     summary="Tạo đơn hàng",
 *     @OA\RequestBody(
 *         required=true,
 *         description="Thông tin đơn hàng - Chọn example phù hợp với loại đơn",
 *         @OA\JsonContent(
 *             required={"api_key", "order_type", "ref_id", "order_status", "shipping_method", "line_items"},
 *             @OA\Property(property="api_key", type="string", example="shpat_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxx", description="API key của store seller. Endpoint tạo đơn xác thực bằng key này."),
 *             @OA\Property(property="order_type", type="string", enum={"label_ship", "seller_ship"}, example="seller_ship", description="`label_ship`: seller gửi sẵn label. `seller_ship`: hệ thống xử lý ship, cần address."),
 *             @OA\Property(property="ref_id", type="string", maxLength=255, example="ORDER-12345", description="Mã đơn duy nhất phía seller. Trùng ref_id sẽ trả 409."),
 *             @OA\Property(property="seller_ref", type="string", nullable=true, maxLength=255, example="SELLER-REF-123"),
 *             @OA\Property(property="order_status", type="string", enum={"new_order", "test_order", "priority"}, example="new_order", description="`priority` được map về fulfill_status `new_order`; ưu tiên xử lý dùng thêm `fulfillment_priority`."),
 *             @OA\Property(property="shipping_method", type="string", enum={"standard", "priority"}, example="standard"),
 *             @OA\Property(property="shipping_service", type="string", enum={"USPS", "FedEx", "UPS"}, nullable=true, example="USPS", description="Luôn là USPS — giá trị gửi lên bị bỏ qua (giữ trường để không vỡ tích hợp cũ)."),
 *             @OA\Property(property="shipping_label", type="string", nullable=true, format="url", maxLength=1000, example="https://example.com/label.pdf", description="Bắt buộc khi `order_type=label_ship`; bỏ qua khi `seller_ship`. Phải là link file PDF (link TikTok / Google Drive không có đuôi vẫn nhận); link ảnh (.png/.jpg/...) hoặc file tải dở (.crdownload) bị từ chối."),
 *             @OA\Property(property="fulfillment_priority", type="string", nullable=true, example="normal", description="Lấy danh sách từ `/api/metadata/fulfillment-priorities`. Nếu không gửi, mặc định `normal`."),
 *             @OA\Property(property="note", type="string", nullable=true, maxLength=1000, example="Ghi chú đơn hàng"),
 *             @OA\Property(
 *                 property="address",
 *                 type="object",
 *                 nullable=true,
 *                 description="Bắt buộc khi `order_type=seller_ship`; không cần khi `label_ship`. `country` bắt buộc đúng 2 ký tự, ví dụ US.",
 *                 required={"name", "street1", "city", "state", "zip", "country"},
 *                 @OA\Property(property="name", type="string", maxLength=255, example="John Doe"),
 *                 @OA\Property(property="phone", type="string", nullable=true, maxLength=50, example="1234567890"),
 *                 @OA\Property(property="street1", type="string", maxLength=255, example="123 Main St"),
 *                 @OA\Property(property="street2", type="string", nullable=true, maxLength=255, example="Apt 4B"),
 *                 @OA\Property(property="city", type="string", maxLength=100, example="New York"),
 *                 @OA\Property(property="state", type="string", maxLength=100, example="NY", description="Mã bang 2 chữ. Gửi chữ thường (`ny`) hoặc tên đầy đủ (`New York`) sẽ tự đổi thành `NY`."),
 *                 @OA\Property(property="zip", type="string", maxLength=20, example="10001"),
 *                 @OA\Property(property="country", type="string", minLength=2, maxLength=2, example="US")
 *             ),
 *             @OA\Property(
 *                 property="line_items",
 *                 type="array",
 *                 minItems=1,
 *                 @OA\Items(
 *                     required={"variant_id", "product_name", "quantity", "print_files"},
 *                     @OA\Property(property="method", type="string", enum={"embroidery", "print"}, nullable=true, example="embroidery", description="Tuỳ chọn nếu variant chỉ hỗ trợ một hình thức; nên gửi rõ nếu variant hỗ trợ cả in và thêu."),
 *                     @OA\Property(property="variant_id", type="string", maxLength=255, example="CAMI-BLACK-L", description="Lấy từ endpoint `all-variants`."),
 *                     @OA\Property(property="external_item_id", type="string", nullable=true, maxLength=255, example="A01", description="ID item phía seller. Khi quantity > 1 backend tách thành A01-1, A01-2..."),
 *                     @OA\Property(property="note", type="string", nullable=true, maxLength=1000, example="Ghi chú riêng item"),
 *                     @OA\Property(property="product_name", type="string", maxLength=500, example="3 lỗ"),
 *                     @OA\Property(property="quantity", type="integer", minimum=1, example=1),
 *                     @OA\Property(property="mockup", type="string", nullable=true, format="url", maxLength=1000, example="https://example.com/mockup-front.jpg", description="`label_ship` bắt buộc có ít nhất một mockup trong 4 field mockup; `seller_ship` không bắt buộc."),
 *                     @OA\Property(property="mockup_back", type="string", nullable=true, format="url", maxLength=1000),
 *                     @OA\Property(property="mockup_sleeve_left", type="string", nullable=true, format="url", maxLength=1000),
 *                     @OA\Property(property="mockup_sleeve_right", type="string", nullable=true, format="url", maxLength=1000),
 *                     @OA\Property(
 *                         property="print_files",
 *                         type="array",
 *                         minItems=1,
 *                         @OA\Items(
 *                             required={"key"},
 *                             @OA\Property(property="key", type="string", enum={"front", "back", "sleeve_left", "sleeve_right", "neck", "special_design"}, example="front", description="Item `method=print` chỉ nhận `front`, `back`. `special_design` chỉ dùng cho `label_ship`."),
 *                             @OA\Property(property="url", type="string", nullable=true, format="url", maxLength=1000, example="https://example.com/design.png", description="File thiết kế cho item in (PNG/JPG/PDF). Không dùng cho item thêu — item thêu gửi `url_emb`."),
 *                             @OA\Property(property="url_emb", type="string", nullable=true, format="url", maxLength=1000, example="https://example.com/design.emb", description="Link file .emb hoặc Google Drive tới 1 file (hệ thống đọc số mũi). Hệ thống tải file về và lưu bản sao lên kho Lemiex; response trả `emb_url` (bản lưu) và `emb_original_url` (link gốc bạn gửi). Gửi ảnh / link khác vẫn được nhận nhưng đơn chuyển On Hold."),
 *                             @OA\Property(property="url_pes", type="string", nullable=true, format="url", maxLength=1000, deprecated=true, example=null, description="Ngừng dùng cho đơn mới: luồng EMB không nhận file PES — gửi giá trị khác rỗng sẽ bị từ chối (422). Riêng khi sửa đơn tạo trước 25/12/2026 03:18 UTC vẫn nhận PES như cũ."),
 *                             @OA\Property(property="embroidery_type", type="string", nullable=true, maxLength=100, example="standard", description="`standard` hoặc `value` từ `/api/embroidery-types` (hiện: `3D`, `Glitter`). Không phân biệt hoa thường; giá trị khác bị từ chối (400)."),
 *                             @OA\Property(property="embroidery_color", type="string", nullable=true, maxLength=50, example="Gold"),
 *                             @OA\Property(property="is_no_design", type="boolean", nullable=true, default=false, example=false, description="Nếu true thì mặt này được phép không có URL."),
 *                             @OA\Property(property="size", type="string", nullable=true, maxLength=100, example="7 x 7", description="Khổ thêu, lấy `value` từ `/api/print-sizes` (hiện: `4.7 x 4.7`, `7 x 3.5`, `7 x 7`, `8.7 x 2.6`); `7x7` tự đổi thành `7 x 7`, khổ khác bị từ chối (400). Một số seller bắt buộc gửi cho mỗi mặt có file.")
 *                         )
 *                     )
 *                 )
 *             ),
 *             @OA\Examples(
 *                 example="LABEL_SHIP",
 *                 summary="Đơn LABEL_SHIP - Có sẵn nhãn vận chuyển, KHÔNG cần địa chỉ",
 *                 value={
 *                     "api_key": "shpat_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
 *                     "order_type": "label_ship",
 *                     "ref_id": "ORDER-12345",
 *                     "seller_ref": "SELLER-REF-123",
 *                     "order_status": "new_order",
 *                     "shipping_method": "standard",
 *                     "shipping_service": "USPS",
 *                     "shipping_label": "https://example.com/label.pdf",
 *                     "fulfillment_priority": "normal",
 *                     "note": "Ghi chú đơn hàng",
 *                     "address": null,
 *                     "line_items": {
 *                         {
 *                             "method": "embroidery",
 *                             "variant_id": "VARIANT-001",
 *                             "external_item_id": "A01",
 *                             "note": "Ghi chú riêng cho item này (optional)",
 *                             "product_name": "T-Shirt Classic",
 *                             "quantity": 2,
 *                             "mockup": "https://example.com/mockup.jpg",
 *                             "mockup_back": "https://example.com/mockup-back.jpg",
 *                             "print_files": {
 *                                 {"key": "front", "url_emb": "https://example.com/front.emb", "embroidery_type": "standard", "embroidery_color": null, "is_no_design": false, "size": "7 x 7"},
 *                                 {"key": "back", "url_emb": "https://example.com/back.emb", "embroidery_type": null, "embroidery_color": null, "is_no_design": false}
 *                             }
 *                         }
 *                     }
 *                 }
 *             ),
 *             @OA\Examples(
 *                 example="SELLER_SHIP",
 *                 summary="Đơn SELLER_SHIP - Hệ thống xử lý ship, cần địa chỉ + print_files",
 *                 value={
 *                     "api_key": "shpat_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
 *                     "order_type": "seller_ship",
 *                     "ref_id": "ORDER-12345",
 *                     "seller_ref": "SELLER-REF-123",
 *                     "order_status": "new_order",
 *                     "shipping_method": "standard",
 *                     "shipping_service": "USPS",
 *                     "shipping_label": null,
 *                     "fulfillment_priority": "normal",
 *                     "note": "Ghi chú đơn hàng",
 *                     "address": {
 *                         "name": "John Doe",
 *                         "phone": "1234567890",
 *                         "street1": "123 Main St",
 *                         "street2": "Apt 4B",
 *                         "city": "New York",
 *                         "state": "NY",
 *                         "zip": "10001",
 *                         "country": "US"
 *                     },
 *                     "line_items": {
 *                         {
 *                             "method": "embroidery",
 *                             "variant_id": "VARIANT-001",
 *                             "external_item_id": "A01",
 *                             "note": "Ghi chú riêng cho item này (optional)",
 *                             "product_name": "T-Shirt Classic",
 *                             "quantity": 2,
 *                             "mockup": "https://example.com/mockup.jpg",
 *                             "mockup_back": "https://example.com/mockup-back.jpg",
 *                             "print_files": {
 *                                 {"key": "front", "url_emb": "https://example.com/front.emb", "embroidery_type": "standard", "embroidery_color": null, "is_no_design": false, "size": "7 x 7"},
 *                                 {"key": "back", "url_emb": "https://example.com/back.emb", "embroidery_type": "metallic", "embroidery_color": "Gold", "is_no_design": false}
 *                             }
 *                         }
 *                     }
 *                 }
 *             ),
 *             @OA\Examples(
 *                 example="MIXED",
 *                 summary="Đơn TRỘN - một kiện vừa có hàng thêu vừa có hàng in",
 *                 value={
 *                     "api_key": "shpat_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
 *                     "order_type": "seller_ship",
 *                     "ref_id": "ORDER-MIXED-001",
 *                     "order_status": "new_order",
 *                     "shipping_method": "standard",
 *                     "shipping_service": "USPS",
 *                     "fulfillment_priority": "normal",
 *                     "note": "Item 1 thêu, item 2 in — cùng một kiện",
 *                     "address": {
 *                         "name": "John Doe",
 *                         "phone": "1234567890",
 *                         "street1": "123 Main St",
 *                         "street2": null,
 *                         "city": "New York",
 *                         "state": "NY",
 *                         "zip": "10001",
 *                         "country": "US"
 *                     },
 *                     "line_items": {
 *                         {
 *                             "method": "embroidery",
 *                             "variant_id": "CC1717-BLACK-L",
 *                             "external_item_id": "A01",
 *                             "product_name": "T-Shirt Comfort 1717",
 *                             "quantity": 1,
 *                             "mockup": "https://example.com/mockup-theu.jpg",
 *                             "print_files": {
 *                                 {"key": "front", "url_emb": "https://example.com/front.emb", "embroidery_type": "standard", "embroidery_color": "Gold", "is_no_design": false}
 *                             }
 *                         },
 *                         {
 *                             "method": "print",
 *                             "variant_id": "BABYTEE-WHITE-M",
 *                             "external_item_id": "A02",
 *                             "product_name": "1010 - Baby tee",
 *                             "quantity": 1,
 *                             "mockup": "https://example.com/mockup-in.jpg",
 *                             "print_files": {
 *                                 {"key": "front", "url": "https://example.com/design.png", "size": "7 x 7", "is_no_design": false}
 *                             }
 *                         }
 *                     }
 *                 }
 *             )
 *         )
 *     ),
 *     @OA\Response(
 *         response=200,
 *         description="Tạo đơn thành công",
 *         @OA\JsonContent(
 *             @OA\Property(property="code", type="integer", example=200),
 *             @OA\Property(property="status", type="boolean", example=true),
 *             @OA\Property(property="message", type="string", example="Success"),
 *             @OA\Property(property="data", type="object",
 *                 @OA\Property(property="order_id", type="integer", example=12345)
 *             )
 *         )
 *     ),
 *     @OA\Response(
 *         response=409,
 *         description="Đơn hàng đã tồn tại (ref_id trùng)",
 *         @OA\JsonContent(
 *             @OA\Property(property="code", type="integer", example=409),
 *             @OA\Property(property="status", type="boolean", example=false),
 *             @OA\Property(property="message", type="string", example="Order already exists"),
 *             @OA\Property(property="data", type="object",
 *                 @OA\Property(property="order_id", type="integer", example=12345),
 *                 @OA\Property(property="ref_id", type="string", example="ORDER-12345"),
 *                 @OA\Property(property="fulfill_status", type="string", example="new_order")
 *             )
 *         )
 *     ),
 *     @OA\Response(
 *         response=400,
 *         description="Sai dữ liệu đầu vào. Gồm cả `line_items[].method` không nằm trong {embroidery, print}, và `order_type` không phải `seller_ship`/`label_ship`.",
 *         @OA\JsonContent(
 *             @OA\Property(property="code", type="integer", example=400),
 *             @OA\Property(property="status", type="boolean", example=false),
 *             @OA\Property(property="message", type="string", example="Validation failed"),
 *             @OA\Property(property="errors", type="object", description="Map field → mảng thông báo.", example={"line_items.0.method": {"The selected line_items.0.method is invalid."}})
 *         )
 *     ),
 *     @OA\Response(
 *         response=401,
 *         description="API key không hợp lệ",
 *         @OA\JsonContent(
 *             @OA\Property(property="code", type="integer", example=401),
 *             @OA\Property(property="status", type="boolean", example=false),
 *             @OA\Property(property="message", type="string", example="Invalid API key")
 *         )
 *     ),
 *     @OA\Response(
 *         response=403,
 *         description="Store không thuộc tài khoản Seller/SellerPartner",
 *         @OA\JsonContent(
 *             @OA\Property(property="code", type="integer", example=403),
 *             @OA\Property(property="status", type="boolean", example=false),
 *             @OA\Property(property="message", type="string", example="Account is not Seller")
 *         )
 *     ),
 *     @OA\Response(
 *         response=422,
 *         description="Business validation: sản phẩm không hỗ trợ method đã chọn; thiếu print size; gửi file PES/DST (`line_items.{i}.print_files.{j}.url_emb`: 'Hệ thống chỉ nhận file EMB (url_emb). Không gửi file PES/DST.'); hoặc `seller_ship` không giao tại Mỹ.",
 *         @OA\JsonContent(
 *             @OA\Property(property="code", type="integer", example=422),
 *             @OA\Property(property="status", type="boolean", example=false),
 *             @OA\Property(property="message", type="string", example="Sản phẩm không hỗ trợ hình thức đã chọn: TUMBLER-16OZ-001"),
 *             @OA\Property(property="errors", type="array", @OA\Items(
 *                 @OA\Property(property="variant_id", type="string", example="TUMBLER-16OZ-001"),
 *                 @OA\Property(property="reason", type="string", example="unsupported_method"),
 *                 @OA\Property(property="method", type="string", enum={"embroidery", "print"}, example="embroidery")
 *             ))
 *         )
 *     )
 * )
 *
 * ==================== GET ORDER DETAIL ====================
 * @OA\Get(
 *     path="/api/orders/{id}",
 *     operationId="getOrderDetail",
 *     tags={"Track Order"},
 *     summary="Chi tiết đơn hàng",
 *     description="Lấy thông tin chi tiết đầy đủ của một đơn hàng bao gồm sản phẩm, địa chỉ, chi phí và trạng thái. Có `emb_flow` (false = đơn cũ luồng PES, true = luồng EMB). Trong `items[].designs[]`: `emb_url` là bản lưu file EMB trên kho Lemiex, `emb_original_url` là link gốc bạn gửi; đơn cũ có thêm các trường PES/DST.",
 *     security={{"bearerAuth": {}}},
 *     @OA\Parameter(name="id", in="path", required=true, @OA\Schema(type="integer"), description="Order ID"),
 *     @OA\Response(
 *         response=200,
 *         description="Thành công",
 *         @OA\JsonContent(
 *             @OA\Property(property="code", type="integer", example=200),
 *             @OA\Property(property="success", type="boolean", example=true),
 *             @OA\Property(
 *                 property="data",
 *                 type="object",
 *                 @OA\Property(property="id", type="integer", example=12345),
 *                 @OA\Property(property="ref_id", type="string", example="ORDER-12345"),
 *                 @OA\Property(property="order_stt", type="string", example="01_07 12.345"),
 *                 @OA\Property(property="fulfill_status", type="string", example="producing", description="Trạng thái: new_order, producing, qc_pass, shipped, cancelled..."),
 *                 @OA\Property(property="payment_status", type="string", example="paid"),
 *                 @OA\Property(property="order_type", type="string", example="Shirt"),
 *                 @OA\Property(property="shipping_method", type="string", example="standard"),
 *                 @OA\Property(property="tracking_id", type="string", example="9400111899223456789012"),
 *                 @OA\Property(property="tracking_link", type="string", example="https://tools.usps.com/go/TrackConfirmAction?tLabels=xxx"),
 *                 @OA\Property(property="print_cost", type="number", example=15.50),
 *                 @OA\Property(property="shipping_cost", type="number", example=0.50),
 *                 @OA\Property(property="extra_fee", type="number", example=0.00),
 *                 @OA\Property(property="refund_fee", type="number", example=0.00),
 *                 @OA\Property(property="total_cost", type="number", example=16.00),
 *                 @OA\Property(property="first_name", type="string", example="John"),
 *                 @OA\Property(property="last_name", type="string", example="Doe"),
 *                 @OA\Property(property="address_1", type="string", example="123 Main St"),
 *                 @OA\Property(property="city", type="string", example="New York"),
 *                 @OA\Property(property="state", type="string", example="NY"),
 *                 @OA\Property(property="postcode", type="string", example="10001"),
 *                 @OA\Property(property="country", type="string", example="US"),
 *                 @OA\Property(property="created_at", type="string", format="date-time"),
 *                 @OA\Property(
 *                     property="items",
 *                     type="array",
 *                     description="Danh sách sản phẩm trong đơn",
 *                     @OA\Items(
 *                         @OA\Property(property="id", type="integer", example=1001),
 *                         @OA\Property(property="variant_id", type="string", example="GD-1800-Black-L"),
 *                         @OA\Property(property="method", type="string", enum={"embroidery", "print"}, example="embroidery", description="Hình thức trang trí hệ thống đã chốt cho dòng hàng này. Có thể khác giá trị bạn gửi lên nếu sản phẩm chỉ làm được một hình thức."),
 *                         @OA\Property(property="external_item_id", type="string", nullable=true, example="A01-1", description="ID seller tự đặt để map item về hệ thống của họ (optional). Khi line item có quantity > 1, mỗi dòng được tách kèm suffix -{n}: vd gửi `A01` qty 2 → `A01-1`, `A01-2`."),
 *                         @OA\Property(property="note", type="string", nullable=true, example="Ghi chú riêng cho item này", description="Ghi chú riêng cho từng item (optional)."),
 *                         @OA\Property(property="product_name", type="string", example="Custom T-Shirt"),
 *                         @OA\Property(property="quantity", type="integer", example=2),
 *                         @OA\Property(property="price", type="number", example=7.50),
 *                         @OA\Property(property="status", type="boolean", example=false, description="Đã xử lý xong toàn bộ workflow chưa"),
 *                         @OA\Property(property="mockup", type="string", example="https://example.com/mockup-front.png"),
 *                         @OA\Property(property="mockup_back", type="string", nullable=true, example="https://example.com/mockup-back.png"),
 *                         @OA\Property(
 *                             property="designs",
 *                             type="array",
 *                             description="Design files theo từng vị trí (front, back, sleeve_left, sleeve_right, neck, ...) — đầy đủ URL từng loại file. Khi cần gửi sang API Update/Create Order, map field: position→key, pdf_url→url, emb_url→url_emb (luồng EMB không gửi PES/DST).",
 *                             @OA\Items(
 *                                 @OA\Property(property="position", type="string", example="front", description="Vị trí: front, back, sleeve_left, sleeve_right, neck, special_design"),
 *                                 @OA\Property(property="meta_id", type="integer", nullable=true, example=987),
 *                                 @OA\Property(property="pdf_url", type="string", nullable=true, example="https://example.com/designs/front.pdf"),
 *                                 @OA\Property(property="dst_url", type="string", nullable=true, example="https://example.com/designs/front.dst", description="Chỉ có ở luồng PES cũ — luồng EMB không trả trường này."),
 *                                 @OA\Property(property="emb_url", type="string", nullable=true, example="https://example.com/designs/front.emb"),
 *                                 @OA\Property(property="pes_url", type="string", nullable=true, example="https://example.com/designs/front.pes", description="Chỉ có ở luồng PES cũ — luồng EMB không trả trường này."),
 *                                 @OA\Property(property="stitch_count", type="integer", example=12500, description="Số mũi thêu, lấy từ file DST"),
 *                                 @OA\Property(property="embroidery_type", type="string", example="standard", description="`standard` hoặc `value` từ `/api/embroidery-types` (hiện: `3D`, `Glitter`); giá trị khác bị từ chối."),
 *                                 @OA\Property(property="embroidery_color", type="string", nullable=true, example="Gold", description="Màu chỉ của loại thêu (nếu loại đó có danh sách màu); không ảnh hưởng phí")
 *                             )
 *                         ),
 *                         @OA\Property(property="qr_codes", type="array", nullable=true, description="Danh sách URL QR code của special_design (rỗng nếu không có)", @OA\Items(type="string", format="url", example="https://example.com/qr/special-123.png")),
 *                         @OA\Property(property="merge_images", type="array", nullable=true, description="Danh sách URL ảnh merged dùng cho đơn Tumbler/Print (rỗng nếu không có)", @OA\Items(type="string", format="url", example="https://example.com/merge/item-1001.png")),
 *                         @OA\Property(
 *                             property="variant",
 *                             type="object",
 *                             nullable=true,
 *                             description="Thông tin chi tiết variant",
 *                             @OA\Property(property="style", type="string", example="Gildan 5000"),
 *                             @OA\Property(property="color", type="string", example="Black"),
 *                             @OA\Property(property="size", type="string", example="L"),
 *                             @OA\Property(property="sku", type="string", example="GIL5000-BLK-L")
 *                         )
 *                     )
 *                 )
 *             )
 *         )
 *     ),
 *     @OA\Response(
 *         response=404,
 *         description="Đơn hàng không tìm thấy",
 *         @OA\JsonContent(
 *             @OA\Property(property="code", type="integer", example=404),
 *             @OA\Property(property="status", type="boolean", example=false),
 *             @OA\Property(property="message", type="string", example="Order not found")
 *         )
 *     ),
 *     @OA\Response(
 *         response=403,
 *         description="Không có quyền truy cập đơn hàng này",
 *         @OA\JsonContent(
 *             @OA\Property(property="code", type="integer", example=403),
 *             @OA\Property(property="status", type="boolean", example=false),
 *             @OA\Property(property="message", type="string", example="You do not have permission to view this order")
 *         )
 *     )
 * )
 *
 * ==================== UPDATE ORDER ====================
 * @OA\Put(
 *     path="/api/orders/update",
 *     operationId="updateOrder",
 *     tags={"Update Order"},
 *     summary="Cập nhật đơn hàng",
 *     description="Cập nhật thông tin đơn hàng (địa chỉ, shipping, line items, design files). Truyền **toàn bộ payload đầy đủ** giống lúc tạo — backend sẽ tự so sánh với DB và chỉ áp dụng những field thay đổi. <br/><br/> **Phân quyền chỉnh sửa theo trạng thái:** <ul><li>Admin/Staff: chỉnh được mọi trạng thái trừ `closed`.</li><li>Seller: chỉ chỉnh được khi đơn đang ở `new_order` hoặc `on_hold`.</li></ul> **Các field bắt buộc truyền nhưng KHÔNG được thay đổi** (chỉ dùng để định danh): `id`, `order_type`, `ref_id`, `order_status`, `seller_ref`, `api_key`. Trong mỗi line item: `variant_id`, `product_name`, `quantity`. <br/><br/> **Field có thể update:** `shipping_method`, `shipping_service`, `shipping_label` (label_ship), `note`, `address.*` (seller_ship), `line_items[].mockup`, `line_items[].mockup_back`, `line_items[].print_files[]`. <br/><br/> **Xoá item:** Item nào tồn tại trong DB nhưng không có trong `line_items` của request sẽ bị xoá — trừ khi gửi `partial_update=true` (chỉ sửa các item có `item_id`). <br/><br/> **Luồng EMB:** file mới gửi lên được đọc và lưu bản sao như lúc tạo đơn; không phải EMB thì đơn chuyển On Hold, thay bằng EMB hợp lệ thì gỡ đánh dấu; không nhận PES/DST. Gửi lại đúng link gốc (`emb_original_url`) không tính là đổi file. <br/><br/> **Đơn cũ:** Đơn tạo trước 25/12/2026 03:18 UTC (trước khi chuyển sang EMB) vẫn theo luồng PES khi sửa: nhận và convert PES, trả các trường PES/DST.",
 *     security={{"bearerAuth": {}}},
 *     @OA\RequestBody(
 *         required=true,
 *         description="Payload đầy đủ — backend tự diff và chỉ cập nhật phần khác biệt.",
 *         @OA\JsonContent(
 *             required={"id", "order_type", "ref_id", "order_status", "shipping_method", "line_items"},
 *             @OA\Property(property="id", type="integer", example=12345, description="ID đơn hàng cần cập nhật"),
 *             @OA\Property(property="partial_update", type="boolean", nullable=true, default=false, example=false, description="`true`: chỉ gửi các item muốn sửa (mỗi item bắt buộc có `item_id`); item không gửi được GIỮ NGUYÊN, không bị xoá; `line_items` có thể bỏ trống nếu chỉ sửa thông tin đơn. `false` (mặc định): gửi đủ payload, item không có trong request sẽ bị xoá."),
 *             @OA\Property(property="order_type", type="string", enum={"label_ship", "seller_ship"}, example="label_ship", description="Phải đúng với loại đơn hiện tại"),
 *             @OA\Property(property="ref_id", type="string", maxLength=255, example="ORDER-12345", description="ref_id phải khớp với đơn trong DB"),
 *             @OA\Property(property="api_key", type="string", nullable=true, maxLength=255, example="shpat_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"),
 *             @OA\Property(property="order_status", type="string", example="new_order", description="Trạng thái HIỆN TẠI của đơn. Bắt buộc truyền nhưng không được là `closed` (đơn đã đóng không sửa được; đơn `producing` vẫn sửa được ghi chú, địa chỉ, label). Giá trị này không cập nhật vào DB."),
 *             @OA\Property(property="shipping_method", type="string", enum={"standard", "priority"}, example="standard"),
 *             @OA\Property(property="shipping_label", type="string", nullable=true, format="url", maxLength=1000, example="https://open-fs.tiktokshops.us/label/12345.pdf", description="Bắt buộc khi `order_type=label_ship`. Bỏ qua khi `seller_ship`."),
 *             @OA\Property(property="seller_ref", type="string", nullable=true, maxLength=255, example="SELLER-REF-123"),
 *             @OA\Property(property="shipping_service", type="string", enum={"USPS", "FedEx", "UPS"}, nullable=true, example="USPS", description="Luôn là USPS — giá trị gửi lên bị bỏ qua."),
 *             @OA\Property(property="note", type="string", nullable=true, maxLength=1000, example="Cập nhật địa chỉ giao theo yêu cầu khách"),
 *             @OA\Property(
 *                 property="address",
 *                 type="object",
 *                 nullable=true,
 *                 description="Tất cả field con đều nullable. Dùng cho `seller_ship` (cập nhật địa chỉ giao). Với `label_ship` thường không cần truyền.",
 *                 @OA\Property(property="name", type="string", nullable=true, maxLength=255, example="John Doe", description="Full name — backend tự tách thành first_name + last_name"),
 *                 @OA\Property(property="phone", type="string", nullable=true, maxLength=50, example="+1-555-123-4567"),
 *                 @OA\Property(property="street1", type="string", nullable=true, maxLength=500, example="123 Main St"),
 *                 @OA\Property(property="street2", type="string", nullable=true, maxLength=500, example="Apt 4B"),
 *                 @OA\Property(property="city", type="string", nullable=true, maxLength=255, example="New York"),
 *                 @OA\Property(property="state", type="string", nullable=true, maxLength=100, example="NY"),
 *                 @OA\Property(property="zip", type="string", nullable=true, maxLength=20, example="10001"),
 *                 @OA\Property(property="country", type="string", nullable=true, maxLength=10, example="US")
 *             ),
 *             @OA\Property(
 *                 property="line_items",
 *                 type="array",
 *                 minItems=1,
 *                 description="Danh sách sản phẩm — truyền đầy đủ tất cả items đang có. Items không xuất hiện trong list sẽ bị XOÁ. Items mới thêm sẽ được tạo.",
 *                 @OA\Items(
 *                     required={"variant_id", "product_name", "quantity", "print_files"},
 *                     @OA\Property(property="method", type="string", enum={"embroidery", "print"}, nullable=true, example="embroidery", description="Tuỳ chọn. Chỉ có tác dụng với sản phẩm làm được CẢ HAI hình thức; sản phẩm một hình thức thì hệ thống dùng hình thức đó và bỏ qua giá trị này."),
 *                     @OA\Property(property="variant_id", type="string", maxLength=255, example="GD-1800-Black-L"),
 *                     @OA\Property(property="item_id", type="integer", nullable=true, example=987, description="ID item trong đơn. Bắt buộc khi `partial_update=true`."),
 *                     @OA\Property(property="external_item_id", type="string", nullable=true, maxLength=255, example="A01", description="Optional. ID seller tự đặt để map item. Khi quantity > 1 sẽ được tách kèm suffix -{n} (A01 → A01-1, A01-2)."),
 *                     @OA\Property(property="product_name", type="string", maxLength=500, example="Custom T-Shirt"),
 *                     @OA\Property(property="quantity", type="integer", minimum=1, example=2),
 *                     @OA\Property(property="mockup", type="string", nullable=true, format="url", maxLength=1000, example="https://example.com/mockup-front.png"),
 *                     @OA\Property(property="mockup_back", type="string", nullable=true, format="url", maxLength=1000, example="https://example.com/mockup-back.png"),
 *                     @OA\Property(property="mockup_sleeve_left", type="string", nullable=true, format="url", maxLength=1000),
 *                     @OA\Property(property="mockup_sleeve_right", type="string", nullable=true, format="url", maxLength=1000),
 *                     @OA\Property(
 *                         property="print_files",
 *                         type="array",
 *                         minItems=1,
 *                         description="Design files. Lấy từ field `designs` của `GET /api/orders/{id}` rồi map sang: position→key, pdf_url→url, emb_url→url_emb (luồng EMB không gửi PES/DST).",
 *                         @OA\Items(
 *                             required={"key"},
 *                             @OA\Property(property="key", type="string", enum={"front", "back", "sleeve_left", "sleeve_right", "special_design", "neck", "wrap"}, example="front"),
 *                             @OA\Property(property="url", type="string", nullable=true, format="url", maxLength=1000, example="https://example.com/designs/front.pdf", description="File thiết kế cho item in (PNG/JPG/PDF). Item thêu gửi `url_emb`."),
 *                             @OA\Property(property="url_emb", type="string", nullable=true, format="url", maxLength=1000, example="https://example.com/designs/front.emb", description="Link file .emb hoặc Google Drive tới 1 file (hệ thống đọc số mũi). Hệ thống tải file về và lưu bản sao lên kho Lemiex; response trả `emb_url` (bản lưu) và `emb_original_url` (link gốc bạn gửi). Gửi ảnh / link khác vẫn được nhận nhưng đơn chuyển On Hold."),
 *                             @OA\Property(property="url_pes", type="string", nullable=true, format="url", maxLength=1000, deprecated=true, example=null, description="Ngừng dùng cho đơn mới: luồng EMB không nhận file PES — gửi giá trị khác rỗng sẽ bị từ chối (422). Riêng khi sửa đơn tạo trước 25/12/2026 03:18 UTC vẫn nhận PES như cũ."),
 *                             @OA\Property(property="is_no_design", type="boolean", nullable=true, default=false, example=false, description="Tính phí No Design cho mặt này. Phí = no_design_fee(tier) × quantity, cộng dồn theo từng mặt true của item.")
 *                         )
 *                     )
 *                 )
 *             )
 *         )
 *     ),
 *     @OA\Response(
 *         response=200,
 *         description="Cập nhật thành công. Khi không phát hiện thay đổi nào, vẫn trả 200 với message `No changes detected` và `data.changed_fields` không xuất hiện.",
 *         @OA\JsonContent(
 *             @OA\Property(property="code", type="integer", example=200),
 *             @OA\Property(property="status", type="boolean", example=true),
 *             @OA\Property(property="message", type="string", example="Order updated", description="Có thể là `Order updated` (có thay đổi) hoặc `No changes detected` (không có thay đổi)"),
 *             @OA\Property(
 *                 property="data",
 *                 type="object",
 *                 @OA\Property(property="order_id", type="integer", example=12345),
 *                 @OA\Property(
 *                     property="changed_fields",
 *                     type="array",
 *                     @OA\Items(type="string"),
 *                     example={"shipping_method","note","line_items"},
 *                     description="Tên các field đã update. CHỈ xuất hiện khi message=`Order updated`. Không có khi `No changes detected`."
 *                 )
 *             )
 *         )
 *     ),
 *     @OA\Response(
 *         response=422,
 *         description="Validation error. Bao gồm cả các trường hợp: `ref_id` không khớp với order, đơn không tồn tại, `shipping_label` thiếu khi `order_type=label_ship`, **Seller cố sửa đơn không thuộc trạng thái cho phép** (`new_order` / `on_hold`), v.v.",
 *         @OA\JsonContent(
 *             @OA\Property(property="code", type="integer", example=422),
 *             @OA\Property(property="status", type="boolean", example=false),
 *             @OA\Property(property="message", type="string", example="Validation failed"),
 *             @OA\Property(
 *                 property="errors",
 *                 type="object",
 *                 description="Map field → array messages. Một số key đặc biệt: `id` (đơn không tồn tại), `ref_id` (ref_id không khớp), `shipping_label` (thiếu cho label_ship), `order` (Seller không có quyền sửa do trạng thái đơn).",
 *                 example={
 *                     "order": {"Seller can only edit orders with status: new_order or on_hold. Current status: producing"}
 *                 }
 *             )
 *         )
 *     ),
 *     @OA\Response(
 *         response=500,
 *         description="Lỗi máy chủ trong quá trình cập nhật",
 *         @OA\JsonContent(
 *             @OA\Property(property="code", type="integer", example=500),
 *             @OA\Property(property="status", type="boolean", example=false),
 *             @OA\Property(property="message", type="string", example="Failed to update order"),
 *             @OA\Property(property="error", type="string", nullable=true, description="Chi tiết lỗi — chỉ hiển thị khi APP_DEBUG=true")
 *         )
 *     )
 * )
 *
 * ==================== SELLER CANCEL ORDER ====================
 * @OA\Post(
 *     path="/api/orders/seller-cancel",
 *     operationId="sellerCancelOrder",
 *     tags={"Cancel Order"},
 *     summary="Seller huỷ đơn hàng",
 *     description="Cho phép Seller huỷ đơn hàng mà họ đã tạo nhầm. Điều kiện: đơn phải ở trạng thái 'new_order' và CHƯA thanh toán.",
 *     security={{"bearerAuth": {}}},
 *     @OA\RequestBody(
 *         required=true,
 *         @OA\JsonContent(
 *             required={"order_id"},
 *             @OA\Property(property="order_id", type="integer", example=12345, description="ID của đơn hàng cần huỷ"),
 *             @OA\Property(property="reason", type="string", example="Tạo nhầm đơn", description="Lý do huỷ (không bắt buộc)")
 *         )
 *     ),
 *     @OA\Response(
 *         response=200,
 *         description="Huỷ đơn thành công",
 *         @OA\JsonContent(
 *             @OA\Property(property="code", type="integer", example=200),
 *             @OA\Property(property="status", type="boolean", example=true),
 *             @OA\Property(property="message", type="string", example="Order cancelled successfully"),
 *             @OA\Property(property="data", type="object",
 *                 @OA\Property(property="id", type="integer", example=12345),
 *                 @OA\Property(property="fulfill_status", type="string", example="seller_cancelled"),
 *                 @OA\Property(property="updated_at", type="string", format="date-time")
 *             )
 *         )
 *     ),
 *     @OA\Response(
 *         response=400,
 *         description="Lỗi validation",
 *         @OA\JsonContent(
 *             @OA\Property(property="code", type="integer", example=400),
 *             @OA\Property(property="status", type="boolean", example=false),
 *             @OA\Property(property="message", type="string", example="Cannot cancel paid orders. Please contact support for assistance.")
 *         )
 *     ),
 *     @OA\Response(response=403, description="Không có quyền huỷ đơn này"),
 *     @OA\Response(response=404, description="Đơn hàng không tìm thấy")
 * )
 *
 * ==================== ĐÃ GỠ BỎ: 2 ENDPOINT TUMBLER ====================
 *
 * POST /api/orders/tumbler/label-ship   -- gỡ 19/08/2026, nay trả 404
 * POST /api/orders/tumbler/seller-ship  -- gỡ 19/08/2026, nay trả 404
 *
 * Hai endpoint này vốn chỉ là cách cũ để nói "đơn này là in". Nay hình thức trang trí
 * thuộc về TỪNG dòng hàng (`line_items[].method`), nên một đơn trộn được hàng in với
 * hàng thêu -- điều hai endpoint riêng không bao giờ làm được.
 *
 * Chuyển đổi: gọi POST /api/orders/create, giữ nguyên phần còn lại của payload và
 *   - đặt `order_type` = "label_ship" (thay cho .../tumbler/label-ship)
 *                     hoặc "seller_ship" (thay cho .../tumbler/seller-ship)
 *   - thêm `line_items[].method` = "print"
 * Nếu sản phẩm chỉ làm được in thì `method` có thể bỏ trống, hệ thống tự nhận ra.
 *
 */
class OrderDocs
{
    // Class container for Seller Order API documentation
}
