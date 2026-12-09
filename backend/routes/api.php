<?php

use App\Http\Controllers\AuthController;
use App\Http\Controllers\EntryController;
use App\Http\Controllers\ImageUploadController;
use App\Http\Controllers\PrayerController;
use App\Http\Controllers\ReadingController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

Route::get('/user', function (Request $request) {
    return $request->user();
})->middleware('auth:sanctum');

// Entries Routes
Route::get('/entries', [EntryController::class, 'index'])->middleware('auth:sanctum');

Route::post('/entries', [EntryController::class, 'store'])->middleware('auth:sanctum');

Route::patch('/entries/{entry}', [EntryController::class, 'update'])->middleware('auth:sanctum');

Route::delete('/entries/{entry}', [EntryController::class, 'destroy'])->middleware('auth:sanctum');


// Prayers Routes
Route::get('/prayers', [PrayerController::class, 'index'])->middleware('auth:sanctum');
Route::post('/prayers', [PrayerController::class, 'store'])->middleware('auth:sanctum');
Route::patch('/prayers/{prayer}', [PrayerController::class, 'update'])->middleware('auth:sanctum');
Route::delete('/prayers/{prayer}', [PrayerController::class, 'destroy'])->middleware('auth:sanctum');

// Readings Routes
Route::get('/readings', [ReadingController::class, 'index'])->middleware('auth:sanctum');
Route::post('/readings', [ReadingController::class, 'store'])->middleware('auth:sanctum');
Route::patch('/readings/{reading}', [ReadingController::class, 'update'])->middleware('auth:sanctum');
Route::delete('/readings/{reading}', [ReadingController::class, 'destroy'])->middleware('auth:sanctum');

// auth routes

Route::post('/auth/magic-link', [AuthController::class, 'requestLink'])->middleware('throttle:5,1');
Route::post('/auth/code', [AuthController::class, 'verifyCode'])->middleware('throttle:10,1');
Route::get('/auth/verify/{user}', [AuthController::class, 'verify'])->middleware('signed')->name('auth.verify');
Route::post('/auth/logout', [AuthController::class, 'logout'])->middleware('auth:sanctum');

// Upload endpoint
Route::post('/images', [ImageUploadController::class, 'store'])->middleware('auth:sanctum');
Route::delete('/images', [ImageUploadController::class, 'destroy'])->middleware('auth:sanctum');
