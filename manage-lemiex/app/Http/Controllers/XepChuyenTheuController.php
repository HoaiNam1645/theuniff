<?php

namespace App\Http\Controllers;

use App\Constants\HttpCode;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Xep chuyen theu: gom cac ITEM khac design nhung TRUNG MAU CHI thanh tung
 * nhom — moi nhom chep chung mot USB, ga chi mot lan, giua cac des chi phai
 * thay vai cuon.
 *
 * Boi canh (tho may 27/08/2026): bang chi da chuan hoa con ~40 mau chinh nen
 * cac des khac nhau rat hay trung mau; trung tu 2 mau tro len la dang gom.
 * Ma mau lay tu order_item_metas.color_codes (da loai trang/den — hai mau do
 * luon ga san tren may).
 */
class XepChuyenTheuController extends Controller
{
    public function nhom(Request $request): JsonResponse
    {
        try {
            $minTrung = max(1, min(10, (int) $request->input('min_trung', 2)));
            $trangThai = array_filter(explode(',', (string) $request->input(
                'statuses',
                'new_order,confirm,on_hold,in_stock,pending_stock,producing'
            )));

            // Moi dong = mot VI TRI theu cua mot item chua len may.
            // Gom theo ITEM (hop mau moi vi tri) vi ca item duoc theu cung dot.
            $dong = DB::table('order_item_metas as m')
                ->join('order_items as oi', 'oi.id', '=', 'm.order_item_id')
                ->join('orders as o', 'o.id', '=', 'oi.order_id')
                ->leftJoin('product_variants as pv', 'pv.variant_id', '=', 'oi.variant_id')
                ->whereIn('o.fulfill_status', $trangThai)
                ->whereNull('oi.deleted_at')
                // Dong mau chi cua vi tri: `{vi_tri}_dst` (don luong PES); vi tri khong co DST (don luong
                // EMB) thi lay `{vi_tri}_emb` — mau chi ghi san luc doc EMB. Co ca hai thi chi tinh DST.
                ->where(function ($q) {
                    $q->whereRaw("RIGHT(m.meta_key, 4) = '_dst'")
                        ->orWhere(function ($q2) {
                            $q2->whereRaw("RIGHT(m.meta_key, 4) = '_emb'")
                                ->whereRaw("NOT EXISTS (SELECT 1 FROM order_item_metas d WHERE d.order_item_id = m.order_item_id"
                                    . " AND d.meta_key = CONCAT(LEFT(m.meta_key, CHAR_LENGTH(m.meta_key) - 4), '_dst'))");
                        });
                })
                ->whereNotNull('m.color_codes')
                ->where('m.color_codes', '!=', '')
                // Dong DST: meta trung ten vi tri (vd `front`) chua link file PES
                ->leftJoin('order_item_metas as p', function ($join) {
                    $join->on('p.order_item_id', '=', 'm.order_item_id')
                        ->whereRaw("RIGHT(m.meta_key, 4) = '_dst' AND p.meta_key = LEFT(m.meta_key, CHAR_LENGTH(m.meta_key) - 4)");
                })
                ->get([
                    'oi.id as item_id', 'o.id as order_id', 'o.order_stt',
                    'o.fulfill_status', 'm.meta_key', 'm.meta_value as file_url', 'm.color_codes',
                    'm.color_count', 'pv.style', 'pv.color', 'pv.size',
                    'p.meta_value as pes_url',
                ]);

            // Gop ve cap item: hop ma mau moi vi tri cua cung item
            $items = [];
            foreach ($dong as $d) {
                $id = (int) $d->item_id;
                if (!isset($items[$id])) {
                    $items[$id] = [
                        'item_id' => $id,
                        'order_id' => (string) $d->order_id,
                        'order_stt' => $d->order_stt,
                        'fulfill_status' => $d->fulfill_status,
                        'style' => $d->style,
                        'color' => $d->color,
                        'size' => $d->size,
                        'vi_tri' => [],
                        'pes' => [],
                        'emb' => [],
                        'ma_mau' => [],
                    ];
                }
                $viTri = substr($d->meta_key, 0, -4); // bo `_dst` / `_emb`
                $items[$id]['vi_tri'][] = $viTri;
                if (str_ends_with($d->meta_key, '_emb')) {
                    $items[$id]['emb'][$viTri] = $d->file_url; // don luong EMB: file may la EMB
                } elseif (!empty($d->pes_url)) {
                    $items[$id]['pes'][$viTri] = $d->pes_url;
                }
                foreach (explode(' ', $d->color_codes) as $ma) {
                    // `(null)`: mau trong file EMB khong co ma chi — khong dung de so trung (moi des deu co).
                    if ($ma !== '' && $ma !== '(null)' && !in_array($ma, $items[$id]['ma_mau'], true)) {
                        $items[$id]['ma_mau'][] = $ma;
                    }
                }
            }
            $items = array_values($items);
            foreach ($items as &$it) {
                usort($it['ma_mau'], fn ($a, $b) => (is_numeric($a) && is_numeric($b)) ? ((int) $a <=> (int) $b) : strcmp($a, $b));
                $it['so_mau'] = count($it['ma_mau']);
            }
            unset($it);

            // Greedy theo hat giong: uu tien des NHIEU mau lam hat giong (de
            // keo duoc nhieu des trung), roi vet cac item chua xep co so mau
            // trung voi hat giong >= nguong.
            usort($items, fn ($a, $b) => $b['so_mau'] <=> $a['so_mau']);
            $daXep = [];
            $nhom = [];
            foreach ($items as $i => $hatGiong) {
                if (isset($daXep[$hatGiong['item_id']])) {
                    continue;
                }
                $thanhVien = [$hatGiong + ['trung_voi_seed' => $hatGiong['so_mau']]];
                foreach ($items as $j => $ungVien) {
                    if ($i === $j || isset($daXep[$ungVien['item_id']])) {
                        continue;
                    }
                    $trung = array_values(array_intersect($hatGiong['ma_mau'], $ungVien['ma_mau']));
                    if (count($trung) >= $minTrung) {
                        $thanhVien[] = $ungVien + ['trung_voi_seed' => count($trung)];
                    }
                }
                if (count($thanhVien) < 2) {
                    continue; // khong ai trung du — de lai cho vong sau / danh sach le
                }
                foreach ($thanhVien as $tv) {
                    $daXep[$tv['item_id']] = true;
                }

                // Mau CHUNG ca nhom (giao) va TONG mau phai ga (hop)
                $giao = $thanhVien[0]['ma_mau'];
                $hop = [];
                foreach ($thanhVien as $tv) {
                    $giao = array_values(array_intersect($giao, $tv['ma_mau']));
                    foreach ($tv['ma_mau'] as $ma) {
                        if (!in_array($ma, $hop, true)) {
                            $hop[] = $ma;
                        }
                    }
                }
                usort($hop, fn ($a, $b) => (is_numeric($a) && is_numeric($b)) ? ((int) $a <=> (int) $b) : strcmp($a, $b));
                usort($giao, fn ($a, $b) => (is_numeric($a) && is_numeric($b)) ? ((int) $a <=> (int) $b) : strcmp($a, $b));

                $nhom[] = [
                    'seed_item_id' => $hatGiong['item_id'],
                    'so_thanh_vien' => count($thanhVien),
                    'mau_chung' => $giao,
                    'tong_mau' => $hop,
                    'thanh_vien' => $thanhVien,
                ];
            }

            $le = array_values(array_filter($items, fn ($it) => !isset($daXep[$it['item_id']])));

            return response()->json([
                'code' => HttpCode::SUCCESS,
                'status' => true,
                'data' => [
                    'min_trung' => $minTrung,
                    'statuses' => $trangThai,
                    'tong_item' => count($items),
                    'nhom' => $nhom,
                    'le' => $le,
                ],
            ]);
        } catch (\Exception $e) {
            return response()->json([
                'code' => HttpCode::SERVER_ERROR,
                'status' => false,
                'message' => 'Không gom được nhóm: ' . $e->getMessage(),
            ], HttpCode::SERVER_ERROR);
        }
    }
}
