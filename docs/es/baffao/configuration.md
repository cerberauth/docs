---
title: "Referencia de configuración"
description: Todas las opciones de Baffao, sus valores por defecto y sus variables de entorno, agrupadas por sección, con detalles sobre secretos, almacenamiento y modo de sesión.
sidebar:
  order: 8
---

`baffao-server` lee un archivo JSON ([`--config`](/es/docs/baffao/cli/), `BAFFAO_CONFIG`, por defecto `config/default.json`, y `/etc/baffao/config.json` en la imagen de contenedor). Cualquier valor puede sustituirse con una variable de entorno `BAFFAO__<SECTION>__<KEY>`, por ejemplo `BAFFAO__OAUTH__CLIENT_ID=my-client` o `BAFFAO__STORAGE__TYPE=redis`. El arranque falla ante ajustes no válidos o inseguros, y los problemas no graves se registran como advertencias. `baffao-server check-config` valida la configuración y los metadatos del servidor de autorización sin ponerse a servir.

## Secretos

Los secretos **nunca** se leen del archivo de configuración (`oauth.client_secret` se rechaza). Para cada secreto, define la variable o `<VARIABLE>_FILE` (ruta a un archivo que lo contiene), no ambas.

| Variable | Descripción |
|---|---|
| `BAFFAO_CLIENT_SECRET` | Secreto del cliente OAuth (obligatorio). |
| `BAFFAO_ENCRYPTION_KEYS` | Claves de 256 bits `id:base64` separadas por comas. La primera cifra y las demás solo descifran (rotación). Obligatoria con almacenamiento Redis o PostgreSQL, o con sesiones en cookie, fuera de `dev_mode`. Sin ella se genera una clave efímera. |
| `BAFFAO_REDIS_URL` | URL de Redis (se recomienda `rediss://`), cuando contiene una contraseña. |
| `BAFFAO_POSTGRES_URL` | URL de PostgreSQL (`postgres://user:password@host/db?sslmode=require`), cuando contiene una contraseña. |
| `BAFFAO_IDENTITY_SIGNING_KEYS` | Modo de sesión: claves privadas Ed25519 (PEM PKCS#8, `openssl genpkey -algorithm ed25519`) que firman el JWT de identidad. La primera firma y todas se publican (rotación). Obligatoria con almacenamiento compartido fuera de `dev_mode` cuando se define `upstream.identity_jwt`; en caso contrario se genera una clave efímera. |

## Nivel superior

| Clave | Por defecto | Descripción |
|---|---|---|
| `mode` | `"bff"` | `"bff"` (Backend For Frontend), `"tmb"` (Token-Mediating Backend) o `"session"` (solo sesión, consulta [`upstream`](#upstream-modo-de-sesión)). |
| `dev_mode` | `false` | Permite URL `http` e indicadores de cookie inseguros. Nunca lo uses en producción. |
| `base_path` | `"/baffao"` | Punto de montaje de los endpoints (`""` para la raíz). |

## `server`

| Clave | Por defecto | Descripción |
|---|---|---|
| `listen` | `"0.0.0.0:3000"` | Dirección de escucha. |

## `oauth`

| Clave | Por defecto | Descripción |
|---|---|---|
| `issuer` | obligatorio | Identificador del emisor. Debe coincidir exactamente con los metadatos descubiertos. |
| `client_id` | obligatorio | Identificador del cliente. |
| `token_endpoint_auth_method` | `"client_secret_basic"` | O `"client_secret_post"`. |
| `redirect_uri` | obligatorio | Debe ser `https://<origin><base_path>/auth/callback`. |
| `scopes` | `["openid"]` | Scopes solicitados. Mantenlos al mínimo. |
| `resources` | `[]` | Indicadores de recurso de la RFC 8707 en la petición de autorización. Los recursos de las rutas del proxy se añaden automáticamente. |
| `default_resource` | `null` | Recurso del token de acceso obtenido en el inicio de sesión. |
| `extra_authorization_params` | `{}` | Parámetros adicionales de la petición de autorización que se envían en cada inicio de sesión. Los parámetros del protocolo (`state`, `redirect_uri`, …) se rechazan. |
| `allowed_login_params` | `{}` | Parámetros por inicio de sesión aceptados en la cadena de consulta de `/auth/login`. Ver más abajo. |
| `claims` | `null` | Parámetro `claims` de la petición OIDC (objeto JSON con miembros `userinfo` y/o `id_token`), que se envía en cada inicio de sesión. Requiere `openid`. |
| `discovery` | `true` | Usar el descubrimiento de RFC 8414 / OIDC. |
| `endpoints` | `{}` | Sustituciones: `authorization_endpoint`, `token_endpoint`, `jwks_uri`, `userinfo_endpoint`, `revocation_endpoint`, `end_session_endpoint`. |
| `id_token_signing_algs` | todos los asimétricos | Algoritmos permitidos para el ID Token, intersecados con los metadatos del servidor de autorización. `HS*` se rechaza. |
| `fetch_userinfo` | `false` | Obtener claims del endpoint UserInfo tras el inicio de sesión. |
| `session_claims` | `["sub"]` | Claims que devuelve `/auth/check`. |
| `default_access_token_lifetime_secs` | `300` | Duración que se asume cuando el servidor de autorización omite `expires_in`. |
| `refresh_token_max_lifetime_secs` | `86400` | Duración del token de actualización (y por tanto de la sesión) cuando el servidor de autorización omite `refresh_expires_in`. |
| `refresh_skew_secs` | `30` | Actualizar con esta antelación antes de la expiración (limitada a la mitad de la duración del token). |
| `clock_leeway_secs` | `60` | Tolerancia de desfase de reloj para los ID Token. |
| `accepted_token_types` | `["Bearer"]` | Tipos de token aceptados del endpoint de tokens. |
| `post_login_redirect` | `"/"` | Ruta relativa tras iniciar sesión cuando no se indica `return_to`. |
| `post_logout_redirect` | `"/"` | Ruta relativa que devuelve el cierre de sesión (sin cierre de sesión iniciado por el RP). |
| `return_to_allowed_paths` | `["/"]` | Prefijos de ruta permitidos en `return_to`. |
| `rp_initiated_logout` | `false` | Devolver en el cierre de sesión la URL del `end_session_endpoint` del servidor de autorización. |
| `post_logout_redirect_uri` | `null` | URI absoluta registrada en el servidor de autorización para el cierre de sesión iniciado por el RP. |
| `backchannel_logout` | `false` | Activar `POST <base_path>/auth/backchannel-logout`. |
| `revoke_on_logout` | `true` | Revocar los tokens en el servidor de autorización (RFC 7009) al cerrar sesión. |
| `timeout_secs` | `10` | Tiempo de espera de las llamadas al servidor de autorización. |

### Parámetros por inicio de sesión

`GET <base_path>/auth/login` acepta `prompt`, `max_age`, `login_hint`, `acr_values` y `ui_locales` en su cadena de consulta, solo cuando figuran en `oauth.allowed_login_params`. Un parámetro que no figure, esté repetido o no sea válido hace que el inicio de sesión falle con `400 invalid_request`. Los valores aceptados se guardan en la transacción de inicio de sesión y se envían en la petición de autorización.

| Clave | Descripción |
|---|---|
| `prompt.values` | Valores de `prompt` permitidos entre `none`, `login`, `consent`, `select_account`, `create`. `none` no se puede combinar. |
| `max_age.max` | Mayor `max_age` aceptado, en segundos. |
| `max_age.enforce` | Rechazar el callback cuando el ID Token no tenga `auth_time` o este sea anterior al `max_age` solicitado (más `clock_leeway_secs`). Requiere `openid`. |
| `acr_values.values` | Referencias de clase de contexto de autenticación permitidas. |
| `acr_values.enforce` | Rechazar el callback cuando el `acr` del ID Token no sea uno de los valores solicitados. Requiere `openid`. |
| `login_hint.max_length` | Longitud máxima (por defecto 256, como mucho 2048). |
| `ui_locales.max_length` | Longitud máxima (por defecto 64). Cada etiqueta solo puede contener letras, dígitos y `-`. |

```json
"allowed_login_params": {
  "prompt": { "values": ["login", "select_account"] },
  "max_age": { "max": 3600, "enforce": true },
  "acr_values": { "values": ["urn:example:mfa"], "enforce": true },
  "login_hint": {}
}
```

Un parámetro no puede ser a la vez estático (`extra_authorization_params`) y por inicio de sesión.

## `session`

| Clave | Por defecto | Descripción |
|---|---|---|
| `mode` | `"server"` | `"server"` (el almacén guarda la sesión y la cookie contiene un ID aleatorio) o `"cookie"` (sesión cifrada en la cookie). |
| `cookie_name` | `"__Host-Http-baffao-session"` | Nombre de la cookie de sesión. |
| `same_site` | `"strict"` | `strict`, `lax` o `none`. Cualquier valor distinto de `strict` genera una advertencia. |
| `secure`, `http_only` | `true` | Solo se pueden desactivar en `dev_mode`. |
| `path`, `domain` | `"/"`, `null` | Las cookies `__Host-` requieren `Path=/` y ningún `Domain`. |
| `max_lifetime_secs` | `86400` | Duración absoluta de la sesión (limitada además por el token de actualización). |
| `transaction_cookie_name` | `"__Host-Http-baffao-tx"` | Cookie de la transacción de inicio de sesión (siempre `SameSite=Lax`). |
| `transaction_ttl_secs` | `600` | Duración de la transacción de inicio de sesión. |
| `cookie_max_chunks` | `4` | Máximo de cookies por sesión en modo cookie. |

## `csrf`

| Clave | Por defecto | Descripción |
|---|---|---|
| `header_name` | `"x-baffao-csrf"` | Cabecera personalizada obligatoria en los endpoints protegidos (con cualquier método). |
| `header_value` | `"1"` | Valor estático esperado (modo `header`). |
| `mode` | `"header"` | `"header"` (valor estático), `"token"` (token vinculado a la sesión obtenido de `/auth/check`) o `"double_submit"` (cookie firmada de doble envío). |
| `cookie_name` | `"__Host-baffao-csrf"` | Cookie que lleva el token firmado (modo `double_submit`). JavaScript la lee, así que no puede usar el prefijo `__Host-Http-` ni `__Http-`, y su nombre debe ser distinto de los de las cookies de sesión y de transacción. |
| `reject_cross_site` | `true` | Rechazar `Sec-Fetch-Site: cross-site`. |
| `check_origin` | `true` | Rechazar las peticiones que modifican estado cuyo `Origin` no esté permitido. |

La cabecera estática es la defensa recomendada. En el modo `double_submit`, los endpoints protegidos exigen que la
cabecera repita la cookie, y que la cookie esté firmada para la sesión actual: se rechaza una cookie inyectada o de otra
sesión. La cookie se crea al iniciar sesión, `/auth/check` la renueva cuando falta o no es válida y se borra junto con
la sesión. Un frontend en otro origen no puede leerla: usa `header` o `token` con CORS (una advertencia al arrancar lo
indica). Los tokens vinculados a la sesión de los modos `token` y `double_submit` se derivan de la primera clave de
cifrado, así que rotarla los renueva.

## `cors`

| Clave | Por defecto | Descripción |
|---|---|---|
| `allowed_origins` | `[]` | Orígenes exactos autorizados a llamar a Baffao con credenciales. Déjalo vacío en despliegues del mismo origen. |
| `max_age_secs` | `600` | Duración de la caché de la petición preflight. |

Las peticiones preflight solo permiten las cabeceras `Content-Type`, `Accept`, `Accept-Language` y CSRF.

## `proxy` (BFF)

| Clave | Por defecto | Descripción |
|---|---|---|
| `path` | `"/api"` | Punto de montaje bajo `base_path`. |
| `routes` | obligatorio en modo BFF | `[{ "prefix", "upstream", "methods", "scopes", "resource" }]`, consulta más abajo. |
| `forwarded` | `"none"` | `"x_forwarded_for"` o `"forwarded"` para enviar la IP del cliente al upstream. |
| `max_request_body_bytes` | `1048576` | Límite del cuerpo de la petición. |
| `max_response_body_bytes` | `10485760` | Límite del cuerpo de la respuesta. |
| `timeout_secs` | `30` | Tiempo de espera del upstream. |
| `retry_on_invalid_token` | `true` | Actualizar y reintentar una vez ante un `401` con `invalid_token`. |
| `forward_request_headers` | lista segura | Cabeceras de petición reenviadas al upstream. `Cookie`, `Authorization`, `Host`, las cabeceras hop-by-hop y `Forwarded` / `X-Forwarded-*` se rechazan. |
| `forward_response_headers` | lista segura | Cabeceras de respuesta devueltas al navegador. `Set-Cookie` y las cabeceras hop-by-hop se rechazan. |

Cada ruta tiene:

- `prefix`: la ruta bajo `proxy.path`. Gana el prefijo coincidente más largo, y `/` coincide con todo.
- `upstream`: la URL base de la API (HTTPS fuera de `dev_mode`). El prefijo se quita de la ruta de la petición y el
  resto se añade a esta URL: con `"prefix": "/orders"` y `"upstream": "https://order-api.example.com/v1"`,
  `/baffao/api/orders/42` llama a `https://order-api.example.com/v1/42`.
- `methods`: obligatorio, entre `GET`, `HEAD`, `POST`, `PUT`, `PATCH` y `DELETE`.
- `scopes`: scopes del token de acceso, un subconjunto de `oauth.scopes`. Vacío significa el token obtenido en el inicio
  de sesión.
- `resource`: indicador de recurso RFC 8707 del token.

## `upstream` (modo de sesión)

`mode: "session"` implementa RFC 10017 §7.1: inicio de sesión con OpenID Connect y una sesión en cookie del lado del servidor, sin OAuth entre el navegador y la aplicación. Baffao mantiene los endpoints de inicio de sesión, callback, comprobación y cierre de sesión bajo `base_path` (mismo comportamiento de sesión, CSRF y cierre de sesión que el BFF) y hace de proxy inverso de **todas las demás rutas** hacia una única aplicación upstream, añadiendo la identidad del usuario. La excepción es `/healthz`, a la que responde el propio Baffao. No se reenvía ningún token de acceso salvo que una ruta lo pida.

| Clave | Por defecto | Descripción |
|---|---|---|
| `url` | obligatorio | URL base de la aplicación (HTTPS fuera de `dev_mode`). |
| `public_paths` | `[]` | Prefijos de ruta que se reenvían sin sesión. Las demás rutas la necesitan: las navegaciones se redirigen al inicio de sesión (con `return_to`, si lo permite `oauth.return_to_allowed_paths`) y las demás peticiones reciben `401 unauthenticated`. |
| `identity_headers.enabled` | `true` | Enviar cabeceras de identidad. |
| `identity_headers.prefix` | `"x-baffao-"` | Prefijo del nombre de las cabeceras. **Se elimina toda cabecera entrante con este prefijo**, para que los clientes no puedan falsificarlas. |
| `identity_headers.claims` | `[]` | Claims que se envían además de `sub` (del ID Token y después de UserInfo con `oauth.fetch_userinfo`). `email` pasa a ser `x-baffao-email`, y `preferred_username`, `x-baffao-preferred-username`. |
| `identity_jwt` | `null` | JWT de identidad firmado, ver más abajo. |
| `access_token_routes` | `[]` | `[{ "prefix", "scopes", "resource" }]`: rutas que reciben además `Authorization: Bearer <access token>` (actualizado como en el BFF), para aplicaciones que llaman a API OAuth. |
| `forward_cookies` | `false` | Reenviar las cookies del navegador, salvo las de Baffao, y devolver el `Set-Cookie` de la aplicación, salvo para los nombres de cookie de Baffao. |
| `forward_request_headers` | lista del BFF + `user-agent`, `cache-control`, `pragma` | Cabeceras de petición reenviadas. `Cookie`, `Authorization` y las cabeceras hop-by-hop, de reenvío y de identidad se rechazan. |
| `forward_response_headers` | lista del BFF + `content-disposition`, `content-security-policy`, `link`, … | Cabeceras de respuesta devueltas. |

Los límites de cuerpo, el tiempo de espera y el reenvío de la IP del cliente vienen de `proxy.max_request_body_bytes`, `proxy.max_response_body_bytes`, `proxy.timeout_secs` y `proxy.forwarded`. Las peticiones que modifican estado (`POST`, `PUT`, `PATCH`, `DELETE`) con `Sec-Fetch-Site: cross-site` / `same-site` o un `Origin` ajeno se rechazan antes de llegar a la aplicación; aun así, esta debe proteger sus formularios frente a CSRF. Las redirecciones de la aplicación se devuelven al navegador, no se siguen.

Los valores de las cabeceras de identidad son UTF-8, con codificación por porcentaje para `%`, `,`, los espacios y los caracteres de control y no ASCII (decodifícalos con cualquier decodificador de URL). Los arrays se separan por comas; los números, booleanos y objetos son JSON.

`identity_jwt`:

| Clave | Por defecto | Descripción |
|---|---|---|
| `header` | `"x-baffao-identity"` | Cabecera que transporta el JWT (se elimina de las peticiones entrantes). |
| `audience` | origen del upstream | Claim `aud`. |
| `lifetime_secs` | `30` | `exp - iat`, como máximo 60. Se firma un token nuevo en cada petición. |
| `claims` | `[]` | Claims que se añaden a `iss` (el origen de Baffao), `aud`, `sub`, `iat`, `exp` y `jti`. |

El JWT se firma con `EdDSA` (Ed25519). Los upstream lo verifican con las claves publicadas en `GET <base_path>/jwks.json`, comprobando `iss`, `aud` y `exp`.

```json
{
  "mode": "session",
  "base_path": "/baffao",
  "session": { "same_site": "lax" },
  "upstream": {
    "url": "https://app.internal:8443",
    "public_paths": ["/assets", "/favicon.ico"],
    "identity_headers": { "claims": ["email", "name"] },
    "identity_jwt": { "claims": ["email"] }
  }
}
```

Con `SameSite=Strict` (por defecto), los usuarios que siguen un enlace desde otro sitio llegan a la aplicación sin su cookie de sesión y vuelven a pasar por el inicio de sesión; `lax` lo evita, y las peticiones entre sitios que modifican estado se siguen rechazando como se ha descrito.

## `tmb` (Token-Mediating Backend)

| Clave | Por defecto | Descripción |
|---|---|---|
| `allowed_scopes` | `[]` | Scopes que el frontend puede solicitar a `POST /auth/token`. |
| `allowed_resources` | `[]` | Indicadores de recurso que el frontend puede solicitar. |

## `rate_limit`

`enabled` (por defecto `true`) y después límites `{ "limit": n, "window_secs": s }` por endpoint, aplicados por IP de cliente y por sesión: `login` (30/60 s), `callback` (30/60 s), `check` (300/60 s), `token` (120/60 s), `logout` (30/60 s, también se usa para el cierre de sesión back-channel), `proxy` (1200/60 s, también se usa en el modo de sesión). Un `limit` de `0` desactiva un límite.

## `http`

| Clave | Por defecto | Descripción |
|---|---|---|
| `request_body_limit_bytes` | `1048576` | Límite del cuerpo en los endpoints de autenticación. |
| `request_timeout_secs` | `60` | Tiempo de espera global de las peticiones. |
| `trusted_proxies` | `[]` | CIDR de los proxies inversos cuyo `X-Forwarded-For` es de confianza. |

## `static_files`

| Clave | Por defecto | Descripción |
|---|---|---|
| `path` | obligatorio | Directorio que se sirve. |
| `spa_fallback` | `true` | Servir `index.html` para las rutas desconocidas. |
| `content_security_policy` | política estricta `'self'` | `null` la desactiva (advertencia). |
| `headers` | `{}` | Cabeceras de respuesta adicionales. |

## `storage`

| Clave | Por defecto | Descripción |
|---|---|---|
| `type` | `"memory"` | `"memory"` (una sola instancia), `"redis"` o `"postgres"`. |
| `redis_url` | `null` | Es preferible `BAFFAO_REDIS_URL`. Requiere Redis ≥ 6.2. |
| `postgres_url` | `null` | Es preferible `BAFFAO_POSTGRES_URL`. Fuera de `dev_mode` debe contener `sslmode=require` (se verifica el certificado del servidor). |
| `postgres_ca_file` | `null` | Archivo PEM con certificados de CA de confianza para PostgreSQL, además de las raíces del sistema. |
| `postgres_max_connections` | `16` | Tamaño del pool de conexiones de PostgreSQL. |
| `key_prefix` | `"baffao:"` | Prefijo de las claves (claves de Redis, filas de PostgreSQL). |
| `memory_max_entries` | `100000` | Límite del almacén en memoria. |

### PostgreSQL

El esquema se crea y se actualiza con un comando explícito e idempotente, que se ejecuta antes del primer arranque y después de cada actualización:

```bash
BAFFAO_POSTGRES_URL='postgres://baffao:…@db.internal/baffao?sslmode=require' baffao-server migrate
```

`serve` y `check-config` se niegan a arrancar mientras haya migraciones pendientes. Las entradas viven en la tabla `baffao_kv` (`key`, `value`, `expires_at`); las filas caducadas nunca se devuelven y se purgan cada minuto. Una vez migrada la base de datos, su usuario solo necesita `SELECT`, `INSERT`, `UPDATE` y `DELETE` sobre `baffao_kv`.

Ventajas e inconvenientes frente a Redis:

- **Latencia y carga**: cada carga de sesión, actualización de la caché de tokens y comprobación de limitación de tasa es una sentencia SQL. Cuenta con unos milisegundos por petición en lugar de menos de un milisegundo, y ajusta `postgres_max_connections` (por instancia) al límite de conexiones de la base de datos.
- **Los contadores de limitación de tasa** son actualizaciones de filas (`INSERT … ON CONFLICT`). Son exactos, pero con mucho tráfico generan carga de escritura y rotación en la tabla; mantén los límites de tasa en el borde delante de Baffao, o usa `BackendBuilder::rate_limit_store` con un almacén en memoria o Redis para los contadores.
- **La caducidad** es diferida: las filas caducadas dejan de ser visibles de inmediato, pero las borra la purga periódica, así que la tabla contiene hasta un minuto de entradas caducadas. Autovacuum debe ser capaz de seguir el ritmo de borrado.
- **Durabilidad**: las sesiones sobreviven a los reinicios de la base de datos, y no se necesita ningún servicio adicional si ya operas PostgreSQL.

## `telemetry`

| Clave | Por defecto | Descripción |
|---|---|---|
| `log_format` | `"pretty"` | `"pretty"` o `"json"`. |
| `log_level` | `"info"` | Filtro por defecto (`RUST_LOG` lo sustituye). |
| `metrics.enabled` | `false` | Servir métricas de Prometheus. |
| `metrics.listen` | `"127.0.0.1:9090"` | Listener de métricas (`/metrics`), separado del público. |
| `otlp.endpoint` | `null` | Endpoint de trazas OTLP/HTTP. Requiere la [característica de compilación](/es/docs/baffao/installation/#características-de-cargo) `otel`, que la imagen de contenedor no incluye. |
| `otlp.service_name` | `"baffao"` | Atributo de recurso `service.name`. |

Las métricas son `baffao_http_requests_total` (por método y estado), `baffao_http_request_duration_seconds` (por
método) y `baffao_events_total` (eventos de seguridad, por tipo). Esta sección no controla los datos de uso anónimos que
envía la imagen oficial, consulta [Telemetría](/es/docs/baffao/#telemetría).
