<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Image disk
    |--------------------------------------------------------------------------
    |
    | Where uploaded images live. This falls back to the application's default
    | disk, which is `local` in development and the object storage bucket on
    | Laravel Cloud (where FILESYSTEM_DISK is injected for you).
    |
    */

    'image_disk' => env('IMAGE_DISK', env('FILESYSTEM_DISK', 'local')),

    /*
    |--------------------------------------------------------------------------
    | Image URL lifetime
    |--------------------------------------------------------------------------
    |
    | How long signed image URLs remain valid, in minutes. S3 / R2 presigned
    | URLs are capped at seven days, so 10080 is the maximum safe value.
    |
    */

    'image_url_ttl_minutes' => (int) env('IMAGE_URL_TTL_MINUTES', 10080),

];
