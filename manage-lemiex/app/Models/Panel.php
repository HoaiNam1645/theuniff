<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Panel extends Model
{
    protected $fillable = [
        'name',
        'panel_tier_id',
        'leader_id',
        'active',
        'note',
    ];

    protected $casts = [
        'panel_tier_id' => 'integer',
        'active' => 'boolean',
    ];

    /**
     * The SellerPartner who leads this panel (can view all members' data).
     */
    public function leader(): BelongsTo
    {
        return $this->belongsTo(User::class, 'leader_id');
    }

    public function tier(): BelongsTo
    {
        return $this->belongsTo(Tier::class, 'panel_tier_id', 'tier_id');
    }

    /**
     * Membership rows — the sellers that belong to this panel.
     */
    public function members(): HasMany
    {
        return $this->hasMany(SellerPanel::class);
    }

    /**
     * Seller IDs a panel leader (SellerPartner) is allowed to see: every active member of
     * every active panel they lead. Returns [] when they lead no panel.
     */
    public static function memberSellerIds(int $leaderId): array
    {
        $panelIds = self::where('leader_id', $leaderId)->where('active', true)->pluck('id');

        if ($panelIds->isEmpty()) {
            return [];
        }

        return SellerPanel::whereIn('panel_id', $panelIds)
            ->where('active', true)
            ->pluck('seller_id')
            ->unique()
            ->values()
            ->all();
    }

    /**
     * Which seller_ids a given user may see for orders/transactions:
     *  - SellerPartner (leader): all members of their panel(s) + themselves
     *  - Seller: only themselves
     *  - everyone else (Admin/Staff/Finance...): null = no restriction (see all)
     */
    public static function visibleSellerIdsFor($user): ?array
    {
        $roleName = $user->role->name ?? null;

        if ($roleName === self::partnerRoleName()) {
            $ids = self::memberSellerIds($user->id);
            $ids[] = $user->id;
            return array_values(array_unique($ids));
        }

        if ($roleName === self::sellerRoleName()) {
            return [$user->id];
        }

        return null;
    }

    public static function sellerRoleName(): string
    {
        return \App\Enums\UserRole::all()[\App\Enums\UserRole::SELLER];
    }

    public static function partnerRoleName(): string
    {
        return \App\Enums\UserRole::all()[\App\Enums\UserRole::SELLER_PARTNER];
    }
}
