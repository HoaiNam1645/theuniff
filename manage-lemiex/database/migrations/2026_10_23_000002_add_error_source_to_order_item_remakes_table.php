<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('order_item_remakes', function (Blueprint $table): void {
            $table->string('error_source')->default('operator')->after('operator_id');
            $table->string('responsible_name')->nullable()->after('error_source');
        });
    }

    public function down(): void
    {
        Schema::table('order_item_remakes', function (Blueprint $table): void {
            $table->dropColumn(['error_source', 'responsible_name']);
        });
    }
};
