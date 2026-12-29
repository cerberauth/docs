---
title: "Lista de comprobación de la configuración del servidor de autorización"
description: Cómo registrar y configurar en tu servidor de autorización el cliente OAuth que usa Baffao, en forma de lista de comprobación.
sidebar:
  order: 8
---

Configura en tu servidor de autorización el cliente que usa Baffao de la siguiente manera (RFC 10017 §6.1.3.1, §6.3.2.3, §9.1 y RFC 9700).

## Registro del cliente

- [ ] **Cliente confidencial**: `token_endpoint_auth_method` es `client_secret_basic` (el valor por defecto de Baffao) o `client_secret_post`, con un secreto robusto generado aleatoriamente. Nunca registres Baffao como cliente público.
- [ ] **Tipos de concesión (grant types)**: `authorization_code` y, si las sesiones deben durar más que el primer token de acceso, `refresh_token`. Nunca actives `implicit` ni `password`.
- [ ] **Tipos de respuesta**: solo `code`.
- [ ] **URI de redirección exacta**: exactamente `https://<your-origin><base_path>/auth/callback` (por defecto `/baffao/auth/callback`), sin comodines ni coincidencia por patrones.
- [ ] **URI de redirección tras el cierre de sesión** (solo cierre de sesión iniciado por el RP): el valor exacto de `oauth.post_logout_redirect_uri`.
- [ ] **URI de cierre de sesión back-channel** (opcional): `https://<your-origin><base_path>/auth/backchannel-logout`, con `backchannel_logout_session_required: true` para que los tokens de cierre de sesión incluyan `sid`.

## Seguridad del protocolo

- [ ] **PKCE obligatorio** para este cliente (o de forma global) con `S256`. Anuncia `code_challenge_methods_supported`.
- [ ] **`iss` en las respuestas de autorización** (RFC 9207): anuncia `authorization_response_iss_parameter_supported`. Entonces Baffao lo exige y lo comprueba.
- [ ] **HTTPS** para el emisor y todos los endpoints. Baffao rechaza `http` fuera de `dev_mode`.
- [ ] **Firmas asimétricas del ID Token** (`RS256`, `PS256`, `ES256`, `EdDSA`, …) con las claves publicadas en `jwks_uri`. Baffao nunca acepta `HS*` ni `none`.
- [ ] **Endpoint de revocación de tokens** (RFC 7009) activado, para que el cierre de sesión pueda revocar los tokens.

## Duración y vinculación de los tokens

- [ ] **Tokens de acceso de corta duración** (minutos). Envía `expires_in`; de lo contrario, Baffao asume `oauth.default_access_token_lifetime_secs`.
- [ ] **Rotación del token de actualización** (o tokens de actualización vinculados al remitente). Baffao serializa las actualizaciones por sesión. Si usas sesiones en cookie, permite un intervalo corto de reutilización.
- [ ] **Duración absoluta del token de actualización** que ponga fin a la sesión. Envía `refresh_expires_in` si tu servidor lo admite; si no, define `oauth.refresh_token_max_lifetime_secs` con el mismo valor. Baffao nunca prolonga una sesión más allá.
- [ ] **Restricción de audiencia**: admite `resource` de la RFC 8707 para que los tokens de acceso se restrinjan a una API (`proxy.routes[].resource`, `tmb.allowed_resources`).
- [ ] **Reducción de scopes al actualizar**: el servidor de autorización debe respetar un `scope` más reducido en las peticiones de actualización. Baffao rechaza las respuestas que conceden más de lo solicitado.

## Datos mínimos (§9.1)

- [ ] Concede solo los scopes que necesite la aplicación. Mantén `oauth.scopes` al mínimo (`openid` más los scopes de la API; `offline_access` si tu servidor de autorización lo exige para los tokens de actualización).
- [ ] **Claims mínimos en el ID Token**: Baffao solo expone `oauth.session_claims` (por defecto `sub`) al frontend, pero el ID Token tampoco debería llevar más datos personales de los necesarios.
- [ ] Las pantallas de consentimiento describen el acceso a la API que el BFF obtiene en nombre del usuario.

## Verificación

Ejecuta `baffao-server check-config`: descubre y valida los metadatos e imprime advertencias (falta de soporte de `iss`, PKCE no anunciado, método de autenticación no anunciado, falta del endpoint de revocación, …).
