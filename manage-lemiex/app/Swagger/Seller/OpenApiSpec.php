<?php

namespace App\Swagger\Seller;

/**
 * @OA\Info(
 *     version="1.0.0",
 *     title="Theuniff Seller API",
 *     description="API dành cho Seller. <br/><br/><b>Luồng chuẩn tạo đơn</b><ol><li>Đăng nhập <code>POST /api/auth/login</code> để lấy Bearer token cho catalog thêu có visibility theo seller.</li><li>Chọn catalog: thêu dùng <code>/api/styles</code> → <code>/api/colors?style=...</code> → <code>/api/sizes?style=...&color=...</code> → <code>/api/all-variants</code>. In dùng nhóm <code>/api/print/...</code>. Luôn lấy <code>variant_id</code> cuối cùng từ endpoint <code>all-variants</code>.</li><li>Lấy metadata nếu cần: <code>/api/embroidery-types</code>, <code>/api/print-sizes</code>, <code>/api/metadata/fulfillment-priorities</code>, <code>/api/metadata/shipping-methods</code>.</li><li>Tạo đơn bằng <code>POST /api/orders/create</code> với <code>api_key</code> của store. Endpoint tạo đơn không dùng Bearer token.</li></ol><b>Quy ước hiện tại</b><ol><li><code>order_type</code> chỉ quyết định luồng ship: <code>label_ship</code> = seller gửi sẵn label, bắt buộc <code>shipping_label</code>; <code>seller_ship</code> = hệ thống xử lý ship, bắt buộc <code>address</code>.</li><li>Hình thức in/thêu nằm ở từng item: <code>line_items[].method</code> = <code>embroidery</code> hoặc <code>print</code>. Có thể trộn item in và item thêu trong cùng một đơn.</li><li>Nếu sản phẩm chỉ hỗ trợ một hình thức, <code>method</code> có thể bỏ trống; hệ thống tự suy ra từ catalog. Nếu sản phẩm hỗ trợ cả hai, nên gửi rõ <code>method</code>.</li><li>Đơn không kèm thiết kế dùng <code>print_files[].is_no_design = true</code> trên từng mặt.</li></ol><b>Đã gỡ bỏ</b>: <code>POST /api/orders/tumbler/label-ship</code>, <code>POST /api/orders/tumbler/seller-ship</code>, và <code>order_type = no_design</code>.",
 *     @OA\Contact(
 *         email="support@lemiex.com",
 *         name="Theuniff Support"
 *     )
 * )
 *
 * @OA\Server(
 *     url=L5_SWAGGER_CONST_HOST,
 *     description="API Server"
 * )
 *
 * @OA\SecurityScheme(
 *     securityScheme="bearerAuth",
 *     type="http",
 *     scheme="bearer",
 *     bearerFormat="JWT",
 *     description="JWT Token từ API đăng nhập. Ví dụ: 'Bearer {token}'"
 * )
 *
 * @OA\Tag(
 *     name="Auth",
 *     description="Dang nhap, dang xuat, thong tin user"
 * )
 * @OA\Tag(
 *     name="Product - Embroidery",
 *     description="San pham theu - Lay styles, colors, sizes, variants"
 * )
 * @OA\Tag(
 *     name="Product - Print",
 *     description="San pham in (Tumbler...) - Lay styles, colors, sizes, variants"
 * )
 * @OA\Tag(
 *     name="Product - Metadata",
 *     description="Thong tin bo tro (Embroidery Types, Priorities...)"
 * )
 * @OA\Tag(
 *     name="Create Order",
 *     description="Tao don hang (Label Ship / Seller Ship)"
 * )
 * @OA\Tag(
 *     name="Update Order",
 *     description="Cap nhat don hang"
 * )
 * @OA\Tag(
 *     name="Cancel Order",
 *     description="Seller huy don hang"
 * )
 * @OA\Tag(
 *     name="Track Order",
 *     description="Theo doi trang thai va chi tiet don hang"
 * )
 * @OA\Tag(
 *     name="Webhook",
 *     description="Webhook thong bao khi don hang thay doi trang thai"
 * )
 */
class OpenApiSpec
{
    // Class container cho Seller OpenAPI annotations
}
