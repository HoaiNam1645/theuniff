<?php

namespace App\Enums;

class UserRole
{
    const ADMIN = 1;
    const SELLER = 2;
    const STAFF = 3;
    const SUPPLIER = 4;
    const SUPPORT = 5;
    const DESIGNER = 6;
    const FINANCE = 7;
    const QC = 8;
    const PACKING = 9;
    const SHIPOUT = 10;
    const HR = 11;
    const SELLER_PARTNER = 12;
    const ACCOUNTANT = 13;

    public static function all(): array
    {
        return [
            self::ADMIN => 'Admin',
            self::SELLER => 'Seller',
            self::SUPPLIER => 'Supplier',
            self::STAFF => 'Staff',
            self::SUPPORT => 'Support',
            self::DESIGNER => 'Designer',
            self::FINANCE => 'Finance',
            self::QC => 'QC',
            self::PACKING => 'Packing',
            self::SHIPOUT => 'Shipout',
            self::HR => 'HR',
            self::SELLER_PARTNER => 'SellerPartner',
            self::ACCOUNTANT => 'Accountant',
        ];
    }

    /**
     * Role IDs treated as a seller for permission/access purposes. SellerPartner is a panel
     * leader but otherwise has the exact same permissions as a Seller.
     */
    public static function sellerRoleIds(): array
    {
        return [self::SELLER, self::SELLER_PARTNER];
    }

    /**
     * Role names treated as a seller for permission/access purposes.
     */
    public static function sellerRoleNames(): array
    {
        return [self::all()[self::SELLER], self::all()[self::SELLER_PARTNER]];
    }
}
