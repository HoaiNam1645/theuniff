<?php

namespace App\Http\Controllers;

use App\Constants\HttpCode;
use App\Constants\OrderStatus;
use App\Enums\OrderPaymentStatus;
use App\Constants\StitchWeight;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Models\Transaction;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

class DashboardController extends Controller
{
    /**
     * Get dashboard statistics
     */
    public function getStatistics(Request $request): JsonResponse
    {
        try {
            $user = $request->user();
            // Check if user is a seller (Assuming role_id 3 is Seller, or check role name if relationship loaded)
            // You might need to adjust logic based on your specific role implementation
            // Here assuming a simple check. Ideally use $user->hasRole('Seller') if available.
            $isSeller = false;
            if ($user->role_id === 2) {
                $isSeller = true;
            } else {
                // If role relation is loaded or loadable
                $user->load('role');
                if ($user->role && (in_array($user->role->name, \App\Enums\UserRole::sellerRoleNames()) || $user->role->slug === 'seller')) {
                    $isSeller = true;
                }
            }

            // Which sellers' data to include in the stats:
            //  - Admin/Staff: all (null = no restriction)
            //  - Seller: own data
            //  - Seller Partner: ONLY their panel members (the partner's own orders are excluded for now)
            $roleName = $user->role->name ?? null;
            if ($roleName === \App\Models\Panel::partnerRoleName()) {
                $sellerIds = \App\Models\Panel::memberSellerIds($user->id);
                $isSeller = true;
            } elseif ($isSeller) {
                $sellerIds = [$user->id];
            } else {
                $sellerIds = null;
            }

            $timeRange = (int) $request->input('time_range', '30');

            // Specific date range filter (start_date & end_date, format Y-m-d).
            // Overrides the time_range presets when both are provided.
            $customStart = $request->input('start_date');
            $customEnd = $request->input('end_date');

            if ($customStart && $customEnd) {
                // Half-open window: [start 00:00, end+1day 00:00) so the whole end day is included
                $startDate = Carbon::parse($customStart)->startOfDay()->toDateTimeString();
                $endDate = Carbon::parse($customEnd)->addDay()->startOfDay()->toDateTimeString();
                // Previous window = same length immediately before the selected range
                $rangeDays = max(1, (int) round(Carbon::parse($startDate)->diffInDays(Carbon::parse($endDate))));
                $previousEndDate = $startDate;
                $previousStartDate = Carbon::parse($startDate)->subDays($rangeDays)->toDateTimeString();
            } elseif ($timeRange === 1) {
                // Today: từ 00:00 hôm nay đến hiện tại
                $startDate = now()->startOfDay()->toDateTimeString();
                $endDate = now()->toDateTimeString();
                $previousStartDate = now()->subDay()->startOfDay()->toDateTimeString();
                $previousEndDate = now()->subDay()->toDateTimeString();
            } elseif ($timeRange === 2) {
                // Yesterday: từ 00:00 hôm qua đến 00:00 hôm nay
                $startDate = now()->subDay()->startOfDay()->toDateTimeString();
                $endDate = now()->startOfDay()->toDateTimeString();
                $previousStartDate = now()->subDays(2)->startOfDay()->toDateTimeString();
                $previousEndDate = now()->subDay()->startOfDay()->toDateTimeString();
            } else {
                // N ngày vừa qua tính từ hiện tại
                $startDate = now()->subDays($timeRange)->toDateTimeString();
                $endDate = now()->toDateTimeString();
                $previousStartDate = now()->subDays($timeRange * 2)->toDateTimeString();
                $previousEndDate = $startDate;
            }

            // Orders Statistics
            $orderQuery = Order::query();
            if ($isSeller) {
                $orderQuery->whereIn('seller_id', $sellerIds);
            }

            $orderStats = $orderQuery->selectRaw("
                COUNT(*) as total_orders,
                SUM(CASE WHEN created_at >= ? AND created_at < ? THEN 1 ELSE 0 END) as orders_this_period,
                SUM(CASE WHEN created_at >= ? AND created_at < ? THEN 1 ELSE 0 END) as orders_previous_period
            ", [$startDate, $endDate, $previousStartDate, $previousEndDate])->first();

            $ordersThisPeriod = $orderStats->orders_this_period;
            $ordersPreviousPeriod = $orderStats->orders_previous_period;
            $totalOrders = $ordersThisPeriod; // User wants big number to reflect selected time range

            $ordersGrowth = $ordersPreviousPeriod > 0
                ? (($ordersThisPeriod - $ordersPreviousPeriod) / $ordersPreviousPeriod) * 100
                : 0;

            // Revenue Statistics
            $revenueQuery = DB::table('order_items')
                ->join('orders', 'order_items.order_id', '=', 'orders.id');

            if ($isSeller) {
                $revenueQuery->whereIn('orders.seller_id', $sellerIds);
            }

            $revenueStats = $revenueQuery->selectRaw("
                    SUM(order_items.quantity * order_items.price) as total_revenue,
                    SUM(CASE WHEN orders.created_at >= ? AND orders.created_at < ? THEN order_items.quantity * order_items.price ELSE 0 END) as revenue_this_period,
                    SUM(CASE WHEN orders.created_at >= ? AND orders.created_at < ? THEN order_items.quantity * order_items.price ELSE 0 END) as revenue_previous_period
                ", [$startDate, $endDate, $previousStartDate, $previousEndDate])
                ->first();

            /* Doanh thu ĐÃ THU — dùng đúng cơ sở với bảng cửa hàng bên dưới
               (orders.total_cost của đơn đã thanh toán), để con số lớn đầu màn
               cộng lại đúng bằng tổng các dòng trong bảng.
               `revenue_this_period` ở trên KHÔNG phải "đã thu": nó cộng
               order_items.quantity*price của MỌI đơn kể cả đơn chưa trả, và
               không gồm phí ship — nên ba con số lệch nhau. */
            $daThuQuery = DB::table('orders')
                ->where('payment_status', OrderPaymentStatus::PAID)
                ->whereNull('deleted_at')
                ->where('created_at', '>=', $startDate)
                ->where('created_at', '<', $endDate);
            if ($isSeller) {
                $daThuQuery->whereIn('seller_id', $sellerIds);
            }
            $doanhThuDaThu = round((float) $daThuQuery->sum('total_cost'), 2);

            $revenueThisPeriod = $revenueStats->revenue_this_period ?? 0;
            $revenuePreviousPeriod = $revenueStats->revenue_previous_period ?? 0;
            $totalRevenue = $revenueThisPeriod; // User wants big number to reflect selected time range

            $revenueGrowth = $revenuePreviousPeriod > 0
                ? (($revenueThisPeriod - $revenuePreviousPeriod) / $revenuePreviousPeriod) * 100
                : 0;

            // Products count - Filtered by time range
            $totalProducts = Product::where('created_at', '>=', $startDate)
                ->where('created_at', '<', $endDate)
                ->count();

            // Variants Statistics - Filtered by time range
            $variantStats = ProductVariant::where('created_at', '>=', $startDate)
                ->where('created_at', '<', $endDate)
                ->selectRaw("
                COUNT(*) as total_variants,
                SUM(CASE WHEN active = 1 THEN 1 ELSE 0 END) as active_variants,
                SUM(stock) as total_stock,
                SUM(CASE WHEN stock > 0 AND stock <= 10 THEN 1 ELSE 0 END) as low_stock_variants
            ")->first();

            $totalVariants = $variantStats->total_variants ?? 0;
            $activeVariants = $variantStats->active_variants;
            $totalStock = $variantStats->total_stock ?? 0;
            $lowStockVariants = $variantStats->low_stock_variants;

            // Users Statistics - Hide for Seller
            if ($isSeller) {
                $totalUsers = 0;
                $newUsersThisPeriod = 0;
            } else {
                $userStats = User::selectRaw("
                    SUM(CASE WHEN created_at >= ? AND created_at < ? THEN 1 ELSE 0 END) as new_users_this_period
                ", [$startDate, $endDate])->first();
                $newUsersThisPeriod = $userStats->new_users_this_period ?? 0;
                $totalUsers = $newUsersThisPeriod; // User wants big number to reflect selected time range
            }

            // Payment Status Distribution
            $ordersByPaymentStatusQuery = Order::select('payment_status', DB::raw('count(*) as count'))
                ->where('created_at', '>=', $startDate)
                ->where('created_at', '<', $endDate);
            if ($isSeller) {
                $ordersByPaymentStatusQuery->whereIn('seller_id', $sellerIds);
            }
            $ordersByPaymentStatus = $ordersByPaymentStatusQuery
                ->groupBy('payment_status')
                ->get()
                ->pluck('count', 'payment_status');

            // Fulfill Status Distribution
            $ordersByFulfillStatusQuery = Order::select('fulfill_status', DB::raw('count(*) as count'))
                ->whereNotNull('fulfill_status')
                ->where('created_at', '>=', $startDate)
                ->where('created_at', '<', $endDate);
            if ($isSeller) {
                $ordersByFulfillStatusQuery->whereIn('seller_id', $sellerIds);
            }
            $ordersByFulfillStatus = $ordersByFulfillStatusQuery
                ->groupBy('fulfill_status')
                ->get()
                ->pluck('count', 'fulfill_status');

            // Recent Orders
            $recentOrdersQuery = Order::with(['store', 'items'])
                ->orderBy('created_at', 'desc')
                ->limit(10);
            if ($isSeller) {
                $recentOrdersQuery->whereIn('seller_id', $sellerIds);
            }
            $recentOrders = $recentOrdersQuery->get()
                ->map(function ($order) {
                    return [
                        'id' => $order->id,
                        'ref_id' => $order->ref_id,
                        'store_name' => $order->store->name ?? 'N/A',
                        'payment_status' => $order->payment_status,
                        'fulfill_status' => $order->fulfill_status,
                        'total_items' => $order->items->count(),
                        'created_at' => $order->created_at,
                    ];
                });

            // Top Products (by order quantity) - Use actual product name from products table
            $topProductsQuery = DB::table('order_items')
                ->join('orders', 'order_items.order_id', '=', 'orders.id')
                ->leftJoin('product_variants', 'order_items.variant_id', '=', 'product_variants.variant_id')
                ->leftJoin('products', 'product_variants.product_id', '=', 'products.id')
                ->select(
                    DB::raw('COALESCE(products.name, order_items.product_name) as product_name'),
                    DB::raw('SUM(order_items.quantity) as total_quantity'),
                    // Doanh thu theo sản phẩm: bảng "sản phẩm bán chạy" ở màn
                    // Phân tích trước đây để dấu gạch vì API không trả cột này.
                    DB::raw('SUM(order_items.quantity * order_items.price) as total_revenue')
                )
                ->where('orders.created_at', '>=', $startDate)
                ->where('orders.created_at', '<', $endDate);
            if ($isSeller) {
                $topProductsQuery->whereIn('orders.seller_id', $sellerIds);
            }
            $topProducts = $topProductsQuery
                ->groupBy(DB::raw('COALESCE(products.name, order_items.product_name)'))
                ->orderBy('total_quantity', 'desc')
                ->limit(5)
                ->get();

            // Get top 5 products by total quantity (respecting time range) - Use actual product name

            $topProductNamesQuery = DB::table('order_items')
                ->join('orders', 'order_items.order_id', '=', 'orders.id')
                ->leftJoin('product_variants', 'order_items.variant_id', '=', 'product_variants.variant_id')
                ->leftJoin('products', 'product_variants.product_id', '=', 'products.id')
                ->where('orders.created_at', '>=', $startDate)
                ->where('orders.created_at', '<', $endDate)
                ->select(
                    DB::raw('COALESCE(products.name, order_items.product_name) as product_name'),
                    DB::raw('SUM(order_items.quantity) as total')
                );
            if ($isSeller) {
                $topProductNamesQuery->whereIn('orders.seller_id', $sellerIds);
            }
            $topProductNames = $topProductNamesQuery
                ->groupBy(DB::raw('COALESCE(products.name, order_items.product_name)'))
                ->orderByDesc('total')
                ->limit(5)
                ->pluck('product_name');

            // Product Sales Chart (respecting time range) - Only for top 5 products, use actual product name
            $productSalesDataQuery = DB::table('order_items')
                ->join('orders', 'order_items.order_id', '=', 'orders.id')
                ->leftJoin('product_variants', 'order_items.variant_id', '=', 'product_variants.variant_id')
                ->leftJoin('products', 'product_variants.product_id', '=', 'products.id')
                ->where('orders.created_at', '>=', $startDate)
                ->where('orders.created_at', '<', $endDate)
                ->whereIn(DB::raw('COALESCE(products.name, order_items.product_name)'), $topProductNames);
            if ($isSeller) {
                $productSalesDataQuery->whereIn('orders.seller_id', $sellerIds);
            }
            $productSalesData = $productSalesDataQuery
                ->select(
                    DB::raw('COALESCE(products.name, order_items.product_name) as product_name'),
                    DB::raw('DATE(orders.created_at) as date'),
                    DB::raw('SUM(order_items.quantity) as quantity')
                )
                ->groupBy(DB::raw('COALESCE(products.name, order_items.product_name)'), DB::raw('DATE(orders.created_at)'))
                ->orderBy('date', 'asc')
                ->get();

            // Format product sales data for chart
            $productSalesChart = [];
            foreach ($productSalesData as $item) {
                $date = $item->date;
                if (!isset($productSalesChart[$date])) {
                    $productSalesChart[$date] = ['date' => $date];
                }
                $productSalesChart[$date][$item->product_name] = (int)$item->quantity;
            }
            $productSalesChart = array_values($productSalesChart);

            // Daily Revenue Chart (respecting time range) - Total revenue per day by payment status
            $revenueDataQuery = DB::table('order_items')
                ->join('orders', 'order_items.order_id', '=', 'orders.id')
                ->where('orders.created_at', '>=', $startDate)
                ->where('orders.created_at', '<', $endDate);
            if ($isSeller) {
                $revenueDataQuery->whereIn('orders.seller_id', $sellerIds);
            }
            $revenueData = $revenueDataQuery
                ->select(
                    DB::raw('DATE(orders.created_at) as date'),
                    'orders.payment_status',
                    DB::raw('SUM(order_items.quantity * order_items.price) as revenue')
                )
                ->groupBy(DB::raw('DATE(orders.created_at)'), 'orders.payment_status')
                ->orderBy('date', 'asc')
                ->get();

            // Format revenue data for chart
            $revenueChart = [];
            foreach ($revenueData as $item) {
                $date = $item->date;
                if (!isset($revenueChart[$date])) {
                    $revenueChart[$date] = ['date' => $date];
                }
                $revenueChart[$date][$item->payment_status] = round((float)$item->revenue, 2);
            }
            $revenueChart = array_values($revenueChart);

            // Daily Order Count Chart (respecting time range)
            $orderCountDataQuery = DB::table('orders')
                ->where('created_at', '>=', $startDate)
                ->where('created_at', '<', $endDate);
            if ($isSeller) {
                $orderCountDataQuery->whereIn('seller_id', $sellerIds);
            }
            $orderCountData = $orderCountDataQuery
                ->select(
                    DB::raw('DATE(created_at) as date'),
                    DB::raw('COUNT(*) as count')
                )
                ->groupBy(DB::raw('DATE(created_at)'))
                ->orderBy('date', 'asc')
                ->get();

            // Format order count data for chart
            $orderCountChart = $orderCountData->map(function ($item) {
                return [
                    'date' => $item->date,
                    'orders' => (int) $item->count,
                ];
            })->toArray();

            // Transaction Chart (respecting time range) - by type
            $transactionDataQuery = DB::table('transactions')
                ->where('created_at', '>=', $startDate)
                ->where('created_at', '<', $endDate)
                ->whereNull('deleted_at');
            if ($isSeller) {
                $transactionDataQuery->whereIn('seller_id', $sellerIds);
            }
            $transactionData = $transactionDataQuery
                ->select(
                    DB::raw('DATE(created_at) as date'),
                    'type',
                    DB::raw('SUM(ABS(amount)) as total_amount'),
                    DB::raw('COUNT(*) as count')
                )
                ->groupBy(DB::raw('DATE(created_at)'), 'type')
                ->orderBy('date', 'asc')
                ->get();

            // Format transaction data for chart
            $transactionChart = [];
            foreach ($transactionData as $item) {
                $date = $item->date;
                if (!isset($transactionChart[$date])) {
                    $transactionChart[$date] = ['date' => $date];
                }
                $type = $item->type ?? 'other';
                $transactionChart[$date][$type] = round((float)$item->total_amount, 2);
            }
            $transactionChart = array_values($transactionChart);

            // Transaction Summary
            $transactionSummaryQuery = Transaction::query();
            if ($isSeller) {
                $transactionSummaryQuery->whereIn('seller_id', $sellerIds);
            }
            $filteredTxQuery = (clone $transactionSummaryQuery)
                ->where('created_at', '>=', $startDate)
                ->where('created_at', '<', $endDate);

            $transactionSummary = [
                'total_deposits' => round((clone $filteredTxQuery)->where('type', 'deposit')->sum('amount'), 2),
                'total_withdrawals' => round(abs((clone $filteredTxQuery)->where('type', 'withdrawal')->sum('amount')), 2),
                'total_payments' => round(abs((clone $filteredTxQuery)->where('type', 'payment')->sum('amount')), 2),
                'pending_transactions' => (clone $transactionSummaryQuery)->where('status', 'pending')->count(), // Pending is usually current state
                'transactions_this_period' => $filteredTxQuery->count(),
            ];

            // Wallet Balance for Seller
            $walletBalance = 0;
            if ($isSeller) {
                $user->load('profile');
                $walletBalance = $user->profile->wallet_balance ?? 0;
            }

            // Shop Stats (aggregated by store, within time range)
            $shopStatsQuery = DB::table('orders')
                ->leftJoin('stores', 'orders.store_id', '=', 'stores.id')
                ->select(
                    'stores.id as shop_id',
                    DB::raw("COALESCE(stores.name, 'Unknown') as shop_name"),
                    DB::raw('COUNT(orders.id) as total'),
                    DB::raw("SUM(CASE WHEN orders.payment_status = 'refunded' OR orders.fulfill_status = 'cancelled_refund_shipping' THEN 1 ELSE 0 END) as refund"),
                    DB::raw("SUM(CASE WHEN orders.payment_status = 'paid' THEN 1 ELSE 0 END) as paid"),
                    DB::raw("SUM(CASE WHEN orders.fulfill_status IN ('new_order', 'confirm', 'producing') THEN 1 ELSE 0 END) as processing"),
                    DB::raw("SUM(CASE WHEN orders.fulfill_status = 'on_hold' THEN 1 ELSE 0 END) as on_hold"),
                    DB::raw('COUNT(DISTINCT orders.seller_id) as seller_count'),
                    DB::raw('SUM(CASE WHEN orders.payment_status = \'paid\' THEN orders.total_cost ELSE 0 END) as paid_amount'),
                    DB::raw('SUM(CASE WHEN orders.fulfill_status IN (\'new_order\', \'confirm\', \'producing\') THEN orders.total_cost ELSE 0 END) as processing_amount'),
                    DB::raw('SUM(CASE WHEN orders.fulfill_status = \'on_hold\' THEN orders.total_cost ELSE 0 END) as on_hold_amount')
                )
                ->where('orders.created_at', '>=', $startDate)
                ->where('orders.created_at', '<', $endDate);
            if ($isSeller) {
                $shopStatsQuery->whereIn('orders.seller_id', $sellerIds);
            }
            $shopStats = $shopStatsQuery
                ->groupBy('stores.id', 'stores.name')
                ->orderBy('total', 'desc')
                ->limit(20)
                ->get()
                ->map(function ($row) {
                    $total = (int) $row->total;
                    $refund = (int) $row->refund;
                    return [
                        'shop_id' => $row->shop_id,
                        'shop_name' => $row->shop_name,
                        'total' => $total,
                        'refund' => $refund,
                        'refund_pct' => $total > 0 ? round(($refund / $total) * 100, 1) : 0,
                        'paid' => (int) $row->paid,
                        'processing' => (int) $row->processing,
                        'on_hold' => (int) $row->on_hold,
                        'seller_count' => (int) $row->seller_count,
                        'paid_amount' => round((float) $row->paid_amount, 2),
                        'processing_amount' => round((float) $row->processing_amount, 2),
                        'on_hold_amount' => round((float) $row->on_hold_amount, 2),
                    ];
                });

            // ==================== ĐƠN HOÀN THEO SELLER ====================
            // "Huy" ma van hanh quan tam la trang thai `closed`, KHONG phai
            // `cancelled`. Doi chieu du lieu that (29/08/2026): ca 126 don
            // closed deu co giao dich hoan tien ($2.662,29), trong khi 186 don
            // cancelled chi co dung 1 don co hoan — cancelled la don bo truoc
            // khi chay, khong dinh den tien.
            //
            // So tien lay tu giao dich hoan THAT (transactions.type = refund)
            // chu khong phai total_cost cua don: don co the hoan mot phan.
            $labelCostSql = "COALESCE(
                CASE WHEN JSON_VALID(orders.shipping_json) THEN CAST(JSON_UNQUOTE(JSON_EXTRACT(orders.shipping_json, '$.shipment_cost.amount')) AS DECIMAL(10,2)) END,
                CASE WHEN JSON_VALID(orders.shipping_json) THEN CAST(JSON_UNQUOTE(JSON_EXTRACT(orders.shipping_json, '$._shippo.rate.amount')) AS DECIMAL(10,2)) END,
                0
            )";
            $huyQuery = DB::table('orders')
                ->leftJoin('users', 'users.id', '=', 'orders.seller_id')
                ->leftJoin(DB::raw(
                    '(SELECT order_id, SUM(amount) as tien FROM transactions '
                    . "WHERE type = 'refund' GROUP BY order_id) as hoan"
                ), 'hoan.order_id', '=', 'orders.id')
                ->selectRaw(
                    'orders.seller_id, users.username, COUNT(*) as tong_don, '
                    . "SUM(CASE WHEN orders.fulfill_status = ? THEN 1 ELSE 0 END) as don_huy, "
                    . "SUM(CASE WHEN orders.fulfill_status = ? THEN COALESCE(hoan.tien, 0) ELSE 0 END) as tien_huy, "
                    . "SUM(CASE WHEN orders.fulfill_status = ? AND EXISTS ("
                    . "SELECT 1 FROM order_items oi "
                    . "JOIN order_item_workflows oiw ON oiw.order_item_id = oi.id "
                    . "WHERE oi.order_id = orders.id AND oiw.stage = 'staff' AND oiw.completed_at IS NOT NULL"
                    . ") THEN 1 ELSE 0 END) as don_huy_sau_sx, "
                    // Don resend = don lam lai gui bu cho khach, seller danh dau
                    // bang duoi `_refund` trong ref_id (vd SP_LSPHNCU6R0Q2_refund).
                    // Khong co cot rieng trong DB — quy uoc nay la thu duy nhat
                    // phan biet duoc don resend voi don ban thuong.
                    . "SUM(CASE WHEN orders.ref_id LIKE ? THEN 1 ELSE 0 END) as don_resend, "
                    . "SUM(CASE WHEN orders.ref_id LIKE ? THEN orders.total_cost ELSE 0 END) as tien_resend_cost, "
                    . "SUM(CASE WHEN orders.ref_id LIKE ? THEN {$labelCostSql} ELSE 0 END) as tien_resend_label",
                    [
                        OrderStatus::CLOSED,
                        OrderStatus::CLOSED,
                        OrderStatus::CANCELLED,
                        '%\_refund%',
                        '%\_refund%',
                        '%\_refund%',
                    ]
                )
                ->whereNull('orders.deleted_at')
                ->where('orders.created_at', '>=', $startDate)
                ->where('orders.created_at', '<', $endDate);
            if ($isSeller) {
                $huyQuery->whereIn('orders.seller_id', $sellerIds);
            }
            $donHuyTheoSeller = $huyQuery
                ->groupBy('orders.seller_id', 'users.username')
                ->havingRaw('don_huy > 0 OR don_huy_sau_sx > 0 OR don_resend > 0')
                ->orderByRaw('(don_huy + don_huy_sau_sx + don_resend) DESC')
                ->limit(15)
                ->get()
                ->map(function ($r) {
                    $tong = (int) $r->tong_don;
                    $huy = (int) $r->don_huy;
                    return [
                        'seller_id' => $r->seller_id,
                        'username' => $r->username ?? 'N/A',
                        'orders' => $tong,
                        'cancelled' => $huy,
                        // Ty le hoan RIENG cua seller do, khong phai % tren toan he
                        'cancel_rate' => $tong > 0 ? round(($huy / $tong) * 100, 1) : 0,
                        'amount' => round((float) $r->tien_huy, 2),
                        'cancelled_after_producing' => (int) $r->don_huy_sau_sx,
                        'resend' => (int) $r->don_resend,
                        'resend_cost_amount' => round((float) $r->tien_resend_cost, 2),
                        'resend_label_amount' => round((float) $r->tien_resend_label, 2),
                        'resend_amount' => round((float) $r->tien_resend_cost + (float) $r->tien_resend_label, 2),
                        'refund_resend_amount' => round((float) $r->tien_huy + (float) $r->tien_resend_cost + (float) $r->tien_resend_label, 2),
                    ];
                })
                ->values();

            // ==================== KHỐI VẬN HÀNH ====================
            // Năm màn dashboard hỏi những câu khác nhau, nên cần thêm mấy con số
            // mà khối overview không có: tồn kho tách theo mức, tiền chưa thu, và
            // tình hình chuyền sản xuất.
            //
            // Chỉ tính cho vai trò nội bộ. Seller không được thấy chuyền sản xuất
            // và tồn kho toàn hệ thống — đó là số liệu của xưởng, không phải của họ.
            $vanHanh = null;
            if (!$isSeller) {
                // Bốn truy vấn nặng nhất của cả API nằm ở đây: chúng quét toàn
                // bảng order_item_workflows (44k dòng) và order_item_metas (60k)
                // vì đều là số LUỸ KẾ TOÀN THỜI GIAN, không lọc theo kỳ được.
                // Đo thực tế: 316ms trên tổng 673ms.
                //
                // Loại số này không cần tươi từng giây — đệm 5 phút là đủ, mà
                // cắt được gần một nửa thời gian phản hồi. Khoá đệm gắn với mốc
                // bắt đầu kỳ vì bảng điểm thợ có lọc theo mốc đó.
                $vanHanh = Cache::remember(
                    'dashboard:operations:' . md5($startDate . '|' . $endDate),
                    now()->addMinutes(5),
                    function () use ($startDate, $endDate) {
                $tonKho = DB::table('product_variants')
                    ->selectRaw('
                        SUM(CASE WHEN stock = 0 THEN 1 ELSE 0 END) as het_hang,
                        SUM(CASE WHEN stock > 0 AND stock < 10 THEN 1 ELSE 0 END) as sap_het,
                        SUM(CASE WHEN stock >= 10 THEN 1 ELSE 0 END) as du_hang,
                        COUNT(*) as tong_bien_the
                    ')
                    ->first();

                // Chưa thu TRONG KHOẢNG đang lọc — trước đây không lọc ngày nên
                // chọn "hôm nay" vẫn hiện toàn bộ tiền treo từ trước tới giờ.
                $chuaThu = DB::table('orders')
                    ->where('payment_status', OrderPaymentStatus::PENDING)
                    ->whereNull('deleted_at')
                    ->where('created_at', '>=', $startDate)
                    ->where('created_at', '<', $endDate)
                    ->selectRaw('COUNT(*) as so_don, COALESCE(SUM(total_cost), 0) as tien')
                    ->first();

                // Toàn bộ tiền còn treo, KHÔNG theo khoảng — màn Vận hành cần con
                // số này làm cảnh báo, vì nợ cũ không biến mất khi đổi bộ lọc.
                $chuaThuTatCa = DB::table('orders')
                    ->where('payment_status', OrderPaymentStatus::PENDING)
                    ->whereNull('deleted_at')
                    ->selectRaw('COUNT(*) as so_don, COALESCE(SUM(total_cost), 0) as tien')
                    ->first();

                // Bốn công đoạn của chuyền: mỗi item đi qua staff → qc → packing → shipout
                $congDoan = DB::table('order_item_workflows')
                    ->selectRaw('stage, COUNT(*) as tong, SUM(completed) as xong')
                    ->groupBy('stage')
                    ->get()
                    ->map(fn ($r) => [
                        'stage' => $r->stage,
                        'total' => (int) $r->tong,
                        'done' => (int) $r->xong,
                    ]);

                $viTri = DB::table('order_item_workflows')
                    ->selectRaw('position, COUNT(*) as tong')
                    ->groupBy('position')
                    ->orderByDesc('tong')
                    ->get()
                    ->map(fn ($r) => ['position' => $r->position, 'count' => (int) $r->tong]);

                // Độ khó lấy từ số mũi trong file DST, dùng chung ngưỡng với bảng
                // xếp hạng thợ để hai chỗ không bao giờ nói khác nhau.
                $bacMui = DB::table('order_item_metas')
                    ->whereRaw("meta_key LIKE '%\_dst'")
                    // Số mũi nằm ở cột `switch`, KHÔNG phải meta_value — meta_value giữ
                    // URL của file DST. Bảng xếp hạng thợ cũng đọc đúng cột này.
                    ->where('switch', '>', 0)
                    ->selectRaw(StitchWeight::sqlBac('`switch`') . ' as bac, COUNT(*) as so')
                    ->groupBy('bac')
                    ->pluck('so', 'bac');

                // Bảng điểm thợ: cùng nguồn và cùng ngưỡng với báo cáo nhân sự, để
                // hai màn không bao giờ nói khác nhau về cùng một con người.
                $topTho = DB::table('order_item_workflows as w')
                    ->join('users as u', 'u.id', '=', 'w.completed_by')
                    ->leftJoin('order_item_metas as m', function ($j) {
                        $j->on('m.order_item_id', '=', 'w.order_item_id')
                          ->whereRaw("m.meta_key = CONCAT(w.position, '_dst')");
                    })
                    ->where('w.stage', 'staff')
                    ->where('w.completed', 1)
                    ->whereNotNull('w.completed_by')
                    ->where('w.completed_at', '>=', $startDate)
                    ->selectRaw('u.username, COUNT(*) as so_luot, SUM(' . StitchWeight::sqlDiem('m.`switch`') . ') as diem')
                    ->groupBy('u.id', 'u.username')
                    ->orderByDesc('diem')
                    ->limit(5)
                    ->get()
                    ->map(fn ($r) => [
                        'name' => $r->username,
                        'items' => (int) $r->so_luot,
                        'score' => (int) $r->diem,
                    ]);

                $duLieuVanHanh = [
                    'stock_breakdown' => [
                        'out_of_stock' => (int) ($tonKho->het_hang ?? 0),
                        'low_stock' => (int) ($tonKho->sap_het ?? 0),
                        'healthy' => (int) ($tonKho->du_hang ?? 0),
                        'total_variants' => (int) ($tonKho->tong_bien_the ?? 0),
                    ],
                    'unpaid' => [
                        'orders' => (int) ($chuaThu->so_don ?? 0),
                        'amount' => round((float) ($chuaThu->tien ?? 0), 2),
                    ],
                    'unpaid_all' => [
                        'orders' => (int) ($chuaThuTatCa->so_don ?? 0),
                        'amount' => round((float) ($chuaThuTatCa->tien ?? 0), 2),
                    ],
                    'top_staff' => $topTho,
                    'production' => [
                        'stages' => $congDoan,
                        'positions' => $viTri,
                        'difficulty' => [
                            'easy' => (int) ($bacMui[StitchWeight::NHE] ?? 0),
                            'medium' => (int) ($bacMui[StitchWeight::VUA] ?? 0),
                            'hard' => (int) ($bacMui[StitchWeight::NANG] ?? 0),
                        ],
                    ],
                ];
                        return $duLieuVanHanh;
                    }
                );
            }

            return response()->json([
                'code' => HttpCode::SUCCESS,
                'status' => true,
                'message' => 'Dashboard statistics retrieved successfully',
                'data' => [
                    'overview' => [
                        'total_orders' => $totalOrders,
                        'orders_this_period' => $ordersThisPeriod,
                        'orders_growth' => round($ordersGrowth, 2),
                        'total_revenue' => round($totalRevenue, 2),
                        // Chỉ đơn ĐÃ thanh toán, cùng cơ sở với shop_stats.paid_amount
                        'revenue_collected' => $doanhThuDaThu,
                        'revenue_this_period' => round($revenueThisPeriod, 2),
                        'revenue_growth' => round($revenueGrowth, 2),
                        'total_products' => $totalProducts,
                        'total_variants' => $totalVariants,
                        'active_variants' => $activeVariants,
                        'total_stock' => $totalStock,
                        'low_stock_variants' => $isSeller ? 0 : $lowStockVariants, // Hide stock alerts for seller if not relevant
                        'total_users' => $totalUsers,
                        'new_users_this_period' => $newUsersThisPeriod,
                        'wallet_balance' => $walletBalance, // Bonus: send wallet balance
                    ],
                    'orders_by_payment_status' => $ordersByPaymentStatus,
                    'orders_by_fulfill_status' => $ordersByFulfillStatus,
                    'recent_orders' => $recentOrders,
                    'top_products' => $topProducts,
                    'product_sales_chart' => $productSalesChart,
                    'revenue_chart' => $revenueChart,
                    'order_count_chart' => $orderCountChart,
                    'transaction_chart' => $transactionChart,
                    'transaction_summary' => $transactionSummary,
                    'top_product_names' => $topProductNames,
                    'shop_stats' => $shopStats,
                    'cancelled_by_seller' => $donHuyTheoSeller,
                    'time_range' => $timeRange,
                    'is_seller' => $isSeller, // Flag for frontend
                    'operations' => $vanHanh, // null với seller — xem ghi chú bên trên
                ]
            ]);
        } catch (\Exception $e) {
            return response()->json([
                'code' => HttpCode::SERVER_ERROR,
                'status' => false,
                'message' => 'Failed to retrieve dashboard statistics',
                'error' => config('app.debug') ? $e->getMessage() : null
            ], HttpCode::SERVER_ERROR);
        }
    }
}
