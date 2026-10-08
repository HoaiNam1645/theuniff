<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Ghi lai LUONG VAN CHUYEN cua don ngay tu luc tao.
 *
 * Truoc day khong co cot nay, nen luc tinh phi ship he thong phai DOAN NGUOC
 * tu `shipping_label`:
 *
 *     $isTikTokShipping = !empty($order->shipping_label);
 *
 * Phep doan do hong khi CHINH MINH mua label o Shippo: cot `shipping_label`
 * duoc dien, lan tinh gia ke tiep hieu nham thanh "seller tu lo ship" va thu
 * phi xu ly 0.50 thay vi cuoc that (base + phi tung item them).
 * Don 8376 tut tu 33.98 xuong 27.48 dung theo cach do.
 *
 * `shipping_flow` la SU THAT LUC TAO DON, khong doi theo thao tac sau nay:
 *   seller_provided — seller tu mang label toi, minh chi dong goi
 *   system_ship     — minh lo van chuyen, minh mua label
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            $table->string('shipping_flow', 20)
                ->nullable()
                ->after('shipping_label')
                ->comment('seller_provided = seller tu mang label; system_ship = minh lo van chuyen');

            $table->index('shipping_flow');
        });

        // ================== BACKFILL ==================
        // Da doi chieu tren 8.448 don that: 3 quy tac duoi KHONG mau thuan nhau
        // (0 don xung dot), va 592/599 don co su kien "Buy label" cung duoc
        // timeline danh dau "(SELLER SHIP)" — hai nguon xac nhan lan nhau.
        //
        // LUU Y: timeline KHONG dung de nhan dien don LABEL SHIP. Don loai do
        // khong co hau to nao ("felineez create 08_04 8.503 order"), chi don
        // SELLER SHIP moi duoc ghi "(SELLER SHIP)". Vi vay chi dung timeline
        // theo chieu KHANG DINH system_ship, khong dung theo chieu nguoc lai.

        // (1) Timeline luc tao don ghi ro "(SELLER SHIP)" — chac chan nhat.
        DB::statement("
            UPDATE orders o
            JOIN timeline t
              ON t.object_id = o.id
             AND t.object = 'order'
             AND t.action = 'create order'
             AND t.note LIKE '%SELLER SHIP%'
            SET o.shipping_flow = 'system_ship'
            WHERE o.shipping_flow IS NULL
        ");

        // (2) Don ma CHINH MINH tung bam mua label — tuc minh phai lo van chuyen.
        DB::statement("
            UPDATE orders o
            JOIN timeline t
              ON t.object_id = o.id
             AND t.object = 'order'
             AND t.action IN ('Buy label', 'buy label')
            SET o.shipping_flow = 'system_ship'
            WHERE o.shipping_flow IS NULL
        ");

        // (3) Label do minh mua (Shippo/ShipEngine) nhung khong co dong timeline
        //     — vd mua qua duong tu dong khong ghi log.
        DB::statement("
            UPDATE orders
            SET shipping_flow = 'system_ship'
            WHERE shipping_flow IS NULL
              AND shipping_label IS NOT NULL
              AND (shipping_label LIKE '%goshippo%' OR shipping_label LIKE '%shipengine%')
        ");

        // (4) Khong co label nao => minh phai lo van chuyen.
        DB::statement("
            UPDATE orders
            SET shipping_flow = 'system_ship'
            WHERE shipping_flow IS NULL
              AND (shipping_label IS NULL OR shipping_label = '')
        ");

        // (5) Con lai: co label tu nguon khac, minh chua bao gio mua
        //     => seller tu mang toi.
        DB::statement("
            UPDATE orders
            SET shipping_flow = 'seller_provided'
            WHERE shipping_flow IS NULL
        ");
    }

    public function down(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            $table->dropIndex(['shipping_flow']);
            $table->dropColumn('shipping_flow');
        });
    }
};
