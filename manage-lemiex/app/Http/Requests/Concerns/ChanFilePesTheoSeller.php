<?php

namespace App\Http\Requests\Concerns;

use App\Constants\OrderConstants;
use App\Models\Store;
use App\Services\EmbConvService;

/**
 * Chan file PES/DST khi tao / sua don qua API.
 *
 *   - Luong EMB (EMBCONV_ENABLED=true): he thong chi doc file EMB — MOI seller deu bi tu choi
 *     neu gui PES/DST (url_pes, url_dst, hoac duong dan .pes/.dst nhet vao url_emb/url).
 *     Khong chan thi don van tao duoc nhung ket mai o cong thanh toan (cho DST khong bao gio co).
 *   - Luong PES: chi seller trong OrderConstants::SELLER_EMB_ONLY bi chan file PES (nhu cu).
 *
 * Gia tri rong ("" / null) khong tinh — giao dien cu van gui url_pes rong.
 */
trait ChanFilePesTheoSeller
{
    public const LOI_KHONG_NHAN_PES = 'Không nhận file pes';
    public const LOI_CHI_NHAN_EMB = 'Hệ thống chỉ nhận file EMB (url_emb). Không gửi file PES/DST.';

    protected function chanFilePesNeuCan($validator): void
    {
        $luongEmb = EmbConvService::enabled();

        if (!$luongEmb) {
            $apiKey = (string) $this->input('api_key');
            if ($apiKey === '' || OrderConstants::SELLER_EMB_ONLY === []) {
                return;
            }
            $sellerId = Store::where('api_key', $apiKey)->value('user_id');
            if (!$sellerId || !in_array((int) $sellerId, OrderConstants::SELLER_EMB_ONLY, true)) {
                return;
            }
        }

        $duoiCam = $luongEmb ? ['.pes', '.dst'] : ['.pes'];
        $loi = $luongEmb ? self::LOI_CHI_NHAN_EMB : self::LOI_KHONG_NHAN_PES;

        foreach ((array) $this->input('line_items', []) as $i => $item) {
            foreach ((array) ($item['print_files'] ?? []) as $j => $file) {
                if (!is_array($file)) {
                    continue;
                }

                $truong = null;
                if (!empty($file['url_pes'])) {
                    $truong = 'url_pes';
                } elseif ($luongEmb && !empty($file['url_dst'])) {
                    $truong = 'url_dst';
                } elseif (self::coDuoi($file['url_emb'] ?? null, $duoiCam)) {
                    $truong = 'url_emb';
                } elseif (self::coDuoi($file['url'] ?? null, $duoiCam)) {
                    $truong = 'url';
                }

                if ($truong !== null) {
                    $validator->errors()->add("line_items.{$i}.print_files.{$j}.{$truong}", $loi);
                }
            }
        }
    }

    private static function coDuoi(?string $url, array $duoi): bool
    {
        if (!is_string($url) || $url === '') {
            return false;
        }
        $path = strtolower(urldecode((string) (parse_url($url, PHP_URL_PATH) ?: $url)));
        foreach ($duoi as $d) {
            if (str_ends_with($path, $d)) {
                return true;
            }
        }

        return false;
    }
}
