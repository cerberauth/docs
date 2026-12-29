---
title: "Conformité à la RFC 10017"
description: Déclaration exigence par exigence de la conformité de Baffao à la RFC 10017 (BCP 212), avec les clés de configuration et les tests qui couvrent chaque ligne.
sidebar:
  order: 11
---

Ce document indique, exigence par exigence, comment Baffao se conforme à la
[RFC 10017 / BCP 212 « OAuth 2.0 for Browser-Based Applications »](https://www.rfc-editor.org/rfc/rfc10017.html)
(août 2026). Il couvre les exigences normatives du §6.1.3 (Backend For Frontend) et du §6.2.3 (Token-Mediating
Backend), ainsi que les recommandations d'implémentation associées des §6.1.2, §6.2.2 et §9. Il a été rédigé à partir
du texte de la RFC.

Valeurs de **Statut** :

- **Implémenté** : imposé par Baffao, ne peut pas être désactivé en dehors de `dev_mode`.
- **Configurable** : le comportement sûr est celui par défaut ; une clé de configuration peut l'assouplir (avec un
  avertissement au démarrage quand c'est important).
- **Responsabilité du déployeur** : hors de ce qu'un BFF peut imposer ; voir [le modèle de menaces](/fr/docs/baffao/threat-model/).
- **Non implémenté** : ne fait pas partie de la distribution open source.

**Config** liste les clés de configuration (voir la [référence de configuration](/fr/docs/baffao/configuration/)) et les
variables d'environnement. **Test** liste les tests qui couvrent la ligne, sous la forme `fichier::fonction`.
`cargo test -p baffao-server` échoue lorsqu'une clé de configuration ou un test référencé n'existe plus, ou lorsqu'une
ligne implémentée ou configurable n'a aucun test.

## Backend For Frontend (§6.1.3)

| ID | § | Exigence | Niveau | Statut | Config | Test |
|---|---|---|---|---|---|---|
| BFF-1 | 6.1.3.1 | Le BFF agit comme un client confidentiel, avec des credentials établis auprès du serveur d'autorisation. | MUST | Implémenté | `oauth.token_endpoint_auth_method`, `BAFFAO_CLIENT_SECRET` | `baffao-backend/tests/e2e.rs::startup_refuses_missing_credentials_and_bad_metadata`, `baffao-core/src/client_auth.rs::empty_credentials_are_refused` |
| BFF-2 | 6.1.3.1 | Le BFF utilise le grant authorization code décrit dans la RFC 9700 §2.1.1 (PKCE, ni grant implicit ni password). | MUST | Implémenté | — | `baffao-core/tests/auth_flow_test.rs::pkce_flow_end_to_end`, `baffao-core/src/pkce/tests.rs::only_s256_is_supported`, `baffao-core/src/auth_server.rs::s256_required_when_advertised`, `baffao-backend/tests/e2e.rs::callback_negative_cases` |
| BFF-3 | 6.1.3.2 | Les cookies ont l'attribut `Secure`. | MUST | Implémenté | `session.secure` | `baffao-core/src/cookies.rs::insecure_flags_rejected_outside_dev_mode`, `baffao-backend/tests/e2e.rs::bff_full_flow` |
| BFF-4 | 6.1.3.2 | Les cookies ont l'attribut `HttpOnly`. Le cookie CSRF optionnel « double-submit » (`csrf.mode: "double_submit"`) n'est pas `HttpOnly` à dessein : l'application doit le lire, et il ne donne aucun accès. | MUST | Implémenté | `session.http_only` | `baffao-core/src/cookies.rs::insecure_flags_rejected_outside_dev_mode`, `baffao-backend/tests/e2e.rs::bff_full_flow` |
| BFF-5 | 6.1.3.2 | Les cookies ont `SameSite=Strict`. Le cookie de transaction de connexion est volontairement `SameSite=Lax` : il doit être envoyé lors de la navigation cross-site de retour depuis le serveur d'autorisation, il est à usage unique, de courte durée et ne donne aucun accès. | SHOULD | Configurable | `session.same_site` | `baffao-core/src/cookies.rs::warnings`, `baffao-backend/tests/e2e.rs::bff_full_flow` |
| BFF-6 | 6.1.3.2 | Le chemin du cookie est `/`. | SHOULD | Configurable | `session.path` | `baffao-core/src/cookies.rs::host_prefix_constraints` |
| BFF-7 | 6.1.3.2 | L'attribut `Domain` n'est pas défini. | SHOULD NOT | Configurable | `session.domain` | `baffao-core/src/cookies.rs::host_prefix_constraints` |
| BFF-8 | 6.1.3.2 | Les noms de cookies utilisent le préfixe `__Host-Http-`. | SHOULD | Configurable | `session.cookie_name`, `session.transaction_cookie_name` | `baffao-core/src/cookies.rs::defaults_are_valid`, `baffao-backend/src/config.rs::defaults_are_secure` |
| BFF-9 | 6.1.3.2 | Les sessions côté client qui contiennent des tokens sont chiffrées. Baffao les chiffre toujours (XChaCha20-Poly1305), et chiffre aussi au repos les enregistrements de session côté serveur. | SHOULD | Implémenté | `session.mode`, `BAFFAO_ENCRYPTION_KEYS` | `baffao-core/src/session.rs::cookie_store_roundtrip_chunking_and_revocation`, `baffao-core/src/session.rs::server_store_roundtrip_and_encryption`, `baffao-backend/tests/e2e.rs::cookie_session_mode_flow` |
| BFF-10 | 6.1.3.3 | Le BFF met en œuvre une défense CSRF correcte : en-tête personnalisé, CORS restreint aux origines listées, contrôles `Sec-Fetch-Site` et `Origin`, `SameSite=Strict`. | MUST | Implémenté | `csrf.mode`, `csrf.reject_cross_site`, `csrf.check_origin`, `cors.allowed_origins` | `baffao-core/src/csrf.rs::cross_site_and_origin`, `baffao-backend/tests/e2e.rs::csrf_defense`, `baffao-backend/tests/e2e.rs::cors_preflight` |
| BFF-11 | 6.1.3.3.2 | L'application inclut un en-tête de requête personnalisé, de sorte que les requêtes cross-origin nécessitent toujours un preflight. | SHOULD | Implémenté | `csrf.header_name`, `csrf.header_value` | `baffao-core/src/csrf.rs::header_required_for_every_method`, `baffao-backend/tests/e2e.rs::csrf_defense` |
| BFF-12 | 6.1.3.3.2 | Quand l'en-tête personnalisé est utilisé, chaque requête entrante le porte. Imposé pour toutes les méthodes sur les endpoints check, logout, token, proxy et de connexion d'extension. Les endpoints login et callback sont des navigations de premier niveau protégées par la transaction de connexion (cookie, `state`, PKCE), et la déconnexion back-channel est un appel de serveur à serveur authentifié par un logout token signé. | MUST | Implémenté | `csrf.header_name` | `baffao-core/src/csrf.rs::header_required_for_every_method`, `baffao-backend/tests/e2e.rs::csrf_defense`, `baffao-backend/tests/e2e.rs::extension_points` |
| BFF-13 | 6.1.3.3.3 | Des tokens anti-falsification comme alternative à l'en-tête statique : un token lié à la session renvoyé par l'endpoint check (`token`), ou un cookie signé « double-submit » (`double_submit`). | — | Configurable | `csrf.mode`, `csrf.cookie_name` | `baffao-core/src/csrf.rs::token_mode`, `baffao-core/src/csrf.rs::double_submit_mode`, `baffao-backend/tests/e2e.rs::csrf_token_mode`, `baffao-backend/tests/e2e.rs::csrf_double_submit_mode` |
| BFF-14 | 6.1.3.4 | Impact sur la vie privée d'un BFF fourni ou hébergé par un tiers. | — | Responsabilité du déployeur | — | — |
| BFF-15 | 6.1.3.5 | Les resource servers connaissent le BFF et adaptent leurs mesures de limitation de débit et de lutte contre les abus. Baffao limite le débit par IP cliente et par session et peut transmettre l'IP du client. | — | Responsabilité du déployeur | `proxy.forwarded`, `rate_limit.enabled`, `http.trusted_proxies` | `baffao-backend/tests/e2e.rs::rate_limiting`, `baffao-backend/src/client_ip.rs::trusted_chain` |
| BFF-16 | 6.1.3.6 | Contrôles stricts des requêtes sortantes : les destinations sont validées par rapport à une liste d'autorisation explicite de resource servers. | MUST | Implémenté | `proxy.routes` | `baffao-core/src/proxy.rs::resolves_with_prefix_boundaries`, `baffao-core/src/proxy.rs::config_validation`, `baffao-backend/tests/e2e.rs::proxy_allow_list` |
| BFF-17 | 6.1.3.6 | Le routage par chemin applique une validation stricte pour que seules les destinations autorisées soient atteignables (dot-segments, séparateurs encodés, antislashs, URL finale maintenue sous la base amont, aucune redirection suivie). | MUST | Implémenté | `proxy.routes` | `baffao-core/src/proxy.rs::traversal_is_rejected`, `baffao-backend/tests/e2e.rs::proxy_allow_list` |
| BFF-18 | 6.1.3.6 | Les méthodes HTTP sont restreintes par endpoint. | — | Implémenté | `proxy.routes` | `baffao-core/src/proxy.rs::method_restriction`, `baffao-backend/tests/e2e.rs::proxy_allow_list` |
| BFF-19 | 6.1.3.6 | Un proxy configurable dynamiquement n'autorise que des hôtes et chemins explicitement permis. Les routes de Baffao sont statiques : validées au démarrage, jamais modifiées à l'exécution ni par des requêtes. | MUST | Implémenté | `proxy.routes` | `baffao-core/src/proxy.rs::config_validation`, `baffao-backend/src/config.rs::rejects_insecure_settings` |
| BFF-20 | 6.1.3.7 | Sécurité avancée : authentification du client par clé, tokens liés à l'émetteur. La distribution open source expose les points d'extension `ClientAuthenticator` et `OutboundRequestSigner` ; les implémentations sont livrées dans Baffao Enterprise. | — | Non implémenté | — | `baffao-backend/tests/e2e.rs::extension_points` |

## Token-Mediating Backend (§6.2.3)

| ID | § | Exigence | Niveau | Statut | Config | Test |
|---|---|---|---|---|---|---|
| TMB-1 | 6.2.3.1 | Le token-mediating backend agit comme un client confidentiel. | MUST | Implémenté | `oauth.token_endpoint_auth_method`, `BAFFAO_CLIENT_SECRET` | `baffao-backend/tests/e2e.rs::startup_refuses_missing_credentials_and_bad_metadata`, `baffao-core/src/client_auth.rs::empty_credentials_are_refused` |
| TMB-2 | 6.2.3.1 | Il utilise le grant authorization code décrit dans la RFC 9700 §2.1.1. | MUST | Implémenté | — | `baffao-core/tests/auth_flow_test.rs::pkce_flow_end_to_end`, `baffao-backend/tests/e2e.rs::tmb_token_endpoint` |
| TMB-3 | 6.2.3.2 | Les exigences de cookies du §6.1.3.2 s'appliquent (lignes BFF-3 à BFF-9) : le même code de cookies est utilisé dans les deux modes. | MUST / SHOULD | Implémenté | `session.secure`, `session.http_only`, `session.same_site` | `baffao-core/src/cookies.rs::defaults_are_valid`, `baffao-backend/tests/e2e.rs::tmb_token_endpoint` |
| TMB-4 | 6.2.3.3 | Des défenses CSRF protègent les endpoints où l'application obtient des tokens d'accès (`POST /auth/token`), ainsi que les endpoints check et logout. | MUST | Implémenté | `csrf.header_name` | `baffao-backend/tests/e2e.rs::tmb_token_endpoint` |
| TMB-5 | 6.2.2.3 | Un token d'accès en cache dont la portée est un sur-ensemble de la portée demandée n'est pas renvoyé ; le refresh token est utilisé pour obtenir un token à portée réduite (et restreint à une audience avec la RFC 8707). Les tokens plus larges que demandé sont refusés. | SHOULD NOT / SHOULD | Implémenté | `tmb.allowed_scopes`, `tmb.allowed_resources` | `baffao-backend/tests/e2e.rs::tmb_token_endpoint`, `baffao-core/src/token.rs::cache_key_distinguishes_scope_and_resource` |
| TMB-6 | 6.2.3.4 | Authentification du client par clé. Disponible via le point d'extension `ClientAuthenticator` (Baffao Enterprise). | — | Non implémenté | — | — |

La RFC 10017 §6.2.4.4 recommande le BFF plutôt que le token-mediating backend ; Baffao utilise par défaut `mode: "bff"`
et journalise un avertissement en mode `tmb`.

## Recommandations d'implémentation associées (§6.1.2, §6.2.2, §9)

| ID | § | Recommandation | Niveau | Statut | Config | Test |
|---|---|---|---|---|---|---|
| GEN-1 | 6.1.2.2, 6.2.2.2 | La durée de vie de la session est plafonnée par celle du refresh token, et la session est invalidée quand le refresh token est rejeté. | — | Implémenté | `session.max_lifetime_secs`, `oauth.refresh_token_max_lifetime_secs` | `baffao-backend/tests/e2e.rs::session_lifetime_capped_by_refresh_token`, `baffao-backend/tests/e2e.rs::invalid_grant_invalidates_session`, `baffao-core/src/session.rs::expiry_is_never_extended` |
| GEN-2 | 6.1.2.3 | Les sessions côté client peuvent être révoquées : la déconnexion révoque les tokens auprès du serveur d'autorisation et enregistre un marqueur de révocation. | — | Configurable | `session.mode`, `oauth.revoke_on_logout` | `baffao-backend/tests/e2e.rs::cookie_session_mode_flow`, `baffao-backend/tests/e2e.rs::bff_full_flow` |
| GEN-3 | 6.1.2.4 | Les claims de l'ID Token sont associés à la session ; seuls les claims configurés sont exposés à l'application. | — | Configurable | `oauth.session_claims`, `oauth.fetch_userinfo` | `baffao-backend/tests/e2e.rs::bff_full_flow`, `baffao-core/tests/security_test.rs::valid_id_token` |
| GEN-4 | 9.1 | Les tokens d'accès ont des portées minimales et sont restreints à une seule ressource (RFC 8707). | — | Configurable | `oauth.scopes`, `oauth.resources`, `proxy.routes` | `baffao-backend/tests/e2e.rs::bff_full_flow`, `baffao-backend/tests/e2e.rs::tmb_token_endpoint` |
| GEN-5 | 9.3 | Atténuation du mix-up de serveur d'autorisation (RFC 9700 §4.4) : validation de `iss` (RFC 9207) et correspondance exacte de l'issuer. | — | Implémenté | `oauth.issuer` | `baffao-core/src/auth.rs::state_and_iss_validation`, `baffao-core/src/auth_server.rs::exact_issuer_match`, `baffao-backend/tests/e2e.rs::callback_negative_cases` |
| GEN-6 | 9.4 | Une application par origine. | — | Responsabilité du déployeur | `cors.allowed_origins` | — |
| GEN-7 | 6.1.4.1 | Une Content Security Policy limite l'exécution de code malveillant. Baffao applique une politique stricte aux fichiers statiques qu'il sert. | — | Configurable | `static_files.content_security_policy` | `baffao-backend/src/config.rs::static_files_have_a_strict_csp_by_default` |

## Ce qu'aucun BFF ne résout

La conformité ne rend pas une application immunisée contre un JavaScript malveillant. Les points suivants restent
ouverts avec tout BFF ou token-mediating backend, Baffao compris :

- **Client hijacking** (§5.2.3, §6.1.4.1) : le code exécuté dans l'origine de l'application peut envoyer des requêtes
  via le navigateur de l'utilisateur (§5.1.4) et utiliser la session tant que la page est ouverte. Seule la
  prévention de l'exécution de code malveillant (codage sécurisé, hygiène des dépendances, CSP) l'arrête. Des routes de
  proxy étroites et l'autorisation côté resource server limitent les dégâts.
- **Vol de tokens dans le token-mediating backend** (§6.2.4.1) : les tokens d'accès remis au frontend peuvent être
  volés et rejoués jusqu'à leur expiration.
- **Voisins same-site et same-origin** (§6.1.3.3.1, §9.4) : une autre application, ou un sous-domaine repris par un
  attaquant sur le même site, affaiblit `SameSite` et les défenses fondées sur l'origine.
- **Un BFF compromis** (§6.1.4.1) : le BFF détient tous les tokens. Son hôte, sa configuration et ses clés de
  chiffrement doivent être protégés comme n'importe quel client confidentiel.
- **Réglages du serveur d'autorisation et des resource servers** : la rotation des refresh tokens ou leur liaison à
  l'émetteur, les durées de vie des tokens, la protection contre l'inclusion en frame des pages de connexion et la
  limitation de débit par utilisateur sont configurées en dehors de Baffao (voir la
  [checklist du serveur d'autorisation](/fr/docs/baffao/authorization-server-checklist/)).
