<?php

declare(strict_types=1);

namespace Tap\Shared\Infrastructure\Http\Middleware;

use Closure;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Límite de complejidad de la entrada (middleware GLOBAL, corre primero).
 *
 * Mitiga GHSA-8h64-cpq2-9h2g (DoS con un JSON "normal" de ~600 KB): los
 * middlewares globales de Laravel 11 TrimStrings y ConvertEmptyStringsToNull
 * recorren la entrada construyendo "prefijo.llave" para cada elemento; con una
 * llave de cientos de KB que guarda un arreglo de miles de elementos se generan
 * gigabytes de texto y un solo request ocupa un worker de PHP ~30 s. El parche
 * solo existe en Laravel 12/13, así que aquí se corta ANTES de esos middlewares:
 *
 *   - llaves de más de MAX_KEY_BYTES bytes
 *   - más de MAX_ITEMS valores en total
 *   - más de MAX_DEPTH niveles de anidación
 *
 * Ninguna pantalla de la API necesita algo cercano a estos límites. Responde
 * 413 con el formato de error de la API. El recorrido es iterativo y se detiene
 * en cuanto pasa un límite, así que su costo está acotado.
 */
final class LimitInputComplexity
{
    public const MAX_KEY_BYTES = 128;

    public const MAX_ITEMS = 5000;

    public const MAX_DEPTH = 16;

    public function handle(Request $request, Closure $next): Response
    {
        $payloads = [$request->query->all(), $request->request->all()];
        if ($request->isJson()) {
            $payloads[] = $request->json()->all();
        }

        $items = 0;
        foreach ($payloads as $payload) {
            if (! $this->withinLimits($payload, $items)) {
                return new JsonResponse([
                    'message' => 'La solicitud es demasiado grande o compleja.',
                    'code' => 'PAYLOAD_TOO_COMPLEX',
                ], 413);
            }
        }

        return $next($request);
    }

    /**
     * @param array<array-key, mixed> $payload
     */
    private function withinLimits(array $payload, int &$items): bool
    {
        /** @var list<array{0: array<array-key, mixed>, 1: int}> $stack */
        $stack = [[$payload, 1]];

        while ($stack !== []) {
            [$node, $depth] = array_pop($stack);
            if ($depth > self::MAX_DEPTH) {
                return false;
            }

            foreach ($node as $key => $value) {
                if (++$items > self::MAX_ITEMS || (is_string($key) && strlen($key) > self::MAX_KEY_BYTES)) {
                    return false;
                }
                if (is_array($value)) {
                    $stack[] = [$value, $depth + 1];
                }
            }
        }

        return true;
    }
}
