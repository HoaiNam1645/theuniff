<?php

namespace App\Http\Controllers;

use App\Models\OrderItemWorkflow;
use App\Models\Role;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use App\Constants\StitchWeight;
use App\Constants\MauChi;

class StaffReportController extends Controller
{
    /**
     * Dieu kien noi dong meta "file may" cua vi tri vao alias `m` (w = order_item_workflows):
     * don luong PES dung `{vi_tri}_dst`; vi tri KHONG co DST (don luong EMB) dung `{vi_tri}_emb` —
     * so mui (`switch`), mau chi (`color_codes` / `color_count`) da ghi san luc doc EMB. Vi tri co
     * ca EMB lan DST (don cu) van tinh theo DST nhu truoc.
     */
    private const SQL_META_FILE_MAY = "m.meta_key = IF(EXISTS(SELECT 1 FROM order_item_metas d"
        . " WHERE d.order_item_id = w.order_item_id AND d.meta_key = CONCAT(w.position, '_dst')),"
        . " CONCAT(w.position, '_dst'), CONCAT(w.position, '_emb'))";

    /**
     * Roles that should NEVER appear in the staff filter dropdown.
     * Everything else (current production roles + any future role) is included by default,
     * so adding "Staff May", "Staff Theu", "Cắt", etc. requires no code change.
     */
    private const NON_WORKFLOW_ROLES = [
        'Admin',
        'Seller',
        'Supplier',
        'Support',
        'Finance',
        'Designer',
    ];


    /** Mui gio xuong lam viec — cung DISPLAY_TZ o frontend va bo loc ngay man Orders. */
    private const GIO_XUONG = 'America/Chicago';

    /**
     * date_from/date_to (Y-m-d) la NGAY THEO GIO CHICAGO. completed_at luu UTC nen doi
     * moc dau/cuoi ngay Chicago sang UTC. Truoc day lay nguyen ngay UTC => "ngay 13/12"
     * thuc chat la 18:00 12/12 -> 17:59 13/12 gio Chicago, lan ca toi hom truoc.
     * Khong gui ngay = hom nay theo gio Chicago. Tu doi CST/CDT theo mua.
     */
    private function khoangNgayXuong(?string $tu, ?string $den): array
    {
        $homNay = now(self::GIO_XUONG)->toDateString();
        $moc = function (?string $ngay) use ($homNay) {
            try {
                return \Carbon\Carbon::parse($ngay ?: $homNay, self::GIO_XUONG);
            } catch (\Throwable) {
                return \Carbon\Carbon::parse($homNay, self::GIO_XUONG);
            }
        };

        return [
            $moc($tu)->startOfDay()->utc()->toDateTimeString(),
            $moc($den)->endOfDay()->utc()->toDateTimeString(),
        ];
    }

    public function index(Request $request)
    {
        // Normalize date range. If only date_from is provided (or date_from === date_to),
        // treat it as a single-day filter spanning the full day.
        $dateFromInput = $request->input('date_from');
        $dateToInput = $request->input('date_to');

        if ($dateFromInput && !$dateToInput) {
            $dateToInput = $dateFromInput;
        }

        [$dateFrom, $dateTo] = $this->khoangNgayXuong($dateFromInput, $dateToInput);

        // Support multi-select via staff_ids (csv or array) plus legacy single staff_id.
        // We distinguish "no param sent" (= no filter, show all staff) from
        // "param sent with empty value" (= user explicitly cleared selection, show nothing).
        $hasStaffFilter = $request->has('staff_ids') || $request->has('staff_id');
        $staffIdsInput = $request->input('staff_ids', $request->input('staff_id'));
        $staffIds = collect(is_array($staffIdsInput) ? $staffIdsInput : explode(',', (string) $staffIdsInput))
            ->map(fn ($v) => trim((string) $v))
            ->filter(fn ($v) => $v !== '')
            ->values()
            ->all();

        $applyStaffFilter = function ($q) use ($hasStaffFilter, $staffIds) {
            if ($hasStaffFilter) {
                // whereIn with an empty array yields no rows — correct semantics for "cleared selection"
                $q->whereIn('completed_by', $staffIds);
            }
        };

        $totalItemsInPeriod = OrderItemWorkflow::query()
            ->whereNotNull('completed_by')
            ->whereBetween('completed_at', [$dateFrom, $dateTo])
            ->count();

        // Position breakdown per staff (front, back, sleeve_left, sleeve_right, neck, ...)
        $positionBreakdown = OrderItemWorkflow::query()
            ->select('completed_by', 'position', DB::raw('count(*) as count'))
            ->whereNotNull('completed_by')
            ->whereBetween('completed_at', [$dateFrom, $dateTo])
            ->tap($applyStaffFilter)
            ->groupBy('completed_by', 'position')
            ->get()
            ->groupBy('completed_by')
            ->map(function ($rows) {
                $breakdown = [];
                foreach (OrderItemWorkflow::POSITIONS as $pos) {
                    $breakdown[$pos] = 0;
                }
                foreach ($rows as $row) {
                    $key = $row->position ?: 'other';
                    $breakdown[$key] = ($breakdown[$key] ?? 0) + (int) $row->count;
                }
                return $breakdown;
            });

        // Do nang theo SO MUI. Noi sang dong meta "file may" cua vi tri (`{vi_tri}_dst`, don luong EMB
        // khong co DST thi `{vi_tri}_emb` — xem SQL_META_FILE_MAY). Xem App\Constants\StitchWeight.
        $bac   = StitchWeight::sqlBac('m.`switch`');
        $diem  = StitchWeight::sqlDiem('m.`switch`');

        $thongKeMui = OrderItemWorkflow::query()
            ->from('order_item_workflows as w')
            ->leftJoin('order_item_metas as m', function ($j) {
                $j->on('m.order_item_id', '=', 'w.order_item_id')
                  ->whereRaw(self::SQL_META_FILE_MAY);
            })
            ->selectRaw("w.completed_by, {$bac} as bac, COUNT(*) as n, SUM({$diem}) as diem")
            ->whereNotNull('w.completed_by')
            ->whereBetween('w.completed_at', [$dateFrom, $dateTo])
            ->when($hasStaffFilter, fn ($q) => $q->whereIn('w.completed_by', $staffIds))
            ->groupBy('w.completed_by', DB::raw($bac))
            ->get()
            ->groupBy('completed_by')
            ->map(function ($rows) {
                $ra = [StitchWeight::NHE => 0, StitchWeight::VUA => 0, StitchWeight::NANG => 0];
                $diem = 0;
                foreach ($rows as $r) {
                    $ra[$r->bac] = (int) $r->n;
                    $diem += (int) $r->diem;
                }
                return ['phan_bo' => $ra, 'diem' => $diem];
            });

        // Do nang theo SO MAU CHI PHAI THAY — uu tien color_codes (da loc cac
        // mau khong can thay), fallback ve color_count cho cac dong chua co codes.
        $soMauPhaiThay = $this->sqlSoMauPhaiThay('m');
        $bacMau = MauChi::sqlBac($soMauPhaiThay);
        $thongKeMau = OrderItemWorkflow::query()
            ->from('order_item_workflows as w')
            ->leftJoin('order_item_metas as m', function ($j) {
                $j->on('m.order_item_id', '=', 'w.order_item_id')
                  ->whereRaw(self::SQL_META_FILE_MAY);
            })
            ->selectRaw("w.completed_by, {$bacMau} as bac, COUNT(*) as n")
            ->whereNotNull('w.completed_by')
            ->whereBetween('w.completed_at', [$dateFrom, $dateTo])
            ->when($hasStaffFilter, fn ($q) => $q->whereIn('w.completed_by', $staffIds))
            ->groupBy('w.completed_by', DB::raw($bacMau))
            ->get()
            ->groupBy('completed_by')
            ->map(function ($rows) {
                $ra = [MauChi::NHE => 0, MauChi::VUA => 0, MauChi::NANG => 0];
                foreach ($rows as $r) {
                    $ra[$r->bac] = (int) $r->n;
                }
                return $ra;
            });

        // 1. Staff Performance Summary — ranked leaderboard.
        // Sap theo DIEM QUY DOI chu khong theo so dau viec: dem dau viec thi
        // nguoi lam toan des nhe (tay ao ~1.7k mui) dung tren nguoi lam des
        // nang (mat truoc >20k mui).
        $rawSummary = OrderItemWorkflow::query()
            ->select('completed_by', DB::raw('count(*) as items_processed'))
            ->whereNotNull('completed_by')
            ->whereBetween('completed_at', [$dateFrom, $dateTo])
            ->tap($applyStaffFilter)
            ->groupBy('completed_by')
            ->with('completedByUser:id,username')
            ->get()
            ->sortByDesc(fn ($r) => $thongKeMui[$r->completed_by]['diem'] ?? 0)
            ->values();

        $topCount = (int) ($rawSummary->first()->items_processed ?? 0);
        $topDiem  = (int) ($thongKeMui[$rawSummary->first()->completed_by ?? null]['diem'] ?? 0);
        $tongDiem = $thongKeMui->sum('diem');

        $summary = $rawSummary->values()->map(function ($item, $index) use ($totalItemsInPeriod, $positionBreakdown, $topCount, $thongKeMui, $thongKeMau, $topDiem, $tongDiem) {
            return [
                'rank' => $index + 1,
                'staff_id' => $item->completed_by,
                'staff_name' => $item->completedByUser->username ?? 'Unknown',
                'username' => $item->completedByUser->username ?? 'Unknown',
                'items_processed' => $item->items_processed,
                'percentage' => $totalItemsInPeriod > 0 ? round(($item->items_processed / $totalItemsInPeriod) * 100, 2) : 0,
                // Performance relative to the #1 staff member (0..100), used to render the leaderboard bar
                'top_percentage' => $topCount > 0 ? round(($item->items_processed / $topCount) * 100, 2) : 0,
                'positions' => $positionBreakdown[$item->completed_by] ?? [],
                // Phan bo do nang + diem quy doi (nhe 1, vua 2, nang 3)
                'stitch_levels' => $thongKeMui[$item->completed_by]['phan_bo']
                    ?? [StitchWeight::NHE => 0, StitchWeight::VUA => 0, StitchWeight::NANG => 0],
                'color_levels' => $thongKeMau[$item->completed_by]
                    ?? [MauChi::NHE => 0, MauChi::VUA => 0, MauChi::NANG => 0],
                'score' => $thongKeMui[$item->completed_by]['diem'] ?? 0,
                'score_percentage' => $tongDiem > 0
                    ? round((($thongKeMui[$item->completed_by]['diem'] ?? 0) / $tongDiem) * 100, 2) : 0,
                'top_score_percentage' => $topDiem > 0
                    ? round((($thongKeMui[$item->completed_by]['diem'] ?? 0) / $topDiem) * 100, 2) : 0,
            ];
        });

        // KH07/KH08/KH09 shipped items by the selected workflow role. Count each item
        // once per employee/product even if an item has multiple position rows.
        $stockingStage = match (strtolower((string) $request->input('role'))) {
            'staff' => OrderItemWorkflow::STAGE_STAFF,
            'qc' => OrderItemWorkflow::STAGE_QC,
            'packing' => OrderItemWorkflow::STAGE_PACKING,
            'shipout' => OrderItemWorkflow::STAGE_SHIPOUT,
            default => null,
        };

        $stockingRows = DB::table('order_item_workflows as w')
            ->join('users as u', 'u.id', '=', 'w.completed_by')
            ->join('order_items as oi', 'oi.id', '=', 'w.order_item_id')
            ->join('orders as o', 'o.id', '=', 'oi.order_id')
            ->join('product_variants as pv', 'pv.variant_id', '=', 'oi.variant_id')
            ->join('products as p', 'p.id', '=', 'pv.product_id')
            ->when($stockingStage !== null, fn ($q) => $q->where('w.stage', $stockingStage))
            ->where('w.completed', true)
            ->whereNotNull('w.completed_by')
            ->whereBetween('w.completed_at', [$dateFrom, $dateTo])
            ->where('o.fulfill_status', 'shipped')
            ->whereNull('oi.deleted_at')
            ->whereNull('o.deleted_at')
            ->where(function ($q) {
                $q->where('p.name', 'like', '%KH07%')
                    ->orWhere('p.name', 'like', '%KH08%')
                    ->orWhere('p.name', 'like', '%KH09%');
            })
            ->when($hasStaffFilter, fn ($q) => $q->whereIn('w.completed_by', $staffIds))
            ->selectRaw("w.completed_by as staff_id, u.username,
                CASE
                    WHEN p.name LIKE '%KH07%' THEN 'kh07'
                    WHEN p.name LIKE '%KH08%' THEN 'kh08'
                    WHEN p.name LIKE '%KH09%' THEN 'kh09'
                END as product_code,
                COUNT(DISTINCT oi.id) as item_count")
            ->groupBy('w.completed_by', 'u.username', 'product_code')
            ->get();

        $stockingSummary = $stockingRows
            ->groupBy('staff_id')
            ->map(function ($rows, $staffId) {
                $counts = $rows->pluck('item_count', 'product_code');
                $kh07 = (int) ($counts['kh07'] ?? 0);
                $kh08 = (int) ($counts['kh08'] ?? 0);
                $kh09 = (int) ($counts['kh09'] ?? 0);

                return [
                    'staff_id' => (int) $staffId,
                    'username' => $rows->first()->username,
                    'kh07' => $kh07,
                    'kh08' => $kh08,
                    'kh09' => $kh09,
                    'total' => $kh07 + $kh08 + $kh09,
                ];
            })
            ->sortByDesc('total')
            ->values();

        // 2. Processing Activity Details
        // Optimize: explicit column selection
        $details = OrderItemWorkflow::query()
            ->from('order_item_workflows as w')
            ->select(['w.id', 'w.order_item_id', 'w.completed_by', 'w.completed_at', 'w.stage', 'w.position'])
            // So mau + so mui cua vi tri vua xu ly — dong meta file may (`{vi_tri}_dst` hoac `{vi_tri}_emb`)
            ->addSelect(DB::raw("{$soMauPhaiThay} as mau_chi, m.`switch` as so_mui"))
            ->leftJoin('order_item_metas as m', function ($j) {
                $j->on('m.order_item_id', '=', 'w.order_item_id')
                  ->whereRaw(self::SQL_META_FILE_MAY);
            })
            ->whereNotNull('w.completed_by')
            ->whereBetween('w.completed_at', [$dateFrom, $dateTo])
            ->tap($applyStaffFilter)
            // Loc theo ma don (go mot phan cung khop — ma moi dai 11-12 so)
            ->when($request->filled('order_search'), function ($q) use ($request) {
                $tim = trim((string) $request->input('order_search'));
                // Truy van con thay cho whereHas: whereHas sinh ten bang THAT
                // (`order_item_workflows`.`order_item_id`) trong khi truy van
                // nay dat bi danh `w`, nen MySQL bao Unknown column.
                $q->whereIn('w.order_item_id', function ($sub) use ($tim) {
                    $sub->select('id')
                        ->from('order_items')
                        ->where('order_id', 'like', "%{$tim}%")
                        ->whereNull('deleted_at');
                });
            })
            ->with([
                'completedByUser:id,username',
                'orderItem:id,order_id,variant_id',
                'orderItem.order:id,order_stt,ref_id',
                // Bien the de biet mat vua xu ly thuoc ao nao (SKU/size/mau)
                'orderItem.productVariant:id,variant_id,sku,style,size,color',
            ])
            ->orderBy('w.completed_at', 'desc')
            ->paginate($request->input('per_page', 20));

        // Format details
        $formattedDetails = $details->getCollection()->map(function ($item) {
            return [
                'id' => $item->id,
                'staff_name' => $item->completedByUser->username ?? 'Unknown',
                'username' => $item->completedByUser->username ?? 'Unknown',
                'order_id' => $item->orderItem->order->id ?? 'N/A',
                'item_id' => $item->orderItem->id ?? 'N/A',
                'sku' => $item->orderItem?->productVariant?->sku,
                'variant_id' => $item->orderItem?->variant_id,
                'style' => $item->orderItem?->productVariant?->style,
                'size' => $item->orderItem?->productVariant?->size,
                'color' => $item->orderItem?->productVariant?->color,
                'meta_key' => $item->stage . ($item->position ? " - {$item->position}" : ''),
                'color_count' => $item->mau_chi !== null ? (int) $item->mau_chi : null,
                'stitch_count' => $item->so_mui !== null ? (int) $item->so_mui : null,
                'processed_at' => $item->completed_at->toDateTimeString(),
            ];
        });

        $details->setCollection($formattedDetails);

        return response()->json([
            'success' => true,
            'data' => [
                'summary' => $summary,
                'stocking_summary' => $stockingSummary,
                'details' => $details,
                'total_processed_in_period' => $totalItemsInPeriod
            ]
        ]);
    }

    /**
     * Get list of staff members for filter.
     * By default returns every user whose role is NOT in NON_WORKFLOW_ROLES.
     * Pass ?role=Staff (or any role name) to narrow to a single role.
     * Pass ?role=all (or omit) for the full workflow list.
     */
    public function getStaffList(Request $request)
    {
        $role = $request->input('role');

        $users = User::whereHas('role', function ($q) use ($role) {
            if ($role && $role !== 'all') {
                $q->where('name', $role);
            } else {
                $q->whereNotIn('name', self::NON_WORKFLOW_ROLES);
            }
        })
            ->with('role:id,name,display_name')
            ->orderBy('username')
            ->get(['id', 'username', 'role_id'])
            ->map(fn ($u) => [
                'id' => $u->id,
                'username' => $u->username,
                'role' => $u->role->name ?? null,
                'role_display' => $u->role->display_name ?? ($u->role->name ?? null),
            ]);

        return response()->json([
            'success' => true,
            'data' => $users
        ]);
    }

    public function duplicateDesigns(Request $request)
    {
        $dateFromInput = $request->input('date_from');
        $dateToInput = $request->input('date_to', $dateFromInput);

        [$dateFrom, $dateTo] = $this->khoangNgayXuong($dateFromInput, $dateToInput);

        $hasStaffFilter = $request->has('staff_ids') || $request->has('staff_id');
        $staffIdsInput = $request->input('staff_ids', $request->input('staff_id'));
        $staffIds = collect(is_array($staffIdsInput) ? $staffIdsInput : explode(',', (string) $staffIdsInput))
            ->map(fn ($v) => trim((string) $v))
            ->filter(fn ($v) => $v !== '')
            ->values()
            ->all();

        $rows = DB::table('order_item_workflows as w')
            ->join('users as u', 'u.id', '=', 'w.completed_by')
            ->join('order_items as oi', 'oi.id', '=', 'w.order_item_id')
            ->join('orders as o', 'o.id', '=', 'oi.order_id')
            ->leftJoin('product_variants as pv', 'pv.variant_id', '=', 'oi.variant_id')
            ->leftJoin('order_item_metas as m', function ($join) {
                $join->on('m.order_item_id', '=', 'w.order_item_id')
                    ->whereRaw(self::SQL_META_FILE_MAY);
            })
            ->leftJoin('order_item_metas as p', function ($join) {
                $join->on('p.order_item_id', '=', 'w.order_item_id')
                    ->whereRaw("p.meta_key = w.position");
            })
            ->where('w.stage', OrderItemWorkflow::STAGE_STAFF)
            ->whereNotNull('w.completed_by')
            ->whereBetween('w.completed_at', [$dateFrom, $dateTo])
            ->whereNull('oi.deleted_at')
            ->when($hasStaffFilter, fn ($q) => $q->whereIn('w.completed_by', $staffIds))
            ->where(function ($q) {
                $q->whereNotNull('m.color_codes')->where('m.color_codes', '!=', '')
                    ->orWhere(function ($qq) {
                        $qq->whereNotNull('p.meta_value')->where('p.meta_value', '!=', '');
                    })
                    ->orWhere(function ($qq) {
                        $qq->whereNotNull('m.meta_value')->where('m.meta_value', '!=', '');
                    });
            })
            ->get([
                'w.id as workflow_id',
                'w.completed_by as staff_id',
                'u.username',
                'w.completed_at',
                'w.position',
                'oi.id as item_id',
                'oi.order_id',
                'oi.variant_id',
                'o.order_stt',
                'o.ref_id',
                'pv.sku',
                'pv.style',
                'pv.color',
                'pv.size',
                'p.meta_value as pes_url',
                'm.meta_value as dst_url',
                'm.color_codes',
                'm.color_count',
                'm.switch as stitch_count',
            ]);

        $totalByStaff = $rows
            ->groupBy('staff_id')
            ->map(fn ($items) => $items->count());

        $groups = $rows
            ->map(function ($row) {
                // Ngay lam viec theo gio xuong (Chicago), khong theo ngay UTC
                $row->ngay = \Carbon\Carbon::parse($row->completed_at, 'UTC')->setTimezone(self::GIO_XUONG)->toDateString();
                $designUrl = $row->pes_url ?: $row->dst_url;
                $colorCodes = trim((string) $row->color_codes);
                $row->match_type = $colorCodes !== '' ? 'thread_set' : 'design_file';
                $row->design_key = md5($row->match_type . '|' . ($colorCodes !== '' ? $colorCodes : (string) $designUrl));
                $row->design_url = $designUrl;
                $row->color_list = $this->tachMauChi($colorCodes);
                return $row;
            })
            ->groupBy(fn ($row) => implode('|', [
                $row->ngay,
                $row->staff_id,
                $row->position ?: 'unknown',
                $row->design_key,
            ]))
            ->filter(fn ($items) => $items->count() >= 2)
            ->map(function ($items) {
                $first = $items->first();
                $colors = $this->tongMauChi($items->pluck('color_list')->all());
                return [
                    'id' => implode('-', [$first->ngay, $first->staff_id, $first->position ?: 'unknown', $first->design_key]),
                    'date' => $first->ngay,
                    'staff_id' => (int) $first->staff_id,
                    'username' => $first->username,
                    'position' => $first->position,
                    'match_type' => $first->match_type,
                    'design_key' => $first->design_key,
                    'design_url' => $first->design_url,
                    'item_count' => $items->count(),
                    'potential_saved_setups' => max(0, $items->count() - 1),
                    'color_codes' => $colors,
                    'color_count' => count($colors),
                    'stitch_count_total' => (int) $items->sum(fn ($row) => (int) ($row->stitch_count ?? 0)),
                    'members' => $items->map(fn ($row) => [
                        'workflow_id' => (int) $row->workflow_id,
                        'order_id' => (string) $row->order_id,
                        'order_stt' => $row->order_stt,
                        'ref_id' => $row->ref_id,
                        'item_id' => (int) $row->item_id,
                        'variant_id' => $row->variant_id,
                        'sku' => $row->sku,
                        'style' => $row->style,
                        'color' => $row->color,
                        'size' => $row->size,
                        'completed_at' => \Carbon\Carbon::parse($row->completed_at)->toDateTimeString(),
                    ])->values(),
                ];
            })
            ->sortByDesc('item_count')
            ->values();

        $summary = $groups
            ->groupBy('staff_id')
            ->map(function ($staffGroups, $staffId) use ($totalByStaff) {
                $first = $staffGroups->first();
                $duplicateItems = $staffGroups->sum('item_count');
                $totalItems = (int) ($totalByStaff[$staffId] ?? 0);
                return [
                    'staff_id' => (int) $staffId,
                    'username' => $first['username'],
                    'total_items' => $totalItems,
                    'duplicate_items' => $duplicateItems,
                    'duplicate_percentage' => $totalItems > 0 ? round(($duplicateItems / $totalItems) * 100, 2) : 0,
                    'duplicate_groups' => $staffGroups->count(),
                    'largest_group' => $staffGroups->max('item_count'),
                    'potential_saved_setups' => $staffGroups->sum('potential_saved_setups'),
                    'days' => $staffGroups->pluck('date')->unique()->values()->all(),
                ];
            })
            ->sortByDesc('potential_saved_setups')
            ->values();

        return response()->json([
            'success' => true,
            'data' => [
                'date_from' => $dateFrom,
                'date_to' => $dateTo,
                'total_staff_items' => $rows->count(),
                'duplicate_items' => $groups->sum('item_count'),
                'duplicate_groups' => $groups->count(),
                'potential_saved_setups' => $groups->sum('potential_saved_setups'),
                'summary' => $summary,
                'groups' => $groups,
            ],
        ]);
    }

    /**
     * Return the list of workflow roles (everything except management/non-production roles)
     * so the frontend can render the role chips dynamically — any new role added in the DB
     * will appear here automatically.
     */
    public function getWorkflowRoles()
    {
        $roles = Role::whereNotIn('name', self::NON_WORKFLOW_ROLES)
            ->orderBy('name')
            ->get(['id', 'name', 'display_name']);

        return response()->json([
            'success' => true,
            'data' => $roles,
        ]);
    }

    private function sqlSoMauPhaiThay(string $alias): string
    {
        $colorCodes = "{$alias}.`color_codes`";
        $colorCount = "{$alias}.`color_count`";

        return "CASE
            WHEN NULLIF(TRIM({$colorCodes}), '') IS NOT NULL
                THEN 1 + LENGTH(TRIM({$colorCodes})) - LENGTH(REPLACE(TRIM({$colorCodes}), ' ', ''))
            ELSE {$colorCount}
        END";
    }

    private function tachMauChi(?string $colorCodes): array
    {
        return collect(explode(' ', trim((string) $colorCodes)))
            ->filter(fn ($ma) => $ma !== '')
            ->unique()
            ->sort(fn ($a, $b) => (is_numeric($a) && is_numeric($b)) ? ((int) $a <=> (int) $b) : strcmp($a, $b))
            ->values()
            ->all();
    }

    private function tongMauChi(array $colorLists): array
    {
        return collect($colorLists)
            ->flatten()
            ->filter(fn ($ma) => $ma !== '')
            ->unique()
            ->sort(fn ($a, $b) => (is_numeric($a) && is_numeric($b)) ? ((int) $a <=> (int) $b) : strcmp($a, $b))
            ->values()
            ->all();
    }
}
