<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use MongoDB\Database;

/**
 * Foto opcional de productos: agrega `photo_path` al validador $jsonSchema de
 * `products` (texto con la ruta interna del archivo WebP, o null).
 * Se parte del validador vigente para no perder ninguna otra regla.
 */
return new class () extends Migration {
    protected $connection = 'mongodb';

    public function up(): void
    {
        $this->changeSchema(static function (array $schema): array {
            $schema['properties']['photo_path'] = [
                'bsonType' => ['string', 'null'],
                'pattern' => '^photos/[a-f0-9]{2}/[a-f0-9]{32}\\.webp$',
            ];

            return $schema;
        });
    }

    public function down(): void
    {
        $this->changeSchema(static function (array $schema): array {
            unset($schema['properties']['photo_path']);

            return $schema;
        });
        $this->db()->selectCollection('products')->updateMany([], ['$unset' => ['photo_path' => '']]);
    }

    /**
     * @param callable(array<string, mixed>): array<string, mixed> $change
     */
    private function changeSchema(callable $change): void
    {
        $db = $this->db();
        $info = iterator_to_array($db->listCollections(['filter' => ['name' => 'products']]), false)[0] ?? null;
        if ($info === null) {
            return;
        }

        $options = json_decode((string) json_encode($info->getOptions()), true);
        $schema = $options['validator']['$jsonSchema'] ?? null;
        if (! is_array($schema)) {
            return;
        }

        $db->command([
            'collMod' => 'products',
            'validator' => ['$jsonSchema' => $change($schema)],
            'validationLevel' => 'strict',
            'validationAction' => 'error',
        ]);
    }

    private function db(): Database
    {
        /** @var \MongoDB\Laravel\Connection $connection */
        $connection = DB::connection('mongodb');

        return $connection->getDatabase();
    }
};
