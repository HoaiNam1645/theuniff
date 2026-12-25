<?php

namespace Tests\Unit;

use App\Models\Order;
use App\Services\OrderProcessingService;
use App\Services\OrderService;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

/**
 * Don DA thanh toan: thay PES khong doi gia. Don chua thanh toan: tinh lai nhu binh thuong.
 */
class ThayPesKhongDoiGiaTest extends TestCase
{
    private function cach(string $paymentStatus, array $changedItems): string
    {
        $service = new class extends OrderService
        {
            public function __construct()
            {
            }

            public function goi(Order $order, array $items): string
            {
                return $this->cachTinhGiaKhiSua($order, $items);
            }
        };

        return $service->goi(new Order(['payment_status' => $paymentStatus]), $changedItems);
    }

    private const PES = [['item_id' => 1, 'print_files' => [['key' => 'front', 'url_pes' => 'https://x/a.pes']]]];
    private const EMB = [['item_id' => 1, 'print_files' => [['key' => 'front', 'url_emb' => 'https://x/a.emb']]]];
    private const DST = [['item_id' => 1, 'print_files' => [['key' => 'front', 'url_dst' => 'https://x/a.dst']]]];
    private const SIZE = [['item_id' => 1, 'print_files' => [['key' => 'front', 'size' => '5 x 5']]]];
    private const PES_SIZE = [['item_id' => 1, 'print_files' => [['key' => 'front', 'url_pes' => 'https://x/a.pes', 'size' => '5 x 5']]]];
    private const PES_MUI_TAY = [['item_id' => 1, 'print_files' => [['key' => 'front', 'url_pes' => 'https://x/a.pes', 'manual_stitch_count' => 9000]]]];
    private const MUI_TAY = [['item_id' => 1, 'print_files' => [['key' => 'front', 'manual_stitch_count' => 9000]]]];
    private const NOTE_MOCKUP = [['item_id' => 1, 'note' => 'abc', 'mockup' => 'https://x/m.png']];

    public function test_don_chua_thanh_toan_luon_tinh_lai_nhu_binh_thuong(): void
    {
        foreach (['pending', 'unpaid', '', 'failed'] as $status) {
            foreach ([self::PES, self::EMB, self::DST, self::SIZE, self::PES_SIZE, self::PES_MUI_TAY, self::MUI_TAY, self::NOTE_MOCKUP] as $items) {
                $this->assertSame(OrderService::GIA_BINH_THUONG, $this->cach($status, $items), "status=$status");
            }
        }
    }

    public function test_don_da_thanh_toan_thay_file_khong_doi_gia(): void
    {
        foreach ([self::PES, self::EMB, self::DST, self::NOTE_MOCKUP] as $items) {
            $this->assertSame(OrderService::GIA_KHONG_TINH, $this->cach('paid', $items));
        }
    }

    public function test_don_da_thanh_toan_doi_kho_hoac_mui_tay_van_tinh_lai(): void
    {
        $this->assertSame(OrderService::GIA_BINH_THUONG, $this->cach('paid', self::SIZE));
        $this->assertSame(OrderService::GIA_BINH_THUONG, $this->cach('paid', self::MUI_TAY));
        // Nhap mui tay cung luc thay PES: so mui la co chu y -> tinh binh thuong
        $this->assertSame(OrderService::GIA_BINH_THUONG, $this->cach('paid', self::PES_MUI_TAY));
    }

    public function test_don_da_thanh_toan_doi_kho_kem_thay_pes_thi_giu_phi_mui(): void
    {
        $this->assertSame(OrderService::GIA_GIU_PHI_MUI, $this->cach('paid', self::PES_SIZE));
        // Kho doi o item khac, PES doi o item nay: van giu phi mui
        $this->assertSame(OrderService::GIA_GIU_PHI_MUI, $this->cach('paid', [
            ['item_id' => 1, 'print_files' => [['key' => 'front', 'url_pes' => 'https://x/a.pes']]],
            ['item_id' => 2, 'print_files' => [['key' => 'front', 'size' => '4 x 4']]],
        ]));
    }

    public function test_co_tinh_lai_phi_sau_convert_doc_trang_thai_moi_nhat_trong_db(): void
    {
        Schema::create('orders', function (Blueprint $t) {
            $t->unsignedBigInteger('id')->primary();
            $t->string('payment_status')->nullable();
            $t->timestamps();
            $t->softDeletes();
        });

        try {
            $chua = Order::create(['payment_status' => 'pending']);
            $da = Order::create(['payment_status' => 'paid']);

            $this->assertTrue(OrderProcessingService::tinhLaiPhiKhiDoiPes($chua));
            $this->assertFalse(OrderProcessingService::tinhLaiPhiKhiDoiPes($da));

            // Object con cu (pending) nhung DB da paid (vd job convert chay sau khi auto-pay)
            Order::whereKey($chua->id)->update(['payment_status' => 'paid']);
            $this->assertSame('pending', $chua->payment_status);
            $this->assertFalse(OrderProcessingService::tinhLaiPhiKhiDoiPes($chua));
        } finally {
            Schema::dropIfExists('orders');
        }
    }
}
