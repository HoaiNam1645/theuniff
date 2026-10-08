<?php

namespace App\Http\Controllers;

use App\Models\Panel;
use App\Models\SellerPanel;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;

class SellerPanelController extends Controller
{
    /**
     * List all panels with their leader, tier and member sellers.
     *
     * Signature must match the base Controller::index(Request $request).
     */
    public function index(Request $request)
    {
        try {
            $panels = Panel::with([
                'leader:id,username,email',
                'tier:id,tier_id,name',
                'members.seller:id,username,email',
            ])->orderByDesc('id')->get()->map(function ($panel) {
                return [
                    'id' => $panel->id,
                    'name' => $panel->name,
                    'panel_tier_id' => $panel->panel_tier_id,
                    'tier_name' => $panel->tier->name ?? null,
                    'leader_id' => $panel->leader_id,
                    'leader' => $panel->leader ? [
                        'id' => $panel->leader->id,
                        'username' => $panel->leader->username,
                        'email' => $panel->leader->email,
                    ] : null,
                    'active' => (bool) $panel->active,
                    'note' => $panel->note,
                    'members' => $panel->members->map(fn($m) => [
                        'seller_panel_id' => $m->id,
                        'seller_id' => $m->seller_id,
                        'username' => $m->seller->username ?? null,
                        'email' => $m->seller->email ?? null,
                    ])->values(),
                    'created_at' => $panel->created_at?->toIso8601String(),
                ];
            });

            return response()->json([
                'code' => 200,
                'status' => true,
                'message' => 'Panels retrieved successfully',
                'data' => $panels,
            ]);
        } catch (\Exception $e) {
            return response()->json([
                'code' => 500,
                'status' => false,
                'message' => 'Failed to retrieve panels',
                'error' => config('app.debug') ? $e->getMessage() : null,
            ], 500);
        }
    }

    /**
     * Create a panel: a shared tier + a (optional) SellerPartner leader + member sellers.
     * The leader is automatically added as a member so their own orders get panel pricing.
     */
    public function store(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'name' => 'nullable|string|max:255',
            'panel_tier_id' => 'required|integer|exists:tiers,tier_id',
            'leader_id' => 'nullable|integer|exists:users,id',
            'member_seller_ids' => 'array',
            'member_seller_ids.*' => 'integer|exists:users,id',
            'active' => 'sometimes|boolean',
            'note' => 'nullable|string',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'code' => 422,
                'status' => false,
                'message' => 'Validation failed',
                'errors' => $validator->errors(),
            ], 422);
        }

        try {
            $panel = DB::transaction(function () use ($request) {
                $panel = Panel::create([
                    'name' => $request->name,
                    'panel_tier_id' => $request->panel_tier_id,
                    'leader_id' => $request->leader_id,
                    'active' => $request->boolean('active', true),
                    'note' => $request->note,
                ]);

                $this->syncMembers($panel, $request->input('member_seller_ids', []));

                return $panel;
            });

            return response()->json([
                'code' => 201,
                'status' => true,
                'message' => 'Panel created successfully',
                'data' => $panel->load(['members.seller:id,username,email']),
            ], 201);
        } catch (\Exception $e) {
            return response()->json([
                'code' => 500,
                'status' => false,
                'message' => 'Failed to create panel',
                'error' => config('app.debug') ? $e->getMessage() : null,
            ], 500);
        }
    }

    /**
     * Update a panel (tier, leader, members, active, note). Member changes are reconciled and
     * the per-member tier is kept synced to the panel's tier.
     */
    public function update(Request $request, $id): JsonResponse
    {
        $panel = Panel::find($id);
        if (!$panel) {
            return response()->json([
                'code' => 404,
                'status' => false,
                'message' => 'Panel not found',
            ], 404);
        }

        $validator = Validator::make($request->all(), [
            'name' => 'nullable|string|max:255',
            'panel_tier_id' => 'sometimes|integer|exists:tiers,tier_id',
            'leader_id' => 'nullable|integer|exists:users,id',
            'member_seller_ids' => 'sometimes|array',
            'member_seller_ids.*' => 'integer|exists:users,id',
            'active' => 'sometimes|boolean',
            'note' => 'nullable|string',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'code' => 422,
                'status' => false,
                'message' => 'Validation failed',
                'errors' => $validator->errors(),
            ], 422);
        }

        try {
            DB::transaction(function () use ($request, $panel) {
                $panel->fill($request->only(['name', 'panel_tier_id', 'leader_id', 'active', 'note']));
                $panel->save();

                // Keep every member's per-row tier synced to the panel tier.
                SellerPanel::where('panel_id', $panel->id)->update(['panel_tier_id' => $panel->panel_tier_id]);

                // Reconcile members only when the list is explicitly provided.
                if ($request->has('member_seller_ids')) {
                    $keep = collect($request->input('member_seller_ids', []))->map(fn($v) => (int) $v);
                    if ($panel->leader_id) {
                        $keep->push((int) $panel->leader_id);
                    }
                    $keep = $keep->unique()->values();

                    // Remove members no longer in the list (their order history keeps its order_panels).
                    SellerPanel::where('panel_id', $panel->id)
                        ->whereNotIn('seller_id', $keep)
                        ->delete();

                    $this->syncMembers($panel, $keep->all());
                }
            });

            return response()->json([
                'code' => 200,
                'status' => true,
                'message' => 'Panel updated successfully',
                'data' => $panel->load(['members.seller:id,username,email']),
            ]);
        } catch (\Exception $e) {
            return response()->json([
                'code' => 500,
                'status' => false,
                'message' => 'Failed to update panel',
                'error' => config('app.debug') ? $e->getMessage() : null,
            ], 500);
        }
    }

    /**
     * Delete a panel. Member rows cascade-delete; existing order_panels keep their stored pricing
     * (seller_panel_id is set null on delete).
     */
    public function destroy($id): JsonResponse
    {
        $panel = Panel::find($id);
        if (!$panel) {
            return response()->json([
                'code' => 404,
                'status' => false,
                'message' => 'Panel not found',
            ], 404);
        }

        try {
            $panel->delete();

            return response()->json([
                'code' => 200,
                'status' => true,
                'message' => 'Panel deleted successfully',
            ]);
        } catch (\Exception $e) {
            return response()->json([
                'code' => 500,
                'status' => false,
                'message' => 'Failed to delete panel',
                'error' => config('app.debug') ? $e->getMessage() : null,
            ], 500);
        }
    }

    /**
     * Attach sellers to the panel (moving them from any previous panel) with the panel's tier.
     * The leader is always included so their own orders get panel pricing too.
     */
    private function syncMembers(Panel $panel, array $memberSellerIds): void
    {
        $ids = collect($memberSellerIds)->map(fn($v) => (int) $v);
        if ($panel->leader_id) {
            $ids->push((int) $panel->leader_id);
        }

        foreach ($ids->unique()->values() as $sellerId) {
            SellerPanel::updateOrCreate(
                ['seller_id' => $sellerId],
                [
                    'panel_id' => $panel->id,
                    'panel_tier_id' => $panel->panel_tier_id,
                    'active' => true,
                ]
            );
        }
    }
}
