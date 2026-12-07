<?php

declare(strict_types=1);

namespace Tap\Catalog\Application;

use Tap\Catalog\Domain\Price;
use Tap\Catalog\Domain\Product;
use Tap\Catalog\Domain\ProductRepository;
use Tap\Shared\Application\Actor;
use Tap\Shared\Application\Export\ExportDocument;
use Tap\Shared\Application\Export\ExportedFile;
use Tap\Shared\Application\Export\ExportFormat;
use Tap\Shared\Application\Port\AuditTrail;
use Tap\Shared\Application\Port\Clock;
use Tap\Shared\Application\Port\PhotoStorage;
use Tap\Shared\Application\Port\QueryCache;
use Tap\Shared\Application\Port\SequenceGenerator;
use Tap\Shared\Application\Port\TabularExporter;
use Tap\Shared\Domain\Exception\NotFound;
use Tap\Shared\Domain\Pagination\ListQuery;
use Tap\Shared\Domain\Pagination\Page;
use Tap\Shared\Domain\ValueObject\EntityCode;
use Throwable;

/**
 * Casos de uso de productos. Orquesta: dominio + persistencia + caché +
 * bitácora. No sabe nada de HTTP ni de MongoDB.
 */
final class ProductService
{
    public const CACHE_NAMESPACE = 'products';
    private const CACHE_TTL = 300;

    public function __construct(
        private readonly ProductRepository $products,
        private readonly SequenceGenerator $sequences,
        private readonly Clock $clock,
        private readonly QueryCache $cache,
        private readonly AuditTrail $audit,
        private readonly TabularExporter $exporter,
        private readonly PhotoStorage $photos,
    ) {
    }

    public function create(ProductData $data, Actor $actor): Product
    {
        $photoPath = $data->photoTempPath !== null ? $this->photos->store($data->photoTempPath) : null;

        try {
            $product = Product::create(
                $this->products->nextId(),
                EntityCode::generate(Product::CODE_PREFIX, $this->sequences->next('products')),
                $data->name,
                $data->brand,
                Price::from($data->price),
                $this->clock->now(),
                $photoPath,
            );

            $this->products->save($product);
        } catch (Throwable $e) {
            if ($photoPath !== null) {
                $this->photos->delete($photoPath); // sin archivos huérfanos si algo falla
            }

            throw $e;
        }

        $this->afterWrite();
        $this->audit->record('created', 'product', $product->id(), $product->code()->value(), $actor, null, $product->snapshot());

        return $product;
    }

    public function update(string $id, ProductData $data, Actor $actor): Product
    {
        $product = $this->get($id);
        $before = $product->snapshot();
        $now = $this->clock->now();

        $product->update($data->name, $data->brand, Price::from($data->price), $now);

        // Foto: una nueva la reemplaza; "quitar" la elimina. El archivo viejo se
        // borra solo cuando el cambio ya quedó guardado.
        $oldPhoto = $product->photoPath();
        $photoChanged = false;
        if ($data->photoTempPath !== null) {
            $product->changePhoto($this->photos->store($data->photoTempPath), $now);
            $photoChanged = true;
        } elseif ($data->removePhoto && $oldPhoto !== null) {
            $product->changePhoto(null, $now);
            $photoChanged = true;
        }

        try {
            $this->products->save($product);
        } catch (Throwable $e) {
            if ($data->photoTempPath !== null && $product->photoPath() !== null) {
                $this->photos->delete($product->photoPath()); // la foto nueva no quedó guardada
            }

            throw $e;
        }

        if ($photoChanged && $oldPhoto !== null) {
            $this->photos->delete($oldPhoto);
        }

        $this->afterWrite();
        $this->audit->record('updated', 'product', $product->id(), $product->code()->value(), $actor, $before, $product->snapshot());

        return $product;
    }

    public function delete(string $id, Actor $actor): void
    {
        $product = $this->get($id);

        $this->products->delete($product);
        if ($product->photoPath() !== null) {
            $this->photos->delete($product->photoPath());
        }

        $this->afterWrite();
        // La bitácora conserva el snapshot completo: el registro se puede reconstruir
        $this->audit->record('deleted', 'product', $product->id(), $product->code()->value(), $actor, $product->snapshot(), null);
    }

    public function get(string $id): Product
    {
        return $this->products->find($id) ?? throw NotFound::entity('Producto', $id);
    }

    /** @return Page<Product> */
    public function list(ListQuery $query): Page
    {
        return $this->cache->remember(self::CACHE_NAMESPACE, $query->fingerprint(), self::CACHE_TTL, fn () => $this->products->paginate($query));
    }

    public function export(ListQuery $query, ExportFormat $format): ExportedFile
    {
        $rows = (function () use ($query): iterable {
            foreach ($this->products->cursor($query->withoutPagination()) as $product) {
                yield [
                    'code' => $product->code()->value(),
                    'name' => $product->name(),
                    'brand' => $product->brand(),
                    'price' => '$' . $product->price()->amount(),
                    'created_at' => $product->createdAt(),
                ];
            }
        })();

        return $this->exporter->export(new ExportDocument(
            title: 'Listado de productos',
            filenameBase: 'productos',
            columns: [
                'code' => 'Código',
                'name' => 'Nombre',
                'brand' => 'Marca',
                'price' => 'Precio',
                'created_at' => 'Fecha de creación',
            ],
            rows: $rows,
            subtitle: $query->search !== null ? "Filtro: \"{$query->search}\"" : null,
        ), $format);
    }

    private function afterWrite(): void
    {
        $this->cache->invalidate(self::CACHE_NAMESPACE, 'dashboard');
    }
}
