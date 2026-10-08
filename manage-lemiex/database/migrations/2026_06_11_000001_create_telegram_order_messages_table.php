<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Maps a new-order Telegram notification to the message it created, so the
     * "👁 Xem đơn" button can later edit that message to "( Đã xem )" on click.
     * One row per sent notification. seen_at is set the first time it is viewed.
     */
    public function up(): void
    {
        Schema::create('telegram_order_messages', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('order_id');
            $table->string('chat_id', 64);
            $table->unsignedBigInteger('message_id');
            $table->timestamp('seen_at')->nullable();
            $table->timestamps();

            $table->index('order_id');
            $table->foreign('order_id')->references('id')->on('orders')->onDelete('cascade');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('telegram_order_messages');
    }
};
