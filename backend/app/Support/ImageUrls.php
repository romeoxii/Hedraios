<?php

namespace App\Support;

use DateTimeInterface;
use Illuminate\Filesystem\FilesystemAdapter;
use Illuminate\Support\Facades\Storage;

class ImageUrls
{
    /**
     * The disk images are stored on.
     */
    public static function disk(): FilesystemAdapter
    {
        return Storage::disk(config('hedraios.image_disk'));
    }

    /**
     * When signed image URLs should expire.
     */
    public static function expiry(): DateTimeInterface
    {
        return now()->addMinutes((int) config('hedraios.image_url_ttl_minutes'));
    }

    /**
     * Turn stored image paths into temporary, signed URLs the browser can use.
     *
     * @param  array<int, string>  $paths
     * @return array<int, string>
     */
    public static function sign(array $paths): array
    {
        return array_map(
            fn (string $path) => self::disk()->temporaryUrl($path, self::expiry()),
            $paths,
        );
    }

    /**
     * Reduce signed URLs or bare paths back to the stored `images/{user}/...`
     * path, rejecting anything that belongs to another user.
     *
     * @param  array<int, string>  $values
     * @return array<int, string>
     */
    public static function normalize(array $values, string $userId): array
    {
        $marker = "images/{$userId}/";

        return array_map(function (string $value) use ($marker) {
            $path = parse_url($value, PHP_URL_PATH);

            if (! is_string($path)) {
                abort(422, 'Invalid image path.');
            }

            // Local URLs look like `/storage/images/4/...`, while S3 / R2
            // URLs may include a bucket segment before the same marker.
            $position = strpos(ltrim($path, '/'), $marker);

            if ($position === false) {
                abort(422, 'Invalid image path.');
            }

            $path = substr(ltrim($path, '/'), $position);

            if (str_contains($path, '..')) {
                abort(422, 'Invalid image path.');
            }

            return $path;
        }, $values);
    }
}
