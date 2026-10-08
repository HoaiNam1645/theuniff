<?php

namespace App\Services;

use App\Enums\ProductCategoryType;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\OrderPanel;
use App\Models\ProductVariant;
use App\Models\SellerPanel;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Exception;

class OrderPricingService
{
    /**
     * Calculate and update order pricing
     */
    public function calculateOrderPricing(Order $order, int $tier): array
    {
        try {
            DB::beginTransaction();

            $totalPrintCost = 0;
            $items = OrderItem::where('order_id', $order->id)->get();

            // Calculate print cost for each item
            foreach ($items as $item) {
                $itemCost = $this->calculateItemPrintCost($item, $tier);

                // Update item price
                $item->update(['price' => $itemCost]);

                $totalPrintCost += $itemCost;
            }

            // Calculate shipping cost
            $shippingCost = $this->calculateShippingCost($order, $items->first(), $tier);

            // Calculate priority fee
            $priorityFee = $this->calculatePriorityFee($order, $tier);

            // Preserve any no-design fee already stored (computed at creation from is_no_design flags).
            // This method has no line_items, so no-design cannot be recomputed here — keep the column.
            $noDesignFee = (float) $order->no_design_fee;

            // Calculate total
            $totalCost = $totalPrintCost + $shippingCost + $priorityFee + $noDesignFee;

            // Validate pricing
            if ($totalCost <= 0 || $totalPrintCost <= 0) {
                Log::warning('Invalid pricing calculated', [
                    'order_id' => $order->id,
                    'total_cost' => $totalCost,
                    'print_cost' => $totalPrintCost
                ]);
            }

            // Update order (no-design has no post-PES fees; reset them so the columns stay
            // consistent with total = print + shipping + priority, e.g. on recalc of an old order).
            // no_design_fee is intentionally NOT reset — it is preserved across a recalc.
            $order->update([
                'print_cost' => $totalPrintCost,
                'shipping_cost' => $shippingCost,
                'total_cost' => $totalCost,
                'extra_fee' => 0.00,
                'refund_fee' => 0.00,
                'embroidery_fee' => 0.00
            ]);

            DB::commit();

            return [
                'success' => true,
                'print_cost' => $totalPrintCost,
                'shipping_cost' => $shippingCost,
                'total_cost' => $totalCost
            ];
        } catch (Exception $e) {
            DB::rollBack();
            Log::error('Failed to calculate pricing', [
                'order_id' => $order->id,
                'error' => $e->getMessage()
            ]);

            return [
                'success' => false,
                'error' => $e->getMessage()
            ];
        }
    }

    /**
     * Calculate print cost for single item (NO DESIGN = base cost only)
     */
    protected function calculateItemPrintCost(OrderItem $item, int $tier): float
    {
        $variant = ProductVariant::with('priceVariants')
            ->where('variant_id', $item->variant_id)
            ->first();

        if (!$variant) {
            Log::warning('Product variant not found', [
                'variant_id' => $item->variant_id,
                'order_item_id' => $item->id
            ]);
            return 0;
        }

        // Get base cost based on tier and this item's decoration channel
        $baseCost = $this->getBaseCostByTier($variant, $tier, $item->method);

        // For NO DESIGN: only base cost × quantity
        // No two-side fee, no sleeve fee, no special design fee
        return round($baseCost * $item->quantity, 2);
    }

    /**
     * Look up one tier price row for a decoration channel.
     *
     * Prices are keyed by (variant, tier, type, method) — the same garment can cost
     * one amount embroidered and another printed. There is deliberately NO fallback
     * to the other channel: a missing base_cost is caught up-front by
     * OrderController::assertVariantsPricedForTier(), which rejects the order rather
     * than let it through at a silently wrong price.
     *
     * @param  string|array  $type  One type, or several in preference order.
     */
    protected function priceRow(ProductVariant $variant, int $tier, $type, string $method)
    {
        return $variant->priceVariants
            ->where('tier_id', $tier)
            ->where('method', $method)
            ->whereIn('type', (array) $type)
            ->first();
    }

    /**
     * Get base cost based on seller tier and decoration channel
     */
    protected function getBaseCostByTier(ProductVariant $variant, int $tier, string $method): float
    {
        // Tier mapping: 0=Silver, 1=Gold, 2=Platinum, 3=Diamond
        $baseCostPrice = $this->priceRow($variant, $tier, 'base_cost', $method);

        if ($baseCostPrice) {
            return $baseCostPrice->price;
        }

        // Fallback to supplier price
        return $variant->supplier_price ?? 0;
    }

    /**
     * Calculate shipping cost
     */
    protected function calculateShippingCost(Order $order, ?OrderItem $firstItem, int $tier): float
    {
        // Seller CO tu mang label toi hay khong.
        //
        // Doc tu `shipping_flow` — su that ghi luc TAO DON. Truoc day dong nay
        // la `!empty($order->shipping_label)`, tuc doan nguoc tu cho co label
        // hay khong. Phep doan do hong khi CHINH MINH mua label o Shippo: cot
        // shipping_label duoc dien, lan tinh gia ke tiep hieu nham thanh seller
        // tu lo ship va thu 0.50 thay vi cuoc that. Don 8376 tut tu 33.98
        // xuong 27.48 dung theo duong nay.
        //
        // Don cu chua kip backfill (shipping_flow = NULL) thi lui ve cach doan
        // cu de khong doi hanh vi ngoai y muon.
        $isTikTokShipping = $order->shipping_flow !== null
            ? $order->shipping_flow === Order::FLOW_SELLER_PROVIDED
            : !empty($order->shipping_label);

        if (!$firstItem) {
            return 0;
        }

        $variant = ProductVariant::with('priceVariants')
            ->where('variant_id', $firstItem->variant_id)
            ->first();

        if (!$variant) {
            return 0;
        }

        // Shipping is priced per channel too, keyed off the first item's channel.
        $method = $firstItem->method;

        if ($isTikTokShipping) {
            // TikTok shipping: NO additional items cost, only base shipping
            // Get TikTok shipping price from database
            $tiktokShipping = $this->priceRow($variant, $tier, 'tiktok_shipping', $method);

            if ($tiktokShipping) {
                return round($tiktokShipping->price, 2);
            }

            // Fallback to fixed rates from documentation (Bước 11.2.3)
            return match ($tier) {
                3 => 0.75, // Diamond
                2 => 0.50, // Platinum
                1 => 0.50, // Gold
                default => 0.50 // Silver
            };
        }

        // Seller shipping: Base shipping + Additional items cost
        $sellerShipping = $this->priceRow($variant, $tier, 'seller_shipping', $method);

        $baseShipping = $sellerShipping ? $sellerShipping->price : 0;

        // Calculate additional items cost (SELLER SHIP logic)
        $items = OrderItem::with('productVariant')->where('order_id', $order->id)->get();
        $additionalCost = 0;

        foreach ($items as $index => $item) {
            // Skip first item (index 0) - only base shipping
            if ($index === 0) {
                continue;
            }

            // Get variant to check style
            $itemVariant = ProductVariant::where('variant_id', $item->variant_id)->first();
            if (!$itemVariant) {
                continue;
            }

            // Determine rate based on style
            // T-Shirt variants are cheaper, others (Hoodie, Sweatshirt) are more expensive
            $rate = (stripos($itemVariant->style, 'T-Shirt') !== false ||
                stripos($itemVariant->style, 'Tee') !== false) ? 2 : 3;

            // Calculate: rate × quantity for each additional item
            $additionalCost += $rate * $item->quantity;
        }

        return round($baseShipping + $additionalCost, 2);
    }

    /**
     * Calculate priority fee
     */
    protected function calculatePriorityFee(Order $order, int $tier): float
    {
        // Check fulfillment_priority column
        // Allow 'high', 'urgent', 'priority' (covering DB enum and migration variances)
        if ($order->fulfillment_priority !== 'priority') {
            return 0;
        }

        // Get first item to access variant pricing
        $firstItem = OrderItem::where('order_id', $order->id)->first();
        if (!$firstItem) {
            return 0;
        }

        $variant = ProductVariant::with('priceVariants')
            ->where('variant_id', $firstItem->variant_id)
            ->first();

        if (!$variant) {
            return 0;
        }

        $priorityFee = $this->priceRow($variant, $tier, 'priority_shipping', $firstItem->method);

        return $priorityFee ? $priorityFee->price : 0;
    }

    /**
     * Calculate and update order pricing WITH DESIGN (for LABEL SHIP)
     */
    public function calculateOrderPricingWithDesign(Order $order, int $tier, array $lineItems): array
    {
        try {
            DB::beginTransaction();

            $totalPrintCost = 0;
            $items = OrderItem::with('metas')->where('order_id', $order->id)->get();

            // Calculate print cost for each item
            foreach ($items as $item) {
                // Find corresponding line item to get print_files
                $lineItem = collect($lineItems)->firstWhere('variant_id', $item->variant_id);
                $printFiles = $lineItem['print_files'] ?? [];

                $itemCost = $this->calculateItemPrintCostWithDesign($item, $tier, $printFiles);

                // Update item price
                $item->update(['price' => $itemCost]);

                $totalPrintCost += $itemCost;
            }

            // Calculate shipping cost
            $shippingCost = $this->calculateShippingCost($order, $items->first(), $tier);

            // Calculate priority fee
            $priorityFee = $this->calculatePriorityFee($order, $tier);

            // No-design fee: known fully at stage-1 from the payload's is_no_design flags.
            $noDesignFee = $this->calculateNoDesignFee($lineItems, $tier);

            // Calculate total (will be adjusted later after PES conversion; no-design is kept across that)
            $totalCost = $totalPrintCost + $shippingCost + $priorityFee + $noDesignFee;

            // Validate pricing
            if ($totalCost <= 0 || $totalPrintCost <= 0) {
                Log::warning('Invalid pricing calculated', [
                    'order_id' => $order->id,
                    'total_cost' => $totalCost,
                    'print_cost' => $totalPrintCost
                ]);
            }

            // Update order
            $order->update([
                'print_cost' => $totalPrintCost,
                'shipping_cost' => $shippingCost,
                'total_cost' => $totalCost,
                'no_design_fee' => $noDesignFee,
                'extra_fee' => 0.00, // Will be updated after PES conversion
                'refund_fee' => 0.00 // Will be updated after PES conversion
            ]);

            DB::commit();

            return [
                'success' => true,
                'print_cost' => $totalPrintCost,
                'shipping_cost' => $shippingCost,
                'total_cost' => $totalCost
            ];
        } catch (Exception $e) {
            DB::rollBack();
            Log::error('Failed to calculate pricing with design', [
                'order_id' => $order->id,
                'error' => $e->getMessage()
            ]);

            return [
                'success' => false,
                'error' => $e->getMessage()
            ];
        }
    }

    /**
     * Re-price an existing DESIGN order (label-ship / seller-ship) exactly like creation,
     * using the seller's CURRENT tier and the design data already stored on the order.
     *
     * Reconstructs each item's print_files (side + selected print size) from order_item_metas,
     * recomputes base + sides + sleeve + print-size + special per item and the shipping cost,
     * then re-derives the stitch-based fees (extra/refund/embroidery) and the authoritative total
     * via recalculateOrderFees — mirroring exactly the end-state a created order reaches.
     *
     * Notes:
     *  - no_design_fee is preserved (kept by recalculateOrderFees) — same as the base recalc.
     *  - priority_fee is intentionally not added to the total here, matching the creation flow.
     *  - This updates order/item pricing only; it does NOT touch wallet/paid_cost/transactions.
     */
    public function recalculatePricingWithDesignFromState(Order $order, int $tier): array
    {
        $sideKeys = ['front', 'back', 'sleeve_left', 'sleeve_right', 'neck', 'special_design'];

        try {
            DB::beginTransaction();

            $items = OrderItem::with('metas')->where('order_id', $order->id)->get();
            $totalPrintCost = 0;

            foreach ($items as $item) {
                // Rebuild print_files: one entry per design side, carrying its selected print size.
                $sides = [];
                foreach ($item->metas as $meta) {
                    $base = preg_replace('/_emb$/', '', $meta->meta_key);
                    if (!in_array($base, $sideKeys, true)) {
                        continue;
                    }
                    if (!isset($sides[$base])) {
                        $sides[$base] = ['key' => $base, 'size' => $meta->print_size];
                    } elseif (empty($sides[$base]['size']) && !empty($meta->print_size)) {
                        $sides[$base]['size'] = $meta->print_size;
                    }
                }
                $printFiles = array_values($sides);

                $itemCost = $this->calculateItemPrintCostWithDesign($item, $tier, $printFiles);
                $item->update(['price' => $itemCost]);
                $totalPrintCost += $itemCost;
            }

            $shippingCost = $this->calculateShippingCost($order, $items->first(), $tier);

            // print_cost/shipping set here; total is overwritten authoritatively by recalculateOrderFees below.
            $order->update([
                'print_cost' => $totalPrintCost,
                'shipping_cost' => $shippingCost,
            ]);

            DB::commit();
        } catch (Exception $e) {
            DB::rollBack();
            Log::error('Failed to recalculate design pricing', [
                'order_id' => $order->id,
                'error' => $e->getMessage(),
            ]);

            return ['success' => false, 'error' => $e->getMessage()];
        }

        // Re-derive stitch-based fees (extra/refund/embroidery) from existing DST metas at the current
        // tier, which also sets total = print + shipping + extra + embroidery + no_design - refund.
        app(\App\Services\OrderProcessingService::class)
            ->recalculateOrderFees($order, app(\App\Services\FeeCalculationService::class), $tier);
        $order->refresh();

        return [
            'success' => true,
            'print_cost' => (float) $order->print_cost,
            'shipping_cost' => (float) $order->shipping_cost,
            'total_cost' => (float) $order->total_cost,
        ];
    }

    /**
     * Calculate print cost for single item WITH DESIGN
     */
    protected function calculateItemPrintCostWithDesign(OrderItem $item, int $tier, array $printFiles): float
    {
        $variant = ProductVariant::with('priceVariants')
            ->where('variant_id', $item->variant_id)
            ->first();

        if (!$variant) {
            Log::warning('Product variant not found', [
                'variant_id' => $item->variant_id,
                'order_item_id' => $item->id
            ]);
            return 0;
        }

        // Get base cost for this item's decoration channel
        $method = $item->method;
        $baseCost = $this->getBaseCostByTier($variant, $tier, $method);

        // Count design positions
        $itemMetasCount = 0; // front/back count
        $checkSleeveCount = 0; // sleeve count
        $checkSpecialCount = 0; // special design count

        foreach ($printFiles as $file) {
            $key = $file['key'] ?? '';

            if (in_array($key, ['front', 'back'])) {
                $itemMetasCount++;
            } elseif (in_array($key, ['sleeve_left', 'sleeve_right'])) {
                $checkSleeveCount++;
            } elseif ($key === 'special_design') {
                $checkSpecialCount++;
            }
        }

        // Calculate two-side fee (only if has both front AND back)
        $twoSideCost = 0;
        if ($itemMetasCount == 2) {
            // Try 'back' first, fallback to 'two_side_print'
            $twoSidePrice = $this->priceRow($variant, $tier, ['back', 'two_side_print'], $method);
            $twoSideCost = $twoSidePrice ? $twoSidePrice->price : 0;
        }

        // Calculate sleeve fee
        $sleeveCost = 0;
        if ($checkSleeveCount > 0) {
            // Try specific sleeve types first, fallback to generic 'sleeve_print'
            foreach ($printFiles as $file) {
                $key = $file['key'] ?? '';
                if (in_array($key, ['sleeve_left', 'sleeve_right'])) {
                    // Try specific type first (sleeve_left, sleeve_right)
                    $sleevePrice = $this->priceRow($variant, $tier, $key, $method);

                    // Fallback to generic 'sleeve_print'
                    if (!$sleevePrice) {
                        $sleevePrice = $this->priceRow($variant, $tier, 'sleeve_print', $method);
                    }

                    if ($sleevePrice) {
                        $sleeveCost += $sleevePrice->price;
                    }
                }
            }
        }

        // Calculate special design fee
        $specialCost = 0;
        if ($checkSpecialCount > 0) {
            // Try 'special' first, fallback to 'special_design'
            $specialPrice = $this->priceRow($variant, $tier, ['special', 'special_design'], $method);
            $specialCost = $specialPrice ? ($specialPrice->price * $item->quantity) : 0;
        }

        // Calculate print size price: each side may select a size (e.g. "4.72 × 4.72 in"),
        // priced per (tier, product, size, garment size) and charged per item quantity (folded into print cost).
        // Khổ is an embroidery-only surcharge — a printed item is never charged for it.
        $feeService = app(FeeCalculationService::class);
        $sizeCost = 0;
        $sellerId = $item->order?->seller_id;
        $forcedSize = $method === ProductCategoryType::PRINT
            ? null
            : ($sellerId
                ? (\App\Constants\OrderConstants::SELLER_FORCED_PRINT_SIZE[$sellerId] ?? null)
                : null);
        if ($method === ProductCategoryType::PRINT) {
            $sizeCost = 0;
        } elseif ($forcedSize !== null) {
            // Forced print size sellers (e.g. 43): the khổ is charged ONCE per item — for the
            // main (front) design only. Sleeves/back never add a separate khổ fee, and the
            // forced size overrides whatever per-side size was selected/stored.
            $sizeCost = $feeService->calPrintSizeFee($tier, $forcedSize, $variant->size ?? null, $variant->product_id ?? null);
        } else {
            // Normal: each design side may carry its own selected print size.
            foreach ($printFiles as $file) {
                $sizeCost += $feeService->calPrintSizeFee($tier, $file['size'] ?? null, $variant->size ?? null, $variant->product_id ?? null);
            }
        }

        // Total cost
        $totalCost = ($baseCost + $twoSideCost + $sleeveCost + $sizeCost) * $item->quantity + $specialCost;

        Log::info('Item print cost calculated with design', [
            'order_item_id' => $item->id,
            'base_cost' => $baseCost,
            'two_side_cost' => $twoSideCost,
            'sleeve_cost' => $sleeveCost,
            'special_cost' => $specialCost,
            'size_cost' => $sizeCost,
            'quantity' => $item->quantity,
            'total_cost' => $totalCost
        ]);

        return round($totalCost, 2);
    }

    /**
     * Calculate the order-level no-design fee from the create payload's line items.
     *
     * No-design is charged per no-design side per quantity unit: for each line item it counts how many
     * print_files have is_no_design = true, then adds amount(tier) × quantity × noDesignSides. Depends
     * ONLY on the payload (is_no_design flags) + tier, so it is fully known at stage-1 pricing and
     * does not need PES conversion. Returns 0 when the tier has no no-design fee configured.
     *
     * @param array $lineItems The create payload line_items (carrying print_files + quantity).
     * @param int $tier The tier to price at (base tier or panel tier).
     */
    protected function calculateNoDesignFee(array $lineItems, int $tier): float
    {
        $amount = app(FeeCalculationService::class)->calNoDesignFee($tier);
        if ($amount <= 0) {
            return 0.00;
        }

        $total = 0.0;
        foreach ($lineItems as $lineItem) {
            $quantity = (int) ($lineItem['quantity'] ?? 0);

            $noDesignSides = 0;
            foreach (($lineItem['print_files'] ?? []) as $file) {
                if (!empty($file['is_no_design'])) {
                    $noDesignSides++;
                }
            }

            $total += $amount * $quantity * $noDesignSides;
        }

        return round($total, 2);
    }

    /**
     * Build (or refresh) the panel pricing flow for an order.
     *
     * Mirrors the base pricing pipeline but at the seller's panel tier, writing the
     * result to `order_panels` instead of `orders`/`order_items`. The base flow on
     * the order and the per-item prices are left untouched.
     *
     * Pass $lineItems (the create payload carrying print_files) to price WITH DESIGN,
     * or null to price NO DESIGN (base cost only). Returns null when the seller has no
     * active panel — i.e. there is no second flow to build.
     *
     * This mirrors the BASE stage-1 pricing exactly: total = print + shipping + priority,
     * with extra_fee / refund_fee reset to 0. The post-PES fees (extra/refund/embroidery)
     * are filled afterwards by OrderProcessingService::applyPanelConvertFees(). paid_cost and
     * embroidery_fee are preserved across a refresh (not listed in the update payload).
     */
    public function buildOrderPanel(Order $order, ?array $lineItems = null): ?array
    {
        $sellerPanel = SellerPanel::where('seller_id', $order->seller_id)
            ->where('active', true)
            ->first();

        if (!$sellerPanel) {
            return null;
        }

        $panelTier = $sellerPanel->panel_tier_id;

        try {
            $items = OrderItem::with('metas')->where('order_id', $order->id)->get();

            $totalPrintCost = 0;
            foreach ($items as $item) {
                if ($lineItems !== null) {
                    $lineItem = collect($lineItems)->firstWhere('variant_id', $item->variant_id);
                    $printFiles = $lineItem['print_files'] ?? [];
                    $totalPrintCost += $this->calculateItemPrintCostWithDesign($item, $panelTier, $printFiles);
                } else {
                    $totalPrintCost += $this->calculateItemPrintCost($item, $panelTier);
                }
            }

            $shippingCost = $this->calculateShippingCost($order, $items->first(), $panelTier);
            $priorityFee = $this->calculatePriorityFee($order, $panelTier);

            // No-design fee at the PANEL tier. With line_items, recompute from is_no_design flags; without
            // them (no-design / recalc), preserve the value already stored on the panel row.
            if ($lineItems !== null) {
                $noDesignFee = $this->calculateNoDesignFee($lineItems, $panelTier);
            } else {
                $noDesignFee = (float) (OrderPanel::where('order_id', $order->id)->value('no_design_fee') ?? 0);
            }

            // Mirror base stage-1: total = print + shipping + priority + no-design, extra/refund reset to 0.
            $totalCost = $totalPrintCost + $shippingCost + $priorityFee + $noDesignFee;

            $orderPanel = OrderPanel::updateOrCreate(
                ['order_id' => $order->id],
                [
                    'seller_panel_id' => $sellerPanel->id,
                    'print_cost' => $totalPrintCost,
                    'shipping_cost' => $shippingCost,
                    'priority_fee' => $priorityFee,
                    'extra_fee' => 0.00,
                    'refund_fee' => 0.00,
                    'no_design_fee' => $noDesignFee,
                    'total_cost' => $totalCost,
                ]
            );

            Log::info('Built order panel (stage-1)', [
                'order_id' => $order->id,
                'panel_tier' => $panelTier,
                'print_cost' => $totalPrintCost,
                'shipping_cost' => $shippingCost,
                'priority_fee' => $priorityFee,
                'total_cost' => $totalCost,
            ]);

            return [
                'success' => true,
                'order_panel_id' => $orderPanel->id,
                'print_cost' => $totalPrintCost,
                'shipping_cost' => $shippingCost,
                'priority_fee' => $priorityFee,
                'total_cost' => $totalCost,
            ];
        } catch (Exception $e) {
            Log::error('Failed to build order panel pricing', [
                'order_id' => $order->id,
                'error' => $e->getMessage(),
            ]);

            return [
                'success' => false,
                'error' => $e->getMessage(),
            ];
        }
    }
}
