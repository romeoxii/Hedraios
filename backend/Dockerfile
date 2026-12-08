FROM php:8.5-apache

# System packages + PHP extensions the app needs.
# OPcache is built statically into the official PHP 8.5 image, so it must NOT
# be passed to docker-php-ext-install (there is no shared .so to install).
RUN apt-get update && apt-get install -y --no-install-recommends \
        libpq-dev \
        libzip-dev \
        unzip \
    && docker-php-ext-install pdo_pgsql pgsql zip \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/*

# Composer
COPY --from=composer:2 /usr/bin/composer /usr/bin/composer

# Serve from public/ and let Laravel's .htaccess front controller run.
RUN a2enmod rewrite \
    && sed -ri -e 's!/var/www/html!/var/www/html/public!g' /etc/apache2/sites-available/*.conf \
    && sed -ri -e 's!AllowOverride None!AllowOverride All!g' /etc/apache2/apache2.conf

# Keep Apache's prefork pool small: Render free gives us 512 MB and mod_php
# workers are not cheap. Ten workers is plenty for a personal app.
RUN printf '%s\n' \
        '<IfModule mpm_prefork_module>' \
        '    StartServers             2' \
        '    MinSpareServers          2' \
        '    MaxSpareServers          5' \
        '    MaxRequestWorkers        10' \
        '    MaxConnectionsPerChild   1000' \
        '</IfModule>' > /etc/apache2/conf-available/hedraios-mpm.conf \
    && a2enconf hedraios-mpm

# Uploads are capped at 10 MB in-app; give PHP headroom to accept them.
RUN { \
        echo 'upload_max_filesize=12M'; \
        echo 'post_max_size=13M'; \
        echo 'memory_limit=256M'; \
        echo 'max_execution_time=60'; \
        echo 'opcache.enable=1'; \
        echo 'opcache.memory_consumption=128'; \
        echo 'opcache.max_accelerated_files=10000'; \
        echo 'opcache.validate_timestamps=0'; \
    } > /usr/local/etc/php/conf.d/zz-hedraios.ini

WORKDIR /var/www/html

# Install dependencies first so this layer is cached between code changes.
COPY composer.json composer.lock ./
RUN composer install --no-dev --no-interaction --prefer-dist --optimize-autoloader --no-scripts

# Application code.
COPY . .

RUN mkdir -p \
        storage/app/private \
        storage/app/public \
        storage/framework/cache \
        storage/framework/sessions \
        storage/framework/views \
        storage/logs \
        bootstrap/cache \
    && composer dump-autoload --optimize --no-dev \
    && chown -R www-data:www-data storage bootstrap/cache

COPY docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN chmod +x /usr/local/bin/docker-entrypoint.sh

EXPOSE 80

ENTRYPOINT ["docker-entrypoint.sh"]
