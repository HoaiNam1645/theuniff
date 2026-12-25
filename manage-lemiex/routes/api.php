<?php

use App\Http\Controllers\AttendanceController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\BuyLabelController;
use App\Http\Controllers\Controller;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\OrderController;
use App\Http\Controllers\OrderFulfillStatusController;
use App\Http\Controllers\OrderItemController;
use App\Http\Controllers\PartnerAppController;
use App\Http\Controllers\PartnerStoreController;
use App\Http\Controllers\ProductController;
use App\Http\Controllers\ProductFeeController;
use App\Http\Controllers\RetailSaleController;
use App\Http\Controllers\StockAuditLogController;
use App\Http\Controllers\StockController;
use App\Http\Controllers\StockDashboardController;
use App\Http\Controllers\StoreController;
use App\Http\Controllers\SupportController;
use App\Http\Controllers\TelegramController;
use App\Http\Controllers\TierController;
use App\Http\Controllers\TransactionController;
use App\Http\Controllers\UserController;
use App\Http\Controllers\MetadataController;
use Illuminate\Support\Facades\Broadcast;
use Illuminate\Support\Facades\Route;

Route::get('/user', [Controller::class, 'index'])->name('user');

// Broadcasting authentication
Route::post('/broadcasting/auth', function (\Illuminate\Http\Request $request) {
    $user = $request->user('jwt');

    if (!$user) {
        return response()->json(['error' => 'Unauthenticated'], 401);
    }

    $request->setUserResolver(function () use ($user) {
        return $user;
    });

    return \Illuminate\Support\Facades\Broadcast::auth($request);
})->middleware('jwt.auth');

// Telegram/Dropbox token management (Public endpoints with key authentication)
Route::group(['prefix' => 'telegram'], function () {
    Route::any('/getToken', [TelegramController::class, 'getToken']);
    Route::any('/resetToken', [TelegramController::class, 'resetToken']);
    // New-order notification: mark message as "Đã xem" then redirect to the order
    Route::get('/order-seen/{order}', [TelegramController::class, 'markOrderSeen'])
        ->where('order', '[0-9]+')
        ->name('telegram.order.seen');
});

Route::group(['prefix' => 'auth'], function () {
    Route::post('/login', [AuthController::class, 'login']);
    Route::post('/logout', [AuthController::class, 'logout']);
    Route::get('/me', [AuthController::class, 'me'])->middleware('jwt.auth');
    Route::put('/profile', [\App\Http\Controllers\ProfileController::class, 'update'])
        ->middleware(\App\Http\Middleware\JWTAuthMiddleware::class);
    Route::put('/password', [\App\Http\Controllers\ProfileController::class, 'changePassword'])
        ->middleware(\App\Http\Middleware\JWTAuthMiddleware::class);
});

Route::group(['prefix' => 'users', 'middleware' => 'admin'], function () {
    Route::get('/roles', [UserController::class, 'getRoles']); // Must be before /{id}
    Route::post('', [UserController::class, 'register']);
    Route::get('/', [UserController::class, 'index']);
    Route::get('/{id}', [UserController::class, 'show']);
    Route::put('/{id}', [UserController::class, 'update']);
    Route::delete('/{id}', [UserController::class, 'destroy']);
    Route::post('/{id}/add-fund', [\App\Http\Controllers\TransactionController::class, 'addFundToUser']);
});

// Orders updateLabel
Route::post('/update-label', [OrderController::class, 'updateLabel']);
// Orders API
Route::post('/orders/create', [OrderController::class, 'createOrder']);
Route::post('/orders/admin-create', [OrderController::class, 'createAdminOrder'])
    ->middleware(['jwt.auth', 'admin']);

// Tumbler Orders API (public endpoints)
// Bo hai route tumbler: chung chi la cach CU de noi "don nay la in".
// Nay hinh thuc trang tri thuoc ve tung item (line_items[].method), nen mot
// don co the vua co hang in vua co hang theu — dieu ma hai route rieng khong
// bao gio lam duoc. Dung POST /orders/create voi order_type = seller_ship
// hoac label_ship.
Route::post('/orders/export-urls', [OrderController::class, 'exportOrderUrls']); // Export URLs for specific orders

// Order detail - supports both JWT auth and admin api_key
Route::get('/orders/{id}', [OrderController::class, 'getOrderById'])->where('id', '[0-9]+')->middleware('optional.api.key');
// QR tracking is public; the random 12-digit order ID acts as the lookup token.
Route::get('/orders/track/{orderId}', [OrderController::class, 'trackOrder'])->where('orderId', '[0-9]+');
// Process order
Route::get('/orders/process-order', [OrderController::class, 'getProcessOrderStatus']);

Route::group(['prefix' => 'orders', 'middleware' => 'jwt.auth'], function () {
    Route::get('/', [OrderController::class, 'getOrders']);
    Route::get('/ids', [OrderController::class, 'getOrderIds']); // Get only order IDs with filters
    Route::get('/export.csv', [OrderController::class, 'exportOrdersCsv']); // Export orders with current filters
    // Route::post('/create', [OrderController::class, 'createOrder'])->middleware(['rate.limit.api.key', 'seller']);
    Route::put('/update', [OrderController::class, 'updateOrder']);
    Route::post('/{id}/add-items', [OrderController::class, 'addItemsToEmptyOrder'])->whereNumber('id');
    Route::get('/fulfill-statuses', [OrderFulfillStatusController::class, 'getFulfillStatuses']);
    Route::get('/embroidery-types', [OrderController::class, 'getEmbroideryTypes']);
    Route::put('/change-fulfill-status', [OrderFulfillStatusController::class, 'changeFulfillStatus']);
    Route::post('/cancel-refund-shipping', [\App\Http\Controllers\CancelRefundShippingController::class, 'cancelWithShippingRefund'])->middleware('staff');
    Route::post('/seller-cancel', [\App\Http\Controllers\SellerCancelOrderController::class, 'sellerCancel'])->middleware('seller');
    Route::put('/change-status-items', [OrderItemController::class, 'changeItemStatus']);
    Route::put('/item-note', [OrderItemController::class, 'updateItemNote']);
    Route::put('/qc-reject', [OrderItemController::class, 'qcRejectItem']);
    Route::post('/post-label', [OrderController::class, 'postLabel']);
    Route::get('/update-label', [OrderController::class, 'updateLabel']);
    Route::get('/videos', [OrderController::class, 'getAllVideos']);
    Route::get('/videos/{orderItemId}', [OrderController::class, 'getVideos']);
    // Note: /{id} moved outside group to support optional api_key auth
    Route::get('/{id}/timeline', [OrderController::class, 'getOrderTimeline']);
    // Duplicate an order: create a new order from an existing one's data (new_order / pending)
    Route::post('/{id}/duplicate', [OrderController::class, 'duplicateOrder'])->where('id', '[0-9]+');
    Route::get('/{id}/qr-codes', [OrderController::class, 'getOrderQRCodes']);
    Route::put('/remake/file', [OrderController::class, 'remakeFile']);
    Route::put('/remake/qr', [OrderController::class, 'remakeQr']);
    Route::post('/batch-remake-qr', [OrderController::class, 'batchRemakeQr']);
    Route::post('/batch-remake-des', [OrderController::class, 'batchRemakeDes']);
    Route::post('/batch-convert-label', [OrderController::class, 'batchConvertLabel']);
    Route::post('/batch-recalculate-pricing', [OrderController::class, 'batchRecalculatePricing']);
    // Full re-price for design orders (label-ship / seller-ship) at the seller's current tier
    Route::post('/batch-recalculate-pricing-design', [OrderController::class, 'batchRecalculatePricingWithDesign']);
    // Admin: pay a single order immediately (runs the same PayOrderJob as the 30-min autopay)
    Route::post('/{id}/pay', [OrderController::class, 'payOrderNow'])->where('id', '[0-9]+')->middleware('admin');
    // CSV import: parse + create orders via the existing /orders/create (concurrent batches)
    Route::get('/import-template', [\App\Http\Controllers\OrderImportController::class, 'template']);
    Route::post('/import-csv', [\App\Http\Controllers\OrderImportController::class, 'import']);
    // Progress-based flow: parse once, then submit batches so the UI can show a progress bar
    Route::post('/import-csv/parse', [\App\Http\Controllers\OrderImportController::class, 'parse']);
    Route::post('/import-csv/batch', [\App\Http\Controllers\OrderImportController::class, 'batch']);
    Route::post('/upload-video', [OrderController::class, 'uploadVideo']);
    Route::post('/upload/file', [\App\Http\Controllers\UploadController::class, 'uploadFile']);
});

Route::post('/retail-sales', [RetailSaleController::class, 'store'])->middleware('jwt.auth');
Route::get('/retail-sales', [RetailSaleController::class, 'index'])->middleware('jwt.auth');
Route::post('/retail-sales/{receipt}/confirm-payment', [RetailSaleController::class, 'confirmPayment'])
    ->middleware('jwt.auth');
Route::get('/retail-sales/{receipt}/invoice.pdf', [RetailSaleController::class, 'invoice'])
    ->middleware('signed')
    ->name('retail-sales.invoice');

// Proxy endpoint for printing shipping labels (avoid CORS)
Route::get('/proxy/shipping-label', [OrderController::class, 'proxyShippingLabel']);
// Proxy endpoint for downloading QR codes and images (avoid CORS)
Route::get('/proxy/download', [OrderController::class, 'proxyDownload']);

// Fulfillment Priorities API
Route::group(['prefix' => 'fulfillment-priorities', 'middleware' => 'jwt.auth'], function () {
    Route::get('/', [\App\Http\Controllers\FulfillmentPriorityController::class, 'getAll']);
    Route::get('/tier', [\App\Http\Controllers\FulfillmentPriorityController::class, 'getForTier']);
    Route::get('/price', [\App\Http\Controllers\FulfillmentPriorityController::class, 'getPrice']);
    Route::put('/', [\App\Http\Controllers\FulfillmentPriorityController::class, 'update'])->middleware('admin');
});

// Tier-specific fulfillment priority management (inside /tiers routes pattern)
Route::group(['prefix' => 'tiers', 'middleware' => ['jwt.auth', 'admin']], function () {
    Route::get('/{tierId}/priority-fee', [\App\Http\Controllers\FulfillmentPriorityController::class, 'getByTierId']);
    Route::post('/{tierId}/priority-fee', [\App\Http\Controllers\FulfillmentPriorityController::class, 'add']);
    Route::put('/{tierId}/priority-fee/{id}', [\App\Http\Controllers\FulfillmentPriorityController::class, 'updateSingle']);
    Route::delete('/{tierId}/priority-fee/{id}', [\App\Http\Controllers\FulfillmentPriorityController::class, 'delete']);
});

// Seller panels management (admin only): assign sellers to a second (panel) pricing tier
Route::group(['prefix' => 'seller-panels', 'middleware' => ['jwt.auth', 'admin']], function () {
    Route::get('/', [\App\Http\Controllers\SellerPanelController::class, 'index']);
    Route::post('/', [\App\Http\Controllers\SellerPanelController::class, 'store']);
    Route::put('/{id}', [\App\Http\Controllers\SellerPanelController::class, 'update']);
    Route::delete('/{id}', [\App\Http\Controllers\SellerPanelController::class, 'destroy']);
});

// Design queue supports JWT or the dedicated design API key in the controller.
Route::get('/designs', [\App\Http\Controllers\DesignController::class, 'index']);
Route::get('/designs/items/{item}/emb-preview/{side}', [\App\Http\Controllers\DesignController::class, 'embPreview'])
    ->where('item', '[0-9]+')
    ->where('side', 'front|back|sleeve_left|sleeve_right');
Route::get('/designs/items/{item}/logs', [\App\Http\Controllers\DesignController::class, 'logs'])
    ->where('item', '[0-9]+');
Route::post('/designs/update-file', [\App\Http\Controllers\DesignController::class, 'updateFile']);

// Design file and workflow management remain admin-only.
Route::group(['prefix' => 'designs', 'middleware' => ['jwt.auth', 'admin']], function () {
    Route::post('/upload', [\App\Http\Controllers\DesignController::class, 'upload']);
    Route::delete('/file/{id}', [\App\Http\Controllers\DesignController::class, 'deleteFile'])->where('id', '[0-9]+');
    Route::put('/items/{item}/status', [\App\Http\Controllers\DesignController::class, 'updateStatus'])->where('item', '[0-9]+');
});

// Stores API (requires authentication)
Route::group(['prefix' => 'stores', 'middleware' => 'jwt.auth'], function () {
    Route::get('/', [StoreController::class, 'index']);
    Route::get('/list', [StoreController::class, 'getStoresList']);
    Route::get('/users', [StoreController::class, 'getUsers']);
    Route::post('/', [StoreController::class, 'store']);
    Route::put('/{id}', [StoreController::class, 'update']);
    Route::get('/{id}', [StoreController::class, 'show']);
});

Route::group(['prefix' => 'partner-apps', 'middleware' => 'jwt.auth'], function () {
    Route::get('/', [PartnerAppController::class, 'index']);
    Route::post('/', [PartnerAppController::class, 'store'])->middleware('admin');
    Route::put('/{id}', [PartnerAppController::class, 'update'])->middleware('admin');
});

Route::group(['prefix' => 'partner-stores', 'middleware' => 'jwt.auth'], function () {
    Route::get('/', [PartnerStoreController::class, 'index']);
    Route::get('/users', [PartnerStoreController::class, 'users']);
    Route::post('/', [PartnerStoreController::class, 'store']);
    Route::put('/{id}', [PartnerStoreController::class, 'update']);
});

// Product - Embroidery (seller APIs). Auth required so per-seller product visibility applies.
Route::group(['middleware' => 'jwt.auth'], function () {
    Route::get('/styles', [ProductController::class, 'getStyles']);
    Route::get('/colors', [ProductController::class, 'getColors']);
    Route::get('/sizes', [ProductController::class, 'getSizes']);
    Route::get('/all-variants', [ProductController::class, 'getAllVariantsSimple']);
    Route::get('/all-variants/export.csv', [ProductController::class, 'exportEmbroideryVariantsCsv']);
});
Route::get('/embroidery-types', [TierController::class, 'getEmbroideryTypes']);
Route::get('/embroidery-types/export.csv', [TierController::class, 'exportEmbroideryTypesCsv']);
Route::get('/print-sizes', [TierController::class, 'getPrintSizes']);

// Print Product APIs (for Tumbler, etc.)
Route::get('/print/styles', [ProductController::class, 'getPrintStyles']);
Route::get('/print/colors', [ProductController::class, 'getPrintColors']);
Route::get('/print/sizes', [ProductController::class, 'getPrintSizes']);
Route::get('/print/all-variants', [ProductController::class, 'getAllPrintVariantsSimple']);

// Metadata APIs
Route::get('/metadata/embroidery-types', [MetadataController::class, 'getEmbroideryTypes']);
Route::get('/metadata/fulfillment-priorities', [MetadataController::class, 'getFulfillmentPriorities']);
Route::get('/metadata/shipping-methods', [MetadataController::class, 'getShippingMethods']);
Route::get('/metadata/features', [MetadataController::class, 'getFeatures']);

// Products API (requires authentication)
Route::group(['prefix' => 'products', 'middleware' => 'jwt.auth'], function () {
    Route::get('/', [ProductController::class, 'index']);
    Route::get('/print', [ProductController::class, 'getPrintProducts']); // Get print products only
    Route::post('/', [ProductController::class, 'store']);
    Route::get('/filter-options', [ProductController::class, 'getFilterOptions']);
    Route::get('/metadata', [ProductController::class, 'getMetadata']);
    Route::get('/variants', [ProductController::class, 'getVariants']);
    Route::post('/{productId}/variants', [ProductController::class, 'storeVariant']);
    Route::put('/variants/{id}', [ProductController::class, 'updateVariant']);
    Route::put('/variants/{variantId}/pricing', [ProductController::class, 'updateVariantPricing']);
    Route::get('/variants/{variantId}', [ProductController::class, 'getVariantById']);
    Route::get('/with-variants', [ProductController::class, 'getProductsWithVariants']);
    // Route::get('/styles', [ProductController::class, 'getStyles']);
    // Route::get('/colors', [ProductController::class, 'getColors']);
    // Route::get('/sizes', [ProductController::class, 'getSizes']);
    Route::post('/updatestock', [ProductController::class, 'updateStock']);
    // Route::get('/all-variants', [ProductController::class, 'getAllVariantsSimple']);
    // Import CSV - phải đặt trước /{id}
    Route::get('/import/template', [ProductController::class, 'downloadImportTemplate']);
    Route::get('/import/export', [ProductController::class, 'exportImportData']);
    Route::post('/import/preview', [ProductController::class, 'previewImport']);
    Route::post('/import', [ProductController::class, 'importCSV']);
    // Dynamic routes - phải đặt cuối
    Route::put('/{id}', [ProductController::class, 'updateProduct']);
    Route::get('/{id}', [ProductController::class, 'getProductDetail']);
});

// Stock Management API (requires authentication and staff role)
Route::group(['prefix' => 'stock', 'middleware' => ['jwt.auth']], function () {
    Route::get('/summary', [StockController::class, 'summary']);
    Route::get('/filter-options', [StockController::class, 'filterOptions']);
    Route::get('/', [StockController::class, 'index']);
    Route::put('/variants/{id}', [StockController::class, 'updateVariant']);
    Route::get('/variants/{id}/history', [StockController::class, 'history']);
    Route::post('/bulk-update', [StockController::class, 'bulkUpdate']);
    Route::post('/imports', [StockController::class, 'importStock']);
    Route::get('/exports', [StockController::class, 'exportStock']);
});

// Stock Dashboard API
Route::group(['prefix' => 'stock/dashboard', 'middleware' => 'jwt.auth'], function () {
    Route::get('/summary', [\App\Http\Controllers\StockDashboardController::class, 'getSummary']);
    Route::get('/analytics', [\App\Http\Controllers\StockDashboardController::class, 'getAnalytics']);
    Route::get('/activities', [\App\Http\Controllers\StockDashboardController::class, 'getActivities']);
});

// Dashboard API
Route::group(['prefix' => 'dashboard', 'middleware' => 'jwt.auth'], function () {
    Route::get('/statistics', [DashboardController::class, 'getStatistics']);
});

// Stock Audit Logs
Route::group(['prefix' => 'stock/audit-logs', 'middleware' => 'jwt.auth'], function () {
    Route::get('/', [StockAuditLogController::class, 'getAuditLogs']);
    Route::get('/filter-options', [StockAuditLogController::class, 'getFilterOptions']);
    Route::get('/check-variant', [StockAuditLogController::class, 'checkVariantProductions']);
});

// Stock Shortage Report (Order-centric)
Route::group(['prefix' => 'stock/shortage', 'middleware' => 'jwt.auth'], function () {
    Route::get('/', [\App\Http\Controllers\ShortageReportController::class, 'index']);
    Route::get('/by-variant', [\App\Http\Controllers\ShortageReportController::class, 'indexByVariant']);
    Route::get('/filter-options', [\App\Http\Controllers\ShortageReportController::class, 'getFilterOptions']);
    Route::get('/export', [\App\Http\Controllers\ShortageReportController::class, 'export']);
    Route::get('/orders/{orderId}', [\App\Http\Controllers\ShortageReportController::class, 'getShortageVariants']);
});


// Reports API
Route::group(['prefix' => 'reports', 'middleware' => 'jwt.auth'], function () {
    Route::get('/staff', [\App\Http\Controllers\StaffReportController::class, 'index']);
    Route::get('/staff-list', [\App\Http\Controllers\StaffReportController::class, 'getStaffList']);
    Route::get('/workflow-roles', [\App\Http\Controllers\StaffReportController::class, 'getWorkflowRoles']);
});

// Transactions/Wallet API (requires authentication)
Route::group(['prefix' => 'transactions', 'middleware' => 'jwt.auth'], function () {
    Route::get('/', [TransactionController::class, 'index']);
    Route::post('/add-fund', [TransactionController::class, 'addFund']);
    Route::get('/export', [TransactionController::class, 'export']);
    Route::get('/sellers', [TransactionController::class, 'getSellers']);

    // Admin fund request approval routes
    Route::get('/pending', [TransactionController::class, 'getPendingFundRequests']);
    Route::post('/{id}/approve', [TransactionController::class, 'approveFundRequest']);
    Route::post('/{id}/reject', [TransactionController::class, 'rejectFundRequest']);
});

// Support Tickets API (requires authentication)
Route::group(['prefix' => 'tickets', 'middleware' => 'jwt.auth'], function () {
    Route::get('/', [SupportController::class, 'index']);
    Route::post('/', [SupportController::class, 'store']);
    Route::get('/sellers', [SupportController::class, 'getSellers']);
    Route::get('/supports', [SupportController::class, 'getSupports']);
    Route::get('/{id}', [SupportController::class, 'show']);
    Route::put('/{id}/status', [SupportController::class, 'updateStatus'])->middleware('admin');
    Route::post('/{id}/messages', [SupportController::class, 'sendMessage']);
});

// Buy Label API (requires authentication)
// Xep chuyen theu: gom item trung mau chi thanh nhom cho moi lan chep USB
Route::get('/embroidery-batches', [\App\Http\Controllers\XepChuyenTheuController::class, 'nhom'])->middleware('jwt.auth');

Route::group(['prefix' => 'buy-label', 'middleware' => 'jwt.auth'], function () {
    Route::post('/single', [BuyLabelController::class, 'buyLabelShipEngine']);
    Route::post('/batch', [BuyLabelController::class, 'buyAllLabel']);
    Route::post('/check-eligible', [BuyLabelController::class, 'checkEligibleOrders']);
    Route::post('/refund', [BuyLabelController::class, 'refundLabel']);
});

Route::group(['prefix' => 'products', 'middleware' => ['jwt.auth', 'admin']], function () {
    Route::get('/{id}/fees', [ProductFeeController::class, 'show'])->where('id', '[0-9]+');
    Route::put('/{id}/fees', [ProductFeeController::class, 'update'])->where('id', '[0-9]+');
});

// Tiers API (requires authentication)
Route::group(['prefix' => 'tiers', 'middleware' => 'jwt.auth'], function () {
    Route::get('/', [TierController::class, 'index']);
    Route::get('/options', [TierController::class, 'getTierOptions']);
    Route::post('/', [TierController::class, 'store']);
    Route::put('/{id}', [TierController::class, 'update']);
    Route::delete('/{id}', [TierController::class, 'destroy']);

    // Extra Fee routes
    Route::post('/{tierId}/extra-fee', [TierController::class, 'addExtraFee']);
    Route::put('/{tierId}/extra-fee/{id}', [TierController::class, 'updateExtraFee']);
    Route::delete('/{tierId}/extra-fee/{id}', [TierController::class, 'deleteExtraFee']);

    // Refund Fee routes
    Route::post('/{tierId}/refund-fee', [TierController::class, 'addRefundFee']);
    Route::put('/{tierId}/refund-fee/{id}', [TierController::class, 'updateRefundFee']);
    Route::delete('/{tierId}/refund-fee/{id}', [TierController::class, 'deleteRefundFee']);

    // Embroidery Fee routes
    Route::post('/{tierId}/embroidery-fee', [TierController::class, 'addEmbroideryFee']);
    Route::put('/{tierId}/embroidery-fee/{id}', [TierController::class, 'updateEmbroideryFee']);
    Route::delete('/{tierId}/embroidery-fee/{id}', [TierController::class, 'deleteEmbroideryFee']);

    // No-design Fee route (single amount per tier; upsert)
    Route::put('/{tierId}/no-design-fee', [TierController::class, 'setNoDesignFee']);

    // Print Size price routes (many (size, amount) rows per tier)
    Route::post('/{tierId}/print-size', [TierController::class, 'addPrintSize']);
    // Bulk-rename a print size (khổ thêu) across all its rows in a tier. Must be before {id}.
    Route::put('/{tierId}/print-size/rename-group', [TierController::class, 'renamePrintSizeGroup']);
    Route::put('/{tierId}/print-size/{id}', [TierController::class, 'updatePrintSize']);
    Route::delete('/{tierId}/print-size/{id}', [TierController::class, 'deletePrintSize']);
});

Route::group(['prefix' => 'attendances', 'middleware' => 'jwt.auth'], function () {
    Route::get('/', [AttendanceController::class, 'index']);
    Route::get('/logs/{userId}', [AttendanceController::class, 'getLogs']);
    Route::post('/logs/{userId}/complete', [AttendanceController::class, 'completeMissingLog']);
    Route::post('/import', [AttendanceController::class, 'import']);
});

Route::group(['prefix' => 'payroll', 'middleware' => 'jwt.auth'], function () {
    Route::get('/tiers', [App\Http\Controllers\PayrollController::class, 'getTiers']);
    Route::post('/tiers', [App\Http\Controllers\PayrollController::class, 'createTier']);
    Route::put('/tiers/{id}', [App\Http\Controllers\PayrollController::class, 'updateTier']);
    Route::delete('/tiers/{id}', [App\Http\Controllers\PayrollController::class, 'deleteTier']);

    Route::get('/employees/{id}/salary-history', [App\Http\Controllers\PayrollController::class, 'getSalaryHistory']);
    Route::get('/employees/{id}/current-salary', [App\Http\Controllers\PayrollController::class, 'getCurrentSalary']);
    Route::get('/employees/{id}/salary-log', [App\Http\Controllers\PayrollController::class, 'getSalaryLog']);
    Route::post('/employees/{id}/salary', [App\Http\Controllers\PayrollController::class, 'createSalary']);
    Route::put('/employees/{id}/salary', [App\Http\Controllers\PayrollController::class, 'updateSalary']);

    Route::get('/adjustments', [App\Http\Controllers\PayrollController::class, 'getAdjustments']);
    Route::post('/adjustments', [App\Http\Controllers\PayrollController::class, 'createAdjustment']);
    Route::put('/adjustments/{id}', [App\Http\Controllers\PayrollController::class, 'updateAdjustment']);
    Route::delete('/adjustments/{id}', [App\Http\Controllers\PayrollController::class, 'deleteAdjustment']);

    Route::get('/report', [App\Http\Controllers\PayrollController::class, 'getPayrollReport']);

    Route::post('/net-salary', [App\Http\Controllers\PayrollController::class, 'updateNetSalary']);
});

// Roles CRUD API (requires admin)
Route::group(['prefix' => 'roles', 'middleware' => ['jwt.auth', 'admin']], function () {
    Route::get('/', [\App\Http\Controllers\RoleController::class, 'index']);
    Route::post('/', [\App\Http\Controllers\RoleController::class, 'store']);
    Route::get('/{id}', [\App\Http\Controllers\RoleController::class, 'show']);
    Route::put('/{id}', [\App\Http\Controllers\RoleController::class, 'update']);
    Route::delete('/{id}', [\App\Http\Controllers\RoleController::class, 'destroy']);
    Route::get('/{id}/users', [\App\Http\Controllers\RoleController::class, 'users']);
});

// Permissions API (requires admin)
Route::group(['prefix' => 'permissions', 'middleware' => ['jwt.auth', 'admin']], function () {
    Route::get('/', [\App\Http\Controllers\PermissionController::class, 'getAll']);
    Route::post('/', [\App\Http\Controllers\PermissionController::class, 'store']);
    Route::put('/{id}', [\App\Http\Controllers\PermissionController::class, 'update']);
    Route::delete('/{id}', [\App\Http\Controllers\PermissionController::class, 'destroy']);
    Route::get('/matrix', [\App\Http\Controllers\PermissionController::class, 'getRolesWithPermissions']);
    Route::put('/roles/{roleId}', [\App\Http\Controllers\PermissionController::class, 'updateRolePermissions']);
    Route::post('/seed', [\App\Http\Controllers\PermissionController::class, 'seedFromRoutes']);
});
