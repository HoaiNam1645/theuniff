<?php

namespace App\Http\Requests\Concerns;


/**
 * Luong EMB (EMBCONV_ENABLED=true) — KHONG chan don vi file thiet ke (tu 24/12/2026).
 *
 * Truoc day: item theu thieu `url_emb`, gui anh, link thu muc Drive hoac file EMB khong doc
 * duoc deu bi tu choi ngay. Nay NHAN HET (anh png/jpg/webp, link bat ky): don van tao / sua
 * duoc; sau khi luu, OrderProcessingService::processEmb() danh dau tung vi tri khong phai
 * file EMB doc duoc (meta `{mat}_emb_loi`) va chuyen DON sang On Hold ngay de nhan vien xu ly.
 * Cong thanh toan van chan don co vi tri chua co so mui -> khong tru tien nham.
 *
 * Giu lai ham de cac request dang goi khong phai sua; PES/DST van do ChanFilePesTheoSeller chan
 * (luong EMB an moi truong PES/DST khoi giao dien nen nhan vao se khong ai thay de xu ly).
 */
trait KiemTraFileEmb
{
    protected function kiemTraFileEmb($validator, bool $laSua = false): void
    {
        // Khong con loi chan nao — xem chu thich o tren.
    }
}
