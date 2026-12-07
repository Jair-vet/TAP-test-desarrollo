<?php

declare(strict_types=1);

namespace Tap\Catalog\Infrastructure\Http;

use DateTimeInterface;
use Tap\Catalog\Domain\Product;
use Tap\Shared\Infrastructure\Storage\MediaUrlSigner;

/**
 * Forma pública (JSON) de un producto. Las fechas salen en ISO-8601 UTC;
 * el frontend las muestra como DD/MM/YYYY HH:MM en la zona del usuario.
 * La foto sale como URL firmada con expiración (o null si no tiene).
 */
final class ProductPresenter
{
    public function __construct(private readonly MediaUrlSigner $signer)
    {
    }

    /**
     * @return array<string, mixed>
     */
    public function toArray(Product $product): array
    {
        return [
            'id' => $product->id(),
            'code' => $product->code()->value(),
            'name' => $product->name(),
            'brand' => $product->brand(),
            'price' => $product->price()->toFloat(),
            'photo_url' => $product->photoPath() === null ? null : $this->signer->productPhotoUrl($product->id(), $product->photoPath()),
            'created_at' => $product->createdAt()->format(DateTimeInterface::ATOM),
            'updated_at' => $product->updatedAt()->format(DateTimeInterface::ATOM),
        ];
    }
}
