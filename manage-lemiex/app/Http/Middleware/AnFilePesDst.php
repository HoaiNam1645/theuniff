<?php

namespace App\Http\Middleware;

use App\Services\EmbConvService;
use Closure;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Luong EMB (EMBCONV_ENABLED=true): he thong khong dung file PES/DST nua, nen MOI response
 * JSON cua API deu bo cac truong PES/DST — giao dien khong hien, ben thu ba goi API cung
 * khong nhan JSON thua. Luong PES (tat EMBCONV_ENABLED) giu nguyen nhu cu.
 *
 * Bo:
 *   - cac khoa link PES/DST: pes_url, dst_url, pes_original_url, dst_source_url, ...
 *   - khoa `pes` / `dst` / `pes_urls` khi gia tri la danh sach (vd man Xep chuyen)
 *   - dong meta tho co meta_key la file PES/DST: `front`, `front_dst`, `front_pes_original`,
 *     `front_dst_source`, `front_dst_source_name` (moi vi tri theu)
 * File EMB, JSON (`{mat}_json`), anh xem truoc (`{mat}_pdf`) van tra ve binh thuong.
 */
class AnFilePesDst
{
    private const KHOA_BO = [
        'pes_url', 'dst_url', 'pes_original_url', 'dst_source_url', 'dst_source_name',
        'pes_filename', 'dst_filename', 'url_pes', 'url_dst', 'pes_urls', 'dst_urls',
    ];

    private const KHOA_BO_NEU_LA_MANG = ['pes', 'dst'];

    private const META_PES_DST = '/^(front|back|sleeve_left|sleeve_right|neck|wrap)(_dst|_pes|_pes_original|_dst_source|_dst_source_name)?$/';

    public function handle(Request $request, Closure $next): Response
    {
        $response = $next($request);

        if (!$response instanceof JsonResponse || !EmbConvService::enabled()) {
            return $response;
        }

        $data = $response->getData(true);
        if (!is_array($data)) {
            return $response;
        }

        $response->setData(self::loc($data));

        return $response;
    }

    public static function loc(array $mang): array
    {
        $laDanhSach = array_is_list($mang);
        // Don cu (luong PES): giu nguyen, van hien file PES/DST.
        if (!$laDanhSach && self::laDuLieuDonCu($mang)) {
            return $mang;
        }
        $kq = [];

        foreach ($mang as $khoa => $giaTri) {
            if (!$laDanhSach) {
                if (in_array($khoa, self::KHOA_BO, true)) {
                    continue;
                }
                if (in_array($khoa, self::KHOA_BO_NEU_LA_MANG, true) && is_array($giaTri)) {
                    continue;
                }
            }

            if (is_array($giaTri)) {
                // Dong meta tho cua file PES/DST
                if (isset($giaTri['meta_key']) && is_string($giaTri['meta_key'])
                    && preg_match(self::META_PES_DST, $giaTri['meta_key'])) {
                    continue;
                }
                $giaTri = self::loc($giaTri);
            }

            $kq[$khoa] = $giaTri;
        }

        return $laDanhSach ? array_values($kq) : $kq;
    }

    /**
     * Nhanh nay thuoc don chay luong PES (don cu) khong:
     *   - don trong API don hang: `emb_flow` === false;
     *   - item export-urls: `has_pes_dst` === true;
     *   - nhanh co `order_id` (item, dong lien quan don): don tao truoc moc EMBCONV_SINCE.
     */
    private static function laDuLieuDonCu(array $nut): bool
    {
        if (($nut['has_pes_dst'] ?? null) === true) {
            return true;
        }
        if (array_key_exists('emb_flow', $nut) && (isset($nut['ref_id']) || isset($nut['order_stt']))) {
            return $nut['emb_flow'] === false;
        }
        if (isset($nut['order_id']) && is_numeric($nut['order_id']) && EmbConvService::mocChuyenLuong()) {
            return !EmbConvService::dungLuongEmb((int) $nut['order_id']);
        }

        return false;
    }
}
