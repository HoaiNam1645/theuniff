<?php

namespace App\Jobs;

use App\Constants\OrderStatus;
use App\Constants\SellerConstants;
use App\Enums\ProductCategoryType;
use App\Models\Order;
use App\Models\OrderPanel;
use App\Models\Timeline;
use App\Models\Transaction;
use App\Services\OrderPaymentTimelineService;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Contracts\Queue\ShouldBeUnique;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Exception;

class PayOrderJob implements ShouldQueue, ShouldBeUnique
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public $tries = 3;
    public $timeout = 60;
    public $backoff = [10, 30, 60]; // Retry after 10s, 30s, 60s

    protected $orderId;

    /**
     * When true, skip all eligibility gates (production flag, order status,
     * required files, credit/limit) and pay regardless. Used by the admin
     * "pay now" endpoint. Autopay always leaves this false.
     */
    protected bool $force;

    public function __construct(int $orderId, bool $force = false)
    {
        $this->orderId = $orderId;
        $this->force = $force;
    }

    /**
     * Get unique ID for job (prevent duplicate processing)
     */
    public function uniqueId(): string
    {
        return "pay-order-{$this->orderId}";
    }

    /**
     * Execute the job
     */
    public function handle(): void
    {
        $order = null;

        try {
            // Load order with seller
            $order = Order::with(['seller.profile'])->find($this->orderId);

            if (!$order) {
                Log::error('PayOrderJob: Order not found', ['order_id' => $this->orderId]);
                return;
            }

            // STEP 2.2: Check idempotency - Already paid?
            if ($order->payment_status === OrderStatus::PAYMENT_PAID) {
                Log::info('PayOrderJob: Order already paid', [
                    'order_id' => $this->orderId,
                    'ref_id' => $order->ref_id
                ]);
                return;
            }

            $seller = $order->seller;
            if (!$seller || !$seller->profile) {
                Log::error('PayOrderJob: Seller or profile not found', [
                    'order_id' => $this->orderId,
                    'seller_id' => $order->seller_id
                ]);
                $this->recordPaymentBlocked($order, 'seller or profile not found', [
                    'seller' => $order->seller_id,
                ]);
                return;
            }

            // Print-size gate: required sellers cannot be paid while a design side has no khổ (would
            // surcharge at $0). Runs for BOTH autopay and forced manual pay — deliberately NOT inside
            // the `if (!$this->force)` block below.
            if (
                $order->order_type !== \App\Enums\OrderType::TUMBLER
                && in_array((int) $order->seller_id, \App\Constants\OrderConstants::SELLER_REQUIRE_PRINT_SIZE_ON_PAY, true)
            ) {
                $missingSizes = app(\App\Services\OrderService::class)->getMissingPrintSizePositions($order);
                if (!empty($missingSizes)) {
                    Log::warning('PayOrderJob: blocked — order missing print size (khổ)', [
                        'order_id' => $this->orderId,
                        'seller_id' => $order->seller_id,
                        'missing' => $missingSizes,
                    ]);
                    $this->recordPaymentBlocked($order, 'missing print size', [
                        'missing' => $missingSizes,
                    ]);
                    return;
                }
            }

            // EMB-file gate: vi tri theu co file EMB sai (anh, link khac, khong doc duoc so mui)
            // thi KHONG thanh toan — ap dung ca autopay lan admin "pay now" (force).
            $embSai = array_merge(
                \App\Services\EmbConvService::viTriEmbSai($order),
                // Mat No Design chua co file theu: chua co gi de san xuat.
                \App\Services\EmbConvService::matNoDesignChuaCoFile($order)
            );
            if (!empty($embSai)) {
                Log::warning('PayOrderJob: blocked — invalid EMB file', [
                    'order_id' => $this->orderId,
                    'sides' => $embSai,
                ]);
                $this->recordPaymentBlocked($order, 'invalid EMB file', ['sides' => $embSai]);
                return;
            }

            // Eligibility gates (production flag, order status, required files) —
            // bypassed entirely when forced (admin manual "pay now").
            if (!$this->force) {
                // STEP 2.3: Check seller has production enabled
                if (!$seller->profile->production) {
                    Log::info('PayOrderJob: Seller does not have production enabled', [
                        'order_id' => $this->orderId,
                        'seller_id' => $seller->id
                    ]);
                    $this->recordPaymentBlocked($order, 'seller production is disabled', [
                        'seller' => $seller->username,
                    ]);
                    return;
                }

                // STEP 2.4: Check order status is valid
                if (in_array($order->fulfill_status, [OrderStatus::CANCELLED, OrderStatus::TEST_ORDER, OrderStatus::ON_HOLD, OrderStatus::CLOSED])) {
                    Log::info('PayOrderJob: Order status not eligible for payment', [
                        'order_id' => $this->orderId,
                        'status' => $order->fulfill_status
                    ]);
                    $this->recordPaymentBlocked($order, 'order status is not eligible', [
                        'status' => $order->fulfill_status,
                    ]);
                    return;
                }

                // STEP 2.4.1: Check if order has all required files (PES, DST, JSON)
                $missingFiles = $this->checkMissingFiles($order);
                if (!empty($missingFiles)) {
                    Log::info('PayOrderJob: Order missing required files', [
                        'order_id' => $this->orderId,
                        'missing_files' => $missingFiles
                    ]);
                    $this->recordPaymentBlocked($order, 'missing required files', [
                        'missing' => $missingFiles,
                    ]);
                    return;
                }
            }

            // STEP 2.5: Check credit availability
            $walletBalance = (float) $seller->profile->wallet_balance;
            $maxDebit = (float) $seller->profile->max_debit;
            $totalCost = (float) $order->total_cost;

            // Skip if total cost is zero or negative (forced pay still allows exactly zero,
            // but never a negative cost which would credit the seller).
            if ($totalCost < 0 || ($totalCost <= 0 && !$this->force)) {
                Log::info('PayOrderJob: Order total cost is zero or negative', [
                    'order_id' => $this->orderId,
                    'total_cost' => $totalCost
                ]);
                $this->recordPaymentBlocked($order, 'order total cost is zero or negative', [
                    'total_cost' => $totalCost,
                ]);
                return;
            }

            $newBalance = $walletBalance - $totalCost;

            // Check if seller has unlimited debt privilege (special accounts)
            $hasUnlimitedDebt = SellerConstants::canHaveUnlimitedDebt($seller->username);

            // Allow payment if: has enough credit OR has unlimited debt privilege
            $canPay = $hasUnlimitedDebt || ($newBalance >= -$maxDebit);

            if (!$canPay) {
                $shortage = abs($newBalance + $maxDebit);
                // Autopay stops here; a forced admin pay overrides the credit limit.
                if (!$this->force) {
                    Log::warning('PayOrderJob: Insufficient credit', [
                        'order_id' => $this->orderId,
                        'seller_id' => $seller->id,
                        'username' => $seller->username,
                        'wallet_balance' => $walletBalance,
                        'max_debit' => $maxDebit,
                        'total_cost' => $totalCost,
                        'new_balance' => $newBalance,
                        'shortage' => $shortage,
                        'has_unlimited_debt' => $hasUnlimitedDebt
                    ]);
                    $this->recordPaymentBlocked($order, 'insufficient credit', [
                        'seller' => $seller->username,
                        'wallet_balance' => $walletBalance,
                        'max_debit' => $maxDebit,
                        'total_cost' => $totalCost,
                        'shortage' => $shortage,
                    ]);
                    return;
                }
                Log::info('PayOrderJob: Forced pay despite insufficient credit', [
                    'order_id' => $this->orderId,
                    'seller_id' => $seller->id,
                    'username' => $seller->username,
                    'new_balance' => $newBalance,
                    'shortage' => $shortage,
                ]);
            }

            // Log if using unlimited debt privilege
            if ($hasUnlimitedDebt && $newBalance < -$maxDebit) {
                Log::info('PayOrderJob: Using unlimited debt privilege', [
                    'order_id' => $this->orderId,
                    'username' => $seller->username,
                    'new_balance' => $newBalance,
                    'normal_max_debit' => $maxDebit
                ]);
            }

            // STEP 3: Process payment
            $this->processPayment($order, $seller, $totalCost, $newBalance);

            // STEP 4: Chain label purchase — a freshly paid order with no shipment yet
            // gets its label bought immediately. The app:buy-label cron stays as the
            // fallback for orders this dispatch misses (e.g. queue hiccup, Shippo down).
            $this->dispatchBuyLabel($order);
        } catch (Exception $e) {
            Log::error('PayOrderJob: Failed to process payment', [
                'order_id' => $this->orderId,
                'error' => $e->getMessage(),
                'trace' => $e->getTraceAsString()
            ]);

            if ($order) {
                $this->recordPaymentBlocked($order, 'payment job failed', [
                    'error' => $e->getMessage(),
                ]);
            }

            throw $e; // Re-throw to trigger retry
        }
    }

    /**
     * Dispatch label purchase right after a successful payment. Only fires for orders
     * with no label/tracking yet and a shipping address (seller-ship / no-design);
     * BuyLabelShipEngine re-checks full eligibility itself and skips ineligible orders.
     * Failures here are logged only — payment must never be retried because of this,
     * and the app:buy-label cron remains the safety net.
     */
    protected function dispatchBuyLabel(Order $order): void
    {
        if (!empty($order->shipping_label) || !empty($order->tracking_id) || empty($order->address_1)) {
            return;
        }

        try {
            BuyLabelShipEngine::dispatch($order->id, $order->seller_id)->afterCommit();

            Log::info('PayOrderJob: Buy-label dispatched after payment', [
                'order_id' => $order->id,
                'ref_id' => $order->ref_id,
            ]);
        } catch (Exception $e) {
            Log::error('PayOrderJob: Failed to dispatch buy-label after payment', [
                'order_id' => $order->id,
                'error' => $e->getMessage(),
            ]);
        }
    }

    /**
     * Check if order is missing required files (PES, DST, JSON)
     * Returns array of missing file types, empty array if all files present
     */
    protected function checkMissingFiles(Order $order): array
    {
        $missingFiles = [];

        // Load order items with metas
        $order->load('items.metas');

        foreach ($order->items as $item) {
            $metas = $item->metas;
            // Hang theu "No Design": Lemiex tu lam design roi up PES. Truoc day duoc mien kiem
            // tra file nen don paid + len CONFIRM truoc khi co PES. Nay phai cho PES nhu hang theu khac.
            $noDesignTheu = $item->method !== ProductCategoryType::PRINT && $item->is_no_design;
            $choPesNoDesign = "Item#{$item->id}:pes (no design, waiting for PES)";

            if (!$metas || $metas->isEmpty()) {
                if ($noDesignTheu) {
                    $missingFiles[] = $choPesNoDesign;
                } elseif ($item->method !== ProductCategoryType::PRINT) {
                    $missingFiles[] = "Item#{$item->id}:design_file";
                }
                continue;
            }

            $luongEmb = \App\Services\EmbConvService::enabled();

            if ($noDesignTheu) {
                $coPes = $metas
                    ->whereIn('meta_key', ['front', 'back', 'sleeve_left', 'sleeve_right', 'neck'])
                    ->contains(fn ($meta) => !empty($meta->meta_value));
                // Luong EMB: Lemiex up EMB (da doc duoc so mui) la du, khong can PES.
                if (!$coPes && $luongEmb && \App\Services\EmbConvService::coEmbDaDoc($metas)) {
                    $coPes = true;
                }
                if (!$coPes) {
                    $missingFiles[] = $choPesNoDesign;
                    continue;
                }
            }

            // Get base keys (front, back, sleeve_left, sleeve_right, neck)
            // These are the PES file entries
            $baseKeys = $metas->whereIn('meta_key', ['front', 'back', 'sleeve_left', 'sleeve_right', 'neck'])
                ->pluck('meta_key')
                ->toArray();

            $hasDesignInput = !empty($baseKeys) || $metas
                ->filter(function ($meta) {
                    return preg_match('/^(front|back|sleeve_left|sleeve_right|neck)_(emb|pes_original)$/', $meta->meta_key)
                        && !empty($meta->meta_value);
                })
                ->isNotEmpty();

            // Luong EMB: mat chi co EMB (chua co PES) phai doc duoc so mui, neu khong phi = $0.
            if ($luongEmb && $item->method !== ProductCategoryType::PRINT) {
                $thieuSoMui = \App\Services\EmbConvService::matThieuSoMui($item->id, $metas);
                if (!empty($thieuSoMui)) {
                    array_push($missingFiles, ...$thieuSoMui);
                    continue;
                }
            }

            // Printed items can proceed without embroidery files. Embroidery items must
            // have at least one real input file (PES or EMB), not only QR/label metadata.
            if (empty($baseKeys)) {
                if ($item->method !== ProductCategoryType::PRINT && !$hasDesignInput) {
                    $missingFiles[] = "Item#{$item->id}:design_file";
                }
                continue;
            }

            // For each base key, check if ALL 3 files exist: PES, DST, JSON
            foreach ($baseKeys as $baseKey) {
                $pesEntry = $metas->where('meta_key', $baseKey)->first();
                $hasPes = $pesEntry && !empty($pesEntry->meta_value);

                $dstEntry = $metas->where('meta_key', $baseKey . '_dst')->first();
                $hasDst = $dstEntry && !empty($dstEntry->meta_value);

                $jsonEntry = $metas->where('meta_key', $baseKey . '_json')->first();
                $hasJson = $jsonEntry && !empty($jsonEntry->meta_value);

                // Must have ALL 3: PES, DST, and JSON
                if ($hasPes && !$hasDst) {
                    $missingFiles[] = "Item#{$item->id}:{$baseKey}_dst";
                }
                if ($hasPes && !$hasJson) {
                    $missingFiles[] = "Item#{$item->id}:{$baseKey}_json";
                }
                // Also check if PES itself is missing when DST or JSON exists (edge case)
                if (!$hasPes && ($hasDst || $hasJson)) {
                    $missingFiles[] = "Item#{$item->id}:{$baseKey}_pes";
                }
            }
        }

        return $missingFiles;
    }

    /**
     * Process payment with transaction safety
     */
    protected function processPayment(Order $order, $seller, float $totalCost, float $newBalance): void
    {
        DB::beginTransaction();

        try {
            // Panel flow (only present when the seller belongs to a panel). The wallet is still
            // charged at the base price; panel_amount/margin_amount only RECORD the second flow.
            $orderPanel = OrderPanel::where('order_id', $order->id)->first();
            $panelTotal = $orderPanel ? (float) $orderPanel->total_cost : null;

            // STEP 3.4: Create transaction record
            $transaction = Transaction::create([
                'seller_id' => $seller->id,
                'order_id' => $order->id,
                'amount' => -$totalCost, // Negative because deducting
                'panel_amount' => $panelTotal !== null ? -$panelTotal : null, // panel flow, same sign convention
                'margin_amount' => $panelTotal !== null ? ($totalCost - $panelTotal) : null, // = panel_amount - amount (signed)
                'remaining_balance' => $newBalance,
                'type' => 'payment',
                'status' => 'approved',
                'note' => "Pay for order ID {$order->id} (Ref: {$order->ref_id})",
            ]);

            // STEP 3.5: Update priority flag - REMOVED

            // STEP 3.6: Create timeline entry
            $timelineAction = match ($order->fulfill_status) {
                OrderStatus::NEW_ORDER => 'pay order new',
                default => "pay order {$order->fulfill_status}",
            };

            Timeline::create([
                'object' => 'order',
                'object_id' => $order->id,
                'owner_id' => null, // System action
                'action' => $timelineAction,
                'note' => "Auto-payment processed. Amount: $" . number_format($totalCost, 2) . ". New balance: $" . number_format($newBalance, 2),
            ]);

            // STEP 3.7: Update order
            $order->update([
                'payment_status' => OrderStatus::PAYMENT_PAID,
                'paid_cost' => $totalCost,
            ]);

            // Mirror paid amount onto the panel flow (records what the panel order was "paid")
            if ($orderPanel) {
                $orderPanel->update(['paid_cost' => $panelTotal]);
            }

            // Flip the SellerPartner itemized charge breakdown to paid (no-op if no charges)
            app(\App\Services\PanelOrderChargeService::class)->markPaid($order, $transaction->id);

            // STEP 3.8: Update seller wallet
            $seller->profile->update([
                'wallet_balance' => $newBalance,
            ]);

            // STEP 3.9: Commit transaction
            DB::commit();

            Log::info('PayOrderJob: Payment processed successfully', [
                'order_id' => $order->id,
                'ref_id' => $order->ref_id,
                'seller_id' => $seller->id,
                'amount' => $totalCost,
                'old_balance' => $seller->profile->wallet_balance + $totalCost,
                'new_balance' => $newBalance,
                'transaction_id' => $transaction->id,
            ]);
        } catch (Exception $e) {
            DB::rollBack();

            Log::error('PayOrderJob: Transaction failed, rolled back', [
                'order_id' => $order->id,
                'error' => $e->getMessage()
            ]);

            throw $e;
        }
    }

    private function recordPaymentBlocked(Order $order, string $reason, array $context = []): void
    {
        app(OrderPaymentTimelineService::class)->recordBlocked($order, $reason, $context);
    }

    /**
     * Handle job failure
     */
    public function failed(\Throwable $exception): void
    {
        Log::error('PayOrderJob: Job failed permanently', [
            'order_id' => $this->orderId,
            'error' => $exception->getMessage(),
            'trace' => $exception->getTraceAsString()
        ]);
    }
}
