<?php

declare(strict_types=1);

namespace Tap\Catalog\Application;

/**
 * DTO de entrada para alta/edición (ya validado por el adaptador HTTP).
 *
 * @param ?string $photoTempPath archivo subido (temporal) con la foto nueva, si la hay
 * @param bool    $removePhoto   true para quitar la foto actual (al editar)
 */
final class ProductData
{
    public function __construct(
        public readonly string $name,
        public readonly string $brand,
        public readonly string $price,
        public readonly ?string $photoTempPath = null,
        public readonly bool $removePhoto = false,
    ) {
    }
}
