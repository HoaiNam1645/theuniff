<?php

namespace App\Http\Requests\Concerns;

use App\Models\EmbroideryFee;
use App\Models\PrintSize;

/**
 * Chuan hoa + kiem tra cac truong "danh sach co dinh" cua don (API, form web, import CSV — deu
 * di qua /orders/create va /orders/update):
 *   - embroidery_type: khong phan biet hoa thuong ("glitter" -> "Glitter"); gia tri khong co trong
 *     bang phi theu thi bao loi (truoc day nhan "3d_puff_ultra" roi tinh phi nhu standard).
 *   - size (kho theu): "7x7" / "7 X 7" -> "7 x 7"; kho khong co trong bang print_size thi bao loi.
 *   - address.state: "ct" -> "CT", "California" -> "CA"; address.country viet hoa.
 *   - shipping_label: link anh (png/jpg...) hoac file tai do (.crdownload) thi bao loi. Khong bat
 *     buoc duoi .pdf vi label TikTok / Google Drive thuong khong co duoi file.
 */
trait ChuanHoaTruongDon
{
    private const BANG_MY = [
        'alabama' => 'AL', 'alaska' => 'AK', 'arizona' => 'AZ', 'arkansas' => 'AR', 'california' => 'CA',
        'colorado' => 'CO', 'connecticut' => 'CT', 'delaware' => 'DE', 'district of columbia' => 'DC',
        'florida' => 'FL', 'georgia' => 'GA', 'hawaii' => 'HI', 'idaho' => 'ID', 'illinois' => 'IL',
        'indiana' => 'IN', 'iowa' => 'IA', 'kansas' => 'KS', 'kentucky' => 'KY', 'louisiana' => 'LA',
        'maine' => 'ME', 'maryland' => 'MD', 'massachusetts' => 'MA', 'michigan' => 'MI', 'minnesota' => 'MN',
        'mississippi' => 'MS', 'missouri' => 'MO', 'montana' => 'MT', 'nebraska' => 'NE', 'nevada' => 'NV',
        'new hampshire' => 'NH', 'new jersey' => 'NJ', 'new mexico' => 'NM', 'new york' => 'NY',
        'north carolina' => 'NC', 'north dakota' => 'ND', 'ohio' => 'OH', 'oklahoma' => 'OK', 'oregon' => 'OR',
        'pennsylvania' => 'PA', 'rhode island' => 'RI', 'south carolina' => 'SC', 'south dakota' => 'SD',
        'tennessee' => 'TN', 'texas' => 'TX', 'utah' => 'UT', 'vermont' => 'VT', 'virginia' => 'VA',
        'washington' => 'WA', 'west virginia' => 'WV', 'wisconsin' => 'WI', 'wyoming' => 'WY',
        'puerto rico' => 'PR', 'guam' => 'GU', 'u.s. virgin islands' => 'VI', 'american samoa' => 'AS',
        'northern mariana islands' => 'MP',
    ];

    private ?array $kieuTheuHopLe = null;
    private ?array $khoHopLe = null;

    /** Goi tu prepareForValidation(); public de luong "them item" (tu dung validator) goi truoc khi validate. */
    public function chuanHoaTruongDon(): void
    {
        $data = [];

        $items = $this->input('line_items');
        if (is_array($items)) {
            foreach ($items as $i => $it) {
                if (!is_array($it) || !is_array($it['print_files'] ?? null)) {
                    continue;
                }
                foreach ($it['print_files'] as $j => $f) {
                    if (!is_array($f)) {
                        continue;
                    }
                    if (array_key_exists('embroidery_type', $f) && is_string($f['embroidery_type'])) {
                        $k = strtolower(trim($f['embroidery_type']));
                        $items[$i]['print_files'][$j]['embroidery_type'] = $k === '' ? null : ($this->kieuTheu()[$k] ?? trim($f['embroidery_type']));
                    }
                    if (array_key_exists('size', $f) && is_string($f['size'])) {
                        $k = self::khoaKho($f['size']);
                        $items[$i]['print_files'][$j]['size'] = $k === '' ? null : ($this->kho()[$k] ?? trim($f['size']));
                    }
                }
            }
            $data['line_items'] = $items;
        }

        $addr = $this->input('address');
        if (is_array($addr)) {
            if (isset($addr['state']) && is_string($addr['state'])) {
                $addr['state'] = self::maBang($addr['state']);
            }
            if (isset($addr['country']) && is_string($addr['country'])) {
                $addr['country'] = strtoupper(trim($addr['country']));
            }
            $data['address'] = $addr;
        }

        if ($data) {
            $this->merge($data);
        }
    }

    /** Goi trong withValidator()->after(). */
    protected function kiemTraTruongDon($validator): void
    {
        $kieu = array_values(array_unique($this->kieuTheu()));
        $kho = array_values(array_unique($this->kho()));

        foreach ((array) $this->input('line_items', []) as $i => $it) {
            if (!is_array($it) || strtolower((string) ($it['method'] ?? '')) === 'print') {
                continue; // hang in khong co kieu theu / kho theu
            }
            foreach ((array) ($it['print_files'] ?? []) as $j => $f) {
                if (!is_array($f)) {
                    continue;
                }
                $t = $f['embroidery_type'] ?? null;
                if (is_string($t) && $t !== '' && !in_array($t, $kieu, true)) {
                    $validator->errors()->add(
                        "line_items.{$i}.print_files.{$j}.embroidery_type",
                        "Kiểu thêu không hợp lệ: '{$t}'. Chỉ nhận: " . implode(', ', $kieu)
                    );
                }
                $s = $f['size'] ?? null;
                if (is_string($s) && $s !== '' && $kho && !in_array($s, $kho, true)) {
                    $validator->errors()->add(
                        "line_items.{$i}.print_files.{$j}.size",
                        "Khổ thêu không hợp lệ: '{$s}'. Chỉ nhận: " . implode(', ', $kho)
                    );
                }
            }
        }

        $label = $this->input('shipping_label');
        if (is_string($label) && trim($label) !== '') {
            $duoi = strtolower(pathinfo((string) parse_url(trim($label), PHP_URL_PATH), PATHINFO_EXTENSION));
            if (in_array($duoi, ['png', 'jpg', 'jpeg', 'gif', 'webp', 'heic', 'heif', 'bmp', 'svg', 'tif', 'tiff', 'avif'], true)) {
                $validator->errors()->add('shipping_label', "Link label phải là file PDF, không nhận ảnh (.{$duoi}).");
            } elseif (in_array($duoi, ['crdownload', 'part', 'partial', 'tmp', 'download'], true)) {
                $validator->errors()->add('shipping_label', "Link label là file tải chưa xong (.{$duoi}) — tải lại file PDF rồi gửi link.");
            }
        }
    }

    /** "glitter" => "Glitter" (luon co "standard"). */
    private function kieuTheu(): array
    {
        if ($this->kieuTheuHopLe === null) {
            $ds = EmbroideryFee::query()->distinct()->pluck('embroidery_type')->filter()->all();
            $ds[] = 'standard';
            $this->kieuTheuHopLe = [];
            foreach ($ds as $t) {
                $this->kieuTheuHopLe[strtolower(trim($t))] = trim($t);
            }
        }

        return $this->kieuTheuHopLe;
    }

    /** "7x7" => "7 x 7". */
    private function kho(): array
    {
        if ($this->khoHopLe === null) {
            $this->khoHopLe = [];
            foreach (PrintSize::query()->distinct()->pluck('size')->filter()->all() as $s) {
                $this->khoHopLe[self::khoaKho($s)] = trim($s);
            }
        }

        return $this->khoHopLe;
    }

    private static function khoaKho(string $s): string
    {
        return str_replace(['×', '*', ' ', '"', 'in'], ['x', 'x', '', '', ''], strtolower(trim($s)));
    }

    private static function maBang(string $s): string
    {
        $x = rtrim(trim($s), '.');
        if (strlen($x) === 2) {
            return strtoupper($x);
        }

        return self::BANG_MY[strtolower($x)] ?? $x;
    }
}
