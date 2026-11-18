<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('retail_receipts', function (Blueprint $table) {
            $table->id();
            $table->string('receipt_number')->nullable()->unique();
            $table->unsignedBigInteger('created_by')->nullable()->index();
            $table->string('customer_name')->nullable();
            $table->string('customer_phone', 50)->nullable();
            $table->decimal('total', 15, 2)->default(0);
            $table->timestamps();
        });

        Schema::create('retail_receipt_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('retail_receipt_id')
                ->constrained('retail_receipts')
                ->cascadeOnDelete();
            $table->unsignedBigInteger('product_variant_id')->nullable()->index();
            $table->string('variant_id');
            $table->string('product_name');
            $table->string('color')->nullable();
            $table->string('size')->nullable();
            $table->unsignedInteger('quantity');
            $table->decimal('unit_price', 15, 2);
            $table->decimal('line_total', 15, 2);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('retail_receipt_items');
        Schema::dropIfExists('retail_receipts');
    }
};
