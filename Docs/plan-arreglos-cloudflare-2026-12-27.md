# Plan de arreglos — auditoría de seguridad Cloudflare, listaCompra (auth)

- Fecha: 2026-12-27. Estado: plan, sin código escrito.
- Base: `FINAL-REPORT.md` (20 hallazgos, 3 high / 5 medium / 12 low, informe INCOMPLETO — la variant search no se ejecutó), verificado contra el código reconciliado el 2026-12-27: **20/20 confirmados, 0 refutados**. Backend en `C:\Users\antho\Documents\GitHub\listaCompra`, commit `d22b446`.
- La app está en vivo en https://listacompra.laurafernandezenfermeria.com. Todo lo de este plan se desarrolla y se prueba en local; el despliegue a producción solo con el sí explícito de Antonio (regla vigente).
- Cómo leerlo: Fase 1 diseñada en detalle (los 3 high). Lotes A–E con el enfoque en 2–3 líneas por hallazgo.

## Resumen del estado verificado

| Severidad | Hallazgos | Estado |
|---|---|---|
| high | F-d6424cae82, X-9108ee61c6, F-a4cc6a91e7 | Confirmados — familia de revocación de refresh tokens |
| medium | X-bb1ac49bbf, F-9d9f4cb73d, F-99c8fe46c2, X-5929737a91, F-437062d5a3 | Confirmados |
| low | F-6f20166d89, F-89707469ff, F-fcf8136ce6, F-04262427c9, F-021f6fd623, F-756386fbaa, F-adcb00964b, F-93388cebfe, X-3b5acf2bb2, F-e6d207b991, X-766ed79a04, F-0e278132dd | Confirmados |
| primitiva | F-90b6dff007 | En Lote A |
| refutado | F-fe4a1327c1 | Fuera del plan (ver § Fuera del plan) |

---

## FASE 1 — Revocación de refresh tokens (F-d6424cae82, X-9108ee61c6, F-a4cc6a91e7)

### El problema, verificado en el código

- `src/application/use-cases/auth/RefreshTokens.ts:33-51`: `verifyRefreshToken` solo comprueba firma, tipo y caducidad; `:42-43` carga el usuario y solo exige `usuario.activo`; `:47-51` emite el par nuevo con `payload.userId/email/role`, es decir, con los claims del token viejo, no con el registro actual del usuario.
- `src/infrastructure/http/controllers/AuthController.ts:271-284`: `logout` es un stub que devuelve 200 sin revocar nada. El TODO literal sigue en `:273`: `// TODO: Implementar invalidación de tokens (blacklist)`. Además la ruta está registrada en `src/infrastructure/http/routes/authRoutes.ts` como `router.post('/logout', authController.logout)` **sin `authMiddleware` y sin rate limit**: el endpoint ni siquiera sabe quién es el usuario.
- `src/application/use-cases/auth/ChangePassword.ts:71-79` y `src/application/use-cases/auth/ResetPasswordWithCode.ts:103-107` solo cambian el hash de la contraseña; no invalidan nada.
- `src/infrastructure/external-services/auth/JWTTokenService.ts`: HS256, `issuer: 'lista-compra-api'`, `audience: 'lista-compra-client'`. Access 1 h (`JWT_ACCESS_EXPIRES_IN`, por defecto `'1h'`), refresh 7 d (`JWT_REFRESH_EXPIRES_IN`, por defecto `'7d'`). El payload no lleva `jti` ni versión. `TokenPayload` (`src/application/ports/auth/ITokenService.ts`) es hoy `{ userId, email, role, iat?, exp? }`.
- La entidad `Usuario` (`src/domain/entities/Usuario.ts`) no tiene `tokenVersion` ni `passwordChangedAt`; el modelo `Usuario` de `prisma/schema.prisma` tampoco; no existe ninguna tabla de sesiones de refresh.
- **F-a4cc6a91e7 duplica la parte de reset de F-d6424cae82** (el propio informe lo reconoce en el second check): son **2 defectos distintos contados en 3 hallazgos**. El arreglo es uno solo.

### Opciones comparadas

**(a) `tokenVersion` entero en Usuario — RECOMENDADA.** Un entero que se incrementa en cambio de contraseña, reseteo y logout; el refresh (y el access) llevan la versión en el payload y se rechazan si no coincide con la del usuario. Una columna, una migración, sin tabla nueva ni infraestructura nueva.

**(b) Sesiones de refresh almacenadas con `jti` hasheado en BD.** Cada refresh token lleva un `jti` (UUID aleatorio); se guarda su hash con `revokedAt` y expiración; el refresh rota de un solo uso (revoca el `jti` viejo, crea uno nuevo) y detecta la reutilización. Es la opción más completa: permite logout por dispositivo y detectar el robo de un refresh token. Pero exige un modelo nuevo (`RefreshSession`), un repositorio nuevo, lógica de rotación y limpieza, y más superficie de código. Es la vía de mejora si algún día hace falta logout por dispositivo; para esta app, sobra.

**(c) `passwordChangedAt`.** Se guarda la fecha del último cambio de credenciales y el refresh solo vale si su `iat` es posterior. Cubre cambio y reseteo, **pero no el logout** (cerrar sesión no cambia la contraseña), así que no arregla X-9108ee61c6 por sí sola. Además el `iat` tiene granularidad de segundos y mezcla dos conceptos. Descartada como mecanismo único; `tokenVersion` ya la cubre.

**Blacklist en Redis (lo que sugiere literalmente el TODO) — descartada como mecanismo principal.** Redis existe y es usable: `RedisCacheService` en `src/infrastructure/external-services/cache/RedisCacheService.ts`, config en `src/infrastructure/config/redis.config.ts` (`REDIS_HOST`/`REDIS_PORT`/`REDIS_PASSWORD`/`REDIS_DATABASE`, prefijo `lista-compra:`), dependencias `ioredis` + `redis` + `rate-limit-redis` ya instaladas, y contenedor redis en producción. Pero meter Redis en el camino de autenticación añade un modo de fallo nuevo (si Redis cae, el refresh y el logout tienen que decidir entre fallar abierto o fallar cerrado), gestión de TTL por clave y cableado nuevo para auth (hoy Redis solo se usa para la caché de IA, opcional). `tokenVersion` vive en Postgres, del que auth ya depende, y no añade ninguna pieza móvil. Queda como posible complemento futuro (por ejemplo, un kill-switch de emergencia), no como el arreglo.

**Por qué gana (a):** una columna y una migración; un solo mecanismo arregla los tres high; permite además el chequeo en `authMiddleware` que cierra la ventana del access token y arregla X-5929737a91; y el arreglo de F-04262427c9 (construir el payload desde el registro del usuario) sale gratis en el mismo cambio.

### Diseño recomendado (tokenVersion)

1. **Migración Prisma.** Añadir `tokenVersion Int @default(0)` al modelo `Usuario` en `prisma/schema.prisma`. Decisión sobre el backfill en el apartado siguiente.
2. **Dominio.** En `src/domain/entities/Usuario.ts`: añadir `tokenVersion?: number` a `UsuarioProps`, campo privado `_tokenVersion`, getter `tokenVersion`, y método `invalidarSesiones(): void` (incrementa la versión y llama a `_touch()`), en la línea de los métodos existentes (`actualizarPassword`, `actualizarEmail`). `actualizarPassword` no cambia; son los casos de uso quienes llaman a `invalidarSesiones()` tras cambiar la contraseña. Añadir `tokenVersion` a `toPersistence()`.
3. **Mapper.** En `src/infrastructure/persistence/mappers/UsuarioMapper.ts`: `toDomain` mapea `raw.tokenVersion ?? 0`; `toPersistence` incluye `tokenVersion`; la interfaz `PersistenceUsuario` gana `tokenVersion?: number`.
4. **Repositorio.** En `src/infrastructure/persistence/repositories/PrismaUsuarioRepository.ts`: añadir `tokenVersion: persistenceData.tokenVersion ?? 0` al `data` de `update()` (y de `save()` por completitud; hoy `save()` tampoco persiste los campos TOTP, pero la versión debe quedar en ambos).
5. **Tokens.** En `src/application/ports/auth/ITokenService.ts`: `TokenPayload` gana `tokenVersion?: number`. En `JWTTokenService.ts`: incluir `tokenVersion: payload.tokenVersion` en el payload firmado de `generateAccessToken` y de `generateRefreshToken`; en `verifyAccessToken`/`verifyRefreshToken`, exigir el claim (un token sin versión es un token malformado, salvo la transición que se decida abajo).
6. **Todos los emisores de tokens incluyen la versión actual del usuario.** `AuthenticateUser.ts` (el payload se construye en torno a `:160` desde el registro del usuario), `MfaLogin.ts` `issueTokens` (`:230-255`), `PasskeyLogin.ts` (verify, zona de `:155-161`) y `RefreshTokens.ts`. Todos construyen el payload desde `usuario.email.value` / `usuario.rol` / `usuario.tokenVersion`, nunca desde los claims del token viejo.
7. **`RefreshTokens.execute`.** Tras cargar el usuario, rechazar con el 401 genérico actual (`'Refresh token inválido o expirado'`) cuando `payload.tokenVersion !== usuario.tokenVersion`. Construir el par nuevo desde el registro del usuario, no desde el payload viejo. Esto arregla también F-04262427c9 (ver Lote B).
8. **`ChangePassword.execute`.** Tras `usuario.actualizarPassword(...)`, llamar a `usuario.invalidarSesiones()` y persistir con el mismo `update()` (una sola actualización de fila escribe el hash nuevo y la versión incrementada).
9. **`ResetPasswordWithCode.execute`.** Lo mismo: `invalidarSesiones()` antes del `update()` (hoy en `:103-107`).
10. **Logout — caso de uso nuevo.** Crear `src/application/use-cases/auth/LogoutTokens.ts` (o `RevokeSessions.ts`): carga el usuario por id, llama a `invalidarSesiones()` y persiste. Cablearlo en `AuthControllerDependencies` (añadir `logoutTokens?: LogoutTokens`), implementar `AuthController.logout` (hoy stub en `:271-284`) y registrar la ruta con `authMiddleware` en `authRoutes.ts` (el `createAuthRoutes` ya recibe `authMiddleware` como parámetro; hoy solo lo usan las rutas `/me`). La respuesta 200 mantiene la forma actual para no romper el frontend. Cablear el caso de uso en `src/composition/container.ts` junto al resto de casos de uso de auth.
11. **`authMiddleware` carga el usuario y comprueba `activo` + versión (recomendado).** Hoy `src/infrastructure/http/middlewares/authMiddleware.ts` solo verifica la firma y pone en `req.user` `{ id, userId, email, rol, role, tokenIssuedAt, tokenExpiry }` — sin cargar el usuario. Cambio: tras `verifyAccessToken`, `findById(payload.userId)` y 401 cuando no existe el usuario, cuando `!usuario.activo` o cuando `payload.tokenVersion !== usuario.tokenVersion`. Esto **cierra la ventana de 1 h del access token** tras logout/cambio de contraseña y **arregla X-5929737a91** en el mismo movimiento. Coste: una lectura a BD por petición autenticada; para esta app (pocos usuarios, tráfico bajo) es asumible, y es el precio de que una cuenta desactivada pierda el acceso de inmediato y no hasta 1 h después. `AuthMiddlewareDependencies` hoy solo lleva `tokenService`: añadir `usuarioRepository`. Hacer lo mismo en `createOptionalAuthMiddleware` (un token revocado se trata como no autenticado, no como autenticado). Además `req.user` debe poblar `activo` y `emailVerificado`: con eso los chequeos de `roleMiddleware.ts:75` (`req.user.activo === false`) y de `requireAdmin` (`emailVerificado === false`) empiezan a disparar por fin — hoy nunca lo hacen porque `authMiddleware` no puebla esos campos. Si el chequeo de versión en el middleware se descartara, la ventana del access token queda en ≤ 1 h y X-5929737a91 pasa a ser un paso propio (ver Lote B).
12. **Desactivación.** `desactivar()` / `solicitarEliminacion()` ya ponen `activo=false`; con el chequeo del middleware, la cuenta desactivada pierde el acceso de inmediato. Opcional, cinturón y tirantes: que el caso de uso de eliminación (GDPR, `RequestAccountDeletion`) llame también a `invalidarSesiones()`.

### Qué pasa con los tokens ya emitidos (decisión de Antonio)

Todos los refresh tokens emitidos antes del despliegue no llevan el claim `tokenVersion`. Dos opciones:

1. **Corte limpio (recomendado).** La migración pone `tokenVersion = 1` a todos los usuarios existentes (backfill) y `verify*` trata un token sin claim como versión 0 → todos los tokens anteriores al despliegue (access y refresh) mueren en el despliegue y cada usuario vuelve a entrar una vez. Limpio, sin ventana residual de 7 días. Con los pocos usuarios que tiene la app, la fricción es un re-login.
2. **Transición suave.** Claim ausente = 0 y default en BD = 0 → los tokens viejos siguen valiendo hasta caducar (máx. 7 d el refresh, 1 h el access). Sin fricción, pero la garantía de revocación solo vale para los tokens emitidos después del despliegue; un refresh robado anterior sobrevive hasta 7 días.

No hace falta rotar `JWT_SECRET`: el bump de versión ya invalida los tokens viejos (rotarlo sería otra decisión, independiente).

### Ficheros a tocar (Fase 1)

- `prisma/schema.prisma` (campo nuevo + migración).
- `src/domain/entities/Usuario.ts` (prop, getter, `invalidarSesiones()`, `toPersistence()`).
- `src/infrastructure/persistence/mappers/UsuarioMapper.ts` (`toDomain`, `toPersistence`, interfaz).
- `src/infrastructure/persistence/repositories/PrismaUsuarioRepository.ts` (`update` y `save`).
- `src/application/ports/auth/ITokenService.ts` (`TokenPayload.tokenVersion?`).
- `src/infrastructure/external-services/auth/JWTTokenService.ts` (firmar y verificar el claim).
- `src/application/use-cases/auth/RefreshTokens.ts` (chequeo de versión + payload desde el usuario + exigir `emailVerificado`).
- `src/application/use-cases/auth/ChangePassword.ts` (`invalidarSesiones()`).
- `src/application/use-cases/auth/ResetPasswordWithCode.ts` (`invalidarSesiones()`).
- `src/application/use-cases/auth/AuthenticateUser.ts` (payload con `tokenVersion`).
- `src/application/use-cases/auth/MfaLogin.ts` (`issueTokens` con `tokenVersion`).
- `src/application/use-cases/auth/PasskeyLogin.ts` (payload con `tokenVersion`; confirmar el punto exacto al implementar, zona de `:155-161`).
- NUEVO `src/application/use-cases/auth/LogoutTokens.ts` + `AuthControllerDependencies.logoutTokens` + `AuthController.logout` + `authRoutes.ts` (añadir `authMiddleware` a `/logout`) + `src/composition/container.ts` (cableado).
- `src/infrastructure/http/middlewares/authMiddleware.ts` (cargar usuario, comprobar `activo` + versión, poblar `req.user.activo`/`emailVerificado`) + `AuthMiddlewareDependencies` (+ `usuarioRepository`).
- `src/infrastructure/http/middlewares/roleMiddleware.ts`: sin cambio de código (sus chequeos empiezan a funcionar cuando `req.user` lleva `activo`/`emailVerificado`); verificarlo con un test.
- Frontend (`listaCompra_frontend_web`): verificar que ante un 401 en `/refresh` la sesión se cierra (flujo NextAuth) y que el logout descarta los tokens. No es cambio de backend, pero es un punto de la checklist antes del despliegue.

### Tests a añadir (Fase 1) — casos concretos

- `tests/unit/application/use-cases/auth/RefreshTokens.test.ts` (existe, 7 tests): rechaza un refresh cuya `tokenVersion` difiere de la del usuario (401, `generateTokenPair` no se llama); acepta cuando coinciden y construye el par nuevo desde el registro del usuario (email/rol del usuario, no del token viejo) — actualizar el test existente «renueva el par de tokens», cuyo payload de prueba hoy es `{ userId, email, role }` sin versión y cuyo usuario mockeado es `{ activo: true }`; rechaza cuando el usuario no tiene el email verificado (F-04262427c9); rechaza un refresh sin claim de versión (solo si se elige el corte limpio).
- `tests/unit/application/use-cases/auth/ChangePassword.test.ts` (existe): tras un cambio correcto, el usuario persistido lleva `tokenVersion` incrementado en 1 (el repositorio mock captura la entidad actualizada).
- `tests/unit/application/use-cases/auth/ResetPasswordWithCode.test.ts` (existe): lo mismo tras un reseteo correcto.
- NUEVO `tests/unit/application/use-cases/auth/LogoutTokens.test.ts` (y casos en `tests/unit/infrastructure/http/controllers/AuthController.test.ts`, que existe): el logout incrementa `tokenVersion` y devuelve 200; tras el logout, un refresh antes válido es rechazado (encadenar RefreshTokens con el token viejo + el usuario con la versión incrementada → 401).
- `tests/unit/infrastructure/external-services/auth/JWTTokenService.test.ts` (existe): `generateTokenPair` incluye `tokenVersion` en ambos tokens; `verifyRefreshToken` la devuelve; un token sin el claim no valida (o devuelve versión 0, según la opción de migración elegida).
- `AuthController.test.ts`: el logout 200 llama al caso de uso; el 401 de refresh se propaga igual que hoy.
- Integración (carpeta `tests/integration`, necesita la BD en marcha — ver § Orden de ejecución): login → refresh funciona → cambio de contraseña → el refresh viejo es rechazado y un login nuevo funciona → logout → el refresh viejo es rechazado → el access token es rechazado por `authMiddleware` tras el logout (si se incluye el chequeo del middleware).

### Riesgos y decisiones para Antonio

1. **Logout: todos los dispositivos o solo este.** Con `tokenVersion`, el logout cierra TODAS las sesiones (web y móvil). Si algún día quiere logout por dispositivo, eso es la opción (b) (tabla de sesiones): un cambio mayor. Decidir ahora que «todos los dispositivos» es aceptable para una app familiar de listas de la compra.
2. **Ventana del access token.** Solo se cierra si `authMiddleware` comprueba la versión (recomendado; cuesta una lectura a BD por petición autenticada). Sin ese chequeo, la ventana queda en ≤ 1 h tras logout o cambio de contraseña.
3. **Corte limpio o transición suave** para los tokens anteriores al despliegue (ver arriba).
4. **`RefreshTokens` + `emailVerificado`.** Exigirlo significa que un usuario que cambia su email (`emailVerificado=false`) no puede refrescar hasta re-verificarlo: es el comportamiento buscado (igual que el login, `AuthenticateUser.ts:134`), pero conviene saberlo — tras un cambio de email la sesión muere en el siguiente refresh (≤ 1 h) hasta verificar el nuevo email.
5. **Frontend.** Confirmar que el flujo NextAuth cierra la sesión ante un 401 en `/refresh`; si no, un token revocado podría dejar al usuario en un bucle de refresco.

---

## FASES SIGUIENTES — los otros 17 hallazgos en 5 lotes

Orden sugerido: Lote A primero (comparte el terreno de rate limit y trust proxy con la Fase 1 y es lo de más riesgo que queda), luego D (atomicidad, mecánico y pequeño), luego B (las guardas MFA; B1 y B4 ya van dentro de la Fase 1), luego C (flujos de email; el cambio de email pendiente necesita trabajo de frontend) y por último E. Las dependencias con la Fase 1 se indican en cada lote.

### Lote A — Brute-force y rate limit (X-bb1ac49bbf medium, F-99c8fe46c2 medium, F-90b6dff007 primitiva)

Orden dentro del lote: A1 (clave + trust proxy) → A2 (tope por cuenta en login) → A3 (presupuesto de códigos de reseteo + límite del step-up).

- **X-bb1ac49bbf (medium).** `src/infrastructure/http/middlewares/rateLimitMiddleware.ts`: quitar el User-Agent de los `keyGenerator` de `authRateLimit` (`:35-38`) y `mfaRateLimit` (la clave pasa a ser solo `req.ip`, como ya hace `apiRateLimit`); añadir `app.set('trust proxy', 1)` en `src/infrastructure/http/server.ts` (hoy no hay ningún `trust proxy`: detrás del proxy, `req.ip` es la del proxy). Antes de activarlo, verificar que hay exactamente un salto de proxy de confianza (el nginx del VPS → API). Y añadir un tope de intentos fallidos por cuenta en `AuthenticateUser.ts` antes de `:128`: reutilizar las filas de `login_attempts` (el `LoginAttemptRecorder` ya escribe email, éxito, motivo, IP y User-Agent) con un método nuevo de lectura (contar fallos por email en una ventana) y devolver 429/bloqueo temporal antes del bcrypt. Umbral y ventana a decidir (sugerencia: 10 fallos / 15 min, luego bloqueo temporal visible en el panel de admin).
- **F-99c8fe46c2 (medium).** `RequestPasswordResetCode.ts:67-77` + `ResetPasswordWithCode.ts:62`: añadir un presupuesto acumulativo por cuenta que sobreviva a la re-emisión del código: por ejemplo, máximo 10 códigos solicitados por cuenta y día y bloqueo de la verificación tras N intentos fallidos en 24 h (sugerencia: 20 fallos/día → reseteo bloqueado para esa cuenta hasta el día siguiente). Implementarlo contando filas de `password_reset_codes` por `usuarioId` y ventana (métodos nuevos en el repositorio, p. ej. `countCreatedSince` / `countFailedAttemptsSince`; la columna `intentos` ya acumula por código, el presupuesto acumulativo exige consultar entre códigos). Los endpoints de reseteo se apoyan además en la IP de confianza del paso A1.
- **F-90b6dff007 (primitiva, low).** `StepUpPasswordVerifier.ts:26-31`: el verificador no tiene límite de intentos ni comprueba `activo`. Añadir ambas cosas: límite (sugerencia: 5 fallos por cuenta / 15 min, con el mismo patrón de contador por cuenta del paso A2) y rechazo cuando `!usuario.activo`.

Dependencia con la Fase 1: ninguna (independiente), pero hacerlo justo después porque el arreglo de trust proxy cambia lo que significa `req.ip` para todos los limiters, incluidos los de la ruta de logout de la Fase 1.

### Lote B — MFA y estado de cuenta (F-9d9f4cb73d medium, F-6f20166d89 low, F-fcf8136ce6 low, X-5929737a91 medium, F-04262427c9 low)

Orden: B1 (X-5929737a91, dentro de la Fase 1) → B2 (F-9d9f4cb73d + F-fcf8136ce6, guardas de una línea) → B3 (F-6f20166d89, contador MFA por usuario) → B4 (F-04262427c9, dentro de la Fase 1).

- **X-5929737a91 (medium).** HECHO como parte de la Fase 1, paso 11 (`authMiddleware` carga el usuario y comprueba `activo` + versión). Si la Fase 1 se desplegara sin el chequeo del middleware, este sería su propio paso con el mismo cambio y el mismo fichero. Añadir además la guarda de `activo` en `StepUpPasswordVerifier` y en `UpdateProfile` (cargan el usuario sin comprobarlo).
- **F-9d9f4cb73d (medium).** `MfaLogin.ts:108-115`: antes de emitir tokens, exigir `usuario.puedeAcceder()` (`activo && emailVerificado`, método que ya existe en la entidad) y fallar con el error genérico de challenge caducado (`MfaChallengeExpiredError`) para no filtrar nada.
- **F-fcf8136ce6 (low).** `PasskeyLogin.ts:155-161`: la misma guarda — exigir `usuario.puedeAcceder()` antes de emitir tokens, igual que `AuthenticateUser.ts:134`.
- **F-6f20166d89 (low).** `MfaLogin.ts:217-225` `registerFailedAttempt` + `PrismaMfaRepository.createTotpChallenge` (borra los challenges previos): añadir un contador de fallos MFA por usuario independiente de la fila del challenge. Opción sin migración: contar `login_attempts` con motivo `MFA_FAILED` en los últimos 15 min (la telemetría ya existe); alternativa: un campo dedicado en Usuario. Tras el umbral (sugerencia: 10 fallos / 15 min), no crear ni aceptar challenges TOTP nuevos hasta el cooldown.
- **F-04262427c9 (low).** `RefreshTokens.ts:47-51`: HECHO en la Fase 1 (el par nuevo se construye desde el registro del usuario y se exige `emailVerificado`). Si la Fase 1 se limitara a la versión, este es el seguimiento en el mismo fichero.

Dependencia con la Fase 1: B1 y B4 van dentro de la Fase 1; B2 y B3 son independientes pero triviales una vez existe B1 (mismo helper `puedeAcceder()`).

### Lote C — Email y enumeración (F-437062d5a3 medium, F-021f6fd623 low, F-756386fbaa low, F-93388cebfe low, F-e6d207b991 low)

Orden: C1 (F-437062d5a3, el único medium; necesita decisiones de producto) → C2 (los cuatro arreglos de respuesta genérica, mecánicos, en una pasada).

- **F-437062d5a3 (medium).** `UpdateProfile.ts:58-79`: el cambio de email necesita dos cosas. (1) Step-up: exigir la contraseña actual (reutilizar `StepUpPasswordVerifier`, una vez tenga el límite del Lote A) antes de aceptar un email nuevo. (2) El email nuevo queda pendiente hasta confirmarlo: añadir un flujo de email pendiente (campo `pendingEmail` en Usuario + el flujo de códigos de verificación apuntado a la dirección nueva; es el diseño más limpio con las tablas que ya existen). Hasta la confirmación, el email viejo sigue siendo el de la cuenta y el único válido para recuperar la contraseña; avisar a la dirección vieja de la solicitud de cambio. Además, `RequestPasswordResetCode` / `ResetPasswordWithCode` no deben aceptar una dirección sin verificar (hoy solo exigen `activo`): tras el flujo pendiente, el reseteo exige `emailVerificado` sobre el email actual. Necesita una migración pequeña (campo de email pendiente) y trabajo de frontend (pantalla de «confirma tu nuevo email»): es el ítem más grande del lote; planificarlo aparte.
- **F-021f6fd623 (low).** `RegisterUser.ts:72-77`: devolver la misma respuesta genérica de éxito para un email ya registrado (y avisar por correo a la dirección existente de que alguien intentó registrarse con ella), en lugar del `ValidationError` distinto.
- **F-756386fbaa (low).** `RequestEmailVerificationCode.ts:51-106`: una sola respuesta uniforme `{ emailSent: false, mensaje: 'Si el correo existe y la cuenta no está verificada, recibirás un código.' }` para las ramas de desconocido, verificado, cooldown y enviado (el correo solo se envía cuando toca; el mensaje y el flag nunca difieren). El comentario de cabecera del fichero ya afirma este comportamiento; el código simplemente no lo cumple.
- **F-93388cebfe (low).** `RequestPasswordResetCode.ts:53-105`: el mismo arreglo de respuesta uniforme para la solicitud del código de reseteo.
- **F-e6d207b991 (low).** `VerifyEmailCode.ts:53-58`: no atajar en `emailVerificado` antes de validar el código; validar el código primero (o devolver la misma respuesta genérica para emails desconocidos y ya verificados).

Dependencia con la Fase 1: ninguna, salvo que F-437062d5a3 toca `ResetPasswordWithCode`, el mismo fichero de la Fase 1 — hacerlo después de la Fase 1 para no chocar en ese fichero. El flujo de email pendiente necesita la pantalla de confirmación en el frontend.

### Lote D — Atomicidad y race conditions (X-3b5acf2bb2 low, X-766ed79a04 low, F-adcb00964b low)

Orden: D1 (los dos `markUsed`, el mismo patrón en ambos) → D2 (la carrera del reenvío + tope diario).

- **X-3b5acf2bb2 (low).** `PrismaPasswordResetCodeRepository.markUsed`: copiar el patrón que ya usa `incrementAttempts` en el mismo fichero — `updateMany` con `where: { id, usado: false }` y fallar cuando `count === 0`; `ResetPasswordWithCode.ts:98` debe abortar (antes de actualizar la contraseña) cuando el consumo falla.
- **X-766ed79a04 (low).** `PrismaEmailVerificationCodeRepository.markUsed`: el arreglo idéntico; `VerifyEmailCode.ts:87` aborta antes de `verificarEmail` cuando el consumo falla.
- **F-adcb00964b (low).** `RequestEmailVerificationCode.ts:63-81` + `PrismaEmailVerificationCodeRepository.create`: el cooldown es check-then-act (buscar último → comprobar 60 s → crear). Envolver el invalida-anteriores + crear en `prisma.$transaction` (el `create` del mismo fichero ya hace `updateMany` + `create`; la transacción lo hace atómico) y añadir un tope diario de envíos por cuenta (sugerencia: 10 correos de verificación/día por cuenta, contados desde `email_verification_codes` por `usuarioId` + `createdAt`). Aplicar el mismo patrón a `PrismaPasswordResetCodeRepository.create` (tiene la misma forma en dos pasos) mientras se está ahí.

Dependencia con la Fase 1: ninguna. Pequeño y mecánico; buen segundo PR tras la Fase 1.

### Lote E — Miscelánea (F-89707469ff low, F-0e278132dd low)

- **F-89707469ff (low).** `PasskeyLogin.ts:52` + `PrismaMfaRepository.ts:81-93`: el endpoint público de login-options inserta una fila de challenge `PASSKEY_LOGIN` por petición con `usuarioId` null (así se salta la revocación de previos). Acotarlo: borrar los challenges anónimos caducados antes de insertar (o topar las filas anónimas por IP, con la IP de confianza del Lote A), apoyándose en las mitigaciones que ya existen (`apiRateLimit` 100/15 min por IP y el barrido diario `deleteExpiredChallenges` del `SecurityScheduler` para filas de más de 24 h).
- **F-0e278132dd (low).** `AuthenticateUser.ts:99,111,115`: las ramas de desconocido e inactivo retornan antes del `passwordHasher.verify` (bcrypt, coste 12), así que el tiempo difiere. Arreglo: hacer una verificación dummy contra un hash fijo (una constante bcrypt de una contraseña ficticia, calculada una vez) en ambas ramas antes de devolver el 401 genérico. Una constante nueva y dos puntos de llamada; añadir un test que afirme que ambas ramas llaman a `verify`.

Dependencia con la Fase 1: ninguna. F-0e278132dd toca `AuthenticateUser.ts` (también tocado por el Lote A): hacer E después de A para no chocar en ese fichero.

---

## Orden de ejecución recomendado

1. **Fase 1 (revocación)** — los 3 high. Rama desde `main` (`d22b446`), tests unitarios primero, luego la migración.
2. **Lote A** (rate limit + trust proxy + topes por cuenta).
3. **Lote D** (atomicidad) — pequeño; puede ir con A o justo después.
4. **Lote B** (guardas MFA; B1 y B4 ya van dentro de la Fase 1).
5. **Lote C** (flujos de email; el ítem del email pendiente necesita trabajo de frontend: planificarlo aparte).
6. **Lote E** (tope de challenges passkey + timing).

### Qué se puede hacer sin tocar producción

Todo hasta el despliegue. Los tests unitarios corren en local (`npm test`; con `NODE_ENV=test` los rate limiters se saltan por el `skip` de `rateLimitMiddleware.ts`). La suite completa en `main` tiene 2122 tests en verde: correrla entera tras cada lote. Los tests de integración necesitan un Postgres local: el `docker-compose.yml` del repo levanta `postgres:15` en 5432 y `postgres_test` en 5433; **comprobar `.env` (`DATABASE_URL`) antes de correrlos** — hacen `deleteMany` sin `where`.

### Qué necesita migración de BD (cuidado en producción)

- **Fase 1**: columna `tokenVersion` + backfill. Es solo añadir una columna con default: sin pérdida de datos, pero la decisión de backfill cambia las sesiones vivas (ver § Qué pasa con los tokens ya emitidos).
- **Lote C (F-437062d5a3)**: campo de email pendiente, si se elige ese diseño.
- Todo lo demás es solo código.

### Despliegue

- Antes de aplicar la migración en producción: copia manual con el mecanismo existente (`backup-prod.sh` + watcher; hay copias programadas, pero hacer una manual justo antes).
- Ensayar la migración en local (`prisma migrate dev`) y aplicarla en producción con `prisma migrate deploy`. Nunca `migrate dev` ni `migrate reset` contra producción.
- Una rama por fase/lote desde `main`, tests en verde antes de fusionar; despliegue a producción solo con el sí explícito de Antonio. La consolidación del VPS (migración a `apps.`) es una vía aparte: estos arreglos ni dependen de ella ni la bloquean.

---

## Fuera del plan

- **F-fe4a1327c1 (refutado):** «ChangePassword verifica la contraseña actual sin límite de intentos». Refutado porque `server.ts` aplica `app.use(apiRateLimit)` (100 peticiones / 15 min por IP) a todas las rutas, incluido el cambio de contraseña. No se arregla nada. Su «hermano» primitiva F-90b6dff007 sí está en el Lote A: el verificador de step-up se usa en rutas donde la cobertura del límite por IP es la única protección y el informe lo deja como primitiva pendiente.
- **Gaps del informe INCOMPLETO (trabajo pendiente de verificación, no de arreglo):** la *variant search* no se ejecutó; 8 hallazgos la necesitan (F-d6424cae82, F-9d9f4cb73d, F-99c8fe46c2, F-a4cc6a91e7, F-437062d5a3, X-9108ee61c6, X-bb1ac49bbf, X-5929737a91). La variant search busca el mismo patrón de defecto en otros ficheros (por ejemplo, otros sitios que emiten tokens desde claims caducados u otros caminos que saltan el chequeo de `activo`). Ejecutarla es volver a correr la skill de auditoría con ese paso activado, o hacer una pasada manual sobre los casos de uso de auth buscando los mismos patrones. Podría añadir hallazgos; no cambia los arreglos de arriba, pero conviene correrla antes de dar la auditoría por cerrada. Tampoco se ejecutaron: cross-unit ronda 2, lifecycle pass, entry-point pass, history lens, dependency reachability, dependency parsers y dependency check (según la cabecera de `FINAL-REPORT.md`).
- **Fuera de alcance:** las actualizaciones `--force` de npm pendientes, los 44 tests de integración sin verificar y la consolidación del VPS. Vías aparte.
