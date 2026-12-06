# Puertos y dirección de dependencias

Este contrato describe firmas conceptuales, no cuerpos de implementación. Núcleo TS puro,
sin Zod/Hono/jose/Cloudflare/SQL/Web Crypto; imports entre módulos solo a contratos públicos
de application. Clock/IdGenerator/Actor se reutilizan desde platform.

## Puertos de entrada

| Propietario | Casos de uso                                                                                                                                                                                                                                                                       |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| agreements  | CreateRequest, ListRequests, GetRequest, DecideRequest, CreateAgreementVersion, ListAgreements, GetAgreement, ListVersions, AcceptVersion, ReportFulfillment, ConfirmReceipt, CompleteAgreement, CancelUnilateral, ProposeMutualCancellation, DecideMutualCancellation, GetHistory |
| payments    | List/Create/Update/DeactivatePaymentDetails, GetAcceptedPaymentInstructions, StageFinancialMedia, GetPrivateEvidence, PreviewOwnFinancialMedia, GetAcceptedQr, ReportPayment, ClarifyPayment, ObservePayment, ConfirmPayment, ReportRefund, ConfirmRefund                          |

Cada comando mutante lleva actor autenticado, expectedVersion(es) de su contexto y
idempotencyKey; no recibe buyer/seller/receptor arbitrario del cliente. Reads validan actor
y contexto igual que escrituras. Devolución total y snapshots según [modelo](../data-model.md).

## Puertos de salida y contratos públicos

| Puerto / propietario                                      | Operación y contenido permitido                                                                                                                         |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ListingReader / catalog.application                       | availableListing(id) → id,ownerId,title,type,status,restricted,priceCents; vista contractual, sin repositorio privado                                   |
| AgreementReader / agreements.application                  | authorizedContext(actor,id) → participantes,estado,currentVersion,lock,importe; permite comprobar instrucción/pago/evidencia según permiso              |
| PaymentStatusReader / payments.application                | statusForAgreement(id) → estado dominio,lock,revisión vigente/confirmada,importe de referencia; sin destino/QR ni SDK                                   |
| AgreementEvidenceGrantReader / trust.application          | hasCurrentGrant(adminId,agreementId) → boolean; revisa incidente del acuerdo y acceso activo/justificado; no permite crear permiso desde payments       |
| AgreementRepository / agreements.application              | Consultas privadas propias, versiones/historia/paginación; sin SQL expuesto                                                                             |
| PaymentRepository / payments.application                  | Consultas propias y snapshot; lectura protegida de instrucciones/reportes/reembolso                                                                     |
| OperationUnitOfWork / platform.application                | execute(OperationCommand) → referencia de resultado y locks actuales; comandos discriminados TS y datos simples; sin tipo D1PreparedStatement en núcleo |
| AgreementMutationParticipant / agreements.application     | prepare(Command,Token) → fragmentos genéricos para unidad de operación; escribe solo tablas M04                                                         |
| PaymentMutationParticipant / payments.application         | prepare(Command,Token) → fragmentos genéricos financieros; escribe solo tablas M05                                                                      |
| FinancialMediaParticipant / platform.application          | prepara stage/claim autorizado y metadatos PRIVATE; payments aporta política contextual                                                                 |
| EventParticipant / notifications.application              | prepara evento+aviso persistente destinatarios autorizados; payload allowlist sin destinos/evidencia                                                    |
| Audit/IdempotencyParticipant / administration.application | prepara auditoría y resultado por referencia, no cuerpos financieros; hash canónico y actor/operación/key                                               |
| EvidenceStoragePort / payments.application                | putPrivate(key,bytes,mime), getPrivate(key) → bytes/mime; bytes validados antes del put; sin URLs públicas                                              |
| EvidenceInspector / payments.application                  | inspect(bytes,declaredMime,purpose) → MIME canónico/hash/size; PDF y estructura imágenes en adaptador                                                   |
| SensitiveDataCipher / payments.application                | encrypt/decrypt snapshot de instrucciones con keyVersion; implementación Web Crypto en infraestructura                                                  |

El UoW concreta genéricos y fragmentos en infraestructura/composition: ninguna instancia
con D1PreparedStatement entra en firmas de casos de uso. El coordinador recibe factories
inyectadas de los módulos; no importa sus repositorios privados. No hay dependencia circular
de servicios M04↔M05: reglas usan read ports y la escritura coordinada va por OperationUnitOfWork.

## Secuencia de una operación coordinada

1. Presentation autentica mediante UsersService/middleware común; Origin/CSRF y Zod.
2. Caso de uso consulta puertos, calcula decisión de dominio y construye comando puro.
3. Adaptador UoW verifica idempotencia, inicia sesión D1 first-primary y solicita builders
   inyectados. Vuelve a comprobar precondiciones mediante guardas en el mismo batch.
4. Guarda con fallo explícito, mutaciones de cada propietario, evento/aviso, auditoría y
   referencia idempotente se confirman juntos. Incrementar lock común exactamente una vez.
5. DTO se construye del resultado autorizado actual. Fallo revierte batch entero; excepción
   de red después de commit se resuelve por idempotencia. No se automatizan nuevas decisiones.

Para nuevo acuerdo, primera versión y FK circular se resuelven en el batch; creación de
pago es fragmento de payments y entrega fragmento de agreements. Para CONFIRM_PAYMENT se
conserva RECEIVED como hecho, sin confirmar reservas M03 en esta fase.

## Auth, archivos y administración

Extraer middleware que utilice authenticate/checkCsrf de users y cubra todas las nuevas
rutas. Actor deriva de JWT/sesión actual. ADMIN solo lee comprobantes con MFA+grant vigente;
no puede aceptar, cancelar, informar entrega o confirmar dinero/reembolso por participantes.

El endpoint público de imágenes mantiene PROFILE/LISTING. Financial media solo ofrece
preview del uploader antes de claim, evidencia autorizada por acuerdo y QR por comprador
de ACCEPTED. Verificar clasificación antes de R2.get y registrar lectura ADMIN en auditoría,
sin incluir cuentas, token, clave de objeto o bytes. No exponer el puerto R2 como API pública.

## Pruebas de arquitectura

Ampliar layers.test.ts para detectar imports externos/SDK/SQL en domain/application,
referencias a capas externas y privados de otro módulo, además de verificar ocho módulos.
Tests unitarios inyectan ports/fakes puros; pruebas de coordinación se realizan con D1 real
local para no atribuir atomicidad a mocks. Cada operación nueva tiene prueba de actor y estado.
