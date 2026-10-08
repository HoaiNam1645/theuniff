<?php

namespace App\Swagger\Seller\Docs;

/**
 * ==================== EMBROIDERY PRODUCT APIs ====================
 * 
 * @OA\Get(
 *     path="/api/styles",
 *     summary="Lấy danh sách Styles (Embroidery)",
 *     description="Bước 1 của luồng chọn catalog THÊU. Endpoint có JWT để áp visibility sản phẩm theo seller. Mặc định `category=embroidery`; sản phẩm mang cả hai nhãn vẫn xuất hiện ở cả hai catalog.",
 *     security={{"bearerAuth": {}}},
 *     operationId="getStyles",
 *     tags={"Product - Embroidery"},
 *     @OA\Parameter(name="category", in="query", description="Kênh trang trí. Mặc định `embroidery`.", @OA\Schema(type="string", enum={"embroidery", "print"}, default="embroidery")),
 *     @OA\Parameter(name="product_id", in="query", description="Lọc theo product_id nếu cần", @OA\Schema(type="integer")),
 *     @OA\Response(
 *         response=200,
 *         description="Thành công",
 *         @OA\JsonContent(
 *             @OA\Property(property="code", type="integer", example=200),
 *             @OA\Property(property="status", type="boolean", example=true),
 *             @OA\Property(property="data", type="array", @OA\Items(type="string", example="T-Shirt Classic"))
 *         )
 *     ),
 *     @OA\Response(response=401, description="Chưa đăng nhập hoặc Bearer token không hợp lệ"),
 *     @OA\Response(response=500, description="Server error")
 * )
 *
 * @OA\Get(
 *     path="/api/colors",
 *     operationId="getProductColors",
 *     tags={"Product - Embroidery"},
 *     summary="Danh sách màu sắc (Embroidery)",
 *     description="Bước 2 của luồng chọn catalog THÊU. Gửi `style` lấy từ `/api/styles`, nhận danh sách màu hợp lệ.",
 *     security={{"bearerAuth": {}}},
 *     @OA\Parameter(name="category", in="query", description="Kênh trang trí. Mặc định `embroidery`.", @OA\Schema(type="string", enum={"embroidery", "print"}, default="embroidery")),
 *     @OA\Parameter(name="product_id", in="query", description="Lọc theo product_id nếu cần", @OA\Schema(type="integer")),
 *     @OA\Parameter(name="style", in="query", description="Lọc theo style (exact match)", @OA\Schema(type="string")),
 *     @OA\Response(
 *         response=200,
 *         description="Thành công",
 *         @OA\JsonContent(
 *             @OA\Property(property="code", type="integer", example=200),
 *             @OA\Property(property="status", type="boolean", example=true),
 *             @OA\Property(property="data", type="array", @OA\Items(type="string", example="Black"))
 *         )
 *     ),
 *     @OA\Response(response=401, description="Chưa đăng nhập hoặc Bearer token không hợp lệ"),
 *     @OA\Response(response=500, description="Server error")
 * )
 *
 * @OA\Get(
 *     path="/api/sizes",
 *     operationId="getProductSizes",
 *     tags={"Product - Embroidery"},
 *     summary="Danh sách size (Embroidery)",
 *     description="Bước 3 của luồng chọn catalog THÊU. Gửi `style` và `color` lấy từ 2 bước trước, nhận danh sách size hợp lệ.",
 *     security={{"bearerAuth": {}}},
 *     @OA\Parameter(name="category", in="query", description="Kênh trang trí. Mặc định `embroidery`.", @OA\Schema(type="string", enum={"embroidery", "print"}, default="embroidery")),
 *     @OA\Parameter(name="product_id", in="query", description="Lọc theo product_id nếu cần", @OA\Schema(type="integer")),
 *     @OA\Parameter(name="style", in="query", description="Lọc theo style (exact match)", @OA\Schema(type="string")),
 *     @OA\Parameter(name="color", in="query", description="Lọc theo color (exact match)", @OA\Schema(type="string")),
 *     @OA\Response(
 *         response=200,
 *         description="Thành công",
 *         @OA\JsonContent(
 *             @OA\Property(property="code", type="integer", example=200),
 *             @OA\Property(property="status", type="boolean", example=true),
 *             @OA\Property(property="data", type="array", @OA\Items(type="string", example="L"))
 *         )
 *     ),
 *     @OA\Response(response=401, description="Chưa đăng nhập hoặc Bearer token không hợp lệ"),
 *     @OA\Response(response=500, description="Server error")
 * )
 *
 * @OA\Get(
 *     path="/api/all-variants",
 *     operationId="getAllVariantsSimple",
 *     tags={"Product - Embroidery"},
 *     summary="Lấy tất cả variants (Embroidery)",
 *     description="Bước cuối của luồng chọn catalog THÊU. Gửi `style`, `color`, `size` để lấy `variant_id`; dùng chính `variant_id` này trong `line_items[].variant_id` khi tạo đơn.",
 *     security={{"bearerAuth": {}}},
 *     @OA\Parameter(name="category", in="query", description="Kênh trang trí. Mặc định `embroidery`.", @OA\Schema(type="string", enum={"embroidery", "print"}, default="embroidery")),
 *     @OA\Parameter(name="style", in="query", description="Lọc theo style (exact match)", @OA\Schema(type="string", example="3 lỗ")),
 *     @OA\Parameter(name="color", in="query", description="Lọc theo màu (exact match)", @OA\Schema(type="string", example="Black")),
 *     @OA\Parameter(name="size", in="query", description="Lọc theo size (exact match)", @OA\Schema(type="string", example="L")),
 *     @OA\Parameter(name="search", in="query", description="Tìm kiếm chung", @OA\Schema(type="string")),
 *     @OA\Parameter(name="per_page", in="query", description="Số lượng/trang", @OA\Schema(type="integer", default=50)),
 *     @OA\Response(
 *         response=200,
 *         description="Thành công",
 *         @OA\JsonContent(
 *             @OA\Property(property="status", type="string", example="success"),
 *             @OA\Property(property="data", type="array", @OA\Items(type="object",
 *                 @OA\Property(property="id", type="integer", example=4),
 *                 @OA\Property(property="name", type="string", example="3 lỗ"),
 *                 @OA\Property(property="variant_id", type="string", example="CAMI-BLACK-L"),
 *                 @OA\Property(property="style", type="string", example="3 lỗ"),
 *                 @OA\Property(property="color", type="string", example="Black"),
 *                 @OA\Property(property="size", type="string", example="L")
 *             )),
 *             @OA\Property(property="pagination", type="object",
 *                 @OA\Property(property="current_page", type="integer"),
 *                 @OA\Property(property="per_page", type="integer"),
 *                 @OA\Property(property="total", type="integer"),
 *                 @OA\Property(property="last_page", type="integer")
 *             )
 *         )
 *     ),
 *     @OA\Response(response=401, description="Chưa đăng nhập hoặc Bearer token không hợp lệ"),
 *     @OA\Response(response=500, description="Server error")
 * )
 *
 * ==================== PRINT PRODUCT APIs ====================
 *
 * @OA\Get(
 *     path="/api/print/styles",
 *     operationId="getPrintStyles",
 *     tags={"Product - Print"},
 *     summary="Danh sách styles (Print)",
 *     description="Bước 1 của luồng chọn catalog IN. Không cần token. Sản phẩm mang cả hai nhãn xuất hiện ở cả hai catalog.",
 *     @OA\Response(
 *         response=200,
 *         description="Thành công",
 *         @OA\JsonContent(
 *             @OA\Property(property="code", type="integer", example=200),
 *             @OA\Property(property="status", type="boolean", example=true),
 *             @OA\Property(property="data", type="array", @OA\Items(type="string", example="Tumbler"), example={"Baby Tee", "Mug", "SkinnyTumbler"})
 *         )
 *     ),
 *     @OA\Response(response=500, description="Server error")
 * )
 *
 * @OA\Get(
 *     path="/api/print/colors",
 *     operationId="getPrintColors",
 *     tags={"Product - Print"},
 *     summary="Danh sách màu sắc (Print)",
 *     description="Bước 2 của luồng chọn catalog IN. Gửi `style` lấy từ `/api/print/styles`. Không cần token.",
 *     @OA\Parameter(name="product_id", in="query", description="Lọc theo product_id nếu cần", @OA\Schema(type="integer")),
 *     @OA\Parameter(name="style", in="query", description="Lọc theo style (exact match)", @OA\Schema(type="string")),
 *     @OA\Response(
 *         response=200,
 *         description="Thành công",
 *         @OA\JsonContent(
 *             @OA\Property(property="code", type="integer", example=200),
 *             @OA\Property(property="status", type="boolean", example=true),
 *             @OA\Property(property="data", type="array", @OA\Items(type="string", example="Black"))
 *         )
 *     ),
 *     @OA\Response(response=500, description="Server error")
 * )
 *
 * @OA\Get(
 *     path="/api/print/sizes",
 *     operationId="getPrintSizes",
 *     tags={"Product - Print"},
 *     summary="Danh sách size (Print)",
 *     description="Bước 3 của luồng chọn catalog IN. Gửi `style` và `color` lấy từ các bước trước. Không cần token.",
 *     @OA\Parameter(name="product_id", in="query", description="Lọc theo product_id nếu cần", @OA\Schema(type="integer")),
 *     @OA\Parameter(name="style", in="query", description="Lọc theo style (exact match)", @OA\Schema(type="string")),
 *     @OA\Parameter(name="color", in="query", description="Lọc theo color (exact match)", @OA\Schema(type="string")),
 *     @OA\Response(
 *         response=200,
 *         description="Thành công",
 *         @OA\JsonContent(
 *             @OA\Property(property="code", type="integer", example=200),
 *             @OA\Property(property="status", type="boolean", example=true),
 *             @OA\Property(property="data", type="array", @OA\Items(type="string", example="20oz"))
 *         )
 *     ),
 *     @OA\Response(response=500, description="Server error")
 * )
 *
 * @OA\Get(
 *     path="/api/print/all-variants",
 *     operationId="getAllPrintVariantsSimple",
 *     tags={"Product - Print"},
 *     summary="Lấy tất cả variants (Print)",
 *     description="Bước cuối của luồng chọn catalog IN. Gửi `style`, `color`, `size` để lấy `variant_id`; dùng `variant_id` này trong `line_items[].variant_id` và đặt `line_items[].method = print` khi tạo đơn. Không cần token.",
 *     @OA\Parameter(name="style", in="query", description="Lọc theo style (exact match)", @OA\Schema(type="string", example="Baby Tee")),
 *     @OA\Parameter(name="color", in="query", description="Lọc theo màu (exact match)", @OA\Schema(type="string", example="Black")),
 *     @OA\Parameter(name="size", in="query", description="Lọc theo size (exact match)", @OA\Schema(type="string", example="20oz")),
 *     @OA\Parameter(name="search", in="query", description="Tìm kiếm chung", @OA\Schema(type="string")),
 *     @OA\Parameter(name="per_page", in="query", description="Số lượng/trang", @OA\Schema(type="integer", default=50)),
 *     @OA\Response(
 *         response=200,
 *         description="Thành công",
 *         @OA\JsonContent(
 *             @OA\Property(property="status", type="string", example="success"),
 *             @OA\Property(property="data", type="array", @OA\Items(type="object",
 *                 @OA\Property(property="id", type="integer", example=4),
 *                 @OA\Property(property="name", type="string", example="Baby Tee"),
 *                 @OA\Property(property="variant_id", type="string", example="BABYTEE-WHITE-M"),
 *                 @OA\Property(property="style", type="string", example="Baby Tee"),
 *                 @OA\Property(property="color", type="string", example="Black"),
 *                 @OA\Property(property="size", type="string", example="20oz")
 *             )),
 *             @OA\Property(property="pagination", type="object",
 *                 @OA\Property(property="current_page", type="integer"),
 *                 @OA\Property(property="per_page", type="integer"),
 *                 @OA\Property(property="total", type="integer"),
 *                 @OA\Property(property="last_page", type="integer")
 *             )
 *         )
 *     ),
 *     @OA\Response(response=500, description="Server error")
 * )
 *
 * @OA\Get(
 *     path="/api/print-sizes",
 *     operationId="getConfiguredPrintSizes",
 *     tags={"Product - Print"},
 *     summary="Danh sách khổ in đã cấu hình",
 *     description="Các khổ in hệ thống đang tính giá. Dùng để điền `line_items[].print_files[].size` cho dòng hàng có `method = print`. Một số seller bắt buộc chọn size cho từng mặt; nếu thiếu backend sẽ trả lỗi validation. Không cần token.",
 *     @OA\Response(
 *         response=200,
 *         description="Thành công",
 *         @OA\JsonContent(
 *             @OA\Property(property="success", type="boolean", example=true),
 *             @OA\Property(property="status", type="boolean", example=true),
 *             @OA\Property(property="data", type="array", @OA\Items(type="object",
 *                 @OA\Property(property="value", type="string", example="7 x 7"),
 *                 @OA\Property(property="label", type="string", example="7 x 7")
 *             ))
 *         )
 *     ),
 *     @OA\Response(response=500, description="Server error")
 * )
 *
 * ==================== METADATA APIs ====================
 *
 * @OA\Get(
 *     path="/api/embroidery-types",
 *     operationId="getConfiguredEmbroideryTypes",
 *     tags={"Product - Metadata"},
 *     summary="Danh sách kiểu thêu có cấu hình giá",
 *     description="Endpoint khuyến nghị cho form tạo đơn. Trả object gồm `value`, `label`, `colors`; dùng `value` cho `line_items[].print_files[].embroidery_type`. Không cần token.",
 *     @OA\Response(
 *         response=200,
 *         description="Thành công",
 *         @OA\JsonContent(
 *             @OA\Property(property="success", type="boolean", example=true),
 *             @OA\Property(property="status", type="boolean", example=true),
 *             @OA\Property(property="data", type="array", @OA\Items(type="object",
 *                 @OA\Property(property="value", type="string", example="standard"),
 *                 @OA\Property(property="label", type="string", example="Standard"),
 *                 @OA\Property(property="colors", type="array", @OA\Items(type="string"), example={"Gold", "Silver"})
 *             ))
 *         )
 *     ),
 *     @OA\Response(response=500, description="Server error")
 * )
 *
 * @OA\Get(
 *     path="/api/metadata/embroidery-types",
 *     operationId="getSimpleEmbroideryTypes",
 *     tags={"Product - Metadata"},
 *     summary="Danh sách kiểu thêu dạng đơn giản",
 *     description="Trả array string từ bảng phí thêu. Vẫn dùng được, nhưng `/api/embroidery-types` đầy đủ hơn vì có label và colors.",
 *     @OA\Response(
 *         response=200,
 *         description="Thành công",
 *         @OA\JsonContent(
 *             @OA\Property(property="status", type="string", example="success"),
 *             @OA\Property(property="data", type="array", @OA\Items(type="string", example="Flat Embroidery"))
 *         )
 *     ),
 *     @OA\Response(response=500, description="Server error")
 * )
 *
 * @OA\Get(
 *     path="/api/metadata/fulfillment-priorities",
 *     operationId="getFulfillmentPriorities",
 *     tags={"Product - Metadata"},
 *     summary="Danh sách độ ưu tiên (Fulfillment Priorities)",
 *     description="Lấy danh sách các mức độ ưu tiên xử lý đơn hàng (ví dụ: normal, rush...).",
 *     @OA\Response(
 *         response=200,
 *         description="Thành công",
 *         @OA\JsonContent(
 *             @OA\Property(property="status", type="string", example="success"),
 *             @OA\Property(property="data", type="array", @OA\Items(type="string", example="normal"))
 *         )
 *     ),
 *     @OA\Response(response=500, description="Server error")
 * )
 *
 * @OA\Get(
 *     path="/api/metadata/shipping-methods",
 *     operationId="getShippingMethods",
 *     tags={"Product - Metadata"},
 *     summary="Danh sách shipping methods",
 *     description="Dùng `value` cho field `shipping_method` khi tạo đơn. Không cần token.",
 *     @OA\Response(
 *         response=200,
 *         description="Thành công",
 *         @OA\JsonContent(
 *             @OA\Property(property="status", type="boolean", example=true),
 *             @OA\Property(property="data", type="array", @OA\Items(type="object",
 *                 @OA\Property(property="value", type="string", example="standard"),
 *                 @OA\Property(property="label", type="string", example="Standard"),
 *                 @OA\Property(property="description", type="string", example="Standard shipping")
 *             ))
 *         )
 *     ),
 *     @OA\Response(response=500, description="Server error")
 * )
 *
 * @OA\Get(
 *     path="/api/all-variants/export.csv",
 *     operationId="exportEmbroideryVariantsCsv",
 *     tags={"Product - Embroidery"},
 *     summary="Export catalog thêu ra CSV",
 *     description="Xuất danh sách Product, Size, Color, SKU cho catalog THÊU đang visible với seller hiện tại. Cần Bearer token.",
 *     security={{"bearerAuth": {}}},
 *     @OA\Response(response=200, description="File CSV", @OA\MediaType(mediaType="text/csv")),
 *     @OA\Response(response=401, description="Chưa đăng nhập hoặc Bearer token không hợp lệ")
 * )
 */
class ProductDocs
{
    // Class container for Seller Product API documentation
}
