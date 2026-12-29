---
title: "Modelo de amenazas y guía de despliegue"
description: Los ataques de los que defiende Baffao, lo que sigue siendo responsabilidad del operador y las reglas de despliegue que seguir en producción.
sidebar:
  order: 9
---

Este documento relaciona las amenazas de la [RFC 10017](https://www.rfc-editor.org/rfc/rfc10017.html) (§6.1.4 para el BFF, §6.2.4 para el Token-Mediating Backend) con las defensas de Baffao y con lo que sigue siendo responsabilidad del operador. La declaración de conformidad requisito a requisito está en la [declaración de conformidad con RFC 10017](/es/docs/baffao/rfc10017-conformance/).

## Elige el patrón BFF

La guía [Elegir un patrón](/es/docs/baffao/choose-a-pattern/) te ayuda a decidir. Abajo está el razonamiento de seguridad.

La RFC 10017 §6.2.4.4 recomienda el BFF frente al Token-Mediating Backend. Con el BFF, un JavaScript malicioso que se ejecute en la aplicación (XSS, dependencia comprometida) todavía puede *usar* la sesión mientras la página esté abierta (**client hijacking**, §6.1.4.1), pero no puede *exfiltrar* tokens: los tokens de acceso y actualización nunca salen del backend. Con el TMB, los tokens de acceso se entregan a JavaScript y pueden robarse y reutilizarse hasta que expiren. Usa el TMB solo cuando el frontend deba llamar directamente a los servidores de recursos. En ese caso, mantén los tokens de acceso de corta duración y con scopes acotados (`tmb.allowed_scopes`, `tmb.allowed_resources`).

## Modo de sesión: cuándo usarlo

`mode: "session"` sigue RFC 10017 §7.1: para una aplicación de un solo dominio (renderizada en el servidor o con su propia API de backend) que no necesita OAuth entre el navegador y su backend, el inicio de sesión con OpenID Connect más una sesión en cookie es más sencillo que un BFF. Elígelo cuando la aplicación solo necesite saber **quién** es el usuario. Elige el BFF cuando el navegador llame a API protegidas con OAuth, o cuando intervengan varios servidores de recursos. Ambos mantienen los tokens fuera del navegador; el modo de sesión solo expone al upstream la identidad del usuario (y el token de acceso en las rutas de `upstream.access_token_routes`).

En qué debe confiar el upstream y qué debe hacer:

- **Suplantación de cabeceras.** Baffao elimina toda cabecera entrante que empiece por `upstream.identity_headers.prefix`, y la cabecera del JWT de identidad, antes de añadir las suyas. Esto solo sirve si las cabeceras de identidad no pueden llegar a la aplicación por ningún otro camino.
- **Upstream accesible sin Baffao.** Si los clientes (u otros servicios internos) pueden llegar directamente a la aplicación, pueden enviar cualquier cabecera de identidad. Haz que la aplicación sea accesible solo desde Baffao (red privada, cortafuegos, mTLS) **o** verifica el JWT de identidad en lugar de confiar en las cabeceras: la firma contra `<base_path>/jwks.json`, `iss`, `aud` y `exp` (como máximo 60 segundos), que alguien que llame directamente no puede falsificar.
- **CSRF.** La cookie de sesión se envía en las navegaciones y en los envíos de formularios. Baffao rechaza las peticiones entre sitios y del mismo sitio que modifican estado (`Sec-Fetch-Site`, `Origin`), pero la aplicación debe mantener sus propios tokens CSRF en los formularios, sobre todo para los navegadores que no envían ninguna de las dos cabeceras.
- El **client hijacking** (§7.1.1) sigue presente: un JavaScript malicioso en el origen de la aplicación actúa como el usuario.

## Capacidades del atacante y defensas

| Amenaza | Defensa de Baffao | Responsabilidad del operador |
|---|---|---|
| Un JavaScript malicioso roba tokens | BFF: los tokens se quedan en el servidor, cifrados en reposo; la cookie de sesión es `HttpOnly`. TMB: solo se devuelven tokens de acceso de corta duración y con el scope exacto, nunca tokens de actualización. | Evita el XSS. Sirve una Content-Security-Policy estricta (`static_files.content_security_policy`). |
| Un JavaScript malicioso actúa como el usuario (client hijacking) | Las peticiones se limitan a rutas y métodos de proxy explícitos. Los límites de tasa se aplican por sesión. El cierre de sesión revoca los tokens en el servidor de autorización. | Mantén al mínimo la lista de permitidos del proxy. Usa la autorización en el servidor de recursos. Usa CSP. |
| Un JavaScript malicioso lanza un nuevo inicio de sesión en un iframe o una ventana emergente para obtener tokens nuevos | La transacción de inicio de sesión y los tokens se quedan en el servidor; el callback solo define una cookie `HttpOnly`. | Haz que el servidor de autorización rechace el enmarcado (`X-Frame-Options` / `frame-ancestors`). |
| Falsificación de petición en sitios cruzados | Cabecera personalizada en cada petición protegida, así que ninguna petición simple entre orígenes puede llevarla. Opcionalmente, un token vinculado a la sesión o una cookie firmada de doble envío (`csrf.mode`). CORS solo aprueba los orígenes enumerados. Se rechazan `Sec-Fetch-Site: cross-site` y los `Origin` ajenos. Cookie de sesión `SameSite=Strict`. El cierre de sesión es un `POST`. | No incluyas orígenes no fiables en `cors.allowed_origins`. |
| CSRF de inicio de sesión / inyección de código de autorización | Transacción de inicio de sesión de un solo uso en el servidor, vinculada al navegador mediante una cookie. Comparación de `state` en tiempo constante. PKCE S256. `nonce` en el ID Token. | — |
| Confusión de servidores de autorización (§9.3) | Validación de `iss` de RFC 9207 (obligatoria cuando se anuncia). Coincidencia exacta del emisor durante el descubrimiento. Un servidor de autorización por backend y una sola URI de redirección. | Ejecuta una instancia de Baffao (o URI de redirección) por cada servidor de autorización. |
| Fijación de sesión | Las sesiones solo se crean tras un callback correcto, con un identificador nuevo de 256 bits. Cualquier sesión anterior se borra. | — |
| Cookie de sesión robada | Prefijo `__Host-Http-`, `Secure`, `HttpOnly`, `SameSite=Strict`. Duración absoluta limitada por el token de actualización. Cierre de sesión back-channel. | HTTPS en todas partes (HSTS). Un `session.max_lifetime_secs` corto. |
| Token de actualización robado | Se guarda en el servidor y cifrado. Se admite la rotación, y la sesión se invalida ante `invalid_grant`. | Activa en el servidor de autorización la rotación o la vinculación al remitente de los tokens de actualización. Define una duración absoluta para ellos. |
| Compromiso del almacenamiento | Los registros de sesión y las transacciones están cifrados (XChaCha20-Poly1305, AAD = clave de almacenamiento). Las claves de almacenamiento son hashes de los ID de sesión. | Protege `BAFFAO_ENCRYPTION_KEYS`. Usa Redis o PostgreSQL con autenticación y TLS (`rediss://`, `sslmode=require`). |
| Inyección de parámetros de inicio de sesión | `/auth/login` solo reenvía `prompt`, `max_age`, `login_hint`, `acr_values` y `ui_locales` cuando están permitidos en `oauth.allowed_login_params`, con comprobaciones de valor por parámetro. Los parámetros del protocolo nunca se pueden definir. Los valores aceptados viven en la transacción de inicio de sesión del servidor, y `max_age` / `acr_values` se pueden exigir contra el ID Token en el callback. | Exige `max_age` / `acr_values` cuando sean decisiones de seguridad (reautenticación, MFA): se puede crear un enlace de inicio de sesión sin ellos, así que el servidor de recursos o la aplicación también deben comprobar los claims de la sesión. |
| Redirección abierta | `return_to` debe ser una ruta relativa del mismo origen cuya ruta resuelta (tras eliminar los segmentos con puntos) esté en `oauth.return_to_allowed_paths`. | — |
| Abuso del proxy (SSRF, path traversal) | Rutas explícitas, upstreams HTTPS, rechazo de segmentos con puntos, separadores codificados y barras invertidas, una comprobación de la URL final contra el prefijo del upstream y sin seguir redirecciones. `Cookie`, `Authorization` y las cabeceras hop-by-hop y de reenvío nunca se reenvían, y el `Set-Cookie` del upstream nunca se devuelve, digan lo que digan las listas de cabeceras permitidas. | Apunta las rutas a las bases de upstream más acotadas. |
| Fuga de información | Solo códigos de error estables. Los logs nunca incluyen cadenas de consulta, cabeceras ni tokens. El `Set-Cookie` del upstream y las cabeceras no enumeradas se descartan. | Mantén los logs de acceso del proxy inverso libres de cadenas de consulta (en el callback contienen el código de autorización). |
| Agotamiento de recursos | Límites de tasa por IP y por sesión. Almacén en memoria acotado. Límites de tamaño de cuerpo, tiempos de espera y un TTL en cada elemento almacenado. | Configura `http.trusted_proxies` para que las IP de cliente sean correctas. Limita la tasa también en el borde. |

## Reglas de despliegue

### Mismo origen y una aplicación por origen (§9.4)

Sirve el frontend y Baffao desde el **mismo origen** (por ejemplo, `https://app.example.com` tanto para la SPA como para `/baffao/*`). Así las defensas de cookies, CORS y CSRF son las más sencillas y estrictas. No alojes otras aplicaciones en el mismo origen: cualquier script de un origen puede usar la sesión BFF de ese origen. Las cookies con el prefijo `__Host-` no se pueden compartir con subdominios hermanos.

### BFF alojado por un tercero (§6.1.3.4)

Un BFF operado por un tercero ve todos los tokens y todas las peticiones a la API de todos los usuarios. Usa un BFF alojado solo si lo opera alguien en quien también confiarías como cliente OAuth de tu servidor de autorización. Es preferible ejecutar Baffao en tu propia infraestructura, junto a tu aplicación.

### Servidores de recursos (§6.1.3.5)

Con el BFF, todo el tráfico de la API viene de las direcciones IP de Baffao, así que los servidores de recursos pierden la señal de la IP de cada usuario. Limita la tasa por token de acceso o por sujeto en el servidor de recursos. Activa `proxy.forwarded: "x_forwarded_for"` o `"forwarded"` cuando los servidores de recursos necesiten la dirección del cliente (y confía en ella solo cuando venga de Baffao).

### Transporte y claves

- Termina TLS delante de Baffao y activa HSTS. `dev_mode` (que permite `http`) nunca debe usarse en producción.
- Genera las claves de cifrado con `openssl rand -base64 32`. Rótalas anteponiendo una clave nueva (`k2:…,k1:…`) y eliminando la antigua pasado `session.max_lifetime_secs`. Rotar la primera clave también renueva los tokens CSRF de los modos `token` y `double_submit`; el [cliente de JavaScript](/es/docs/baffao/javascript-client/) lo gestiona.
- Con más de una instancia, usa almacenamiento Redis o PostgreSQL para compartir las sesiones, las transacciones de inicio de sesión, los bloqueos de actualización y los límites de tasa.

### Modo de sesión en cookie

`session.mode: "cookie"` guarda la sesión cifrada (tokens incluidos) en el navegador (§6.1.2.3). El cierre de sesión y el cierre de sesión back-channel siguen funcionando gracias a las marcas de revocación del almacén compartido. Con rotación de tokens de actualización, las peticiones concurrentes se coordinan mediante una copia de corta duración en el servidor. Las sesiones en el servidor siguen siendo la opción por defecto y la recomendada.

## Verificación

Los invariantes anteriores se comprueban con tests de propiedades (confinamiento de la URL del proxy, filtrado de cabeceras) y con los objetivos de fuzzing de [fuzz/](https://github.com/cerberauth/baffao/blob/main/fuzz/README.md) (rutas del proxy, `return_to`, ID Token, sesiones en cookie, `X-Forwarded-For`, respuestas de autorización). Informa de las vulnerabilidades como se describe en [SECURITY.md](https://github.com/cerberauth/baffao/blob/main/SECURITY.md).
