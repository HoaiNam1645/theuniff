<?php

namespace App\Http\Controllers;

use App\Enums\StockAuditAction;
use App\Enums\TransactionStatus;
use App\Enums\TransactionType;
use App\Models\ProductVariant;
use App\Models\RetailReceipt;
use App\Models\StockAuditLog;
use App\Models\Transaction;
use App\Models\User;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\URL;
use Illuminate\Validation\ValidationException;

class RetailSaleController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $user = Auth::user();
        $role = $user?->role?->name ?? $user?->role;

        $query = RetailReceipt::query()
            ->with(['items', 'creator:id,username,email'])
            ->latest('created_at');

        if (in_array($role, ['Seller', 'SellerPartner'], true)) {
            $query->where('created_by', $user->id);
        }

        if ($request->filled('order_id')) {
            $search = trim((string) $request->input('order_id'));
            $query->where('receipt_number', 'like', "%{$search}%");
        }

        if ($request->filled('variant_id')) {
            $variantId = trim((string) $request->input('variant_id'));
            $query->whereHas('items', fn ($itemQuery) => $itemQuery->where('variant_id', 'like', "%{$variantId}%"));
        }

        if ($request->filled('date_from')) {
            $query->whereDate('created_at', '>=', $request->input('date_from'));
        }

        if ($request->filled('date_to')) {
            $query->whereDate('created_at', '<=', $request->input('date_to'));
        }

        $receipts = $query->paginate(min(max((int) $request->input('per_page', 20), 1), 100));

        $data = collect($receipts->items())->map(function (RetailReceipt $receipt) {
            return [
                'id' => $receipt->id,
                'receipt_number' => $receipt->receipt_number,
                'customer_name' => $receipt->customer_name,
                'customer_phone' => $receipt->customer_phone,
                'total' => $receipt->total,
                'paid_at' => $receipt->paid_at,
                'is_paid' => $receipt->paid_at !== null,
                'created_at' => $receipt->created_at,
                'creator' => $receipt->creator ? [
                    'id' => $receipt->creator->id,
                    'username' => $receipt->creator->username,
                    'email' => $receipt->creator->email,
                ] : null,
                'items' => $receipt->items,
                'pdf_url' => URL::signedRoute('retail-sales.invoice', ['receipt' => $receipt->id]),
            ];
        });

        return response()->json([
            'status' => true,
            'data' => [
                'receipts' => $data,
                'pagination' => [
                    'current_page' => $receipts->currentPage(),
                    'last_page' => $receipts->lastPage(),
                    'per_page' => $receipts->perPage(),
                    'total' => $receipts->total(),
                ],
            ],
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'customer_name' => 'nullable|string|max:255',
            'customer_phone' => 'nullable|string|max:50',
            'items' => 'required|array|min:1|max:100',
            'items.*.variant_id' => 'required|string|max:255',
            'items.*.quantity' => 'required|integer|min:1|max:9999',
            'items.*.unit_price' => 'required|numeric|min:0|max:999999999999',
        ]);

        $requestedVariantIds = collect($validated['items'])
            ->pluck('variant_id')
            ->unique()
            ->values();

        $variants = ProductVariant::with('product')
            ->whereIn('variant_id', $requestedVariantIds)
            ->where('active', true)
            ->whereHas('product', fn ($query) => $query->where('status', true))
            ->get()
            ->keyBy('variant_id');

        $missing = $requestedVariantIds->reject(fn ($variantId) => $variants->has($variantId));
        if ($missing->isNotEmpty()) {
            throw ValidationException::withMessages([
                'items' => 'Một hoặc nhiều sản phẩm không còn hoạt động: ' . $missing->join(', '),
            ]);
        }

        $receipt = DB::transaction(function () use ($validated, $variants) {
            $receipt = RetailReceipt::create([
                'created_by' => Auth::id(),
                'customer_name' => trim((string) ($validated['customer_name'] ?? '')) ?: null,
                'customer_phone' => trim((string) ($validated['customer_phone'] ?? '')) ?: null,
                'total' => 0,
            ]);

            $total = 0;
            foreach ($validated['items'] as $item) {
                $variant = $variants->get($item['variant_id']);
                $quantity = (int) $item['quantity'];
                $unitPrice = round((float) $item['unit_price'], 2);
                $lineTotal = round($quantity * $unitPrice, 2);
                $total += $lineTotal;

                $receipt->items()->create([
                    'product_variant_id' => $variant->id,
                    'variant_id' => $variant->variant_id,
                    'product_name' => $variant->product->name,
                    'color' => $variant->color,
                    'size' => $variant->size,
                    'quantity' => $quantity,
                    'unit_price' => $unitPrice,
                    'line_total' => $lineTotal,
                ]);
            }

            $receipt->update([
                'receipt_number' => 'BL-' . now()->format('Ymd') . '-' . str_pad((string) $receipt->id, 6, '0', STR_PAD_LEFT),
                'total' => round($total, 2),
            ]);

            return $receipt->load('items');
        });

        return response()->json([
            'status' => true,
            'message' => 'Đã tạo hóa đơn bán lẻ.',
            'data' => [
                'id' => $receipt->id,
                'receipt_number' => $receipt->receipt_number,
                'total' => $receipt->total,
                'pdf_url' => URL::signedRoute('retail-sales.invoice', ['receipt' => $receipt->id]),
                'paid_at' => $receipt->paid_at,
                'is_paid' => $receipt->paid_at !== null,
            ],
        ], 201);
    }

    public function confirmPayment(RetailReceipt $receipt): JsonResponse
    {
        $paidReceipt = DB::transaction(function () use ($receipt) {
            $lockedReceipt = RetailReceipt::query()
                ->with('items')
                ->lockForUpdate()
                ->findOrFail($receipt->id);

            if ($lockedReceipt->paid_at !== null) {
                return $lockedReceipt;
            }

            $requiredByVariant = $lockedReceipt->items
                ->groupBy('product_variant_id')
                ->map(fn ($items) => (int) $items->sum('quantity'))
                ->sortKeys();

            if ($requiredByVariant->contains(fn ($quantity, $variantId) => !$variantId || $quantity <= 0)) {
                throw ValidationException::withMessages([
                    'items' => 'Hóa đơn có sản phẩm không hợp lệ, không thể xác nhận thanh toán.',
                ]);
            }

            $variants = ProductVariant::query()
                ->whereIn('id', $requiredByVariant->keys())
                ->lockForUpdate()
                ->get()
                ->keyBy('id');

            foreach ($requiredByVariant as $variantId => $requiredQuantity) {
                $variant = $variants->get((int) $variantId);
                if (!$variant) {
                    throw ValidationException::withMessages([
                        'items' => "Không tìm thấy sản phẩm trong kho (ID: {$variantId}).",
                    ]);
                }

                if ((int) $variant->stock < $requiredQuantity) {
                    throw ValidationException::withMessages([
                        'stock' => sprintf(
                            '%s - %s - %s chỉ còn %s, cần %s.',
                            $variant->style ?: $variant->variant_id,
                            $variant->color ?: '-',
                            $variant->size ?: '-',
                            number_format((int) $variant->stock),
                            number_format($requiredQuantity)
                        ),
                    ]);
                }
            }

            foreach ($requiredByVariant as $variantId => $requiredQuantity) {
                $variant = $variants->get((int) $variantId);
                $beforeQuantity = (int) $variant->stock;
                $afterQuantity = $beforeQuantity - $requiredQuantity;

                $variant->update(['stock' => $afterQuantity]);

                StockAuditLog::create([
                    'product_variant_id' => $variant->variant_id,
                    'user_id' => Auth::id(),
                    'action' => StockAuditAction::DECREASE,
                    'before_quantity' => $beforeQuantity,
                    'after_quantity' => $afterQuantity,
                    'reason' => "Retail sale {$lockedReceipt->receipt_number} payment confirmed",
                    'metadata' => [
                        'retail_receipt_id' => $lockedReceipt->id,
                        'receipt_number' => $lockedReceipt->receipt_number,
                        'quantity' => $requiredQuantity,
                    ],
                ]);
            }

            $operator = User::query()->with('profile')->findOrFail(Auth::id());
            $transactionOwner = $lockedReceipt->created_by
                ? User::query()->with('profile')->find($lockedReceipt->created_by)
                : null;
            $transactionOwner ??= $operator;

            $transaction = Transaction::create([
                'seller_id' => $transactionOwner->id,
                'order_id' => null,
                'amount' => $lockedReceipt->total,
                'fee' => 0,
                'remaining_balance' => (float) ($transactionOwner->profile?->wallet_balance ?? 0),
                'type' => TransactionType::DEPOSIT,
                'status' => TransactionStatus::APPROVED,
                'note' => "Retail sale payment {$lockedReceipt->receipt_number}",
                'approved_by' => $operator->id,
                'transaction_id' => "RETAIL-{$lockedReceipt->receipt_number}",
            ]);

            $lockedReceipt->update([
                'paid_at' => now(),
                'paid_by' => $operator->id,
                'paid_transaction_id' => $transaction->id,
            ]);

            return $lockedReceipt->fresh('items');
        }, 3);

        return response()->json([
            'status' => true,
            'message' => 'Đã xác nhận thanh toán, trừ kho và tạo giao dịch.',
            'data' => [
                'id' => $paidReceipt->id,
                'receipt_number' => $paidReceipt->receipt_number,
                'total' => $paidReceipt->total,
                'pdf_url' => URL::signedRoute('retail-sales.invoice', ['receipt' => $paidReceipt->id]),
                'paid_at' => $paidReceipt->paid_at,
                'is_paid' => true,
                'transaction_id' => $paidReceipt->paid_transaction_id,
            ],
        ]);
    }

    public function invoice(RetailReceipt $receipt)
    {
        $receipt->load('items');
        $paperHeight = max(500, 410 + ($receipt->items->count() * 72));

        return Pdf::loadView('retail-sales.invoice', compact('receipt'))
            ->setPaper([0, 0, 226.77, $paperHeight])
            ->stream($receipt->receipt_number . '.pdf');
    }
}
