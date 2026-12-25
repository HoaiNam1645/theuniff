<?php

namespace App\Constants;

/**
 * Cac MAT theu cua mot san pham.
 *
 * Dung chung cho bang gia phi mui may theo mat (extra_fee.position) va cho
 * validate du lieu seller gui len. Truoc day danh sach nay nam rai rac duoi
 * dang chuoi trong tung Request, sua mot cho khong keo theo cho khac.
 */
class ViTriTheu
{
    public const FRONT = 'front';
    public const BACK = 'back';
    public const SLEEVE_LEFT = 'sleeve_left';
    public const SLEEVE_RIGHT = 'sleeve_right';
    public const NECK = 'neck';

    /** @return array<string> */
    public static function tatCa(): array
    {
        return [self::FRONT, self::BACK, self::SLEEVE_LEFT, self::SLEEVE_RIGHT, self::NECK];
    }

    public static function hopLe(?string $viTri): bool
    {
        return $viTri === null || in_array($viTri, self::tatCa(), true);
    }

    /** Ten hien thi tieng Viet, dung cho tin nhan canh bao. */
    public static function ten(?string $viTri): string
    {
        return match ($viTri) {
            self::FRONT => 'Mặt trước',
            self::BACK => 'Mặt sau',
            self::SLEEVE_LEFT => 'Tay trái',
            self::SLEEVE_RIGHT => 'Tay phải',
            self::NECK => 'Cổ áo',
            default => 'Mọi mặt',
        };
    }
}
