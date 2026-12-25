<?php

namespace App\Services;

use App\Models\Store;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

/**
 * Tim HANG (tier) cua nguoi dang goi API.
 *
 * Vi sao can: cac endpoint liet ke loai theu / bang gia truoc day tra ve
 * DISTINCT tren toan bang phi, nghia la seller hang A van nhin thay loai theu
 * chi ton tai o hang B. Chon vao thi luc tinh tien khong tim thay dong gia cua
 * hang minh nen phi ve 0 — mat tien ma khong ai biet (vu "Giltter" hang 15 lot
 * sang seller hang 3, 20 don khong cong phi tu 09-22/09/2026).
 *
 * Nguoi goi co the tu xung bang HAI cach, ca hai deu phai ra cung mot hang:
 *   - Bearer token (man quan tri, seller dang nhap)
 *   - api_key cua store (tich hop cua seller — luong tao don khong dung token)
 */
class TierResolver
{
    /**
     * Hang cua nguoi goi, hoac null khi khong xac dinh duoc (noi bo / admin /
     * khong kem danh tinh) — noi goi tu quyet dinh luc do tra ve gi.
     */
    public static function hangCuaNguoiGoi(Request $request): ?int
    {
        // 1) api_key cua store — uu tien vi day la luong tich hop cua seller
        $apiKey = $request->input('api_key') ?? $request->header('X-Api-Key');
        if (!empty($apiKey)) {
            $store = Store::with('user.profile')->where('api_key', $apiKey)->first();
            $hang = $store?->user?->profile?->private_seller;
            if ($hang !== null) {
                return (int) $hang;
            }
        }

        // 2) Nguoi dang dang nhap. Chi ap cho SELLER: nhan su noi bo va admin
        //   phai thay day du de con cau hinh va doi soat.
        $user = Auth::user() ?: $request->user();
        if ($user && in_array($user->role->name ?? '', \App\Enums\UserRole::sellerRoleNames(), true)) {
            $hang = $user->profile?->private_seller;
            if ($hang !== null) {
                return (int) $hang;
            }
        }

        return null;
    }
}
