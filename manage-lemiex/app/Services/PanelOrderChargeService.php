<?php

namespace App\Services;

use App\Constants\OrderStatus;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\OrderPanel;
use App\Models\PanelOrderCharge;
use App\Models\SellerPanel;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

/**
 * Builds the itemized charge breakdown (panel_order_charges) for a panel order — one row per
 * (order_item × cost type), each holding the base + panel + margin share. Shown only to a
 * SellerPartner. Display-only: it does NOT move money (the wallet is charged once at the total).
 */
class PanelOrderChargeService
{
    /** Cost type => human label (note). */
    private const LABELS = [
        'print' => 'Print cost',
        'shipping' => 'Shipping',
        'priority' => 'Priority fee',
        'extra_fee' => 'Extra fee',
        'embroidery_fee' => 'Embroidery fee',
        'refund_fee' => 'Refund fee',
    ];

    /**
     * Rebuild the charge rows for an order (idempotent). No-op unless the order has a panel flow.
     * status is derived from the order's payment_status so a rebuild after payment stays "paid".
     */
    public function buildForOrder(Order $order): void
    {
        try {
            $order->refresh(); // ensure latest cost columns (post-PES fees, total)

            $orderPanel = OrderPanel::where('order_id', $order->id)->first();
            if (!$orderPanel) {
                return; // not a panel order — no breakdown
            }

            $items = OrderItem::where('order_id', $order->id)->orderBy('id')->get()->values();
            $n = $items->count();
            if ($n === 0) {
                return;
            }

            $panelId = SellerPanel::where('seller_id', $order->seller_id)->where('active', true)->value('panel_id');
            $isPaid = $order->payment_status === OrderStatus::PAYMENT_PAID;
            $status = $isPaid ? PanelOrderCharge::STATUS_PAID : PanelOrderCharge::STATUS_PENDING;

            // Preserve the payment linkage across an idempotent rebuild (e.g. recalc after payment).
            $existingPaid = PanelOrderCharge::where('order_id', $order->id)
                ->where('status', PanelOrderCharge::STATUS_PAID)->first();
            $transactionId = $existingPaid?->transaction_id;
            if ($isPaid && !$transactionId) {
                $transactionId = \App\Models\Transaction::where('order_id', $order->id)
                    ->where('type', 'payment')->latest('id')->value('id');
            }
            $paidAt = $isPaid ? ($existingPaid?->paid_at ?? now()) : null;

            // Per-item PRINT: base = item.price; panel = order_panel print split by base-price weight.
            $prices = $items->map(fn($it) => (float) $it->price)->all();
            $basePrint = $prices;
            $panelPrint = $this->splitProportional((float) $orderPanel->print_cost, $prices, $n);

            // Flat (order-level) fees split evenly across items. refund stored negative (a deduction).
            // No-design fee is a silent charge: it is folded into the extra_fee bucket (no separate line)
            // so the SellerPartner breakdown does not surface it, while Σ still equals total_cost.
            $flat = [
                'shipping'       => [(float) $order->shipping_cost, (float) $orderPanel->shipping_cost],
                'extra_fee'      => [(float) $order->extra_fee + (float) $order->no_design_fee, (float) $orderPanel->extra_fee + (float) $orderPanel->no_design_fee],
                'embroidery_fee' => [(float) $order->embroidery_fee, (float) $orderPanel->embroidery_fee],
                'refund_fee'     => [-1 * (float) $order->refund_fee, -1 * (float) $orderPanel->refund_fee],
            ];

            // Priority is decided INDEPENDENTLY for base and panel: the two values come from different
            // tiers, and a total includes priority only when no PES conversion happened (embroidery
            // orders drop priority from the total post-PES). Deciding per-flow keeps Σ = total on each side.
            // $definite = everything in the total EXCEPT priority. No-design is part of the total, so it
            // must be included here too, otherwise priority detection (total ≈ definite + priority) breaks.
            $priorityBaseVal = $this->priorityIfIncluded(
                (float) $order->priority_fee,
                (float) $order->total_cost,
                (float) $order->print_cost + (float) $order->shipping_cost + (float) $order->extra_fee + (float) $order->embroidery_fee + (float) $order->no_design_fee - (float) $order->refund_fee
            );
            $priorityPanelVal = $this->priorityIfIncluded(
                (float) $orderPanel->priority_fee,
                (float) $orderPanel->total_cost,
                (float) $orderPanel->print_cost + (float) $orderPanel->shipping_cost + (float) $orderPanel->extra_fee + (float) $orderPanel->embroidery_fee + (float) $orderPanel->no_design_fee - (float) $orderPanel->refund_fee
            );
            if ($priorityBaseVal != 0.0 || $priorityPanelVal != 0.0) {
                $flat['priority'] = [$priorityBaseVal, $priorityPanelVal];
            }

            $flatBase = [];
            $flatPanel = [];
            foreach ($flat as $type => [$baseTotal, $panelTotal]) {
                $flatBase[$type] = $this->splitEven($baseTotal, $n);
                $flatPanel[$type] = $this->splitEven($panelTotal, $n);
            }

            DB::transaction(function () use ($order, $items, $panelId, $status, $paidAt, $transactionId, $basePrint, $panelPrint, $flat, $flatBase, $flatPanel) {
                PanelOrderCharge::where('order_id', $order->id)->delete();

                foreach ($items as $i => $item) {
                    $this->insertCharge($order, $item, $panelId, 'print', $basePrint[$i], $panelPrint[$i], $status, $paidAt, $transactionId);
                    foreach ($flat as $type => $_) {
                        $this->insertCharge($order, $item, $panelId, $type, $flatBase[$type][$i], $flatPanel[$type][$i], $status, $paidAt, $transactionId);
                    }
                }
            });
        } catch (\Exception $e) {
            Log::error('Failed to build panel order charges', [
                'order_id' => $order->id,
                'error' => $e->getMessage(),
            ]);
        }
    }

    /**
     * Flip all pending charges of an order to paid (called when the order's payment transaction is created).
     */
    public function markPaid(Order $order, ?int $transactionId = null): void
    {
        PanelOrderCharge::where('order_id', $order->id)
            ->where('status', PanelOrderCharge::STATUS_PENDING)
            ->update([
                'status' => PanelOrderCharge::STATUS_PAID,
                'paid_at' => now(),
                'transaction_id' => $transactionId,
            ]);
    }

    private function insertCharge(Order $order, OrderItem $item, ?int $panelId, string $type, float $base, float $panel, int $status, $paidAt, ?int $transactionId = null): void
    {
        $base = round($base, 2);
        $panel = round($panel, 2);
        if ($base == 0.0 && $panel == 0.0) {
            return; // skip empty components
        }

        PanelOrderCharge::create([
            'order_id' => $order->id,
            'order_item_id' => $item->id,
            'seller_id' => $order->seller_id,
            'panel_id' => $panelId,
            'type' => $type,
            'note' => self::LABELS[$type] ?? ucfirst(str_replace('_', ' ', $type)),
            'amount' => $base,
            'panel_amount' => $panel,
            'margin_amount' => round($panel - $base, 2),
            'status' => $status,
            'paid_at' => $paidAt,
            'transaction_id' => $transactionId,
        ]);
    }

    /**
     * Return the priority amount only when it is part of the given total (no-PES path), else 0.
     * Mirrors the pipeline which drops priority from the total of embroidery orders post-PES.
     */
    private function priorityIfIncluded(float $priority, float $total, float $definite): float
    {
        if ($priority == 0.0) {
            return 0.0;
        }
        return abs($total - ($definite + $priority)) <= abs($total - $definite) ? $priority : 0.0;
    }

    /** Split a total evenly across N items; the last item absorbs the rounding remainder. */
    private function splitEven(float $total, int $n): array
    {
        if ($n <= 0) {
            return [];
        }
        $share = round($total / $n, 2);
        $arr = array_fill(0, $n, $share);
        $arr[$n - 1] = round($total - $share * ($n - 1), 2);
        return $arr;
    }

    /** Split a total proportionally to weights; the last item absorbs the rounding remainder. */
    private function splitProportional(float $total, array $weights, int $n): array
    {
        $sumW = array_sum($weights);
        if ($sumW <= 0) {
            return $this->splitEven($total, $n);
        }
        $arr = [];
        $acc = 0.0;
        for ($i = 0; $i < $n; $i++) {
            $v = round($total * ($weights[$i] / $sumW), 2);
            $arr[$i] = $v;
            $acc += $v;
        }
        $arr[$n - 1] = round($arr[$n - 1] + ($total - $acc), 2);
        return $arr;
    }
}
