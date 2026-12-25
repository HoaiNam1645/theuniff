<?php

namespace App\Http\Requests\Concerns;

/**
 * Chi nhan don giao trong nuoc My. Don co dia chi (seller ship, no design,
 * tumbler) ma address.country khac US thi tu choi ngay khi tao don, ap dung
 * cho ca API, form web va import CSV (deu di qua /orders/create).
 */
trait ChiNhanDonGiaoMy
{
    public static string $LOI_CHI_GIAO_MY = 'Chỉ nhận đơn giao tại Mỹ (country phải là US)';

    protected function chanDonNgoaiMy($validator): void
    {
        $country = $this->input('address.country');
        if ($country === null || $country === '') {
            return; // thieu country da co rule required bao loi
        }

        if (strtoupper(trim((string) $country)) !== 'US') {
            $validator->errors()->add('address.country', self::$LOI_CHI_GIAO_MY);
        }
    }

    /** Thong diep chinh tra ve cho client: uu tien loi quoc gia neu co. */
    protected function thongDiepLoiQuocGia($validator): ?string
    {
        return in_array(self::$LOI_CHI_GIAO_MY, $validator->errors()->all(), true)
            ? self::$LOI_CHI_GIAO_MY
            : null;
    }
}
