<?php

namespace App\Providers;

use Illuminate\Support\Facades\URL;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // Production sits behind Render's TLS-terminating proxy, so requests
        // reach PHP over http even though the browser used https. Force the
        // https scheme in every generated URL (magic links included).
        if ($this->app->environment('production')) {
            URL::forceScheme('https');
        }
    }
}
