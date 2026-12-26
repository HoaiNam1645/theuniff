<?php

namespace App\Http\Middleware\Concerns;

use App\Constants\HttpCode;
use App\Constants\MsgCode;
use Illuminate\Http\Request;
use Tymon\JWTAuth\Facades\JWTAuth;

/**
 * Lay JWT tu request.
 *
 * Doc `Authorization: Bearer` TRUOC, cookie sau. Thu tu nay quan trong:
 * cookie dang nhap duoc dat voi Domain=.lemiex.us nen trinh duyet gui no
 * xuong MOI subdomain. Khi mo hai ban tren hai subdomain (vd producing va
 * ban test) trong cung mot trinh duyet, ca hai cookie cung ten `token` deu
 * duoc gui — doc cookie truoc thi ban nay co the nhan token cua ban kia va
 * tra "Token Signature could not be verified".
 *
 * Header la thu client gui co chu dich cho DUNG may chu nay, nen no phai
 * thang cookie ngam.
 */
trait ResolvesJwtToken
{
    protected function layToken(Request $request): ?string
    {
        $header = $request->header('Authorization');
        if ($header && str_starts_with($header, 'Bearer ')) {
            $token = trim(substr($header, 7));
            if ($token !== '') {
                return $token;
            }
        }

        return $request->cookie('token') ?: null;
    }

    protected function tokenDaBiVoHieuHoa($user): bool
    {
        if (!$user || !$user->token_invalidated_at) {
            return false;
        }

        $issuedAt = (int) JWTAuth::getPayload()->get('iat');

        return $issuedAt <= $user->token_invalidated_at->timestamp;
    }

    protected function phienDangNhapHetHanResponse()
    {
        return response()->json([
            'code' => HttpCode::UNAUTHORIZED,
            'status' => false,
            'msgCode' => MsgCode::UNAUTHORIZED,
            'message' => 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại'
        ], HttpCode::UNAUTHORIZED)->withoutCookie('token');
    }
}
