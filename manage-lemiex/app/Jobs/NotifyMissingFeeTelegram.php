<?php

namespace App\Jobs;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/**
 * Bao Telegram khi TRA BANG GIA KHONG RA DONG NAO -> phi ve $0 trong im lang.
 *
 * Vi sao co job nay: 22/09/2026 phat hien 20 don cua felineez khong cong phi
 * theu Glitter suot 2 tuan, chi vi loai theu ghi sai chinh ta ("Giltter") nen
 * khong khop dong gia nao cua hang 3. He thong CO ghi log, nhung o muc info —
 * lan giua 284.000 dong log khac, khong ai doc. Don van tao, van thu tien, van
 * ship. Phai truy thu thu cong $57,50 sau do.
 *
 * Nay moi lan khong tra duoc gia thi bao ngay vao topic van hanh.
 *
 * CHONG SPAM: mot hang khai thieu mot dong gia co the sinh hang tram su kien
 * giong het nhau. Nen moi to hop (loai phi + hang + ten loai/vi tri) chi bao
 * MOT LAN moi gio; cac lan sau trong gio do chi ghi log.
 */
class NotifyMissingFeeTelegram implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public $tries = 2;
    public $timeout = 30;

    /** Khoang lang giua hai tin cung mot to hop (giay). */
    private const IM_LANG = 3600;

    public function __construct(
        protected string $loaiPhi,      // 'phi theu' | 'phi mui may' | ...
        protected int $hang,
        protected ?string $chiTiet,     // ten loai theu, hoac vi tri
        protected int $soMui,
        protected ?int $orderId = null,
        protected ?int $itemId = null,
    ) {
    }

    public function handle(): void
    {
        $khoa = 'canh-bao-thieu-gia:' . md5(implode('|', [
            $this->loaiPhi, $this->hang, $this->chiTiet ?? '',
        ]));

        // add() chi thanh cong lan dau -> lan sau trong gio do bo qua
        if (!Cache::add($khoa, 1, self::IM_LANG)) {
            return;
        }

        $botToken = config('services.telegram.bot_token');
        $chatId = config('services.telegram.missing_fee_chat_id');
        $threadId = config('services.telegram.missing_fee_thread_id');

        if (!$botToken || !$chatId) {
            return; // chua cau hinh thi thoi, khong lam on
        }

        $dong = [
            '⚠️ Không tra được bảng giá — phí về $0',
            'Loại phí: ' . $this->loaiPhi,
            'Hạng: ' . $this->hang,
        ];
        if ($this->chiTiet) {
            $dong[] = 'Giá trị gửi lên: ' . $this->chiTiet;
        }
        $dong[] = 'Số mũi: ' . number_format($this->soMui);
        if ($this->orderId) {
            $dong[] = 'Đơn: ' . $this->orderId . ($this->itemId ? ' · item ' . $this->itemId : '');
        }
        $dong[] = '';
        $dong[] = 'Kiểm tra bảng giá của hạng này, đơn đang bị thu thiếu.';
        $dong[] = '(Gộp tin: mỗi tổ hợp chỉ báo 1 lần/giờ)';

        try {
            $payload = [
                'chat_id' => $chatId,
                'text' => implode("\n", $dong),
                'disable_web_page_preview' => true,
            ];
            if ($threadId) {
                $payload['message_thread_id'] = (int) $threadId;
            }

            $res = Http::timeout(10)->post("https://api.telegram.org/bot{$botToken}/sendMessage", $payload);
            if (!$res->successful()) {
                Log::error('Telegram missing-fee send failed', [
                    'status' => $res->status(), 'response' => $res->body(),
                ]);
            }
        } catch (\Throwable $e) {
            Log::error('Telegram missing-fee exception', ['error' => $e->getMessage()]);
        }
    }
}
