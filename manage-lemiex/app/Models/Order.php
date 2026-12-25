<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;

class Order extends Model
{
    use SoftDeletes;

    /**
     * Ma don = MMDD + 8 chu so ngau nhien (NGAY THANG dung DAU, sau la random).
     *
     * Vi du don tao 27/08: 0827xxxxxxxx. Vi id la kieu SO nen thang 01-09 mat
     * so 0 dau khi hien thi (827xxxxxxxx — 11 chu so); thang 10-12 du 12 so.
     * Quy tac doc theo DO DAI:
     *   - 12 chu so: 2 so dau = THANG, 2 so ke = NGAY  (1205... = 05/12)
     *   - 11 chu so: 1 so dau = THANG, 2 so ke = NGAY  (827...  = 27/08)
     * 8 so cuoi luon la phan ngau nhien.
     * (Truoc 27/08/2026 dung MM + random + DD; truoc nua la random tron 12 so
     * va id tuan tu nho — cac don cu giu nguyen ma cua thoi diem tao.)
     *
     * Vi sao khong dung auto-increment: id lo ra ngoai (URL tra cuu, ma don in
     * tren phieu) nen doan duoc id ke tiep la doan duoc don cua nguoi khac, va
     * dem id la biet luong don cua xuong. Phan giua ngau nhien giu nguyen
     * tinh chat do.
     *
     * Vi sao van la SO chu khong phai chuoi "LM_xxx": cot nay la khoa chinh va
     * co 8 bang tham chieu no duoi dang bigint (order_items, order_panels,
     * panel_order_charges, transactions, tracking, designs, supports,
     * telegram_order_messages). Giu nguyen kieu so thi khong phai doi kieu 8
     * cot kia, khong phai sua cho nao cast (int), khong phai ALTER TABLE.
     *
     * `$incrementing = false` la BAT BUOC: neu de true, Laravel goi
     * insertGetId() roi lay LAST_INSERT_ID() de gan lai id — ma MySQL KHONG
     * cap nhat LAST_INSERT_ID() khi ta chen gia tri tuong minh vao cot
     * auto-increment, nen model se nhan mot id sai cua lan chen truoc do.
     *
     * Don cu tao truoc thay doi nay giu nguyen id nho (1…9090).
     */
    public $incrementing = false;

    protected $keyType = 'int';

    /** So chu so cua phan ngau nhien o CUOI ma don (MMDD + duoi). */
    private const DO_DAI_GIUA = 8;

    /** Seller tu mang label toi — minh chi dong goi, khong ton cuoc. */
    public const FLOW_SELLER_PROVIDED = 'seller_provided';

    /** Minh lo van chuyen — minh mua label va tra cuoc. */
    public const FLOW_SYSTEM_SHIP = 'system_ship';

    protected $fillable = [
        'ref_id',
        'seller_id',
        'seller_ref',
        'store_id',
        'shipping_label',
        // Luong van chuyen, ghi luc tao don. KHONG suy tu shipping_label —
        // xem migration 2026_08_04_120000 de biet vi sao.
        'shipping_flow',
        'shipping_service',
        'shipping_method',
        'shipping_json',
        'shipping_cost',
        'tracking_id',
        'tracking_link',
        'fulfill_status',
        'processing_status',
        'payment_status',
        'total_cost',
        'paid_cost',
        'print_cost',
        'extra_fee',
        'refund_fee',
        'embroidery_fee',
        'priority_fee',  // Fee for priority fulfillment
        'convert_label',
        'override_label',
        'note',
        'order_stt',
        'order_type',
        'process_time',
        'complete_time',
        'scan_early',
        'merged_url',
        'post_json',
        'first_name',
        'last_name',
        'phone',
        'address_1',
        'address_2',
        'city',
        'state',
        'postcode',
        'country',
        'fulfillment_priority',
    ];

    protected $casts = [
        'shipping_cost' => 'decimal:2',
        'total_cost' => 'decimal:2',
        'paid_cost' => 'decimal:2',
        'print_cost' => 'decimal:2',
        'extra_fee' => 'decimal:2',
        'refund_fee' => 'decimal:2',
        'embroidery_fee' => 'decimal:2',
        'priority_fee' => 'decimal:2',
        'process_time' => 'integer',
        'complete_time' => 'datetime',
        'scan_early' => 'boolean',
    ];

    protected static function booted(): void
    {
        static::creating(function (self $don) {
            // Chi sinh khi chua co: cho phep noi goi tu dat id (vd chuyen du lieu)
            if (empty($don->getKey())) {
                $don->setAttribute($don->getKeyName(), self::sinhMaDon());
            }
        });

        // Khoa don da SHIPPED: chi Admin duoc doi sang trang thai khac.
        // Queue job / command khong co user dang nhap cung bi chan.
        static::updating(function (self $don) {
            if (
                $don->isDirty('fulfill_status')
                && $don->getOriginal('fulfill_status') === \App\Enums\OrderFulfillStatus::SHIPPED
                && !self::nguoiThaoTacLaAdmin()
            ) {
                throw new \App\Exceptions\ShippedOrderLockedException($don->getKey(), (string) $don->fulfill_status);
            }
        });
    }

    /**
     * Dung trong nhanh xu ly loi cua job: dua don ve on_hold nhung KHONG dung
     * vao don da SHIPPED (cac truong khac van duoc cap nhat).
     */
    public function chuyenOnHoldNeuChuaShip(array $truongKhac = []): void
    {
        if ($this->fulfill_status !== \App\Enums\OrderFulfillStatus::SHIPPED) {
            $truongKhac['fulfill_status'] = \App\Enums\OrderFulfillStatus::ON_HOLD;
        }
        if ($truongKhac) {
            $this->update($truongKhac);
        }
    }

    public static function nguoiThaoTacLaAdmin(): bool
    {
        return (\Illuminate\Support\Facades\Auth::user()?->role?->name) === 'Admin';
    }

    /**
     * Sinh ma don 12 chu so chua ai dung.
     *
     * Dung `random_int` (nguon ngau nhien an toan) chu khong phai `rand`, de ma
     * khong doan duoc tu ma truoc.
     *
     * `withTrashed()` la bat buoc: don xoa mem van con dong trong bang, trung
     * id se vi pham khoa chinh.
     */
    public static function sinhMaDon(int $soLanThu = 12): int
    {
        // Thang/ngay theo UTC — cung mui gio voi created_at va order_stt,
        // de doc nguoc tu id ra dung ngay tao trong DB.
        $thang = date('m');
        $ngay = date('d');
        $tran = (int) str_repeat('9', self::DO_DAI_GIUA);            // 99999999

        for ($i = 0; $i < $soLanThu; $i++) {
            $duoi = str_pad((string) random_int(0, $tran), self::DO_DAI_GIUA, '0', STR_PAD_LEFT);
            // 27/08/2026: dua NGAY THANG len dau (truoc do thang dau, ngay cuoi)
            $ma = (int) ($thang . $ngay . $duoi);
            if (!self::withTrashed()->whereKey($ma)->exists()) {
                return $ma;
            }
        }

        // 12 lan deu trung la chuyen gan nhu khong the xay ra o quy mo nay —
        // nem loi chu khong tra ve id co the trung, de khong ghi de don khac.
        throw new \RuntimeException(
            'Khong sinh duoc ma don moi sau ' . $soLanThu . ' lan thu.'
        );
    }

    public function seller(): BelongsTo
    {
        return $this->belongsTo(User::class, 'seller_id');
    }

    public function store(): BelongsTo
    {
        return $this->belongsTo(Store::class);
    }

    public function items(): HasMany
    {
        return $this->hasMany(OrderItem::class);
    }

    public function metas(): HasMany
    {
        return $this->hasMany(OrderMeta::class, 'object_id');
    }

    public function tracking(): HasOne
    {
        return $this->hasOne(Tracking::class);
    }

    /**
     * Panel pricing flow for this order. Present only when the seller belongs to a
     * panel; holds the second pricing flow computed at the panel tier.
     */
    public function orderPanel(): HasOne
    {
        return $this->hasOne(OrderPanel::class);
    }

    public function transactions(): HasMany
    {
        return $this->hasMany(Transaction::class);
    }

    public function supports(): HasMany
    {
        return $this->hasMany(Support::class);
    }

    public function tickets(): HasMany
    {
        return $this->hasMany(Support::class);
    }

    /**
     * Calculate priority fee based on fulfillment_priority and seller's tier
     * 
     * @param int $tierId User's tier ID (0=Silver, 1=Gold, 2=Platinum, 3=Diamond)
     * @return float Priority fee amount
     */
    public static function calculatePriorityFee(string $priorityName, int $tierId): float
    {
        return FulfillmentPriority::getPriceForTier($priorityName, $tierId);
    }

    /**
     * Get priority fee for this order based on seller's tier
     */
    public function getPriorityFeeForSeller(): float
    {
        if (!$this->seller || $this->fulfillment_priority === 'normal') {
            return 0;
        }

        $tierId = $this->seller->profile->private_seller ?? 0;
        return self::calculatePriorityFee($this->fulfillment_priority, $tierId);
    }
}
