#!/bin/sh
set -e

# Render (and most PaaS) inject the port to listen on. Apache defaults to 80,
# so move both the listener and the default virtual host to that port.
PORT="${PORT:-80}"
sed -ri "s/^Listen 80$/Listen ${PORT}/" /etc/apache2/ports.conf
sed -ri "s/\*:80>/*:${PORT}>/" /etc/apache2/sites-available/000-default.conf

# Cache config from the container's environment for faster requests.
php artisan config:cache

# Run migrations. Neon suspends compute when idle, so the first connection can
# fail while it wakes up; retry a few times before giving up.
attempt=1
until php artisan migrate --force; do
    if [ "$attempt" -ge 10 ]; then
        echo "Migrations failed after ${attempt} attempts, exiting."
        exit 1
    fi

    echo "Migration attempt ${attempt} failed, retrying in 3s..."
    attempt=$((attempt + 1))
    sleep 3
done

exec apache2-foreground
