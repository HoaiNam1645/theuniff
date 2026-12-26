<?php

namespace App\Services;

use App\Constants\HttpCode;
use App\Constants\TransactionConstants;
use App\Enums\TransactionStatus;
use App\Enums\TransactionType;
use App\Enums\UserRole;
use App\Models\Order;
use App\Models\Panel;
use App\Models\PanelOrderCharge;
use App\Models\SellerPanel;
use App\Models\Transaction;
use App\Models\User;
use App\Models\UserProfile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\URL;
use Exception;

class TransactionService
{
    private function walletManagerRoleNames(): array
    {
        return [
            UserRole::all()[UserRole::ADMIN],
            UserRole::all()[UserRole::FINANCE],
            UserRole::all()[UserRole::HR],
            UserRole::all()[UserRole::ACCOUNTANT],
        ];
    }

    private function isWalletManagerRole(?string $roleName): bool
    {
        return in_array($roleName, $this->walletManagerRoleNames(), true);
    }

    /**
     * Admin-only wallet adjustment recorded as an approved transaction.
     * The submitted amount is always a positive magnitude; payment is stored
     * as a negative amount while deposit/refund are stored as positive amounts.
     */
    public function createManualTransaction(array $data, User $admin): array
    {
        try {
            return DB::transaction(function () use ($data, $admin) {
                $seller = User::with('role')->lockForUpdate()->find($data['seller_id']);
                if (!$seller || !in_array($seller->role->name ?? null, UserRole::sellerRoleNames(), true)) {
                    return [
                        'success' => false,
                        'code' => HttpCode::BAD_REQUEST,
                        'message' => 'Selected user is not a Seller',
                    ];
                }

                $profile = UserProfile::where('user_id', $seller->id)->lockForUpdate()->first();
                if (!$profile) {
                    return [
                        'success' => false,
                        'code' => HttpCode::NOT_FOUND,
                        'message' => 'Seller profile not found',
                    ];
                }

                $order = null;
                if (!empty($data['order_id'])) {
                    $order = Order::lockForUpdate()->find($data['order_id']);
                    if (!$order || (int) $order->seller_id !== (int) $seller->id) {
                        return [
                            'success' => false,
                            'code' => HttpCode::BAD_REQUEST,
                            'message' => 'Order does not belong to the selected Seller',
                        ];
                    }
                }

                $amount = round(abs((float) $data['amount']), 2);
                $signedAmount = $data['type'] === TransactionType::PAYMENT ? -$amount : $amount;
                $oldBalance = (float) ($profile->wallet_balance ?? 0);
                $newBalance = round($oldBalance + $signedAmount, 2);

                $profile->update(['wallet_balance' => $newBalance]);

                do {
                    $transactionId = 'MANUAL-' . now()->format('YmdHis') . '-' . strtoupper(bin2hex(random_bytes(3)));
                } while (Transaction::withTrashed()->where('transaction_id', $transactionId)->exists());

                $transaction = Transaction::create([
                    'seller_id' => $seller->id,
                    'order_id' => $order?->id,
                    'transaction_id' => $transactionId,
                    'type' => $data['type'],
                    'amount' => $signedAmount,
                    'panel_amount' => null,
                    'margin_amount' => null,
                    'fee' => 0,
                    'remaining_balance' => $newBalance,
                    'status' => TransactionStatus::APPROVED,
                    'note' => trim($data['note']),
                    'approved_by' => $admin->id,
                ]);

                Log::info('Admin created manual wallet transaction', [
                    'admin_id' => $admin->id,
                    'transaction_id' => $transaction->id,
                    'seller_id' => $seller->id,
                    'order_id' => $order?->id,
                    'type' => $data['type'],
                    'amount' => $signedAmount,
                    'old_balance' => $oldBalance,
                    'new_balance' => $newBalance,
                    'note' => trim($data['note']),
                ]);

                return [
                    'success' => true,
                    'data' => $transaction->load(['seller:id,username,email', 'order:id,order_stt,ref_id,store_id', 'order.store:id,name']),
                ];
            });
        } catch (Exception $e) {
            Log::error('Failed to create manual wallet transaction', [
                'admin_id' => $admin->id,
                'seller_id' => $data['seller_id'] ?? null,
                'error' => $e->getMessage(),
                'trace' => $e->getTraceAsString(),
            ]);

            return [
                'success' => false,
                'error' => $e->getMessage(),
            ];
        }
    }

    /**
     * Get transactions list with pagination and filters
     */
    public function getTransactionsList(array $params, User $currentUser): array
    {
        try {
            $userRole = $currentUser->role->name ?? null;

            // A SellerPartner (panel leader) sees the ITEMIZED charge breakdown of their panel's
            // orders instead of lump transaction rows.
            if ($userRole === \App\Models\Panel::partnerRoleName()) {
                return $this->getPartnerCharges($params, $currentUser);
            }

            // Is the viewer a panel seller? Drives the panel Amount/Balance columns on the frontend.
            $isPanel = false;
            if ($userRole === UserRole::all()[UserRole::SELLER]) {
                $isPanel = SellerPanel::where('seller_id', $currentUser->id)->where('active', true)->exists();
            }

            // Pagination
            $perPage = $params['per_page'] ?? TransactionConstants::DEFAULT_PER_PAGE;
            $page = $params['page'] ?? TransactionConstants::DEFAULT_PAGE;

            // Running panel balance per row: cumulative panel_amount up to and including this
            // transaction (per seller, ordered by time). Used for the panel seller's "Balance" column.
            $panelBalanceExpr = DB::raw(
                '(SELECT COALESCE(SUM(t2.panel_amount), 0) FROM transactions t2 '
                . 'WHERE t2.seller_id = transactions.seller_id AND t2.deleted_at IS NULL '
                . 'AND (t2.created_at < transactions.created_at '
                . 'OR (t2.created_at = transactions.created_at AND t2.id <= transactions.id))) as panel_balance'
            );

            // Build query with eager loading.
            // NOTE: panel_amount/margin_amount MUST be in this explicit select() — once select()
            // is set, the columns passed to paginate() are ignored, so they cannot be added there.
            $query = Transaction::query()
                ->with([
                    'seller:id,username,email',
                    'order:id,order_stt,ref_id,store_id',
                    'order.store:id,name',
                    'retailReceiptPayment:id,paid_transaction_id,receipt_number,customer_name,customer_phone',
                ])
                ->select([
                    'id',
                    'seller_id',
                    'order_id',
                    'transaction_id',
                    'type',
                    'type_surcharge',
                    'amount',
                    'panel_amount',
                    'margin_amount',
                    'fee',
                    'remaining_balance',
                    'status',
                    'note',
                    'created_at',
                ])
                ->addSelect($panelBalanceExpr);

            // Role-based filtering. Seller: own only. SellerPartner (panel leader): all sellers
            // in their panel. Wallet managers: all (null = no restriction).
            $visibleSellerIds = \App\Models\Panel::visibleSellerIdsFor($currentUser);
            if ($visibleSellerIds !== null) {
                $query->whereIn('seller_id', $visibleSellerIds);
            }

            // Seller filter (wallet managers only)
            if (
                $this->isWalletManagerRole($userRole)
                && !empty($params['seller_id'])
            ) {
                $query->where('seller_id', $params['seller_id']);
            }

            // Date range filter
            if (!empty($params['date_from'])) {
                $query->whereDate('created_at', '>=', $params['date_from']);
            }
            if (!empty($params['date_to'])) {
                $query->whereDate('created_at', '<=', $params['date_to']);
            }

            // Type filter
            if (!empty($params['type'])) {
                $query->where('type', $params['type']);
            }

            if (($params['source'] ?? null) === 'retail_sale') {
                $query->whereHas('retailReceiptPayment');
            }

            // Status filter
            if (!empty($params['status'])) {
                $query->where('status', $params['status']);
            }

            if (!empty($params['order_id'])) {
                $query->where('order_id', trim((string) $params['order_id']));
            }

            if (!empty($params['ref_id'])) {
                $refId = trim((string) $params['ref_id']);
                $query->whereHas('order', function ($orderQuery) use ($refId) {
                    $orderQuery->where('ref_id', 'like', "%{$refId}%");
                });
            }

            // Search filter
            if (!empty($params['search'])) {
                $search = $params['search'];
                $query->where(function ($q) use ($search) {
                    $q->where('transaction_id', 'like', "%{$search}%")
                        ->orWhere('note', 'like', "%{$search}%");

                    // Search by order_id if search is numeric
                    if (is_numeric($search)) {
                        $q->orWhere('order_id', $search);
                    }

                    // Search in related order
                    $q->orWhereHas('order', function ($orderQuery) use ($search) {
                        $orderQuery->where('order_stt', 'like', "%{$search}%")
                            ->orWhere('ref_id', 'like', "%{$search}%");

                        // Also search by order id if numeric
                        if (is_numeric($search)) {
                            $orderQuery->orWhere('id', $search);
                        }
                    });

                    // Search by seller username
                    $q->orWhereHas('seller', function ($sellerQuery) use ($search) {
                        $sellerQuery->where('username', 'like', "%{$search}%");
                    });

                    $q->orWhereHas('retailReceiptPayment', function ($receiptQuery) use ($search) {
                        $receiptQuery->where('receipt_number', 'like', "%{$search}%")
                            ->orWhere('customer_name', 'like', "%{$search}%")
                            ->orWhere('customer_phone', 'like', "%{$search}%");
                    });
                });
            }

            // Sorting
            $sortBy = $params['sort_by'] ?? TransactionConstants::DEFAULT_SORT_BY;
            $sortOrder = $params['sort_order'] ?? TransactionConstants::DEFAULT_SORT_ORDER;

            if (in_array($sortBy, TransactionConstants::SORTABLE_FIELDS)) {
                $query->orderBy($sortBy, $sortOrder);
            } else {
                $query->orderBy(TransactionConstants::DEFAULT_SORT_BY, TransactionConstants::DEFAULT_SORT_ORDER);
            }

            // Clone query for calculating totals BEFORE pagination
            $totalAmountQuery = clone $query;
            $totalAmount = $totalAmountQuery->sum('amount');

            // Paginate. The columns arg is intentionally ['*']; since select() is already set
            // above (incl. panel_amount/margin_amount/panel_balance), this arg is a no-op.
            $transactions = $query->paginate($perPage, ['*'], 'page', $page);

            // Calculate page amount from current page transactions
            $pageAmount = $transactions->getCollection()->sum('amount');

            // Transform data
            $transformedTransactions = $transactions->getCollection()->map(function ($transaction) {
                return $this->transformTransactionData($transaction);
            });

            return [
                'success' => true,
                'data' => [
                    'transactions' => $transformedTransactions,
                    'pagination' => [
                        'current_page' => $transactions->currentPage(),
                        'per_page' => $transactions->perPage(),
                        'total' => $transactions->total(),
                        'last_page' => $transactions->lastPage(),
                        'from' => $transactions->firstItem(),
                        'to' => $transactions->lastItem(),
                    ],
                    'summary' => [
                        'total_amount' => round($totalAmount, 2),
                        'page_amount' => round($pageAmount, 2),
                    ],
                    // Tells the frontend to render the panel Amount/Balance columns for this seller.
                    'is_panel' => $isPanel,
                ]
            ];
        } catch (Exception $e) {
            Log::error('Failed to get transactions list', [
                'error' => $e->getMessage(),
                'trace' => $e->getTraceAsString()
            ]);

            return [
                'success' => false,
                'error' => $e->getMessage()
            ];
        }
    }

    /**
     * SellerPartner view: the NORMAL transactions of every seller in the panels they lead PLUS the
     * itemized charge breakdown (panel_order_charges), merged into one date-sorted, paginated list.
     */
    private function getPartnerCharges(array $params, User $currentUser): array
    {
        $perPage = $params['per_page'] ?? TransactionConstants::DEFAULT_PER_PAGE;
        $page = $params['page'] ?? TransactionConstants::DEFAULT_PAGE;
        $sellerIds = Panel::visibleSellerIdsFor($currentUser) ?? [$currentUser->id];
        $search = $params['search'] ?? null;
        $orderId = !empty($params['order_id']) ? trim((string) $params['order_id']) : null;
        $refId = !empty($params['ref_id']) ? trim((string) $params['ref_id']) : null;

        // Common seller/date filters applied to BOTH sources (both tables have these columns).
        $common = function ($q) use ($params) {
            if (!empty($params['seller_id'])) {
                $q->where('seller_id', $params['seller_id']);
            }
            if (!empty($params['date_from'])) {
                $q->whereDate('created_at', '>=', $params['date_from']);
            }
            if (!empty($params['date_to'])) {
                $q->whereDate('created_at', '<=', $params['date_to']);
            }
        };

        // Source 1 — the panel team's normal transactions (lump payments, refunds, deposits...).
        $txQuery = Transaction::query()->whereIn('seller_id', $sellerIds);
        $common($txQuery);
        if ($orderId) {
            $txQuery->where('order_id', $orderId);
        }
        if ($refId) {
            $txQuery->whereHas('order', fn ($o) => $o->where('ref_id', 'like', "%{$refId}%"));
        }
        if ($search) {
            $txQuery->where(function ($w) use ($search) {
                $w->where('transaction_id', 'like', "%{$search}%")->orWhere('note', 'like', "%{$search}%")
                    ->orWhereHas('order', function ($o) use ($search) {
                        $o->where('order_stt', 'like', "%{$search}%")->orWhere('ref_id', 'like', "%{$search}%");
                        // Tim theo CHINH orders.id: nguoi dung go ma don (8546), khong go
                        // "08_05 8.546" — nen LIKE tren order_stt khong the khop.
                        if (is_numeric($search)) {
                            $o->orWhere('id', $search);
                        }
                    });
            });
        }
        $txQuery->selectRaw("CONCAT('T', id) as uid, 'transaction' as source, id, seller_id, order_id, NULL as order_item_id, type, amount, panel_amount, margin_amount, remaining_balance, fee, status, note, created_at");

        // Source 2 — the itemized charge breakdown.
        $chargeQuery = PanelOrderCharge::query()->whereIn('seller_id', $sellerIds);
        $common($chargeQuery);
        if ($orderId) {
            $chargeQuery->where('order_id', $orderId);
        }
        if ($refId) {
            $chargeQuery->whereHas('order', fn ($o) => $o->where('ref_id', 'like', "%{$refId}%"));
        }
        if ($search) {
            $chargeQuery->whereHas('order', function ($o) use ($search) {
                $o->where('order_stt', 'like', "%{$search}%")->orWhere('ref_id', 'like', "%{$search}%");
                // Tim theo CHINH orders.id: nguoi dung go ma don (8546), khong go
                // "08_05 8.546" — nen LIKE tren order_stt khong the khop.
                if (is_numeric($search)) {
                    $o->orWhere('id', $search);
                }
            });
        }
        $chargeQuery->selectRaw("CONCAT('C', id) as uid, 'charge' as source, id, seller_id, order_id, order_item_id, type, amount, panel_amount, margin_amount, NULL as remaining_balance, 0 as fee, (CASE WHEN status = 1 THEN 'paid' ELSE 'pending' END) as status, note, created_at");

        // Merge + paginate by date.
        $union = $txQuery->unionAll($chargeQuery);
        $paginated = DB::query()->fromSub($union, 'u')
            ->orderByDesc('created_at')
            ->orderByDesc('uid')
            ->paginate($perPage, ['*'], 'page', $page);

        // Enrich with seller + order details (single query each, no N+1).
        $rowsRaw = collect($paginated->items());
        $sellerMap = User::whereIn('id', $rowsRaw->pluck('seller_id')->filter()->unique())
            ->get(['id', 'username', 'email'])->keyBy('id');
        $orderMap = Order::with('store:id,name')
            ->whereIn('id', $rowsRaw->pluck('order_id')->filter()->unique())
            ->get(['id', 'order_stt', 'ref_id', 'store_id'])->keyBy('id');

        $rows = $rowsRaw->map(function ($r) use ($sellerMap, $orderMap) {
            $seller = $sellerMap->get($r->seller_id);
            $order = $r->order_id ? $orderMap->get($r->order_id) : null;
            return [
                'id' => $r->uid,
                'source' => $r->source,
                'seller' => [
                    'id' => $r->seller_id,
                    'username' => $seller->username ?? 'N/A',
                    'email' => $seller->email ?? 'N/A',
                ],
                'order' => $order ? [
                    'id' => $order->id,
                    'order_stt' => $order->order_stt,
                    'ref_id' => $order->ref_id,
                    'store' => $order->store ? ['id' => $order->store->id, 'name' => $order->store->name] : null,
                ] : null,
                'transaction_id' => $r->source === 'transaction' ? $r->id : null,
                'type' => $r->type,
                'type_surcharge' => null,
                'amount' => $r->amount,
                'panel_amount' => $r->panel_amount,
                'margin_amount' => $r->margin_amount,
                'panel_balance' => null,
                'fee' => $r->fee,
                'remaining_balance' => $r->remaining_balance,
                'status' => $r->status,
                'note' => $r->note,
                'order_item_id' => $r->order_item_id,
                'created_at' => $r->created_at,
            ];
        });

        // Meaningful summary: real money = Σ transaction.amount; breakdown panel/margin from charges.
        $txTotal = Transaction::whereIn('seller_id', $sellerIds);
        $common($txTotal);
        $chTotal = PanelOrderCharge::whereIn('seller_id', $sellerIds);
        $common($chTotal);
        $chMargin = PanelOrderCharge::whereIn('seller_id', $sellerIds);
        $common($chMargin);

        return [
            'success' => true,
            'data' => [
                'transactions' => $rows,
                'pagination' => [
                    'current_page' => $paginated->currentPage(),
                    'per_page' => $paginated->perPage(),
                    'total' => $paginated->total(),
                    'last_page' => $paginated->lastPage(),
                    'from' => $paginated->firstItem(),
                    'to' => $paginated->lastItem(),
                ],
                'summary' => [
                    'total_amount' => round((float) $txTotal->sum('amount'), 2),
                    'page_amount' => round($rows->where('source', 'transaction')->sum('amount'), 2),
                    'total_panel_amount' => round((float) $chTotal->sum('panel_amount'), 2),
                    'total_margin_amount' => round((float) $chMargin->sum('margin_amount'), 2),
                ],
                'is_panel' => false,
                'is_partner' => true,
            ],
        ];
    }

    /**
     * Add fund to wallet - Creates PENDING transaction that requires admin approval
     */
    public function addFund(array $data, User $currentUser): array
    {
        try {
            DB::beginTransaction();

            $type = $data['type'];
            $amount = $data['amount'];
            $note = $data['note'] ?? null;
            $transactionId = $data['transaction_id'];

            // Get current user's profile (seller adding fund to their own wallet)
            $sellerProfile = UserProfile::where('user_id', $currentUser->id)->first();

            if (!$sellerProfile) {
                return [
                    'success' => false,
                    'code' => HttpCode::NOT_FOUND,
                    'message' => 'User profile not found'
                ];
            }

            // Get current balance (for reference only, NOT updating yet)
            $currentBalance = $sellerProfile->wallet_balance ?? 0;

            // Create transaction record with PENDING status
            // Wallet will be updated only when admin approves
            $transaction = Transaction::create([
                'seller_id' => $currentUser->id,
                'order_id' => null,
                'transaction_id' => $transactionId,
                'type' => $type,
                'amount' => $amount,
                'fee' => 0,
                'remaining_balance' => $currentBalance, // Current balance, not new balance
                'status' => TransactionStatus::PENDING, // PENDING instead of APPROVED
                'note' => $note,
                'approved_by' => null, // Will be set when admin approves
            ]);

            DB::commit();

            Log::info('Fund request created (pending approval)', [
                'transaction_id' => $transaction->id,
                'seller_id' => $currentUser->id,
                'type' => $type,
                'amount' => $amount,
                'status' => 'pending'
            ]);

            return [
                'success' => true,
                'data' => $transaction->load(['seller', 'order']),
                'message' => 'Fund request submitted successfully. Waiting for admin approval.'
            ];
        } catch (Exception $e) {
            DB::rollBack();

            Log::error('Failed to create fund request', [
                'error' => $e->getMessage(),
                'trace' => $e->getTraceAsString()
            ]);

            return [
                'success' => false,
                'error' => $e->getMessage()
            ];
        }
    }

    /**
     * Approve a pending fund request (Admin only)
     */
    public function approveFundRequest(int $transactionId, User $admin): array
    {
        try {
            DB::beginTransaction();

            $transaction = Transaction::find($transactionId);

            if (!$transaction) {
                return [
                    'success' => false,
                    'code' => HttpCode::NOT_FOUND,
                    'message' => 'Transaction not found'
                ];
            }

            if ($transaction->status !== TransactionStatus::PENDING) {
                return [
                    'success' => false,
                    'code' => HttpCode::BAD_REQUEST,
                    'message' => 'Transaction is not pending'
                ];
            }

            // Get seller's profile
            $sellerProfile = UserProfile::where('user_id', $transaction->seller_id)->first();

            if (!$sellerProfile) {
                return [
                    'success' => false,
                    'code' => HttpCode::NOT_FOUND,
                    'message' => 'Seller profile not found'
                ];
            }

            // Calculate new balance
            $currentBalance = $sellerProfile->wallet_balance ?? 0;
            $type = strtolower($transaction->type);

            if ($type === 'payment' || $type === 'withdraw') {
                $newBalance = $currentBalance - $transaction->amount;
            } else {
                $newBalance = $currentBalance + $transaction->amount;
            }

            // Update wallet balance
            $sellerProfile->wallet_balance = $newBalance;
            $sellerProfile->save();

            // Update transaction
            $transaction->status = TransactionStatus::APPROVED;
            $transaction->approved_by = $admin->id;
            $transaction->remaining_balance = $newBalance;
            $transaction->save();

            DB::commit();

            Log::info('Fund request approved', [
                'transaction_id' => $transaction->id,
                'approved_by' => $admin->id,
                'seller_id' => $transaction->seller_id,
                'amount' => $transaction->amount,
                'new_balance' => $newBalance
            ]);

            return [
                'success' => true,
                'data' => $transaction->load(['seller']),
                'message' => 'Fund request approved successfully'
            ];
        } catch (Exception $e) {
            DB::rollBack();

            Log::error('Failed to approve fund request', [
                'error' => $e->getMessage(),
                'trace' => $e->getTraceAsString()
            ]);

            return [
                'success' => false,
                'error' => $e->getMessage()
            ];
        }
    }

    /**
     * Reject a pending fund request (Admin only)
     */
    public function rejectFundRequest(int $transactionId, User $admin, ?string $reason = null): array
    {
        try {
            DB::beginTransaction();

            $transaction = Transaction::find($transactionId);

            if (!$transaction) {
                return [
                    'success' => false,
                    'code' => HttpCode::NOT_FOUND,
                    'message' => 'Transaction not found'
                ];
            }

            if ($transaction->status !== TransactionStatus::PENDING) {
                return [
                    'success' => false,
                    'code' => HttpCode::BAD_REQUEST,
                    'message' => 'Transaction is not pending'
                ];
            }

            // Update transaction status to rejected
            $transaction->status = TransactionStatus::REJECTED;
            $transaction->approved_by = $admin->id;
            if ($reason) {
                $transaction->note = ($transaction->note ? $transaction->note . ' | ' : '') . 'Rejected: ' . $reason;
            }
            $transaction->save();

            DB::commit();

            Log::info('Fund request rejected', [
                'transaction_id' => $transaction->id,
                'rejected_by' => $admin->id,
                'seller_id' => $transaction->seller_id,
                'reason' => $reason
            ]);

            return [
                'success' => true,
                'data' => $transaction->load(['seller']),
                'message' => 'Fund request rejected'
            ];
        } catch (Exception $e) {
            DB::rollBack();

            Log::error('Failed to reject fund request', [
                'error' => $e->getMessage(),
                'trace' => $e->getTraceAsString()
            ]);

            return [
                'success' => false,
                'error' => $e->getMessage()
            ];
        }
    }

    /**
     * Get pending fund requests (Admin only)
     */
    public function getPendingFundRequests(array $params = []): array
    {
        try {
            $perPage = $params['per_page'] ?? 20;
            $page = $params['page'] ?? 1;

            $query = Transaction::query()
                ->with(['seller:id,username,email'])
                ->where('status', TransactionStatus::PENDING)
                ->whereIn('type', ['deposit', 'Deposit', 'refund', 'Refund'])
                ->orderBy('created_at', 'asc'); // Oldest first

            $transactions = $query->paginate($perPage, ['*'], 'page', $page);

            $transformedTransactions = $transactions->getCollection()->map(function ($transaction) {
                return $this->transformTransactionData($transaction);
            });

            return [
                'success' => true,
                'data' => [
                    'transactions' => $transformedTransactions,
                    'pagination' => [
                        'current_page' => $transactions->currentPage(),
                        'per_page' => $transactions->perPage(),
                        'total' => $transactions->total(),
                        'last_page' => $transactions->lastPage(),
                    ]
                ]
            ];
        } catch (Exception $e) {
            Log::error('Failed to get pending fund requests', [
                'error' => $e->getMessage()
            ]);

            return [
                'success' => false,
                'error' => $e->getMessage()
            ];
        }
    }

    /**
     * Export transactions to CSV
     */
    public function exportTransactions(array $params, User $currentUser): array
    {
        try {
            $userRole = $currentUser->role->name ?? null;

            // Build query (same as getTransactionsList but without pagination)
            $query = Transaction::query()
                ->with([
                    'seller:id,username,email',
                    'order:id,order_stt,ref_id',
                    'retailReceiptPayment:id,paid_transaction_id,receipt_number,customer_name,customer_phone',
                ])
                ->select([
                    'id',
                    'seller_id',
                    'order_id',
                    'transaction_id',
                    'type',
                    'type_surcharge',
                    'amount',
                    'fee',
                    'remaining_balance',
                    'status',
                    'note',
                    'created_at'
                ]);

            // Apply same filters as getTransactionsList
            if ($userRole === UserRole::all()[UserRole::SELLER]) {
                $query->where('seller_id', $currentUser->id);
            }

            if ($this->isWalletManagerRole($userRole) && !empty($params['seller_id'])) {
                $query->where('seller_id', $params['seller_id']);
            }

            if (!empty($params['date_from'])) {
                $query->whereDate('created_at', '>=', $params['date_from']);
            }
            if (!empty($params['date_to'])) {
                $query->whereDate('created_at', '<=', $params['date_to']);
            }
            if (!empty($params['type'])) {
                $query->where('type', $params['type']);
            }
            if (($params['source'] ?? null) === 'retail_sale') {
                $query->whereHas('retailReceiptPayment');
            }
            if (!empty($params['status'])) {
                $query->where('status', $params['status']);
            }
            if (!empty($params['order_id'])) {
                $query->where('order_id', trim((string) $params['order_id']));
            }
            if (!empty($params['ref_id'])) {
                $refId = trim((string) $params['ref_id']);
                $query->whereHas('order', function ($orderQuery) use ($refId) {
                    $orderQuery->where('ref_id', 'like', "%{$refId}%");
                });
            }

            $query->orderBy('created_at', 'desc');

            $transactions = $query->get();

            // Generate CSV data
            $csvData = $this->generateCSV($transactions);

            return [
                'success' => true,
                'data' => $csvData
            ];
        } catch (Exception $e) {
            Log::error('Failed to export transactions', [
                'error' => $e->getMessage(),
                'trace' => $e->getTraceAsString()
            ]);

            return [
                'success' => false,
                'error' => $e->getMessage()
            ];
        }
    }

    /**
     * Generate transaction ID
     */
    protected function generateTransactionId(): string
    {
        return 'TXN-' . strtoupper(uniqid()) . '-' . time();
    }

    /**
     * Transform transaction data for response
     */
    protected function transformTransactionData($transaction): array
    {
        $retailReceipt = $transaction->retailReceiptPayment;

        return [
            'id' => $transaction->id,
            'seller' => [
                'id' => $transaction->seller->id ?? null,
                'username' => $transaction->seller->username ?? 'N/A',
                'email' => $transaction->seller->email ?? 'N/A',
            ],
            'order' => $transaction->order ? [
                'id' => $transaction->order->id,
                'order_stt' => $transaction->order->order_stt,
                'ref_id' => $transaction->order->ref_id,
                'store' => $transaction->order->store ? [
                    'id' => $transaction->order->store->id,
                    'name' => $transaction->order->store->name,
                ] : null,
            ] : null,
            'retail_receipt' => $retailReceipt ? [
                'id' => $retailReceipt->id,
                'receipt_number' => $retailReceipt->receipt_number,
                'customer_name' => $retailReceipt->customer_name,
                'customer_phone' => $retailReceipt->customer_phone,
                'pdf_url' => URL::signedRoute('retail-sales.invoice', ['receipt' => $retailReceipt->id]),
            ] : null,
            'transaction_id' => $transaction->transaction_id,
            'type' => $transaction->type,
            'type_surcharge' => $transaction->type_surcharge,
            'amount' => $transaction->amount,
            'panel_amount' => $transaction->panel_amount,
            'margin_amount' => $transaction->margin_amount,
            'panel_balance' => isset($transaction->panel_balance) ? (float) $transaction->panel_balance : null,
            'fee' => $transaction->fee,
            'remaining_balance' => $transaction->remaining_balance,
            'status' => $transaction->status,
            'note' => $transaction->note,
            'created_at' => $transaction->created_at,
        ];
    }

    /**
     * Generate CSV from transactions
     */
    protected function generateCSV($transactions): string
    {
        $csv = "ID,Transaction ID,Seller,Order ID,Type,Amount,Fee,Remaining Balance,Status,Note,Customer,Phone,Retail Receipt,Invoice PDF,Created At\n";

        foreach ($transactions as $transaction) {
            $csv .= sprintf(
                "%d,%s,%s,%s,%s,%.2f,%.2f,%.2f,%s,%s,%s,%s,%s,%s,%s\n",
                $transaction->id,
                $transaction->transaction_id,
                $transaction->seller->username ?? 'N/A',
                $transaction->order?->id ?? 'N/A',
                $transaction->order?->ref_id ?? 'N/A',
                $transaction->type,
                number_format((float) $transaction->amount, 2, '.', ''),
                $transaction->order?->total_cost === null ? '' : number_format((float) $transaction->order->total_cost, 2, '.', ''),
                $transaction->order?->print_cost === null ? '' : number_format((float) $transaction->order->print_cost, 2, '.', ''),
                $transaction->order?->shipping_cost === null ? '' : number_format((float) $transaction->order->shipping_cost, 2, '.', ''),
                $transaction->order?->extra_fee === null ? '' : number_format((float) $transaction->order->extra_fee, 2, '.', ''),
                number_format((float) $transaction->fee, 2, '.', ''),
                $transaction->remaining_balance === null ? '' : number_format((float) $transaction->remaining_balance, 2, '.', ''),
                $transaction->status,
                str_replace(["\n", "\r", ","], [" ", " ", ";"], $transaction->note ?? ''),
                str_replace(["\n", "\r", ","], [" ", " ", ";"], $transaction->retailReceiptPayment?->customer_name ?? ''),
                str_replace(["\n", "\r", ","], [" ", " ", ";"], $transaction->retailReceiptPayment?->customer_phone ?? ''),
                $transaction->retailReceiptPayment?->receipt_number ?? '',
                $transaction->retailReceiptPayment
                    ? URL::signedRoute('retail-sales.invoice', ['receipt' => $transaction->retailReceiptPayment->id])
                    : '',
                $transaction->created_at->format('Y-m-d H:i:s')
            );
        }

        rewind($stream);
        $csv = stream_get_contents($stream);
        fclose($stream);

        return $csv;
    }
}
