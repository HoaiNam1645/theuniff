<?php

use App\Http\Controllers\QrTrackingController;
use Illuminate\Support\Facades\Route;

Route::get('/track/track/{orderId}', [QrTrackingController::class, 'showLegacy'])
    ->where('orderId', '[0-9]+');

Route::get('/track/{orderId}', [QrTrackingController::class, 'show'])
    ->where('orderId', '[0-9]+');

Route::get('/', function () {
    return view('welcome');
});
