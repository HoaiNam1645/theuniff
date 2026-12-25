<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('product_seller_access', function (Blueprint $table) {
            $table->id();
            $table->foreignId('product_id')->constrained()->cascadeOnDelete();
            $table->foreignId('seller_id')->constrained('users')->cascadeOnDelete();
            $table->boolean('can_view_stock')->default(false);
            $table->timestamps();

            $table->unique(['product_id', 'seller_id']);
            $table->index(['seller_id', 'can_view_stock']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('product_seller_access');
    }
};
