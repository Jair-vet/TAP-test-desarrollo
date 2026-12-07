<?php

declare(strict_types=1);

namespace Tests\Feature;

use Illuminate\Http\UploadedFile;

/**
 * Mitigaciones de avisos de Laravel 11 que sí aplican a esta API (Laravel 11 ya
 * no recibe parches; ver docs/SEGURIDAD.md §8). Cada prueba reproduce el ataque.
 */
final class SecurityHardeningTest extends ApiTestCase
{
    /** GHSA-8h64-cpq2-9h2g: una llave enorme con miles de elementos agotaba CPU en TrimStrings. */
    public function test_json_con_llave_gigante_se_corta_antes_de_procesarse(): void
    {
        $started = microtime(true);

        $this->postJson('/api/v1/auth/login', [str_repeat('k', 300_000) => range(1, 20_000)])
            ->assertStatus(413)->assertJsonPath('code', 'PAYLOAD_TOO_COMPLEX');

        self::assertLessThan(2.0, microtime(true) - $started, 'El rechazo debe ser inmediato');
    }

    public function test_demasiados_valores_o_anidacion_excesiva_se_rechazan(): void
    {
        $this->postJson('/api/v1/auth/login', ['items' => range(1, 6000)])->assertStatus(413);

        $deep = 'x';
        for ($i = 0; $i < 20; $i++) {
            $deep = ['n' => $deep];
        }
        $this->postJson('/api/v1/auth/login', ['email' => $deep])->assertStatus(413);
    }

    /** GHSA-cq3g-fj94-c8p3: el elemento con llave "" se saltaba las reglas `campo.*`. */
    public function test_llaves_vacias_se_rechazan(): void
    {
        $this->admin();
        $token = $this->tokenFor('admin@tap.test');

        $this->withToken($token)->postJson('/api/v1/profiles', [
            'name' => 'Con llave vacía',
            'sections' => ['' => ['section' => 'products', 'actions' => ['view']]],
        ])->assertStatus(400)->assertJsonPath('code', 'MALFORMED_INPUT');
    }

    /** GHSA-cvfq-f547-rv2g: un correo gigante con dominio Unicode se corta por longitud, sin evaluar `email`. */
    public function test_correo_gigante_se_rechaza_por_longitud_antes_de_validar_el_formato(): void
    {
        $started = microtime(true);

        $response = $this->postJson('/api/v1/auth/forgot-password', ['email' => 'a@' . str_repeat('ñ', 20_000) . '.com'])
            ->assertStatus(422);

        self::assertCount(1, $response->json('errors.email'), 'Solo el error de longitud: la regla email no se evaluó');
        self::assertLessThan(2.0, microtime(true) - $started);
    }

    /** GHSA-hxc4-wvjf-r59p: la foto solo se toma de los datos ya validados. */
    public function test_un_campo_photo_vacio_no_cuela_archivos_sin_validar(): void
    {
        $this->admin();
        $token = $this->tokenFor('admin@tap.test');

        // Campo vacío: el producto se crea sin foto (la foto es opcional)
        $this->withToken($token)->post('/api/v1/products', ['name' => 'Sin foto', 'brand' => 'Marca', 'price' => '10', 'photo' => ''], ['Accept' => 'application/json'])
            ->assertCreated()->assertJsonPath('data.photo_url', null);

        // Un archivo que no es imagen nunca se guarda
        $this->withToken($token)->post('/api/v1/products', [
            'name' => 'Falso', 'brand' => 'Marca', 'price' => '10',
            'photo' => UploadedFile::fake()->createWithContent('foto.png', '<?php echo 1;'),
        ], ['Accept' => 'application/json'])->assertStatus(422)->assertJsonValidationErrors('photo');
    }
}
