<?php

declare(strict_types=1);

namespace Tap\Catalog\Infrastructure\Http;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Http\UploadedFile;
use Tap\Catalog\Application\ProductData;

/**
 * Validación de alta/edición de productos (primera barrera; el dominio
 * vuelve a validar en Price y Product).
 *
 * Acepta JSON (sin foto) o multipart/form-data (con foto opcional). Para
 * editar con foto desde un formulario: POST /products/{id} con _method=PUT.
 * `remove_photo=1` quita la foto actual al editar.
 */
final class ProductRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // la autorización la hace el middleware permission:products.*
    }

    /**
     * @return array<string, array<int, mixed>>
     */
    public function rules(): array
    {
        $maxKb = (int) config('security.media.max_photo_kb', 2048);

        return [
            // not_regex: sin etiquetas HTML (defensa en profundidad contra XSS almacenado)
            'name' => ['required', 'string', 'min:2', 'max:120', 'not_regex:/[<>]|[\x00-\x1F\x7F]/'],
            'brand' => ['required', 'string', 'min:1', 'max:80', 'not_regex:/[<>]|[\x00-\x1F\x7F]/'],
            // Máximo 3 dígitos enteros y 2 decimales: 0.01 – 999.99
            'price' => ['required', 'numeric', 'gt:0', 'regex:/^\d{1,3}(\.\d{1,2})?$/'],
            // Foto opcional: mismas reglas que la de usuarios (tipo real, tamaño y dimensiones)
            'photo' => [
                'nullable',
                'file',
                'image',
                'mimes:jpg,jpeg,png,webp',
                'mimetypes:image/jpeg,image/png,image/webp',
                "max:{$maxKb}",
                'dimensions:min_width=64,min_height=64,max_width=6000,max_height=6000',
            ],
            'remove_photo' => ['sometimes', 'boolean'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'name.not_regex' => 'El nombre no puede contener < > ni saltos de línea.',
            'brand.not_regex' => 'La marca no puede contener < > ni saltos de línea.',
            'price.regex' => 'El precio admite máximo 3 dígitos enteros y 2 decimales (ej. 999.99).',
            'photo.dimensions' => 'La foto debe medir al menos 64x64 px.',
        ];
    }

    /**
     * @return array<string, string>
     */
    public function attributes(): array
    {
        return ['name' => 'nombre', 'brand' => 'marca', 'price' => 'precio', 'photo' => 'foto'];
    }

    public function toData(): ProductData
    {
        return new ProductData(
            name: (string) $this->validated('name'),
            brand: (string) $this->validated('brand'),
            price: (string) $this->validated('price'),
            photoTempPath: $this->photoPath(),
            removePhoto: $this->boolean('remove_photo'),
        );
    }

    /**
     * Ruta temporal de la foto subida, tomada de los datos VALIDADOS: si un campo
     * de texto vacío con el mismo nombre "tapara" al archivo durante la validación
     * (GHSA-hxc4-wvjf-r59p), aquí no llega ningún archivo sin validar.
     */
    private function photoPath(): ?string
    {
        $file = $this->safe()->offsetExists('photo') ? $this->validated('photo') : null;

        return $file instanceof UploadedFile ? $file->getRealPath() ?: null : null;
    }
}
