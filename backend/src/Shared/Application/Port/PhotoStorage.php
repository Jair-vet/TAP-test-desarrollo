<?php

declare(strict_types=1);

namespace Tap\Shared\Application\Port;

/**
 * Almacenamiento de imágenes (fotos de usuarios y de productos).
 * Hoy: disco local re-codificando a WebP. Mañana: S3/Azure Blob implementando
 * esta misma interfaz, sin tocar los casos de uso.
 */
interface PhotoStorage
{
    /** Procesa y guarda la imagen; devuelve la ruta relativa. */
    public function store(string $sourcePath): string;

    public function delete(string $path): void;

    public function absolutePath(string $path): ?string;
}
