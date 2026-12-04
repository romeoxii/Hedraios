<?php

namespace App\Support;

use Illuminate\Support\Facades\Storage;

class ImageUrls
{
    /**
     * Turn stored image paths into temporary, signed URLs the browser can use.
     *
     * @param  array<int, string>  $paths
     * @return array<int, string>
     */
    public static function sign(array $paths): array
    {
        $disk = Storage::disk('local');

        return array_map(
            fn(string $path) => $disk->temporaryUrl($path, now()->addMinutes(60)),
            $paths,
        );
    }

    public static function normalize(array $values, string $userId): array
    {
        $prefix = "images/{$userId}/";

        return array_map(function (string $value) use ($prefix) {
            $path = parse_url($value, PHP_URL_PATH);

            if ($path === false || $path === null) {
                abort(422, 'Invalid image path.');
            }

            $path = ltrim($path, '/');

            if (str_starts_with($path, 'storage/')) {
                $path = substr($path, strlen('storage/'));
            }

            if (str_contains($path, '..') || ! str_starts_with($path, $prefix)) {
                abort(422, 'Invalid image path.');
            }

            return $path;
        }, $values);
    }
}
