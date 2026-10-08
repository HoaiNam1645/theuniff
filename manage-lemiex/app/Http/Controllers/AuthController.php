<?php

namespace App\Http\Controllers;

use App\Constants\HttpCode;
use App\Constants\MsgCode;
use App\Services\AuthServices;
use Illuminate\Http\Request;

class AuthController extends Controller
{
    protected $authServices;
    public function __construct(AuthServices $auth)
    {
        $this->authServices = $auth;
    }

    public function login(Request $request)
    {
        $result = $this->authServices->login($request);
        if (isset($result['cookie'])) {
            $cookie = $result['cookie'];
            unset($result['cookie']);
            return response()->json($result, 200, [], JSON_UNESCAPED_UNICODE)->cookie($cookie);
        }
        return response()->json($result, 200, [], JSON_UNESCAPED_UNICODE);
    }

    public function logout()
    {
        return response()->json([
            'code' => HttpCode::SUCCESS,
            'status' => true,
            'msgCode' => MsgCode::LOGIN_SUCCESS,
            'message' => 'Đăng xuất thành công',
        ], 200, [], JSON_UNESCAPED_UNICODE)->withoutCookie('token');
    }

    public function me(Request $request)
    {
        $user = $request->user();

        $user->load('role.permissions');
        $user->load('profile');
        $user->load('stores');

        $userData = $user->toArray();

        // Only admin can see api_key
        if ($user->role_id == 1) {
            $userData['api_key'] = $user->api_key ?: 'N/A';
        }

        // Panel balance for the sidebar (= net SUM of panel_amount; negative since charges store a
        // negative panel_amount). A SellerPartner (leader) also gets the team aggregate.
        $isPanel = \App\Models\SellerPanel::where('seller_id', $user->id)->where('active', true)->exists();
        $isPartner = ($user->role->name ?? null) === \App\Models\Panel::partnerRoleName();
        $userData['is_panel'] = $isPanel;
        $userData['is_partner'] = $isPartner;
        $userData['panel_balance'] = $isPanel
            ? (float) \App\Models\Transaction::where('seller_id', $user->id)->sum('panel_amount')
            : null;

        if ($isPartner) {
            $memberIds = \App\Models\Panel::memberSellerIds($user->id);
            if (!in_array($user->id, $memberIds)) {
                $memberIds[] = $user->id;
            }
            $userData['team_panel_balance'] = (float) \App\Models\Transaction::whereIn('seller_id', $memberIds)->sum('panel_amount');
        } else {
            $userData['team_panel_balance'] = null;
        }

        // Effective pricing tier (panel tier if an active member, else profile.private_seller).
        // The Tier Pricing modal uses this to show a seller only their own tier. Null for non-sellers.
        if (in_array(($user->role->name ?? null), \App\Enums\UserRole::sellerRoleNames())) {
            $panelTier = \App\Models\SellerPanel::where('seller_id', $user->id)->where('active', true)->value('panel_tier_id');
            $userData['pricing_tier_id'] = $panelTier ?? ($user->profile->private_seller ?? 0);
        } else {
            $userData['pricing_tier_id'] = null;
        }

        return response()->json([
            'code' => HttpCode::SUCCESS,
            'status' => true,
            'msgCode' => MsgCode::SUCCESS,
            'message' => 'Lấy thông tin user thành công',
            'data' => $userData
        ], 200, [], JSON_UNESCAPED_UNICODE);
    }
}
