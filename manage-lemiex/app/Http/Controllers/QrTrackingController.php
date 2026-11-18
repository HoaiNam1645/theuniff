<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class QrTrackingController extends Controller
{
    public function showLegacy(Request $request, int $orderId): Response
    {
        $query = $request->getQueryString();
        $target = '/track/'.$orderId.($query ? '?'.$query : '');

        return redirect($target, 302, $this->privateHeaders());
    }

    public function show(int $orderId): Response
    {
        $frontendIndex = base_path('../manage-lemiex-react/dist/index.html');
        if (!is_file($frontendIndex)) {
            return response('', 503, $this->privateHeaders());
        }

        return response()->file($frontendIndex, [
            'Cache-Control' => 'no-store, no-cache, must-revalidate',
            'Expires' => '0',
            'Referrer-Policy' => 'no-referrer',
            'X-Robots-Tag' => 'noindex, nofollow, noarchive',
        ]);
    }

    private function privateHeaders(): array
    {
        return [
            'Cache-Control' => 'no-store, private',
            'Content-Security-Policy' => "default-src 'none'; frame-ancestors 'none'",
            'Referrer-Policy' => 'no-referrer',
            'X-Content-Type-Options' => 'nosniff',
            'X-Frame-Options' => 'DENY',
            'X-Robots-Tag' => 'noindex, nofollow, noarchive',
        ];
    }
}
