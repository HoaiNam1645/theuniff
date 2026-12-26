<?php

namespace App\Swagger;

/**
 * @OA\Info(
 *     version="1.0.0",
 *     title="Theuniff Fulfillment API",
 *     description="Tài liệu API cho hệ thống Theuniff Fulfillment - Quản lý đơn hàng, sản phẩm, kho hàng và thanh toán",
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
 *     description="Xác thực JWT. Sử dụng token từ API đăng nhập. Ví dụ: 'Bearer {token}'"
 * )
 *
 * @OA\Tag(
 *     name="Auth",
 *     description="Xác thực - Đăng nhập, đăng xuất, thông tin người dùng"
 * )
 * @OA\Tag(
 *     name="Users",
 *     description="Quản lý người dùng (Chỉ Admin)"
 * )
 * @OA\Tag(
 *     name="Orders",
 *     description="Quản lý đơn hàng - Tạo, cập nhật, theo dõi đơn hàng"
 * )
 * @OA\Tag(
 *     name="Stores",
 *     description="Quản lý cửa hàng"
 * )
 * @OA\Tag(
 *     name="Products",
 *     description="Quản lý sản phẩm và biến thể"
 * )
 * @OA\Tag(
 *     name="Stock",
 *     description="Quản lý tồn kho"
 * )
 * @OA\Tag(
 *     name="Dashboard",
 *     description="Thống kê và báo cáo"
 * )
 * @OA\Tag(
 *     name="Transactions",
 *     description="Ví và giao dịch thanh toán"
 * )
 * @OA\Tag(
 *     name="Tickets",
 *     description="Hỗ trợ khách hàng - Ticket"
 * )
 * @OA\Tag(
 *     name="Tiers",
 *     description="Quản lý cấp bậc seller"
 * )
 * @OA\Tag(
 *     name="Buy Label",
 *     description="Mua nhãn vận chuyển"
 * )
 * @OA\Tag(name="Attendance", description="Chấm công nhân viên")
 * @OA\Tag(name="Designs", description="Hàng chờ và file thiết kế")
 * @OA\Tag(name="Production", description="Sản xuất (xếp chuyến thêu)")
 * @OA\Tag(name="Metadata", description="Danh mục dùng chung (loại thêu, khổ in, cách giao, cờ tính năng)")
 * @OA\Tag(name="Fulfillment Priorities", description="Mức ưu tiên sản xuất")
 * @OA\Tag(name="Orders · Tools", description="Công cụ xử lý đơn hàng loạt")
 * @OA\Tag(name="Orders · Import", description="Nhập đơn từ CSV")
 * @OA\Tag(name="Orders · Remake", description="Làm lại item và báo lỗi (màn QC)")
 * @OA\Tag(name="Partners", description="Ứng dụng và store đối tác")
 * @OA\Tag(name="Payroll", description="Lương nhân viên")
 * @OA\Tag(name="Roles & Permissions", description="Vai trò và phân quyền (chỉ Admin)")
 * @OA\Tag(name="Reports", description="Báo cáo hiệu suất")
 * @OA\Tag(name="Seller Panels", description="Panel seller (nhóm giá chung)")
 * @OA\Tag(name="Trackings", description="Theo dõi vận chuyển")
 */
class OpenApiSpec
{
    // Class container cho OpenAPI annotations
}
