<?php

use Illuminate\Support\Facades\Route;
use App\Http\Controllers\arduinoController;

Route::post('/submit-id', [arduinoController::class, 'store']);
