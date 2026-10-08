<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Panel pricing flow for an order. Exists only when the seller belongs to a panel.
     * It is a billing-only shadow: the real order (items, metas, status, address,
     * tracking, fulfillment) stays single-source on the `orders` table. This row only
     * mirrors the cost columns, computed with the panel tier instead of the base tier.
     */
    public function up(): void
    {
        Schema::create('order_panels', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('order_id')->unique();
            // Nullable + set-null on delete: removing a seller from the panel must NOT wipe the
            // historical panel pricing already stored on past orders.
            $table->foreignId('seller_panel_id')->nullable()->constrained('seller_panels')->nullOnDelete();

            // Cost columns mirror orders.* but computed at the panel tier.
            $table->decimal('print_cost', 10, 2)->nullable();
            $table->decimal('shipping_cost', 10, 2)->nullable();
            $table->decimal('priority_fee', 10, 2)->default(0.00);
            $table->decimal('extra_fee', 10, 2)->default(0.00);
            $table->decimal('refund_fee', 10, 2)->default(0.00);
            $table->decimal('embroidery_fee', 10, 2)->default(0.00);
            $table->decimal('total_cost', 10, 2)->nullable();

            // Paid amount for the panel flow. Defaults to 0, may go negative once paid.
            $table->decimal('paid_cost', 10, 2)->default(0.00);

            $table->timestamps();

            $table->index('seller_panel_id');
            $table->foreign('order_id')->references('id')->on('orders')->onDelete('cascade');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('order_panels');
    }
};
