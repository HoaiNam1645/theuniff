<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Moi mat (front/back/sleeve) nhan toi da 4 file thiet ke: slot 1..4.
 * Ban ghi cu = slot 1. Ngoai the Designs hien file o slot nho nhat.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('design_items', function (Blueprint $table) {
            $table->unsignedTinyInteger('slot')->default(1)->after('type');
            $table->index(['design_id', 'type', 'slot']);
        });
        Schema::table('design_logs', function (Blueprint $table) {
            $table->unsignedTinyInteger('slot')->nullable()->after('side');
        });
    }

    public function down(): void
    {
        Schema::table('design_logs', function (Blueprint $table) {
            $table->dropColumn('slot');
        });
        Schema::table('design_items', function (Blueprint $table) {
            $table->dropIndex(['design_id', 'type', 'slot']);
            $table->dropColumn('slot');
        });
    }
};
