<?php

namespace App\Services;

use App\Constants\BuyLabelConstants;
use App\Constants\HttpCode;
use App\Enums\OrderFulfillStatus;
use App\Enums\UserRole;
use App\Jobs\BuyLabelShipEngine;
use App\Models\Order;
use App\Models\Timeline;
use App\Models\User;
use Exception;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class BuyLabelService
{
    private ShippoService $shippoService;

    public function __construct(ShippoService $shippoService)
    {
        $this->shippoService = $shippoService;
    }

    /**
     * Buy label for single order (synchronous)
     */
    public function buyLabelForOrder(int $orderId, User $user, bool $bypassAddressValidation = false): array
    {
        Log::info("Manual buy label request", [
            BuyLabelConstants::FIELD_ORDER_ID => $orderId,
            'user_id' => $user->id,
        ]);

        try {
            // Load order (productVariant carries the per-unit weight used for the label)
            $order = Order::with(['items.product', 'items.productVariant', 'seller.profile'])->find($orderId);

            if (!$order) {
                Log::warning(BuyLabelConstants::ORDER_NOT_FOUND, [
                    BuyLabelConstants::FIELD_ORDER_ID => $orderId
                ]);
                return [
                    'code' => HttpCode::NOT_FOUND,
                    'status' => false,
                    'message' => BuyLabelConstants::ORDER_NOT_FOUND,
                ];
            }

            // Check authorization
            $authCheck = $this->checkAuthorization($order, $user);

            if (!$authCheck['authorized']) {
                return [
                    'code' => HttpCode::FORBIDDEN,
                    'status' => false,
                    'message' => $authCheck['message'],
                ];
            }

            // Validate order eligibility
            $eligibilityCheck = $this->checkOrderEligibility($order);
            if (!$eligibilityCheck['eligible']) {
                return [
                    'code' => HttpCode::BAD_REQUEST,
                    'status' => false,
                    'message' => $eligibilityCheck['message'],
                ];
            }

            Log::info("Starting manual label creation", [
                BuyLabelConstants::FIELD_ORDER_ID => $orderId
            ]);

            // Prepare addresses
            $toAddress = $this->prepareToAddress($order);
            $fromAddress = $this->shippoService->getDefaultFromAddress();

            // Calculate package details
            $package = $this->calculatePackage($order);

            // Determine service code
            $serviceCode = $this->determineServiceCode($order);

            Log::info("Calling Shippo API", [
                BuyLabelConstants::FIELD_ORDER_ID => $orderId,
                'service_code' => $serviceCode,
            ]);

            // Call Shippo API
            $response = $this->shippoService->createLabel(
                toAddress: $toAddress,
                fromAddress: $fromAddress,
                package: $package,
                serviceCode: $serviceCode,
                bypassAddressValidation: $bypassAddressValidation
            );

            Log::info("Label created successfully", [
                BuyLabelConstants::FIELD_ORDER_ID => $orderId,
                BuyLabelConstants::FIELD_TRACKING_NUMBER => $response['tracking_number'] ?? null,
            ]);

            // Update order and create timeline in transaction
            DB::transaction(function () use ($order, $response, $user) {
                $this->updateOrderWithLabel($order, $response);
                $this->createTimeline($order, $user, 'manual');
            });

            // Dispatch postLabelConvert after 1 second delay
            // Using dispatch to run async so it doesn't block the response
            dispatch(function () use ($order) {
                try {
                    // Reload order to get latest shipping_label
                    $order->refresh();
                    \App\Jobs\ProcessOrderLabelShip::postLabelConvert($order);
                    Log::info("Post label convert dispatched successfully", [
                        'order_id' => $order->id
                    ]);
                } catch (Exception $e) {
                    Log::error("Post label convert failed", [
                        'order_id' => $order->id,
                        'error' => $e->getMessage()
                    ]);
                }
            })->delay(now()->addSecond());

            Log::info("Manual buy label completed", [
                BuyLabelConstants::FIELD_ORDER_ID => $orderId,
                'user_id' => $user->id,
            ]);

            $this->sendSuccessNotification($orderId, $order->tracking_id ?? 'N/A');

            return [
                'code' => HttpCode::SUCCESS,
                'status' => true,
                'message' => BuyLabelConstants::LABEL_CREATED_SUCCESS,
                'data' => [
                    BuyLabelConstants::FIELD_ORDER_ID => $order->id,
                    BuyLabelConstants::FIELD_TRACKING_NUMBER => $order->tracking_id,
                    BuyLabelConstants::FIELD_LABEL_URL => $order->shipping_label,
                    BuyLabelConstants::FIELD_SHIPPING_SERVICE => $order->shipping_service,
                ],
            ];
        } catch (Exception $e) {
            Log::error("Manual buy label failed", [
                BuyLabelConstants::FIELD_ORDER_ID => $orderId,
                'user_id' => $user->id,
                'error' => $e->getMessage(),
                'trace' => $e->getTraceAsString(),
            ]);

            // Send error notification
            $this->sendErrorNotification($orderId, $e->getMessage());

            return [
                'code' => HttpCode::SERVER_ERROR,
                'status' => false,
                'message' => BuyLabelConstants::LABEL_CREATION_FAILED . ': ' . $e->getMessage(),
            ];
        }
    }

    /**
     * Dispatch batch buy label jobs
     */
    public function dispatchBatchBuyLabel(array $orderIds, User $user): array
    {
        Log::info("Batch buy label request", [
            'user_id' => $user->id,
            'order_ids' => $orderIds,
        ]);

        try {
            // Admin/HR can buy labels for any seller order.
            $canManageLabels = $this->canManageLabels($user);

            // Verify user has access to all orders
            $query = Order::whereIn('id', $orderIds);

            if (!$canManageLabels) {
                $query->where('seller_id', $user->id);
            }

            $orders = $query->get();

            if ($orders->count() !== count($orderIds)) {
                Log::warning(BuyLabelConstants::SOME_ORDERS_UNAUTHORIZED, [
                    'requested' => count($orderIds),
                    'found' => $orders->count(),
                ]);
                return [
                    'code' => HttpCode::FORBIDDEN,
                    'status' => false,
                    'message' => BuyLabelConstants::SOME_ORDERS_UNAUTHORIZED,
                ];
            }

            // Dispatch jobs with 1 second delay
            $dispatched = 0;
            foreach ($orders as $order) {
                try {
                    BuyLabelShipEngine::dispatch($order->id, $order->seller_id)
                        ->delay(now()->addSeconds($dispatched));

                    Log::info("Batch job dispatched", [
                        BuyLabelConstants::FIELD_ORDER_ID => $order->id,
                        'delay_seconds' => $dispatched,
                    ]);

                    $dispatched++;
                } catch (Exception $e) {
                    Log::error("Failed to dispatch batch job", [
                        BuyLabelConstants::FIELD_ORDER_ID => $order->id,
                        'error' => $e->getMessage(),
                    ]);
                }
            }

            Log::info("Batch buy label completed", [
                'total_requested' => count($orderIds),
                'total_dispatched' => $dispatched,
            ]);

            return [
                'code' => HttpCode::SUCCESS,
                'status' => true,
                'message' => BuyLabelConstants::LABELS_DISPATCHED_SUCCESS,
                'data' => [
                    BuyLabelConstants::FIELD_TOTAL_ORDERS => count($orderIds),
                    BuyLabelConstants::FIELD_DISPATCHED => $dispatched,
                ],
            ];
        } catch (Exception $e) {
            Log::error("Batch buy label failed", [
                'user_id' => $user->id,
                'error' => $e->getMessage(),
            ]);

            return [
                'code' => HttpCode::SERVER_ERROR,
                'status' => false,
                'message' => BuyLabelConstants::BATCH_DISPATCH_FAILED . ': ' . $e->getMessage(),
            ];
        }
    }

    /**
     * Check which orders are eligible for buying labels
     */
    public function checkEligibleOrders(array $orderIds, User $user): array
    {
        try {
            // Admin/HR can check label eligibility for any seller order.
            $canManageLabels = $this->canManageLabels($user);

            $query = Order::with('seller.profile')->whereIn('id', $orderIds);

            if (!$canManageLabels) {
                $query->where('seller_id', $user->id);
            }

            $orders = $query->get();

            $eligible = [];
            $ineligible = [];

            foreach ($orders as $order) {
                $eligibilityCheck = $this->checkOrderEligibility($order);

                if ($eligibilityCheck['eligible']) {
                    $eligible[] = [
                        BuyLabelConstants::FIELD_ORDER_ID => $order->id,
                        BuyLabelConstants::FIELD_REF_ID => $order->ref_id,
                    ];
                } else {
                    $ineligible[] = [
                        BuyLabelConstants::FIELD_ORDER_ID => $order->id,
                        BuyLabelConstants::FIELD_REF_ID => $order->ref_id,
                        BuyLabelConstants::FIELD_REASONS => $eligibilityCheck['reasons'],
                    ];
                }
            }

            return [
                'code' => HttpCode::SUCCESS,
                'status' => true,
                'message' => BuyLabelConstants::ELIGIBLE_ORDERS_RETRIEVED,
                'data' => [
                    BuyLabelConstants::FIELD_ELIGIBLE => $eligible,
                    BuyLabelConstants::FIELD_INELIGIBLE => $ineligible,
                    BuyLabelConstants::FIELD_TOTAL_ELIGIBLE => count($eligible),
                    BuyLabelConstants::FIELD_TOTAL_INELIGIBLE => count($ineligible),
                ],
            ];
        } catch (Exception $e) {
            Log::error("Check eligible orders failed", [
                'error' => $e->getMessage(),
            ]);

            return [
                'code' => HttpCode::SERVER_ERROR,
                'status' => false,
                'message' => BuyLabelConstants::CHECK_ELIGIBLE_FAILED . ': ' . $e->getMessage(),
            ];
        }
    }

    /**
     * Check if user is authorized to buy label for order
     */
    private function checkAuthorization(Order $order, User $user): array
    {
        $canManageLabels = $this->canManageLabels($user);
        $isOwner = $order->seller_id === $user->id;

        if (!$isOwner && !$canManageLabels) {
            Log::warning(BuyLabelConstants::UNAUTHORIZED, [
                BuyLabelConstants::FIELD_ORDER_ID => $order->id,
                'user_id' => $user->id,
                'seller_id' => $order->seller_id,
            ]);

            return [
                'authorized' => false,
                'message' => BuyLabelConstants::UNAUTHORIZED,
            ];
        }

        // Check if seller has production permission
        if (!$order->seller->profile || !$order->seller->profile->production) {
            Log::warning(BuyLabelConstants::NO_PRODUCTION_PERMISSION, [
                BuyLabelConstants::FIELD_ORDER_ID => $order->id,
                'seller_id' => $order->seller_id,
            ]);

            return [
                'authorized' => false,
                'message' => BuyLabelConstants::NO_PRODUCTION_PERMISSION,
            ];
        }

        return ['authorized' => true];
    }

    private function canManageLabels(User $user): bool
    {
        $roleName = $user->role?->name;

        return in_array($user->role_id, [UserRole::ADMIN, UserRole::HR], true)
            || in_array($roleName, [UserRole::all()[UserRole::ADMIN], UserRole::all()[UserRole::HR]], true);
    }

    /**
     * Check if order is eligible for buying label
     */
    private function checkOrderEligibility(Order $order): array
    {
        $reasons = [];

        if (!empty($order->shipping_label)) {
            $reasons[] = BuyLabelConstants::REASON_LABEL_EXISTS;
        }

        if (!empty($order->tracking_id)) {
            $reasons[] = BuyLabelConstants::REASON_TRACKING_EXISTS;
        }

        if (empty($order->address_1)) {
            $reasons[] = BuyLabelConstants::REASON_NO_ADDRESS;
        }

        if (!$order->seller->profile || !$order->seller->profile->production) {
            $reasons[] = BuyLabelConstants::REASON_NO_PERMISSION;
        }

        if (empty($reasons)) {
            return [
                'eligible' => true,
                'reasons' => [],
            ];
        }

        return [
            'eligible' => false,
            'message' => implode(', ', $reasons),
            'reasons' => $reasons,
        ];
    }

    /**
     * Prepare TO address from order
     */
    private function prepareToAddress(Order $order): array
    {
        $fullName = trim(($order->first_name ?? '') . ' ' . ($order->last_name ?? ''));

        $toAddress = [
            'name' => $fullName ?: BuyLabelConstants::DEFAULT_CUSTOMER_NAME,
            'address_line1' => $order->address_1,
            'address_line2' => $order->address_2 ?? '',
            'city_locality' => $order->city ?? '',
            'state_province' => $order->state ?? '',
            'postal_code' => $order->postcode ?? '',
            'country_code' => $order->country ?? 'US',
        ];

        if (!empty($order->phone)) {
            $toAddress['phone'] = $order->phone;
        }

        Log::info("Prepared address", [
            BuyLabelConstants::FIELD_ORDER_ID => $order->id,
            'to_address' => $toAddress,
        ]);

        return $toAddress;
    }

    /**
     * Calculate package details from order items.
     * Per-unit weight (oz) lives on product_variants — the products table has no
     * weight column. Units with no variant weight count at the default weight so
     * a multi-item package is never under-declared.
     */
    private function calculatePackage(Order $order): array
    {
        $totalWeightOz = 0;
        $totalQuantity = 0;
        $unitsMissingWeight = 0;

        foreach ($order->items as $item) {
            $quantity = (float) ($item->quantity ?? 1);
            $totalQuantity += $quantity;

            $variantWeightOz = (float) ($item->productVariant?->weight ?? 0);

            if ($variantWeightOz > 0) {
                $totalWeightOz += $variantWeightOz * $quantity;
            } else {
                $totalWeightOz += BuyLabelConstants::DEFAULT_WEIGHT_OZ * $quantity;
                $unitsMissingWeight++;
            }
        }

        if ($totalWeightOz <= 0) {
            $totalWeightOz = BuyLabelConstants::DEFAULT_WEIGHT_OZ;
        }

        if ($unitsMissingWeight > 0) {
            Log::warning("Variant weight missing, default applied per unit", [
                BuyLabelConstants::FIELD_ORDER_ID => $order->id,
                'items_missing_weight' => $unitsMissingWeight,
                'default_weight_oz' => BuyLabelConstants::DEFAULT_WEIGHT_OZ,
            ]);
        }

        $weightInPounds = $this->shippoService->convertOzToLb($totalWeightOz);
        $height = $totalQuantity > 1
            ? BuyLabelConstants::PACKAGE_HEIGHT_MULTIPLE
            : BuyLabelConstants::PACKAGE_HEIGHT_SINGLE;

        $package = [
            'weight' => [
                'value' => $weightInPounds,
                'unit' => BuyLabelConstants::WEIGHT_UNIT_POUND,
            ],
            'dimensions' => [
                'length' => BuyLabelConstants::PACKAGE_LENGTH,
                'width' => BuyLabelConstants::PACKAGE_WIDTH,
                'height' => $height,
                'unit' => BuyLabelConstants::PACKAGE_UNIT,
            ],
        ];

        Log::info("Package details", [
            BuyLabelConstants::FIELD_ORDER_ID => $order->id,
            'weight_oz' => $totalWeightOz,
            'weight_lb' => $weightInPounds,
            'total_quantity' => $totalQuantity,
            'package' => $package,
        ]);

        return $package;
    }

    /**
     * Determine service code based on shipping method
     */
    private function determineServiceCode(Order $order): string
    {
        $serviceCode = BuyLabelConstants::SERVICE_GROUND_ADVANTAGE;

        if ($order->shipping_method === BuyLabelConstants::METHOD_PRIORITY) {
            $serviceCode = BuyLabelConstants::SERVICE_PRIORITY_MAIL;
        }

        Log::info("Service selected", [
            BuyLabelConstants::FIELD_ORDER_ID => $order->id,
            'shipping_method' => $order->shipping_method,
            'service_code' => $serviceCode,
        ]);

        return $serviceCode;
    }

    /**
     * Update order with label information
     */
    private function updateOrderWithLabel(Order $order, array $response): void
    {
        // Extract label URL from Shippo response (compatible format)
        $labelUrl = $response['label_download']['href'] ??
            $response['label_download']['pdf'] ??
            $response['label_url'] ??
            null;

        $order->shipping_label = $labelUrl;

        if (empty($order->tracking_id)) {
            $order->tracking_id = $response['tracking_number'] ?? null;
        }

        $order->shipping_service = BuyLabelConstants::SHIPPING_SERVICE_USPS;
        $order->shipping_json = json_encode($response);
        $order->save();

        Log::info("Order updated with label info", [
            BuyLabelConstants::FIELD_ORDER_ID => $order->id,
            BuyLabelConstants::FIELD_LABEL_URL => $order->shipping_label,
            BuyLabelConstants::FIELD_TRACKING_NUMBER => $order->tracking_id,
        ]);
    }

    /**
     * Create timeline entry
     */
    private function createTimeline(Order $order, User $user, string $type = 'auto'): void
    {
        $note = $type === 'manual'
            ? sprintf(BuyLabelConstants::TIMELINE_NOTE_MANUAL, $user->username)
            : sprintf(BuyLabelConstants::TIMELINE_NOTE_AUTO, $order->id);

        Timeline::create([
            'object' => BuyLabelConstants::TIMELINE_OBJECT_ORDER,
            'object_id' => $order->id,
            'owner_id' => $user->id,
            'action' => BuyLabelConstants::TIMELINE_ACTION_BUY_LABEL,
            'note' => $note,
        ]);

        Log::info("Timeline entry created", [
            BuyLabelConstants::FIELD_ORDER_ID => $order->id,
            'type' => $type,
        ]);
    }

    /**
     * Send Telegram notification
     */
    private function sendTelegramNotification(string $text): void
    {
        try {
            $chatId = config('services.telegram.chat_id');
            $botToken = config('services.telegram.bot_token');

            if (!$chatId || !$botToken) {
                Log::warning('Telegram config missing');
                return;
            }

            $response = \Illuminate\Support\Facades\Http::timeout(5)
                ->post("https://api.telegram.org/bot{$botToken}/sendMessage", [
                    'chat_id' => $chatId,
                    'text' => trim($text),
                ]);

            if (!$response->successful()) {
                Log::error('Telegram send failed', [
                    'status' => $response->status(),
                    'response' => $response->body(),
                ]);
            }
        } catch (\Throwable $e) {
            Log::error('Telegram exception', [
                'error' => $e->getMessage(),
            ]);
        }
    }

    /**
     * Send success notification
     */
    private function sendSuccessNotification(int $orderId, string $trackingNumber): void
    {
        $url = env('FRONTEND_URL', 'https://manage.lemiex.us') . "/orders?order_id={$orderId}";
        $text = "Mua Label Thành Công (Manual)\n\nOrder ID: {$orderId}\nLink: {$url}\nTracking: {$trackingNumber}";
        $this->sendTelegramNotification($text);
    }

    /**
     * Send error notification
     */
    private function sendErrorNotification(int $orderId, string $error): void
    {
        $url = env('FRONTEND_URL', 'https://manage.lemiex.us') . "/orders?order_id={$orderId}";
        $text = "Mua Label Thất Bại ❌ (Manual)\n\nOrder ID: {$orderId}\nLink: {$url}\nLỗi: {$error}";
        $this->sendTelegramNotification($text);
    }
}
