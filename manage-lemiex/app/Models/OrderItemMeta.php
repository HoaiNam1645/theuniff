<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class OrderItemMeta extends Model
{
    protected $fillable = [
        'order_item_id',
        'meta_key',
        'meta_value',
        'append_qr_design',
        'overide_qr',
        'oversize_site',
        'switch',
        'manual_stitch_count',
        'status',
        'update_time',
        'embroidery_type',
        'print_size',
        'color_count',
        'color_codes',
        'all_color_codes',
        // Phi mui may tinh cho rieng mat nay (luu luc convert, de doi soat)
        'extra_fee',
    ];

    protected $casts = [
        'append_qr_design' => 'boolean',
        'overide_qr' => 'boolean',
        'switch' => 'integer',
        'manual_stitch_count' => 'integer',
        'status' => 'boolean',
        'update_time' => 'datetime',
        'extra_fee' => 'decimal:2',
    ];

    public function orderItem(): BelongsTo
    {
        return $this->belongsTo(OrderItem::class);
    }
}
