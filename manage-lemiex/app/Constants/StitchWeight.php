<?php

namespace App\Constants;

/**
 * Phan loai do nang cua mot design theo SO MUI THEU.
 *
 * Vi sao can: bang xep hang truoc day dem so dau viec, nen mot des tay ao
 * 1.700 mui duoc tinh ngang mot des mat truoc 40.000 mui. Nguoi lam toan des
 * nhe van dung dau bang. Doi chieu du lieu that: 89% des tay ao duoi 10k mui,
 * con 73/80 des mat sau tren 20k mui.
 *
 * So mui lay tu order_item_metas.switch tren khoa `{vi_tri}_dst` — do phu
 * 99,8% so voi order_item_workflows.
 */
class StitchWeight
{
    /** Duoi nguong nay la des nhe. */
    public const NGUONG_NHE = 10000;

    /** Tren nguong nay la des nang. Giua hai nguong la vua. */
    public const NGUONG_NANG = 20000;

    public const NHE  = 'nhe';
    public const VUA  = 'vua';
    public const NANG = 'nang';

    /**
     * Diem quy doi cho moi bac.
     *
     * 1 / 2 / 3 chu khong theo ty le so mui that (mot des 40k khong bang 4 des
     * 10k): thoi gian len khung, canh chi, thay mau... khong tang tuyen tinh
     * theo so mui.
     */
    public const DIEM = [
        self::NHE  => 1,
        self::VUA  => 2,
        self::NANG => 3,
    ];

    /** Bac cua mot so mui. Khong co so mui thi coi la nhe (khong thoi phong). */
    public static function bac(?int $soMui): string
    {
        if ($soMui === null || $soMui < self::NGUONG_NHE) {
            return self::NHE;
        }

        return $soMui <= self::NGUONG_NANG ? self::VUA : self::NANG;
    }

    /** Bieu thuc SQL tra ve ten bac, dung cho GROUP BY. */
    public static function sqlBac(string $cot): string
    {
        return sprintf(
            "CASE WHEN %s IS NULL OR %s = 0 OR %s < %d THEN '%s'
                  WHEN %s <= %d THEN '%s'
                  ELSE '%s' END",
            $cot, $cot, $cot, self::NGUONG_NHE, self::NHE,
            $cot, self::NGUONG_NANG, self::VUA,
            self::NANG
        );
    }

    /** Bieu thuc SQL tinh diem quy doi cua mot dong. */
    public static function sqlDiem(string $cot): string
    {
        return sprintf(
            "CASE WHEN %s IS NULL OR %s = 0 OR %s < %d THEN %d
                  WHEN %s <= %d THEN %d
                  ELSE %d END",
            $cot, $cot, $cot, self::NGUONG_NHE, self::DIEM[self::NHE],
            $cot, self::NGUONG_NANG, self::DIEM[self::VUA],
            self::DIEM[self::NANG]
        );
    }
}
