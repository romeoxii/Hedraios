<?php

namespace App\Console\Commands;

use App\Models\Entry;
use App\Models\Prayer;
use App\Models\Reading;
use App\Models\User;
use App\Support\ImageUrls;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;

class ImportExport extends Command
{
    protected $signature = 'app:import-export {file : Path to the export JSON} {--email= : Email of the user to import into} {--update : Update existing rows instead of skipping}';

    protected $description = 'Import a Hedraios export JSON (entries, prayers, readings, images)';

    public function handle(): int
    {
        $file = $this->argument('file');
        $email = $this->option('email');

        if (! File::exists($file)) {
            $this->error("File not found: {$file}");

            return self::FAILURE;
        }

        $json = json_decode(File::get($file), true);
        if (! $json) {
            $this->error('Invalid JSON');

            return self::FAILURE;
        }

        $user = $this->resolveUser($email);
        if (! $user) {
            $this->error('No user resolved. Provide --email=...');

            return self::FAILURE;
        }

        $this->info("Importing into user: {$user->email} (id: {$user->id})");

        $stats = ['entries' => 0, 'prayers' => 0, 'readings' => 0, 'images' => 0, 'skipped' => 0, 'updated' => 0];
        $update = $this->option('update');

        // Entries
        foreach ($json['entries'] ?? [] as $e) {
            $existing = Entry::where('legacy_id', $e['id'])->first();
            if ($existing && ! $update) {
                $stats['skipped']++;

                continue;
            }
            $imgs = $this->downloadImages($e['image_urls'] ?? [], $user->id);
            $payload = [
                'user_id' => $user->id,
                'body' => $e['body'],
                'mood' => $e['mood'] ?? null,
                'tags' => $e['tags'] ?? [],
                'image_urls' => $imgs,
                'updated_at' => $e['updated_at'] ?? $e['created_at'],
            ];
            if ($existing) {
                $existing->update($payload);
                $stats['updated']++;
            } else {
                Entry::create($payload + ['legacy_id' => $e['id'], 'created_at' => $e['created_at']]);
                $stats['entries']++;
            }
            $stats['images'] += count($imgs);
        }

        // Prayers
        foreach ($json['prayers'] ?? [] as $p) {
            $existing = Prayer::where('legacy_id', $p['id'])->first();
            if ($existing && ! $update) {
                $stats['skipped']++;

                continue;
            }
            $payload = [
                'user_id' => $user->id,
                'title' => $p['title'],
                'detail' => $p['detail'] ?? '',
                'status' => $p['status'] ?? 'active',
                'answered_at' => $p['answered_at'] ?? null,
                'updated_at' => $p['updated_at'] ?? $p['created_at'],
            ];
            if ($existing) {
                $existing->update($payload);
                $stats['updated']++;
            } else {
                Prayer::create($payload + ['legacy_id' => $p['id'], 'created_at' => $p['created_at']]);
                $stats['prayers']++;
            }
        }

        // Readings
        foreach ($json['readings'] ?? [] as $r) {
            $existing = Reading::where('legacy_id', $r['id'])->first();
            if ($existing && ! $update) {
                $stats['skipped']++;

                continue;
            }
            $imgs = $this->downloadImages($r['image_urls'] ?? [], $user->id);
            $payload = [
                'user_id' => $user->id,
                'date' => $r['date'],
                'reference' => $r['reference'],
                'notes' => $r['notes'] ?? '',
                'image_urls' => $imgs,
                'updated_at' => $r['updated_at'] ?? $r['created_at'],
            ];
            if ($existing) {
                $existing->update($payload);
                $stats['updated']++;
            } else {
                Reading::create($payload + ['legacy_id' => $r['id'], 'created_at' => $r['created_at']]);
                $stats['readings']++;
            }
            $stats['images'] += count($imgs);
        }

        $this->table(
            ['Metric', 'Count'],
            [
                ['Entries', $stats['entries']],
                ['Prayers', $stats['prayers']],
                ['Readings', $stats['readings']],
                ['Images downloaded', $stats['images']],
                ['Skipped (legacy_id exists)', $stats['skipped']],
                ['Updated (legacy_id exists)', $stats['updated']],
            ]
        );

        return self::SUCCESS;
    }

    private function resolveUser(?string $email): ?User
    {
        if (! $email) {
            return User::first();
        }

        return User::firstOrCreate(
            ['email' => $email],
            [
                'name' => Str::before($email, '@'),
                // Magic-link auth only; this password is never used.
                'password' => Str::password(32),
            ],
        );
    }

    /**
     * Download images from URLs, store on the image disk, return bare paths.
     * Handles:
     *  - Supabase public URL
     *  - Laravel signed URL
     *  - Bare path already on disk
     */
    private function downloadImages(array $urls, int $userId): array
    {
        $paths = [];
        $disk = ImageUrls::disk();
        $prefix = "images/{$userId}/";

        foreach ($urls as $url) {
            if (empty($url)) {
                continue;
            }

            if (str_starts_with($url, $prefix) && ! filter_var($url, FILTER_VALIDATE_URL)) {
                $paths[] = $url;

                continue;
            }

            $path = $this->extractPathFromUrl($url);
            if (! $path) {
                $this->warn("Could not parse image URL: {$url}");

                continue;
            }

            if ($disk->exists($path)) {
                $paths[] = $path;

                continue;
            }

            try {
                $response = Http::timeout(60)->get($url);
                if (! $response->successful()) {
                    $this->warn("Failed to download {$url}: {$response->status()}");

                    continue;
                }

                $content = $response->body();
                if (empty($content)) {
                    $this->warn("Empty response for {$url}");

                    continue;
                }

                // Sanitize extension
                $ext = strtolower(pathinfo($path, PATHINFO_EXTENSION) ?: 'jpg');
                $ext = preg_replace('/[^a-z0-9]/', '', $ext);
                if (empty($ext)) {
                    $ext = 'jpg';
                }

                $filename = Str::uuid().".{$ext}";
                if (! $disk->put($prefix.$filename, $content)) {
                    $this->warn("Failed to upload {$url}");

                    continue;
                }
                $paths[] = $prefix.$filename;
            } catch (\Throwable $e) {
                $this->warn("Error downloading {$url}: {$e->getMessage()}");
            }
        }

        return $paths;
    }

    private function extractPathFromUrl(string $url): ?string
    {
        $parsed = parse_url($url, PHP_URL_PATH);
        if (! $parsed) {
            return null;
        }
        $path = ltrim($parsed, '/');

        if (str_starts_with($path, 'storage/v1/object/public/entry-images/')) {
            $path = substr($path, strlen('storage/v1/object/public/entry-images/'));
        } elseif (str_starts_with($path, 'storage/')) {
            $path = substr($path, strlen('storage/'));
        }

        if (! str_starts_with($path, 'images/')) {
            $path = 'images/unknown/'.$path;
        }

        return $path;
    }
}
