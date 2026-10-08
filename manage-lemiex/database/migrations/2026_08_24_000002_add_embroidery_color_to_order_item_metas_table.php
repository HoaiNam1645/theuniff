<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /** Mau chi cua mat theu, di cap voi embroidery_type san co tren bang. */
    public function up(): void
    {
        Schema::table('order_item_metas', function (Blueprint $table) {
            $table->string('embroidery_color', 50)->nullable()->after('embroidery_type');
        });
    }

    public function down(): void
    {
        Schema::table('order_item_metas', function (Blueprint $table) {
            $table->dropColumn('embroidery_color');
        });
    }
};
