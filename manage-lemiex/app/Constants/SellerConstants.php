<?php

namespace App\Constants;

/**
 * Seller-related constants
 */
class SellerConstants
{
    /**
     * Auto pay (lenh orders:auto-pay, 15 phut/lan) CHI chay cho cac seller nay — don cua seller khac
     * bo qua ngay tu buoc chon don (khong tu thanh toan, khong ghi "payment blocked").
     * Thanh toan tay (admin "Pay now", lenh orders:process) khong bi gioi han.
     * 13 = felineez, 63 = Unico (25/12/2026).
     */
    public const AUTO_PAY_SELLER_IDS = [13, 63];

    /**
     * List of usernames allowed to have unlimited debt (bypass max_debit check)
     * Case-sensitive! Username must match exactly.
     * 
     * These sellers can place orders even when their balance goes negative beyond max_debit.
     * When they add funds later, it will automatically reduce their debt.
     */
    public const UNLIMITED_DEBT_USERNAMES = [
        'felineez',
        'HuloTeam',
        'bugteam',
        'DNT',
        'NHmedia',
        'Wecat',
    ];

    /**
     * Check if a username is allowed unlimited debt
     *
     * He nao bat cong no cho TOAN BO seller (vd theuniff — chinh sach ke thua
     * tu ban peanut cu, moi seller deu duoc chay am vi) thi dat trong .env:
     *   SELLER_UNLIMITED_DEBT_ALL=true
     * (doc qua config services.seller_unlimited_debt_all de con dung duoc khi
     * config:cache). He khong bat (lemiex.us) van xet theo danh sach ten o tren.
     *
     * @param string $username
     * @return bool
     */
    public static function canHaveUnlimitedDebt(string $username): bool
    {
        if ((bool) config('services.seller_unlimited_debt_all', false)) {
            return true;
        }

        return in_array($username, self::UNLIMITED_DEBT_USERNAMES, true);
    }
}
