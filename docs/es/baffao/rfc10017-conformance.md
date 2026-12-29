---
title: "Conformidad con RFC 10017"
description: Declaración requisito a requisito de cómo cumple Baffao la RFC 10017 (BCP 212), con las claves de configuración y los tests que cubren cada fila.
sidebar:
  order: 11
---

Este documento declara, requisito a requisito, cómo cumple Baffao la [RFC 10017 / BCP 212 "OAuth 2.0 for Browser-Based Applications"](https://www.rfc-editor.org/rfc/rfc10017.html) (agosto de 2026). Cubre los requisitos normativos de §6.1.3 (Backend For Frontend) y §6.2.3 (Token-Mediating Backend), además de las guías de implementación relacionadas de §6.1.2, §6.2.2 y §9. Se ha redactado a partir del texto de la RFC.

Valores de **Estado**:

- **Implementado**: Baffao lo impone y no se puede desactivar fuera de `dev_mode`.
- **Configurable**: el comportamiento seguro es el predeterminado; una clave de configuración puede relajarlo (con una advertencia al arrancar cuando es relevante).
- **Responsabilidad del operador**: queda fuera de lo que un BFF puede imponer; consulta [el modelo de amenazas](/es/docs/baffao/threat-model/).
- **No implementado**: no forma parte de la distribución de código abierto.

**Configuración** enumera las claves de configuración (consulta la [referencia de configuración](/es/docs/baffao/configuration/)) y las variables de entorno. **Test** enumera los tests que cubren la fila, como `file::function`. `cargo test -p baffao-server` falla cuando una clave de configuración o un test referenciados ya no existen, o cuando una fila implementada o configurable no tiene ningún test.

## Backend For Frontend (§6.1.3)

| ID | § | Requisito | Nivel | Estado | Configuración | Test |
|---|---|---|---|---|---|---|
| BFF-1 | 6.1.3.1 | El BFF actúa como cliente confidencial con credenciales establecidas en el servidor de autorización. | MUST | Implementado | `oauth.token_endpoint_auth_method`, `BAFFAO_CLIENT_SECRET` | `baffao-backend/tests/e2e.rs::startup_refuses_missing_credentials_and_bad_metadata`, `baffao-core/src/client_auth.rs::empty_credentials_are_refused` |
| BFF-2 | 6.1.3.1 | El BFF usa la concesión de código de autorización tal como se describe en RFC 9700 §2.1.1 (PKCE, sin concesión implícita ni de contraseña). | MUST | Implementado | — | `baffao-core/tests/auth_flow_test.rs::pkce_flow_end_to_end`, `baffao-core/src/pkce/tests.rs::only_s256_is_supported`, `baffao-core/src/auth_server.rs::s256_required_when_advertised`, `baffao-backend/tests/e2e.rs::callback_negative_cases` |
| BFF-3 | 6.1.3.2 | Las cookies llevan el indicador `Secure`. | MUST | Implementado | `session.secure` | `baffao-core/src/cookies.rs::insecure_flags_rejected_outside_dev_mode`, `baffao-backend/tests/e2e.rs::bff_full_flow` |
| BFF-4 | 6.1.3.2 | Las cookies llevan el indicador `HttpOnly`. La cookie CSRF opcional de doble envío (`csrf.mode: "double_submit"`) no es `HttpOnly` a propósito: la aplicación tiene que leerla, y no concede ningún acceso. | MUST | Implementado | `session.http_only` | `baffao-core/src/cookies.rs::insecure_flags_rejected_outside_dev_mode`, `baffao-backend/tests/e2e.rs::bff_full_flow` |
| BFF-5 | 6.1.3.2 | Las cookies tienen `SameSite=Strict`. La cookie de la transacción de inicio de sesión es `SameSite=Lax` a propósito: debe enviarse en la navegación entre sitios de vuelta desde el servidor de autorización, y es de un solo uso, de corta duración y no concede ningún acceso. | SHOULD | Configurable | `session.same_site` | `baffao-core/src/cookies.rs::warnings`, `baffao-backend/tests/e2e.rs::bff_full_flow` |
| BFF-6 | 6.1.3.2 | La ruta de la cookie es `/`. | SHOULD | Configurable | `session.path` | `baffao-core/src/cookies.rs::host_prefix_constraints` |
| BFF-7 | 6.1.3.2 | El atributo `Domain` no se define. | SHOULD NOT | Configurable | `session.domain` | `baffao-core/src/cookies.rs::host_prefix_constraints` |
| BFF-8 | 6.1.3.2 | Los nombres de las cookies usan el prefijo `__Host-Http-`. | SHOULD | Configurable | `session.cookie_name`, `session.transaction_cookie_name` | `baffao-core/src/cookies.rs::defaults_are_valid`, `baffao-backend/src/config.rs::defaults_are_secure` |
| BFF-9 | 6.1.3.2 | Las sesiones del lado del cliente que contienen tokens están cifradas. Baffao siempre las cifra (XChaCha20-Poly1305), y también cifra en reposo los registros de sesión del servidor. | SHOULD | Implementado | `session.mode`, `BAFFAO_ENCRYPTION_KEYS` | `baffao-core/src/session.rs::cookie_store_roundtrip_chunking_and_revocation`, `baffao-core/src/session.rs::server_store_roundtrip_and_encryption`, `baffao-backend/tests/e2e.rs::cookie_session_mode_flow` |
| BFF-10 | 6.1.3.3 | El BFF implementa una defensa CSRF adecuada: cabecera personalizada, CORS restringido a los orígenes enumerados, comprobaciones de `Sec-Fetch-Site` y `Origin`, `SameSite=Strict`. | MUST | Implementado | `csrf.mode`, `csrf.reject_cross_site`, `csrf.check_origin`, `cors.allowed_origins` | `baffao-core/src/csrf.rs::cross_site_and_origin`, `baffao-backend/tests/e2e.rs::csrf_defense`, `baffao-backend/tests/e2e.rs::cors_preflight` |
| BFF-11 | 6.1.3.3.2 | La aplicación incluye una cabecera de petición personalizada, para que las peticiones entre orígenes siempre necesiten un preflight. | SHOULD | Implementado | `csrf.header_name`, `csrf.header_value` | `baffao-core/src/csrf.rs::header_required_for_every_method`, `baffao-backend/tests/e2e.rs::csrf_defense` |
| BFF-12 | 6.1.3.3.2 | Cuando se usa la cabecera personalizada, todas las peticiones entrantes la llevan. Se exige con cualquier método en los endpoints de comprobación, cierre de sesión, token, proxy e inicio de sesión de extensiones. Los endpoints de inicio de sesión y callback son navegaciones de nivel superior protegidas por la transacción de inicio de sesión (cookie, `state`, PKCE), y el cierre de sesión back-channel es una llamada entre servidores autenticada mediante un token de cierre de sesión firmado. | MUST | Implementado | `csrf.header_name` | `baffao-core/src/csrf.rs::header_required_for_every_method`, `baffao-backend/tests/e2e.rs::csrf_defense`, `baffao-backend/tests/e2e.rs::extension_points` |
| BFF-13 | 6.1.3.3.3 | Tokens antifalsificación como alternativa a la cabecera estática: un token vinculado a la sesión que devuelve el endpoint check (`token`), o una cookie firmada de doble envío (`double_submit`). | — | Configurable | `csrf.mode`, `csrf.cookie_name` | `baffao-core/src/csrf.rs::token_mode`, `baffao-core/src/csrf.rs::double_submit_mode`, `baffao-backend/tests/e2e.rs::csrf_token_mode`, `baffao-backend/tests/e2e.rs::csrf_double_submit_mode` |
| BFF-14 | 6.1.3.4 | Impacto en la privacidad de un BFF proporcionado o alojado por un tercero. | — | Responsabilidad del operador | — | — |
| BFF-15 | 6.1.3.5 | Los servidores de recursos saben que existe el BFF y adaptan la limitación de tasa y las medidas contra abusos. Baffao limita la tasa por IP de cliente y sesión y puede reenviar la IP del cliente. | — | Responsabilidad del operador | `proxy.forwarded`, `rate_limit.enabled`, `http.trusted_proxies` | `baffao-backend/tests/e2e.rs::rate_limiting`, `baffao-backend/src/client_ip.rs::trusted_chain` |
| BFF-16 | 6.1.3.6 | Controles estrictos de las peticiones salientes: los destinos se validan contra una lista explícita de servidores de recursos permitidos. | MUST | Implementado | `proxy.routes` | `baffao-core/src/proxy.rs::resolves_with_prefix_boundaries`, `baffao-core/src/proxy.rs::config_validation`, `baffao-backend/tests/e2e.rs::proxy_allow_list` |
| BFF-17 | 6.1.3.6 | El enrutamiento por ruta aplica una validación estricta para que solo se pueda acceder a los destinos autorizados (segmentos con puntos, separadores codificados, barras invertidas, URL final mantenida bajo la base del upstream, sin seguir redirecciones). | MUST | Implementado | `proxy.routes` | `baffao-core/src/proxy.rs::traversal_is_rejected`, `baffao-backend/tests/e2e.rs::proxy_allow_list` |
| BFF-18 | 6.1.3.6 | Los métodos HTTP están restringidos por endpoint. | — | Implementado | `proxy.routes` | `baffao-core/src/proxy.rs::method_restriction`, `baffao-backend/tests/e2e.rs::proxy_allow_list` |
| BFF-19 | 6.1.3.6 | Un proxy configurable dinámicamente solo permite hosts y rutas autorizados explícitamente. Las rutas de Baffao son estáticas: se validan al arrancar y nunca se cambian en tiempo de ejecución ni mediante peticiones. | MUST | Implementado | `proxy.routes` | `baffao-core/src/proxy.rs::config_validation`, `baffao-backend/src/config.rs::rejects_insecure_settings` |
| BFF-20 | 6.1.3.7 | Seguridad avanzada: autenticación de cliente basada en claves, tokens vinculados al remitente. La distribución de código abierto expone los puntos de extensión `ClientAuthenticator` y `OutboundRequestSigner`; las implementaciones se incluyen en Baffao Enterprise. | — | No implementado | — | `baffao-backend/tests/e2e.rs::extension_points` |

## Token-Mediating Backend (§6.2.3)

| ID | § | Requisito | Nivel | Estado | Configuración | Test |
|---|---|---|---|---|---|---|
| TMB-1 | 6.2.3.1 | El token-mediating backend actúa como cliente confidencial. | MUST | Implementado | `oauth.token_endpoint_auth_method`, `BAFFAO_CLIENT_SECRET` | `baffao-backend/tests/e2e.rs::startup_refuses_missing_credentials_and_bad_metadata`, `baffao-core/src/client_auth.rs::empty_credentials_are_refused` |
| TMB-2 | 6.2.3.1 | Usa la concesión de código de autorización tal como se describe en RFC 9700 §2.1.1. | MUST | Implementado | — | `baffao-core/tests/auth_flow_test.rs::pkce_flow_end_to_end`, `baffao-backend/tests/e2e.rs::tmb_token_endpoint` |
| TMB-3 | 6.2.3.2 | Se aplican los requisitos de cookies de §6.1.3.2 (filas BFF-3 a BFF-9): se usa el mismo código de cookies en ambos modos. | MUST / SHOULD | Implementado | `session.secure`, `session.http_only`, `session.same_site` | `baffao-core/src/cookies.rs::defaults_are_valid`, `baffao-backend/tests/e2e.rs::tmb_token_endpoint` |
| TMB-4 | 6.2.3.3 | Las defensas CSRF protegen los endpoints donde la aplicación obtiene tokens de acceso (`POST /auth/token`) y los endpoints de comprobación y cierre de sesión. | MUST | Implementado | `csrf.header_name` | `baffao-backend/tests/e2e.rs::tmb_token_endpoint` |
| TMB-5 | 6.2.2.3 | No se devuelve un token de acceso en caché con un superconjunto de los scopes solicitados; el token de actualización se usa para obtener un token con scopes reducidos (y restringido por audiencia con RFC 8707). Los tokens más amplios de lo solicitado se rechazan. | SHOULD NOT / SHOULD | Implementado | `tmb.allowed_scopes`, `tmb.allowed_resources` | `baffao-backend/tests/e2e.rs::tmb_token_endpoint`, `baffao-core/src/token.rs::cache_key_distinguishes_scope_and_resource` |
| TMB-6 | 6.2.3.4 | Autenticación de cliente basada en claves. Disponible a través del punto de extensión `ClientAuthenticator` (Baffao Enterprise). | — | No implementado | — | — |

La RFC 10017 §6.2.4.4 recomienda el BFF frente al token-mediating backend; Baffao usa `mode: "bff"` por defecto y registra una advertencia en modo `tmb`.

## Guías de implementación relacionadas (§6.1.2, §6.2.2, §9)

| ID | § | Guía | Nivel | Estado | Configuración | Test |
|---|---|---|---|---|---|---|
| GEN-1 | 6.1.2.2, 6.2.2.2 | La duración de la sesión está limitada por la del token de actualización, y la sesión se invalida cuando se rechaza el token de actualización. | — | Implementado | `session.max_lifetime_secs`, `oauth.refresh_token_max_lifetime_secs` | `baffao-backend/tests/e2e.rs::session_lifetime_capped_by_refresh_token`, `baffao-backend/tests/e2e.rs::invalid_grant_invalidates_session`, `baffao-core/src/session.rs::expiry_is_never_extended` |
| GEN-2 | 6.1.2.3 | Las sesiones del lado del cliente se pueden revocar: el cierre de sesión revoca los tokens en el servidor de autorización y registra una marca de revocación. | — | Configurable | `session.mode`, `oauth.revoke_on_logout` | `baffao-backend/tests/e2e.rs::cookie_session_mode_flow`, `baffao-backend/tests/e2e.rs::bff_full_flow` |
| GEN-3 | 6.1.2.4 | Los claims del ID Token se asocian a la sesión; solo los claims configurados se exponen a la aplicación. | — | Configurable | `oauth.session_claims`, `oauth.fetch_userinfo` | `baffao-backend/tests/e2e.rs::bff_full_flow`, `baffao-core/tests/security_test.rs::valid_id_token` |
| GEN-4 | 9.1 | Los tokens de acceso tienen scopes mínimos y están restringidos a un único recurso (RFC 8707). | — | Configurable | `oauth.scopes`, `oauth.resources`, `proxy.routes` | `baffao-backend/tests/e2e.rs::bff_full_flow`, `baffao-backend/tests/e2e.rs::tmb_token_endpoint` |
| GEN-5 | 9.3 | Mitigación de la confusión de servidores de autorización (RFC 9700 §4.4): validación de `iss` de RFC 9207 y coincidencia exacta del emisor. | — | Implementado | `oauth.issuer` | `baffao-core/src/auth.rs::state_and_iss_validation`, `baffao-core/src/auth_server.rs::exact_issuer_match`, `baffao-backend/tests/e2e.rs::callback_negative_cases` |
| GEN-6 | 9.4 | Una aplicación por origen. | — | Responsabilidad del operador | `cors.allowed_origins` | — |
| GEN-7 | 6.1.4.1 | Una Content Security Policy limita la ejecución de código malicioso. Baffao define una política estricta en los archivos estáticos que sirve. | — | Configurable | `static_files.content_security_policy` | `baffao-backend/src/config.rs::static_files_have_a_strict_csp_by_default` |

## Lo que ningún BFF resuelve

La conformidad no hace a una aplicación inmune al JavaScript malicioso. Lo siguiente sigue abierto con cualquier BFF o token-mediating backend, Baffao incluido:

- **Client hijacking** (§5.2.3, §6.1.4.1): el código que se ejecuta en el origen de la aplicación puede enviar peticiones a través del navegador del usuario (§5.1.4) y usar la sesión mientras la página esté abierta. Solo evitar la ejecución de código malicioso (programación segura, higiene de dependencias, CSP) lo detiene. Unas rutas de proxy acotadas y la autorización en el servidor de recursos limitan el daño.
- **Robo de tokens en el token-mediating backend** (§6.2.4.1): los tokens de acceso entregados al frontend pueden robarse y reutilizarse hasta que expiren.
- **Vecinos del mismo sitio y del mismo origen** (§6.1.3.3.1, §9.4): otra aplicación, o un subdominio del mismo sitio que haya sido tomado, debilita las defensas basadas en `SameSite` y en el origen.
- **Un BFF comprometido** (§6.1.4.1): el BFF guarda todos los tokens. Su host, su configuración y sus claves de cifrado deben protegerse como los de cualquier cliente confidencial.
- **Ajustes del servidor de autorización y del servidor de recursos**: la rotación o la vinculación al remitente de los tokens de actualización, la duración de los tokens, la protección contra el enmarcado de las páginas de inicio de sesión y la limitación de tasa por usuario se configuran fuera de Baffao (consulta la [lista de comprobación del servidor de autorización](/es/docs/baffao/authorization-server-checklist/)).
