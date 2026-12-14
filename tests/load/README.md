# Carga del catálogo público con k6

Ejecutar desde la raíz del repositorio con [k6 instalado](https://grafana.com/docs/k6/latest/set-up/install-k6/).
El archivo `k6-catalog-and-auth.js` conserva el nombre del entregable: este escenario
consulta exclusivamente recursos públicos sin sesión. No registra usuarios, no prueba
contraseñas, no envía correos ni accede a comprobantes o evidencias privadas.

## Escenario y criterios de aceptación

Duración nominal de **1 minuto**: comienza con 1 VU, sube a 50 en 10 segundos,
mantiene 50 durante 40 segundos y baja a 0 en 10 segundos. Las iteraciones en curso
pueden terminar durante un margen adicional de hasta 10 segundos. Cada VU realiza
estas cuatro consultas secuenciales y espera 1 segundo antes de repetir:

| Etiqueta `endpoint` | Petición                                                                                           |
| ------------------- | -------------------------------------------------------------------------------------------------- |
| `catalog`           | `GET /api/v1/catalog?page=1&pageSize=20`                                                           |
| `catalog_search`    | `GET /api/v1/catalog?q=libro&type=PRODUCT&minPriceCents=1&maxPriceCents=100000&page=1&pageSize=20` |
| `listing_detail`    | `GET /api/v1/listings/{listingId}`                                                                 |
| `tutoring_offers`   | `GET /api/v1/tutoring/offers?page=1&pageSize=20`                                                   |

Los filtros de precio están expresados en **céntimos**: el máximo del ejemplo es S/ 1000.
`SEARCH` permite sustituir el texto `libro`, codificado por el script.

Thresholds globales y por endpoint:

- `http_req_duration: p(95)<500` — percentil 95 inferior a 500 ms.
- `http_req_failed: rate<0.01` — menos de 1 % de fallos HTTP; solo HTTP 200 se considera éxito.
- `checks: rate==1` — todas las respuestas deben cumplir los checks de estado y JSON.

Los thresholds por endpoint evitan que el catálogo en caché oculte problemas del detalle
o de tutorías. Los redirects no se siguen: una redirección a login no cuenta como éxito.
Un threshold incumplido hace que k6 termine con código distinto de cero.

## Datos y preparación local

La API debe estar operativa, con D1 migrado y las variables de desarrollo configuradas
según el [README del proyecto](../../README.md). Desde una terminal:

```powershell
npm ci
npm run db:migrate --workspace apps/api
npm run dev:api
```

Antes de medir, crea mediante los flujos existentes **al menos una publicación disponible**
(`AVAILABLE`) y, para una medición representativa, varias publicaciones y ofertas de tutoría.
Las semillas iniciales solo contienen directorios. Mantén la publicación seleccionada
disponible durante la prueba: venderla o pausarla hará fallar el detalle.

El script descubre el primer UUID disponible consultando el catálogo en `setup`, o usa
`LISTING_ID` si se indica. Valida el detalle antes de generar la carga; si faltan datos,
aborta con un mensaje claro. No omite silenciosamente esa petición.
La búsqueda y tutorías pueden devolver listas vacías válidas; para evaluar su coste con
resultados, prepara datos que coincidan con los filtros. Las lecturas de preparación
se etiquetan `setup_catalog`/`setup_detail` y están incluidas en las métricas globales.

En otra terminal, prueba corta de conectividad y contratos (hasta 1 VU; no es la medición de 50 VU):

```powershell
k6 run -e SMOKE=1 -e BASE_URL=http://localhost:8787 tests/load/k6-catalog-and-auth.js
```

Carga completa contra Wrangler local:

```powershell
k6 run -e BASE_URL=http://localhost:8787 tests/load/k6-catalog-and-auth.js
```

Para fijar una publicación, reemplaza el UUID de ejemplo por uno real:

```powershell
k6 run -e BASE_URL=http://localhost:8787 -e LISTING_ID=00000000-0000-4000-8000-000000000001 -e SEARCH=algebra tests/load/k6-catalog-and-auth.js
```

También puedes usar `BASE_URL=http://localhost:5173` si Vite y su proxy `/api` están
funcionando. En ese caso se mide el proxy además de la API.

## Cloudflare Workers y resultados

Usa el origen HTTPS del despliegue que quieras evaluar, sin añadir `/api/v1`:

```powershell
k6 run -e BASE_URL=https://unimarket-staging.tu-subdominio.workers.dev tests/load/k6-catalog-and-auth.js
```

Sustituye ese dominio de ejemplo por tu Worker real. No hacen falta cookies, JWT,
claves de Cloudflare ni credenciales de correo para estas lecturas públicas.
El script usa las URLs repetidas de un recorrido normal: no fuerza bypass de caché.
Compara por separado las ejecuciones local/remota y anota estado de caché, ubicación
del generador, datos usados y fecha; el umbral es un objetivo, no una garantía de rendimiento.

La consola muestra la distribución de latencia, tasa de fallos, checks y thresholds.
Para conservar las muestras con etiquetas por endpoint:

```powershell
New-Item -ItemType Directory -Force test-results/load | Out-Null
k6 run -e BASE_URL=http://localhost:8787 --out json=test-results/load/catalog.json tests/load/k6-catalog-and-auth.js
```

`test-results/` está ignorado por Git. No se incluyen resultados de rendimiento inventados.
Referencias: [ramping VUs](https://grafana.com/docs/k6/latest/using-k6/scenarios/executors/ramping-vus/)
y [thresholds](https://grafana.com/docs/k6/latest/using-k6/thresholds/).

## Integración continua

El workflow [`.github/workflows/ci.yml`](../../.github/workflows/ci.yml) se ejecuta en
`push` a `main` y en `pull_request` cuyo destino es `main`. Usa Node.js 24 y ejecuta,
en orden, `npm ci`, `npm run typecheck` (incluye `tsc --noEmit` en todos los workspaces),
`npm test` (Vitest completo de API y web) y `npm run build`.
Este último compila el frontend con Vite en producción y valida el Worker con
`wrangler deploy --dry-run`; no despliega a Cloudflare.

Las pruebas de API usan D1/R2 sintéticos y configuración propia de Vitest; CI no requiere
`.dev.vars`, claves de correo ni tokens de Cloudflare. Los jobs tienen permisos de lectura
y no publican artefactos ni envían mensajes. La carga de k6 se ejecuta por separado con
un destino preparado, sin apuntar automáticamente a producción en cada PR.
Acciones utilizadas: [checkout](https://github.com/actions/checkout)
y [setup-node](https://github.com/actions/setup-node).

## Alta concurrencia: catálogo y tutorías (`k6-unimarket.js`)

Este segundo script usa **dos escenarios simultáneos**, uno por endpoint público.
`VUS` indica el total de VU entre ambos: `2000` por defecto (1000 por escenario),
o `10000` (5000 por escenario). Cada escenario sube durante 1 minuto,
sostiene la carga 2 minutos y baja en 30 segundos, con hasta 10 segundos de gracia.
Cada VU hace un GET y espera 1 segundo: VU concurrentes y peticiones/segundo son métricas diferentes.
Se mantienen `p(95)<500 ms`, fallos HTTP `<1 %` globalmente y por endpoint, y checks al 100 %.

```powershell
# Comprobación corta local: 2 VU totales, sin generar alta carga.
k6 run -e SMOKE=1 -e BASE_URL=http://localhost:8787 tests/load/k6-unimarket.js
# Escenario de 2000 VU contra el despliegue preparado.
k6 run -e VUS=2000 -e BASE_URL=https://tu-worker.tu-subdominio.workers.dev tests/load/k6-unimarket.js
# Escenario de 10000 VU totales.
k6 run -e VUS=10000 -e BASE_URL=https://tu-worker.tu-subdominio.workers.dev tests/load/k6-unimarket.js
```

No necesita una publicación específica para arrancar; ambas respuestas deben ser JSON paginado.
Para sustentar rendimiento prepara datos representativos y registra región, caché fría/caliente,
latencia, errores, duración, versión desplegada y recursos del generador. Un generador saturado
puede requerir distribución de carga entre máquinas. No se certifica capacidad de 2000–10000
usuarios por añadir el script: los resultados deben obtenerse contra el Worker desplegado.

Ambos endpoints emiten `Cache-Control: public, max-age=15, s-maxage=30, stale-while-revalidate=60`
y usan `caches.default`. Las claves incorporan parámetros normalizados y revisión D1;
crear/editar/vender una publicación cambia esa revisión y evita reutilizar entradas previas
en la siguiente consulta al Worker. Se conserva una lectura de revisión D1 por solicitud
para coordinar la invalidación entre centros; su coste también debe medirse en carga.
El navegador puede conservar datos hasta 15 segundos,
y otros intermediarios pueden servir respuestas según la política HTTP indicada.
Las lecturas simultáneas de la misma clave comparten la carga de JSON dentro del isolate
mientras hay un cache miss, para reducir consultas duplicadas.
La Cache API de Workers no implementa SWR por sí misma: las copias internas usan TTL estricto
30 segundos; la directiva SWR se conserva en la respuesta HTTP pública.
No hay caché de sesiones, pagos, perfiles privados ni comprobantes.
