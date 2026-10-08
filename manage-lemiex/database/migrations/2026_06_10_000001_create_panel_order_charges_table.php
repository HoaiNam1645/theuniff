<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Itemized charge breakdown of a panel order, shown only to a SellerPartner (panel leader).
     * One row per (order_item × cost type), each holding the base + panel + margin share.
     * status 0 = pending (order not paid yet), 1 = paid. Display-only: the wallet is still
     * charged once at the order total via the normal `transactions` row.
     */
    public function up(): void
    {
        Schema::create('panel_order_charges', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('order_id');
            $table->unsignedBigInteger('order_item_id')->nullable();
            $table->unsignedBigInteger('seller_id');
            $table->unsignedBigInteger('panel_id')->nullable();

            // Cost component: print, shipping, priority, extra_fee, refund_fee, embroidery_fee
            $table->string('type', 50);
            $table->string('note')->nullable(); // human label, e.g. "Print cost", "Shipping"

            $table->decimal('amount', 10, 2)->default(0);        // base flow share
            $table->decimal('panel_amount', 10, 2)->default(0);  // panel flow share
            $table->decimal('margin_amount', 10, 2)->default(0); // panel - base

            $table->tinyInteger('status')->default(0); // 0 pending, 1 paid
            $table->timestamp('paid_at')->nullable();
            $table->unsignedBigInteger('transaction_id')->nullable();

            $table->timestamps();

            $table->index('order_id');
            $table->index('seller_id');
            $table->index('panel_id');
            $table->index('status');
            $table->foreign('order_id')->references('id')->on('orders')->onDelete('cascade');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('panel_order_charges');
    }
};
