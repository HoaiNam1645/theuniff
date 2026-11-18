<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('retail_receipts', function (Blueprint $table) {
            $table->timestamp('paid_at')->nullable()->after('total')->index();
            $table->foreignId('paid_by')->nullable()->after('paid_at')->constrained('users')->nullOnDelete();
            $table->foreignId('paid_transaction_id')->nullable()->after('paid_by')->unique()->constrained('transactions')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('retail_receipts', function (Blueprint $table) {
            $table->dropConstrainedForeignId('paid_transaction_id');
            $table->dropConstrainedForeignId('paid_by');
            $table->dropColumn('paid_at');
        });
    }
};
