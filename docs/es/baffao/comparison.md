---
title: "Comparativa con otros enfoques de sesión, BFF y proxy"
description: Cómo se compara Baffao con oauth2-proxy, Duende BFF, Curity Token Handler, el backend alojado de FusionAuth y mod_auth_openidc, y cuándo elegir cada uno.
sidebar:
  order: 12
---

Cómo se compara Baffao con otras formas de mantener los tokens OAuth fuera del navegador. Las celdas de otros proyectos se comprobaron con su propia documentación el 2026-12-07 (fuentes al final). Una celda marcada como *sin verificar* no se encontró en esa documentación: puede que esté soportado, pero no lo afirmamos ni lo negamos. Se agradecen las correcciones mediante pull requests con un enlace a la documentación del proveedor.

| | Baffao | oauth2-proxy | Duende BFF | Curity Token Handler | Backend alojado de FusionAuth | mod_auth_openidc |
|---|---|---|---|---|---|---|
| Forma | Servidor independiente | Proxy inverso, o endpoint de autenticación para `auth_request` de Nginx [1] | Biblioteca .NET para ASP.NET Core [2] | OAuth Agent más OAuth Proxy, normalmente un plugin de API gateway [3] | Endpoints alojados por FusionAuth (`/app/login`, `/app/callback`, …) [4] | Módulo de Apache HTTP Server, relying party de OpenID Connect [5] |
| Patrones de RFC 10017 | BFF (§6.1), token-mediating backend (§6.2) y solo sesión (§7.1) | Proxy inverso delante de la aplicación (lo más parecido a §7.1) | BFF (§6.1) | BFF (§6.1), dividido en agente y proxy | Tokens en cookies enviadas directamente a las API | Relying party delante de la aplicación (lo más parecido a §7.1) |
| Tokens fuera del alcance de JavaScript | Sí | Sí, en el almacén de sesiones [1] | Sí [2] | Sí, «los tokens no llegan a la SPA en absoluto» [3] | Tokens de acceso y actualización en cookies `HttpOnly`; la cookie del ID Token es legible por JavaScript [4] | *sin verificar* |
| Llamadas a las API | Rutas de proxy en lista de permitidos, con métodos, scopes y recurso por ruta | El token de acceso se pasa al upstream en `X-Forwarded-Access-Token` (`pass_access_token`) [1] | Proxy inverso que intercambia la cookie por un token de acceso [2] | El OAuth Proxy traduce la cookie en un token de acceso [3] | Sin proxy: las API reciben las cookies directamente, lo que requiere un dominio compartido [4] | El token de acceso se pasa a la aplicación (`OIDC_access_token`) [6] |
| Identidad que se pasa al upstream | En modo de sesión: `x-baffao-sub` y los claims permitidos como cabeceras, y un JWT de identidad firmado opcional | `X-Forwarded-User`, `X-Forwarded-Email`, … (`pass_user_headers`) [1] | *sin verificar* | *sin verificar* | `/app/me` devuelve UserInfo [4] | Claims como cabeceras y/o variables de entorno [5] |
| Defensa CSRF en las llamadas a API | Cabecera personalizada en cada petición, lista de permitidos CORS, comprobación de `Sec-Fetch-Site` y `Origin`, `SameSite=Strict` | Cookie CSRF para el flujo de inicio de sesión [1]; para las llamadas a API, *sin verificar* | Cabecera `X-CSRF: 1` y cookies `SameSite` [2] | `SameSite=Strict` y CORS [3]; cabecera personalizada *sin verificar* | Cookies `SameSite=Lax` [4]; otras medidas *sin verificar* | *sin verificar* |
| PKCE | Solo S256 | `plain` o `S256`, configurable [1] | *sin verificar* | *sin verificar* | Sí [4] | `S256`, `plain` o ninguno, configurable [6] |
| Almacenamiento de sesiones | Memoria, Redis, PostgreSQL o cookie cifrada | Cookie o Redis [1] | Sesiones en el servidor disponibles [2] | Cookies cifradas (sin estado) o una base de datos (con estado) [3] | Cookies [4] | Caché en el servidor (shm, memcache, archivo, Redis) o cookie en el cliente [6] |
| Actualización de tokens | Antes de expirar y ante un `401 invalid_token`, single-flight entre instancias, con rotación | `cookie_refresh`, no soportado por todos los proveedores [1] | Mediante la biblioteca Access Token Management [2] | *sin verificar* | Endpoint `/app/refresh` [4] | `OIDCRefreshAccessTokenBeforeExpiry` [6] |
| Cierre de sesión back-channel de OIDC | Sí | No aparece en la referencia de configuración [1] | Sí [2] | *sin verificar* | *sin verificar* | Sí [5] |
| Licencia | MIT o Apache-2.0 | MIT [7] | Licencia comercial para uso en producción [2] | OAuth Agent de ejemplo: Apache-2.0 [8]; otros componentes *sin verificar* | Parte de FusionAuth; *sin verificar* | Apache-2.0, con compilaciones comerciales disponibles [5] |

Cuándo elegir cada uno:

- **Una aplicación de página única que llama a API protegidas con OAuth**: un BFF (Baffao, Duende BFF, Curity Token Handler). Elige según la plataforma: Duende BFF si el backend es ASP.NET Core, Curity Token Handler si ya hay un API gateway delante de las API, y Baffao si quieres un componente independiente y neutral respecto al lenguaje.
- **Una aplicación renderizada en el servidor o heredada que solo necesita inicio de sesión**: un proxy inverso de autenticación (Baffao en modo de sesión, oauth2-proxy, mod_auth_openidc), que pasa la identidad del usuario a la aplicación.
- **Sin ningún backend**: el backend alojado de FusionAuth, si la aplicación y FusionAuth comparten dominio.

## Fuentes

1. Visión general de la configuración de oauth2-proxy: <https://oauth2-proxy.github.io/oauth2-proxy/configuration/overview>
2. Documentación de Duende BFF: <https://docs.duendesoftware.com/bff/>
3. Curity, "The Token Handler Pattern": <https://curity.io/resources/learn/the-token-handler-pattern/>
4. API del backend alojado de FusionAuth: <https://fusionauth.io/docs/apis/hosted-backend>
5. README de mod_auth_openidc: <https://github.com/OpenIDC/mod_auth_openidc>
6. Referencia de configuración de mod_auth_openidc: <https://github.com/OpenIDC/mod_auth_openidc/blob/master/auth_openidc.conf>
7. Licencia del repositorio de oauth2-proxy: <https://github.com/oauth2-proxy/oauth2-proxy>
8. Licencia del repositorio de Curity OAuth Agent (Node.js): <https://github.com/curityio/oauth-agent-node-express>
