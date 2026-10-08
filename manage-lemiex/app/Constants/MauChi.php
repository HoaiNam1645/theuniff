<?php

namespace App\Constants;

/**
 * Phan loai do nang cua mot design theo SO MAU CHI khac nhau.
 *
 * Vi sao can: may theu chi ga duoc 12 mau mot luot (trang/den thuong de san).
 * Mot des it mui nhung 10 mau van bat tho thay chi lien tuc — do nang thay mau
 * la mot truc rieng, khong suy ra duoc tu so mui.
 *
 * Nguong chot voi van hanh 26/08/2026: nhe <= 2 mau, vua 3-7 mau, nang >= 8.
 * Dem TAT CA mau trong file PES (ke ca trang/den) — khop con so COLORS dang
 * hien o trang track. So mau lay tu order_item_metas.color_count tren khoa
 * `{vi_tri}_dst`, cung dong voi so mui.
 */
class MauChi
{
    /** Tu so mau nay tro xuong la nhe. */
    public const NGUONG_NHE = 3;

    /** Tren so mau nay la nang. Giua hai nguong la vua. */
    public const NGUONG_NANG = 6;

    public const NHE  = 'nhe';
    public const VUA  = 'vua';
    public const NANG = 'nang';

    /** Bac cua mot so mau. Chua co du lieu mau thi coi la nhe (khong thoi phong). */
    public static function bac(?int $soMau): string
    {
        if ($soMau === null || $soMau <= self::NGUONG_NHE) {
            return self::NHE;
        }

        return $soMau <= self::NGUONG_NANG ? self::VUA : self::NANG;
    }

    /** Bieu thuc SQL tra ve ten bac, dung cho GROUP BY. */
    public static function sqlBac(string $cot): string
    {
        return sprintf(
            "CASE WHEN %s IS NULL OR %s <= %d THEN '%s'
                  WHEN %s <= %d THEN '%s'
                  ELSE '%s' END",
            $cot, $cot, self::NGUONG_NHE, self::NHE,
            $cot, self::NGUONG_NANG, self::VUA,
            self::NANG
        );
    }
}
