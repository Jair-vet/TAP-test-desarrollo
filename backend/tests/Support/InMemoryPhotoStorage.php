<?php

declare(strict_types=1);

namespace Tests\Support;

use Tap\Shared\Application\Port\PhotoStorage;

/** Almacenamiento de fotos en memoria: registra qué se guardó y qué se borró. */
final class InMemoryPhotoStorage implements PhotoStorage
{
    /** @var list<string> */
    public array $stored = [];

    /** @var list<string> */
    public array $deleted = [];

    public function store(string $sourcePath): string
    {
        $path = 'photos/00/' . str_pad((string) (count($this->stored) + 1), 32, '0', STR_PAD_LEFT) . '.webp';
        $this->stored[] = $path;

        return $path;
    }

    public function delete(string $path): void
    {
        $this->deleted[] = $path;
    }

    public function absolutePath(string $path): ?string
    {
        return null;
    }
}
