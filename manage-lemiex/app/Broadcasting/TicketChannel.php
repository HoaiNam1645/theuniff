<?php

namespace App\Broadcasting;

use App\Enums\UserRole;
use App\Models\Support;
use App\Models\User;

class TicketChannel
{
    /**
     * Create a new channel instance.
     */
    public function __construct()
    {
        //
    }

    /**
     * Authenticate the user's access to the channel.
     */
    public function join(User $user, int $ticketId): array|bool
    {
        $user->load('role');
        $userRole = $user->role->name ?? null;

        $ticket = Support::with('order:id,seller_id')->find($ticketId);

        if (!$ticket) {
            return false;
        }

        if ($ticket->order_item_id !== null) {
            if (
                $userRole === UserRole::all()[UserRole::ADMIN]
                || (int) $ticket->user_id === (int) $user->id
            ) {
                return [
                    'id' => $user->id,
                    'username' => $user->username,
                    'role' => $userRole,
                ];
            }

            return false;
        }

        // Full-access/internal roles can access ticket conversations.
        if (in_array($userRole, [
            UserRole::all()[UserRole::ADMIN],
            UserRole::all()[UserRole::SUPPORT],
            UserRole::all()[UserRole::HR],
            UserRole::all()[UserRole::STAFF],
            UserRole::all()[UserRole::QC],
            UserRole::all()[UserRole::PACKING],
            UserRole::all()[UserRole::SHIPOUT],
        ], true)) {
            return [
                'id' => $user->id,
                'username' => $user->username,
                'role' => $userRole,
            ];
        }

        if ((int) $ticket->user_id === (int) $user->id) {
            return [
                'id' => $user->id,
                'username' => $user->username,
                'role' => $userRole,
            ];
        }

        // Seller (and SellerPartner) can only access their own order's tickets
        if (in_array($userRole, UserRole::sellerRoleNames())) {
            if ($ticket->order && $ticket->order->seller_id === $user->id) {
                return [
                    'id' => $user->id,
                    'username' => $user->username,
                    'role' => $userRole,
                ];
            }
        }

        return false;
    }
}
