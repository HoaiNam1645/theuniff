<?php

namespace App\Exceptions;

use Illuminate\Http\JsonResponse;
use RuntimeException;

/**
 * Don da SHIPPED chi Admin duoc doi sang trang thai khac.
 * Nem ra tu Order::updating nen chan moi duong ghi qua Eloquent
 * (controller, service, job, command).
 */
class ShippedOrderLockedException extends RuntimeException
{
    public function __construct(public readonly int|string $orderId, public readonly string $toStatus)
    {
        parent::__construct("Order #{$orderId} is shipped; only Admin can change its status (to {$toStatus}).");
    }

    public function render(): JsonResponse
    {
        return response()->json([
            'code' => 403,
            'status' => false,
            'message' => $this->getMessage(),
            'data' => null,
        ], 403);
    }
}
