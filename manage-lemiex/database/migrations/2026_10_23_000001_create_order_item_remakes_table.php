<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('order_item_remakes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('order_id')->constrained()->cascadeOnDelete();
            $table->foreignId('order_item_id')->constrained()->cascadeOnDelete();
            $table->unsignedInteger('item_number');
            $table->string('variant_id')->nullable();
            $table->text('track_url');
            $table->text('mockup_url')->nullable();
            $table->decimal('quantity', 10, 2);
            $table->string('style')->nullable();
            $table->string('color')->nullable();
            $table->string('size')->nullable();
            $table->foreignId('operator_id')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('reported_by')->constrained('users')->restrictOnDelete();
            $table->string('position')->nullable();
            $table->text('reason');
            $table->string('status')->default('pending');
            $table->decimal('unit_price', 10, 2)->default(0);
            $table->decimal('price', 10, 2)->default(0);
            $table->json('workflow_snapshot')->nullable();
            $table->timestamps();

            $table->index(['order_id', 'created_at']);
            $table->index(['order_item_id', 'status']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('order_item_remakes');
    }
};
