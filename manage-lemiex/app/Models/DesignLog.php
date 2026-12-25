<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Log;

/**
 * Nhat ky thao tac thiet ke cua 1 order item. Chi ghi them (append-only).
 */
class DesignLog extends Model
{
    public const UPDATED_AT = null;

    public const STATUS_CHANGED = 'status_changed';
    public const FILE_UPLOADED = 'file_uploaded';
    public const FILE_REPLACED = 'file_replaced';
    public const FILE_DELETED = 'file_deleted';
    public const FILE_UPDATED_API = 'file_updated_api';
    public const NO_DESIGN_MARKED = 'no_design_marked';

    protected $fillable = [
        'order_item_id', 'order_id', 'user_id', 'actor_name', 'action', 'side', 'slot',
        'from_value', 'to_value', 'file_name', 'file_url', 'old_file_name', 'old_file_url',
        'source', 'ip', 'note',
    ];

    protected $casts = ['created_at' => 'datetime'];

    public function user()
    {
        return $this->belongsTo(User::class);
    }

    /**
     * Ghi 1 dong log. Loi ghi log KHONG duoc lam hong thao tac chinh -> chi canh bao.
     *
     * @param array $data side, from_value, to_value, file_name, file_url, old_file_name, old_file_url, note, source
     */
    public static function ghi(OrderItem $item, string $action, array $data = [], ?User $nguoi = null): void
    {
        try {
            $nguoi = $nguoi ?: Auth::user();
            static::create(array_merge([
                'order_item_id' => $item->id,
                'order_id' => $item->order_id,
                'user_id' => $nguoi?->id,
                'actor_name' => $nguoi?->username,
                'action' => $action,
                'source' => 'web',
                'ip' => request()?->ip(),
            ], array_intersect_key($data, array_flip([
                'side', 'slot', 'from_value', 'to_value', 'file_name', 'file_url',
                'old_file_name', 'old_file_url', 'source', 'note',
            ]))));
        } catch (\Throwable $e) {
            Log::warning('DesignLog: khong ghi duoc', ['item_id' => $item->id, 'action' => $action, 'error' => $e->getMessage()]);
        }
    }
}
