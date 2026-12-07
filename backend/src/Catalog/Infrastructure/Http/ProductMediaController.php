<?php

declare(strict_types=1);

namespace Tap\Catalog\Infrastructure\Http;

use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Tap\Catalog\Domain\ProductRepository;
use Tap\Shared\Application\Port\PhotoStorage;
use Tap\Shared\Infrastructure\Storage\MediaUrlSigner;
use Throwable;

/**
 * GET /media/products/{id}/photo?f=&exp=&sig= — sirve la foto de un producto.
 *
 * Pública pero con URL firmada (HMAC con expiración), igual que las fotos de
 * usuario: el <img> no puede mandar el token. Cualquier firma inválida,
 * vencida o de otra foto responde 404 (no revela si el producto existe).
 */
final class ProductMediaController
{
    public function __construct(
        private readonly MediaUrlSigner $signer,
        private readonly ProductRepository $products,
        private readonly PhotoStorage $photos,
    ) {
    }

    public function photo(Request $request, string $id): BinaryFileResponse
    {
        $file = (string) $request->query('f', '');
        $exp = (int) $request->query('exp', '0');
        $sig = (string) $request->query('sig', '');

        if (preg_match('/^[a-f0-9]{32}$/', $file) !== 1 || ! $this->signer->verify($id, $file, $exp, $sig, MediaUrlSigner::PRODUCTS)) {
            throw new NotFoundHttpException();
        }

        try {
            $product = $this->products->find($id);
        } catch (Throwable) {
            $product = null;
        }

        $path = $product?->photoPath();
        if ($path === null || basename($path, '.webp') !== $file || ($absolute = $this->photos->absolutePath($path)) === null) {
            throw new NotFoundHttpException();
        }

        // El nombre del archivo cambia con cada foto nueva → se puede cachear agresivo
        return (new BinaryFileResponse($absolute, 200, [
            'Content-Type' => 'image/webp',
            'Cache-Control' => 'private, max-age=3600, immutable',
            'X-Content-Type-Options' => 'nosniff',
            'Content-Security-Policy' => "default-src 'none'",
        ]))->setAutoEtag();
    }
}
