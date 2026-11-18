FROM php:8.3-apache

ENV CURL_CA_BUNDLE=/etc/ssl/certs/ca-certificates.crt \
    SSL_CERT_FILE=/etc/ssl/certs/ca-certificates.crt

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        ca-certificates \
        curl \
        libcurl4-openssl-dev \
        libpq-dev \
        libxml2-dev \
        libonig-dev \
        libzip-dev \
        poppler-utils \
        imagemagick \
        tesseract-ocr \
        tesseract-ocr-eng \
    && update-ca-certificates --fresh \
    && test -s /etc/ssl/certs/ca-certificates.crt \
    && docker-php-ext-install -j"$(nproc)" curl dom mbstring pdo_pgsql zip \
    && a2enmod rewrite headers \
    && printf 'upload_max_filesize=16M\npost_max_size=18M\nmax_file_uploads=1\n' > /usr/local/etc/php/conf.d/uploads.ini \
    && sed -i 's/Listen 80/Listen 10000/' /etc/apache2/ports.conf \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/*

COPY api/docker/apache-vhost.conf /etc/apache2/sites-available/000-default.conf
WORKDIR /var/www/html
COPY . /var/www/html

RUN chown -R www-data:www-data /var/www/html

EXPOSE 10000
