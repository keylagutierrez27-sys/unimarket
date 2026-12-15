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

## Campaña real del Criterio 13

La campaña del **14/12/2026 (America/Lima)** se ejecutó contra
`https://unimarket.unimarket-unsch.workers.dev`. El [informe para sustentación](../../docs/k6-results/README.md)
y [consolidado JSON](../../docs/k6-results/campaign.json) conservan resultados positivos y fallidos,
con percentiles p50/p90/p95/p99, req/s, tasa de fallos, `vus`, `vus_max`, métricas por endpoint,
HIT, códigos de salida y muestras del generador. **No se acreditaron 2000–10000 VUs sostenidos**;
no presentar el máximo configurado como concurrencia alcanzada.

El ejecutor supervisado requiere Node.js, k6 en PATH y Windows PowerShell para el muestreo de CPU/RAM.
No instala k6 si ya existe; comprobar `k6 version`. Si falta en Windows:

```powershell
winget install k6 --source winget
```

Preparación de una campaña nueva (no sobrescribir los identificadores de las evidencias históricas):

```powershell
$env:BASE_URL = 'https://unimarket.unimarket-unsch.workers.dev'
k6 version
node tests/load/inspect-production.mjs
node tests/load/run-load.mjs --smoke --run-id nueva-campana-smoke
node tests/load/run-load.mjs --vus 50 --run-id nueva-campana-50 --ramp-up 15s --hold 30s --ramp-down 10s
# Revisar el resultado y la disponibilidad antes de cada escalón:
node tests/load/run-load.mjs --vus 2000 --run-id nueva-campana-2000
node tests/load/run-load.mjs --vus 5000 --run-id nueva-campana-5000
node tests/load/run-load.mjs --vus 10000 --run-id nueva-campana-10000
node tests/load/check-health.mjs nueva-campana-health
```

Son comandos individuales, **no un bucle de escalada ciega**. El runner conserva los umbrales
originales, establece `ABORT_ON_ERRORS=1` y k6 aborta si, tras 30 segundos, la tasa de error
HTTP supera el objetivo de `<1 %`. Registra la falta de una meseta completa y el motivo;
un fallo de `setup` no es una prueba de carga. El guardián local intenta detener la prueba
si quedan menos de 768 MiB libres en dos muestras consecutivas; eso tampoco acredita capacidad.

En la campaña documentada, la conectividad TCP era intermitente hacia direcciones devueltas
por DNS. Para aislar una ruta se usó `--target-ip 104.21.20.114` en las repeticiones, conservando
el hostname y TLS. **No copiar esa IP sin volver a resolver y comprobar el destino**;
no se modifica la configuración DNS de Windows. Si se usa el override, documentar que ese
resultado no cubre todas las rutas/regiones/DNS de clientes.

Ejecución equivalente directa con k6 (sin el monitoreo de recursos del runner):

```powershell
k6 run --no-usage-report -e BASE_URL=$env:BASE_URL -e VUS=2000 -e ABORT_ON_ERRORS=1 -e RUN_ID=nueva-directa-2000 tests/load/k6-unimarket.js
```

Variables del script: `BASE_URL`, `VUS`, `SMOKE`, `RAMP_UP` (predeterminado `1m`), `HOLD` (`2m`),
`RAMP_DOWN` (`30s`), `RUN_ID`, `RESULTS_DIR` (`docs/k6-results`), `TARGET_IP` (opcional) y
`ABORT_ON_ERRORS` (activo cuando vale `1`). Los dos escenarios comparten el total indicado
por `VUS` en mitades. Se mantiene una pausa de un segundo; no se limita RPS.

`handleSummary` exporta `RUN_ID.summary.json` y `RUN_ID.md`. El runner añade
`RUN_ID.execution.json` (comando exacto, k6, recursos y estado) y `RUN_ID.console.txt`.
El código 99 indica thresholds incumplidos; 107, error de script/preparación en las ejecuciones
registradas. El primer humo se lanzó desde PowerShell; el resto conserva el código real de k6.
Las métricas globales incluyen `setup`, rampa y tramo ejecutado. Un `vus_max` alto no es el pico
activo: revisar `vus.max`, duración y muestras, además de los percentiles.

Sin repetir tráfico, regenerar los Markdown y el consolidado de la campaña histórica
`20261214-*` a partir de sus JSON originales:

```powershell
node tests/load/build-report.mjs
```

Los JSON originales y transcripts no se reescriben al regenerar el informe. El consolidado
incluye sus SHA-256. Mantener identificadores distintos para nuevas campañas y crear su
informe con su propio contexto; no mezclar datos de fechas ni generadores diferentes.


## Repetición mixta v2: caché y sesiones reales

`k6-mixed.js` conserva p95 < 500 ms y fallos HTTP < 1 %, globalmente, por endpoint y
por meseta. Cada iteración hace un GET y espera aleatoriamente 1–3 s: 45 % catálogo,
25 % búsqueda, 20 % tutorías y 10 % sesión autenticada. No se cachean sesiones ni
se hacen escrituras de negocio masivas. Dos cuentas técnicas representan sesiones
reutilizadas, no 10 000 identidades diferentes.

```powershell
$env:BASE_URL = 'https://unimarket.unimarket-unsch.workers.dev'
node tests/load/prepare-auth-pool.mjs
node tests/load/run-load.mjs --mixed --smoke --run-id campana-v2-smoke
# Revisar cada resultado antes de subir la carga.
node tests/load/run-load.mjs --mixed --vus 2000 --run-id campana-v2-2000
node tests/load/run-load.mjs --mixed --vus 5000 --run-id campana-v2-5000
node tests/load/run-load.mjs --mixed --vus 10000 --run-id campana-v2-10000
```

La preparación crea como máximo dos cuentas institucionales técnicas, secuencialmente,
y guarda contraseñas/cookies **solo en `.wrangler/k6-auth-pool.json` ignorado por Git**.
Las siguientes preparaciones reutilizan esas cuentas. `setup()` valida las sesiones
secuencialmente con pausas de 200 ms y precalienta las tres URLs públicas; no registra
ni autentica usuarios en paralelo. Las métricas HTTP incluyen la preparación.

Cada prueba empieza con **20 VUs durante 10 s**, después rampa de 2 min, meseta de
2 min y bajada de 30 s. El timeout de conexión/petición es 20 s; no cambia el umbral
p95. El aborto por fallos HTTP se evalúa desde 160 s (calentamiento + rampa + 30 s),
y el de 5xx desde 30 s. Todos los fallos previos se conservan en el resultado final.
`checks > 99 %` tolera fallos HTTP según el SLO, pero `successful_payload_valid == 100 %`
exige contratos válidos en cada HTTP 200. Esto difiere del check 100 % del perfil histórico;
los umbrales principales de latencia y fallos no se relajan.

La meseta tiene métricas separadas `steady_*`; verificar duración completa, VUs activos
y código de salida antes de acreditar capacidad. `vus_max` mide preasignación y no basta.
Una IP fijada debe ser resuelta/comprobada de nuevo y declararse en el informe.


### Diagnóstico de transporte IPv4 / IPv6

El runner admite `--dns-policy preferIPv6` (también `preferIPv4`, `onlyIPv4`,
`onlyIPv6`, `any`), conserva la opción exacta en `.execution.json` y no cambia
el DNS del sistema. En la repetición v2 IPv4 presentó timeouts, mientras que
IPv6 permitió ejecutar carga sin fijar una IP. Comparar ambos protocolos antes
de atribuir status 0 al Worker. La campaña principal usa:

```powershell
node tests/load/run-load.mjs --mixed --vus 2000 --dns-policy preferIPv6 --run-id identificador-unico
```

La [referencia oficial de opciones DNS de k6](https://grafana.com/docs/k6/latest/using-k6/k6-options/reference/#dns)
explica que el valor por defecto prefiere IPv4. Los resultados con preferencia
IPv6 no acreditan las rutas IPv4 del generador ni otras redes/regiones.
Los headers `X-Edge-Cache: HIT` incluyen tanto memoria como Edge; consultar
`X-Cache-Layer` para distinguir `MEMORY`, `EDGE` y `D1`.


### Cuota del plan: detener ante Error 1027

La repetición real pasó 2 000 VUs, pero los escalones posteriores fueron bloqueados
por HTTP 429 / Cloudflare Error 1027. El script mixto aborta inmediatamente al detectar
esa página: no cambia de IP, ruta ni protocolo para evadir la cuota. [Límites diarios oficiales](https://developers.cloudflare.com/workers/platform/limits/#daily-requests).

Antes de repetir 5 000 / 10 000, disponer de cuota suficiente. Una prueba de 10 000 VUs
con pausas 1–3 s, meseta de 120 s y rampa ya puede superar ampliamente 100 000 peticiones;
la caché de la aplicación no elimina las invocaciones de Workers. No reducir duración,
mezcla, percentiles ni tasa permitida para declarar un aprobado artificial.


## Perfil acotado budget-v3

Para las pruebas pendientes de 5.000 y 10.000 VUs se conserva p95 < 500 ms y
fallos HTTP < 1 % globalmente, por endpoint y durante la meseta. El HIT público
(memoria o Edge) debe superar 95 %. No se modifica ni despliega código de la API.

- Calentamiento: 15 VUs / 5 s; subida 15 s; meseta 15 s; bajada 5 s.
- Una petición por iteración, seguida de pausa aleatoria **10–12 s**.
- Mezcla objetivo: catálogo 45 %, búsqueda 25 %, tutorías 25 %, sesión 5 %.
- Primera mitad de VUs: hasta 4 GETs por VU; segunda mitad: hasta 3.
  Alcanzado el tope, el VU espera sin emitir peticiones hasta terminar su etapa.
- Tope de carga: 17.500 + 35.000 = 52.500; setup hasta 22 GETs entre ambos y
  reserva de control de 100: **52.622**, menor que 55.000. El presupuesto cubre esta
  campaña; el tráfico de otras apps/clientes de la cuenta debe descontarse aparte.

El ejemplo de pausas 2,5–4 s consume aproximadamente 115.000 peticiones para los
40 s de cada perfil, sin contar preparación; por eso se eligieron pausas mayores
y un límite independiente del ritmo del generador. Estos escenarios acreditan,
si pasan, **15 s de meseta**, no dos minutos como el ensayo histórico de 2.000.
VUs concurrentes incluyen usuarios pensando y no equivalen a HTTP simultáneos.

```powershell
$env:BASE_URL = 'https://unimarket.unimarket-unsch.workers.dev'
curl.exe -I --connect-timeout 5 --max-time 12 "$env:BASE_URL/api/v1/catalog"
# Continuar solo si hay HTTP 200; cada identificador es único e inmutable.
node tests/load/run-budget-campaign.mjs campana-nueva
```

El ejecutor guarda la precomprobación incluso si falla, exige las dos cuentas
técnicas existentes en `.wrangler/k6-auth-pool.json`, reutiliza sus cookies y
solo renueva logins secuencialmente si vencieron. No genera registros. Corre
5.000, espera 10 s y corre 10.000 únicamente si la primera prueba pasa todos
los SLO, alcanza el pico y completa la meseta. Ante 1027 detiene carga y no
intenta evadir la cuota. La cuota se reinicia a las **00:00 UTC (19:00 Lima)**;
medianoche local no implica que haya saldo disponible.

El ledger `*-budget.json` conserva reservas, peticiones medidas y resultados.
Los perfiles generan sus JSON/Markdown originales; `*-consolidated.json` y
`docs/k6-results/README.md` se generan con acreditación condicionada a evidencia.
Regenerar sin HTTP: `node tests/load/build-budget-report.mjs campana-nueva`.
Validar los topes sin tocar producción: `node --test tests/load/budget-profile.test.mjs`.
No relanzar automáticamente una campaña fallida ni reutilizar su identificador.
