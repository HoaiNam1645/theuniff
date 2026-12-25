<?php

namespace App\Services;

use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Process;

/**
 * Boc dia chi nguoi nhan tu shipping label (OCR) — dung khi Duplicate don Label Ship
 * de nguoi dung so sanh voi anh label va xac nhan truoc khi luu.
 *
 * Goi script scripts/label_address/boc_dia_chi.py bang python cua dich vu
 * Lemiex-convert-file (co san pdfium + tesseract), khong sua dich vu do.
 */
class LabelAddressService
{
    public const TIMEOUT_GIAY = 90;

    public function boc(string $labelUrl): array
    {
        $python = (string) config('services.label_ocr.python');
        $apiDir = (string) config('services.label_ocr.api_dir');
        $script = base_path('scripts/label_address/boc_dia_chi.py');

        if (!is_file($python) || !is_dir($apiDir) || !is_file($script)) {
            return $this->loi('Chưa cấu hình dịch vụ OCR label trên máy chủ này');
        }

        $kq = Process::timeout(self::TIMEOUT_GIAY)->run([$python, $script, $labelUrl, $apiDir]);
        $json = json_decode(trim((string) $kq->output()), true);

        if (!is_array($json)) {
            Log::warning('Boc dia chi label: output khong hop le', [
                'exit' => $kq->exitCode(),
                'stderr' => mb_substr((string) $kq->errorOutput(), -500),
            ]);

            return $this->loi('Không đọc được label');
        }

        if (!($json['ok'] ?? false)) {
            Log::warning('Boc dia chi label that bai', ['error' => $json['error'] ?? null]);
        }

        return [
            'ok' => (bool) ($json['ok'] ?? false),
            'address' => $this->chuanHoa($json['address'] ?? []),
            'raw_text' => (string) ($json['raw_text'] ?? ''),
            'image' => $json['image'] ?? null,
            'error' => ($json['ok'] ?? false) ? null : 'Không đọc được label',
        ];
    }

    private function chuanHoa(array $a): array
    {
        return [
            'name' => (string) ($a['name'] ?? ''),
            'street1' => (string) ($a['street1'] ?? ''),
            'street2' => (string) ($a['street2'] ?? ''),
            'city' => (string) ($a['city'] ?? ''),
            'state' => (string) ($a['state'] ?? ''),
            'zip' => (string) ($a['zip'] ?? ''),
            'country' => 'US',
            'found' => (bool) ($a['found'] ?? false),
        ];
    }

    private function loi(string $msg): array
    {
        return [
            'ok' => false,
            'address' => $this->chuanHoa([]),
            'raw_text' => '',
            'image' => null,
            'error' => $msg,
        ];
    }
}
