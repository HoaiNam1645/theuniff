<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('color_fee', function (Blueprint $table) {
            $table->id();
            $table->integer('tier_id');
            $table->string('position', 30)->nullable();
            $table->unsignedSmallInteger('min_colors');
            $table->unsignedSmallInteger('max_colors');
            $table->decimal('amount', 10, 2);
            $table->timestamps();

            $table->index(['tier_id', 'position'], 'color_fee_tier_position_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('color_fee');
    }
};
