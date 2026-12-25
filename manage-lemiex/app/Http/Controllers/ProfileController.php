<?php

namespace App\Http\Controllers;

use App\Models\AuthProvider;
use App\Models\UserProfile;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Validator;
use Tymon\JWTAuth\Facades\JWTAuth;

/**
 * Hồ sơ của CHÍNH người đang đăng nhập (màn /profile).
 *
 * Chỉ cho sửa thông tin cá nhân + Telegram ID + ảnh đại diện và đổi mật khẩu.
 * Số dư, hạn mức ghi nợ, hạng giá, vai trò... do admin quản lý ở màn Users —
 * không nhận ở đây dù client có gửi lên.
 */
class ProfileController extends Controller
{
    /** PUT /api/auth/profile */
    public function update(Request $request)
    {
        $user = $request->user();

        $v = Validator::make($request->all(), [
            'first_name' => 'sometimes|required|string|max:100',
            'last_name' => 'sometimes|required|string|max:100',
            'phone' => 'nullable|string|max:30',
            'address' => 'nullable|string|max:500',
            'birthday' => 'nullable|date|before:today',
            'telegram_id' => 'nullable|string|max:64',
            'avatar' => 'nullable|url|max:1000',
        ], [
            'first_name.required' => 'Vui lòng nhập tên.',
            'last_name.required' => 'Vui lòng nhập họ.',
            'birthday.before' => 'Ngày sinh phải trước hôm nay.',
            'avatar.url' => 'Link ảnh đại diện không hợp lệ.',
        ]);

        if ($v->fails()) {
            return response()->json([
                'status' => false,
                'message' => $v->errors()->first(),
                'errors' => $v->errors(),
            ], 422);
        }

        $data = $v->validated();
        // Chỉ ghi những khoá client thật sự gửi (avatar không gửi thì giữ nguyên)
        $fields = array_intersect_key($data, array_flip(array_keys($request->all())));

        UserProfile::updateOrCreate(['user_id' => $user->id], $fields);

        return app(AuthController::class)->me($request);
    }

    /** PUT /api/auth/password */
    public function changePassword(Request $request)
    {
        $user = $request->user();

        $v = Validator::make($request->all(), [
            'current_password' => 'required|string',
            'password' => 'required|string|min:8|max:255|different:current_password',
            'password_confirmation' => 'required|same:password',
        ], [
            'current_password.required' => 'Vui lòng nhập mật khẩu hiện tại.',
            'password.required' => 'Vui lòng nhập mật khẩu mới.',
            'password.min' => 'Mật khẩu mới phải có ít nhất :min ký tự.',
            'password.different' => 'Mật khẩu mới phải khác mật khẩu hiện tại.',
            'password_confirmation.same' => 'Mật khẩu nhập lại không khớp.',
        ]);

        if ($v->fails()) {
            return response()->json([
                'status' => false,
                'message' => $v->errors()->first(),
                'errors' => $v->errors(),
            ], 422);
        }

        $provider = AuthProvider::where('user_id', $user->id)->where('provider', 'local')->first();
        if (!$provider || !Hash::check($request->current_password, $provider->password)) {
            return response()->json([
                'status' => false,
                'message' => 'Mật khẩu hiện tại không đúng.',
                'errors' => ['current_password' => ['Mật khẩu hiện tại không đúng.']],
            ], 422);
        }

        $provider->password = Hash::make($request->password);
        $provider->save();

        // Đăng xuất mọi phiên cũ (thiết bị khác), rồi cấp token mới cho phiên này
        // để người đang đổi mật khẩu không bị văng ra. Lùi 1 giây vì middleware
        // coi token có iat <= mốc là đã vô hiệu.
        $user->forceFill(['token_invalidated_at' => now()->subSecond()])->save();
        $token = JWTAuth::fromUser($user);

        // Cookie httpOnly giống lúc đăng nhập (AuthServices::generateTokenAndCookie)
        $cookie = cookie('token', $token, (int) config('jwt.ttl'), '/', null,
            str_starts_with(config('app.url'), 'https://'), true, false, 'lax');

        return response()->json([
            'status' => true,
            'message' => 'Đã đổi mật khẩu.',
            'data' => ['token' => $token],
        ], 200, [], JSON_UNESCAPED_UNICODE)->cookie($cookie);
    }
}
