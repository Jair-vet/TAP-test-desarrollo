<?php

declare(strict_types=1);

namespace Tap\Shared\Infrastructure\Storage;

use Tap\Shared\Application\Port\Clock;

/**
 * URLs firmadas (HMAC-SHA256) para servir imágenes en <img src>, donde el
 * navegador no puede mandar el header Authorization.
 *
 *   /api/v1/media/users/{id}/photo?f={archivo}&exp={unix}&sig={hmac}
 *   /api/v1/media/products/{id}/photo?f={archivo}&exp={unix}&sig={hmac}
 *
 * La firma cubre tipo + id + archivo + expiración con una llave derivada de
 * APP_KEY: una firma de usuario no sirve para un producto ni al revés.
 * Se implementó a mano a propósito: las signed URLs de Laravel 11 tienen el
 * advisory GHSA-crmm-hgp2-wgrp sin parche en la rama 11.x.
 */
final class MediaUrlSigner
{
    public const USERS = 'users';
    public const PRODUCTS = 'products';

    /** Prefijo de la firma por tipo (el de usuarios se conserva para no invalidar URLs ya emitidas). */
    private const SCOPES = [self::USERS => 'user-photo', self::PRODUCTS => 'product-photo'];

    public function __construct(
        private readonly string $key,
        private readonly Clock $clock,
        private readonly int $ttl,
    ) {
    }

    public function userPhotoUrl(string $userId, string $photoPath): string
    {
        return $this->url(self::USERS, $userId, $photoPath);
    }

    public function productPhotoUrl(string $productId, string $photoPath): string
    {
        return $this->url(self::PRODUCTS, $productId, $photoPath);
    }

    public function verify(string $id, string $file, int $exp, string $signature, string $kind = self::USERS): bool
    {
        if (! isset(self::SCOPES[$kind]) || $exp < $this->clock->now()->getTimestamp()) {
            return false;
        }

        return hash_equals($this->sign($kind, $id, $file, $exp), $signature);
    }

    private function url(string $kind, string $id, string $photoPath): string
    {
        // Expiración "redondeada": la URL es estable por un rato y el navegador
        // puede cachear la imagen en lugar de descargarla cada vez.
        $now = $this->clock->now()->getTimestamp();
        $exp = (intdiv($now, $this->ttl) + 2) * $this->ttl;
        $file = basename($photoPath, '.webp');

        return sprintf(
            '/api/v1/media/%s/%s/photo?f=%s&exp=%d&sig=%s',
            $kind,
            rawurlencode($id),
            $file,
            $exp,
            $this->sign($kind, $id, $file, $exp),
        );
    }

    private function sign(string $kind, string $id, string $file, int $exp): string
    {
        return hash_hmac('sha256', self::SCOPES[$kind] . "|{$id}|{$file}|{$exp}", $this->key);
    }
}
