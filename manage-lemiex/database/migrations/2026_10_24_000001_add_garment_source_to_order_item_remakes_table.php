<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('order_item_remakes', function (Blueprint $table): void {
            $table->string('garment_source')->default('item')->after('responsible_name');
        });
    }

    public function down(): void
    {
        Schema::table('order_item_remakes', function (Blueprint $table): void {
            $table->dropColumn('garment_source');
        });
    }
};
