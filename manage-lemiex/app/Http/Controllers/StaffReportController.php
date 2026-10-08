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
        'HR',
        'Designer',
    ];


    public function index(Request $request)
    {
        // Normalize date range. If only date_from is provided (or date_from === date_to),
        // treat it as a single-day filter spanning the full day.
        $dateFromInput = $request->input('date_from');
        $dateToInput = $request->input('date_to');

        if ($dateFromInput && !$dateToInput) {
            $dateToInput = $dateFromInput;
        }

        $dateFrom = $dateFromInput
            ? \Carbon\Carbon::parse($dateFromInput)->startOfDay()->toDateTimeString()
            : now()->startOfDay()->toDateTimeString();
        $dateTo = $dateToInput
            ? \Carbon\Carbon::parse($dateToInput)->endOfDay()->toDateTimeString()
            : now()->endOfDay()->toDateTimeString();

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

        // Do nang theo SO MUI. Noi sang order_item_metas qua khoa `{vi_tri}_dst`
        // — do phu 99,8%. Xem App\Constants\StitchWeight de biet vi sao can.
        $bac   = StitchWeight::sqlBac('m.`switch`');
        $diem  = StitchWeight::sqlDiem('m.`switch`');

        $thongKeMui = OrderItemWorkflow::query()
            ->from('order_item_workflows as w')
            ->leftJoin('order_item_metas as m', function ($j) {
                $j->on('m.order_item_id', '=', 'w.order_item_id')
                  ->whereRaw("m.meta_key = CONCAT(w.position, '_dst')");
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

        // Do nang theo SO MAU CHI — cung khoa noi `{vi_tri}_dst` nhu so mui.
        // Truc rieng: des it mui nhung nhieu mau van bat tho thay chi lien tuc
        // (may chi ga 12 mau mot luot). Nguong: nhe <=2, vua 3-7, nang >=8.
        $bacMau = MauChi::sqlBac('m.`color_count`');
        $thongKeMau = OrderItemWorkflow::query()
            ->from('order_item_workflows as w')
            ->leftJoin('order_item_metas as m', function ($j) {
                $j->on('m.order_item_id', '=', 'w.order_item_id')
                  ->whereRaw("m.meta_key = CONCAT(w.position, '_dst')");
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

        // 2. Processing Activity Details
        // Optimize: explicit column selection
        $details = OrderItemWorkflow::query()
            ->from('order_item_workflows as w')
            ->select(['w.id', 'w.order_item_id', 'w.completed_by', 'w.completed_at', 'w.stage', 'w.position'])
            // So mau + so mui cua vi tri vua xu ly — cung dong meta `{vi_tri}_dst`
            ->addSelect(DB::raw('m.`color_count` as mau_chi, m.`switch` as so_mui'))
            ->leftJoin('order_item_metas as m', function ($j) {
                $j->on('m.order_item_id', '=', 'w.order_item_id')
                  ->whereRaw("m.meta_key = CONCAT(w.position, '_dst')");
            })
            ->whereNotNull('w.completed_by')
            ->whereBetween('w.completed_at', [$dateFrom, $dateTo])
            ->tap($applyStaffFilter)
            // Loc theo ma don (go mot phan cung khop — ma moi dai 11-12 so)
            ->when($request->filled('order_search'), function ($q) use ($request) {
                $tim = trim((string) $request->input('order_search'));
                $q->whereHas('orderItem', fn ($qq) => $qq->where('order_id', 'like', "%{$tim}%"));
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
}
