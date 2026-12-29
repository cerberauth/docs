---
title: "Modèle de menaces et consignes de déploiement"
description: Les attaques contre lesquelles Baffao défend, ce qui reste de la responsabilité du déployeur, et les règles de déploiement à suivre en production.
sidebar:
  order: 9
---

Ce document associe les menaces de la [RFC 10017](https://www.rfc-editor.org/rfc/rfc10017.html) (§6.1.4 pour le BFF,
§6.2.4 pour le Token-Mediating Backend) aux défenses de Baffao et à ce qui reste de la responsabilité du déployeur.
La déclaration de conformité exigence par exigence se trouve dans la
[conformité à la RFC 10017](/fr/docs/baffao/rfc10017-conformance/).

## Choisir le pattern BFF

Le guide [Choisir un pattern](/fr/docs/baffao/choose-a-pattern/) vous aide à décider. Le raisonnement de sécurité est ci-dessous.

La RFC 10017 §6.2.4.4 recommande le BFF plutôt que le Token-Mediating Backend. Avec le BFF, un JavaScript malveillant
exécuté dans l'application (XSS, dépendance compromise) peut encore *utiliser* la session tant que la page est ouverte
(**client hijacking**, §6.1.4.1), mais il ne peut pas *exfiltrer* de tokens : les tokens d'accès et de rafraîchissement
ne quittent jamais le backend. Avec le TMB, les tokens d'accès sont remis au JavaScript et peuvent être volés et
rejoués jusqu'à leur expiration. N'utilisez le TMB que si le frontend doit appeler directement les resource servers.
Gardez alors des tokens d'accès de courte durée et à portée étroite (`tmb.allowed_scopes`, `tmb.allowed_resources`).

## Quand utiliser le mode session

`mode: "session"` suit la RFC 10017 §7.1 : pour une application mono-domaine (rendue côté serveur ou avec sa propre API
backend) qui n'a pas besoin d'OAuth entre le navigateur et son backend, la connexion OpenID Connect avec une session
par cookie est plus simple qu'un BFF. Choisissez-le quand l'application a seulement besoin de savoir **qui** est
l'utilisateur. Choisissez le BFF quand le navigateur appelle des API protégées par OAuth, ou quand plusieurs resource
servers sont impliqués. Les deux gardent les tokens hors du navigateur ; le mode session n'expose que l'identité de
l'utilisateur à l'amont (et le token d'accès sur les routes listées dans `upstream.access_token_routes`).

Ce que l'amont doit croire et faire :

- **Usurpation d'en-têtes.** Baffao supprime tout en-tête entrant qui commence par `upstream.identity_headers.prefix`,
  ainsi que l'en-tête du JWT d'identité, avant d'ajouter les siens. Cela n'aide que si les en-têtes d'identité ne
  peuvent pas atteindre l'application par un autre chemin.
- **Amont joignable sans Baffao.** Si des clients (ou d'autres services internes) peuvent joindre l'application
  directement, ils peuvent envoyer n'importe quel en-tête d'identité. Rendez l'application joignable uniquement depuis
  Baffao (réseau privé, pare-feu, mTLS) **ou** vérifiez le JWT d'identité au lieu de faire confiance aux en-têtes :
  signature avec `<base_path>/jwks.json`, `iss`, `aud` et `exp` (60 secondes au plus), qu'un appelant direct ne peut pas
  forger.
- **CSRF.** Le cookie de session est envoyé lors des navigations et des envois de formulaires. Baffao refuse les
  requêtes cross-site et same-site qui modifient l'état (`Sec-Fetch-Site`, `Origin`), mais l'application doit garder
  ses propres tokens CSRF sur les formulaires, surtout pour les navigateurs qui n'envoient aucun de ces en-têtes.
- Le **client hijacking** (§7.1.1) demeure : un JavaScript malveillant dans l'origine de l'application agit comme
  l'utilisateur.

## Capacités de l'attaquant et défenses

| Menace | Défense dans Baffao | Responsabilité du déployeur |
|---|---|---|
| Un JavaScript malveillant vole les tokens | BFF : les tokens restent côté serveur, chiffrés au repos ; le cookie de session est `HttpOnly`. TMB : seuls des tokens d'accès de courte durée et à portée exacte sont renvoyés, jamais les refresh tokens. | Empêcher les XSS. Servir une Content-Security-Policy stricte (`static_files.content_security_policy`). |
| Un JavaScript malveillant agit à la place de l'utilisateur (client hijacking) | Les requêtes sont limitées aux routes et méthodes de proxy explicites. Les limites de débit s'appliquent par session. La déconnexion révoque les tokens auprès du serveur d'autorisation. | Garder la liste d'autorisation du proxy minimale. Utiliser l'autorisation côté resource server. Utiliser une CSP. |
| Un JavaScript malveillant déclenche une nouvelle connexion dans une iframe ou une popup pour obtenir des tokens frais | La transaction de connexion et les tokens restent côté serveur ; le callback ne fait que poser un cookie `HttpOnly`. | Faire refuser l'inclusion en frame par le serveur d'autorisation (`X-Frame-Options` / `frame-ancestors`). |
| Falsification de requête inter-sites | En-tête personnalisé sur chaque requête protégée : aucune requête cross-origin simple ne peut le porter. En option, un token lié à la session ou un cookie signé « double-submit » (`csrf.mode`). CORS n'approuve que les origines listées. `Sec-Fetch-Site: cross-site` et une `Origin` étrangère sont rejetés. Cookie de session `SameSite=Strict`. La déconnexion est un `POST`. | Ne pas lister d'origines non fiables dans `cors.allowed_origins`. |
| CSRF de connexion / injection de code d'autorisation | Transaction de connexion côté serveur, à usage unique, liée au navigateur par un cookie. Comparaison de `state` en temps constant. PKCE S256. `nonce` de l'ID Token. | — |
| Mix-up de serveur d'autorisation (§9.3) | Validation de `iss` (RFC 9207), obligatoire quand il est annoncé. Correspondance exacte de l'issuer lors de la découverte. Un serveur d'autorisation par backend et une redirect URI. | Lancer une instance Baffao (ou une redirect URI) par serveur d'autorisation. |
| Fixation de session | Les sessions ne sont créées qu'après un callback réussi, avec un nouvel identifiant de 256 bits. Toute session précédente est supprimée. | — |
| Cookie de session volé | Préfixe `__Host-Http-`, `Secure`, `HttpOnly`, `SameSite=Strict`. Durée de vie absolue plafonnée par le refresh token. Déconnexion back-channel. | HTTPS partout (HSTS). `session.max_lifetime_secs` court. |
| Refresh token volé | Conservé côté serveur et chiffré. La rotation est prise en charge, et la session est invalidée sur `invalid_grant`. | Activer la rotation des refresh tokens ou leur liaison à l'émetteur côté serveur d'autorisation. Définir une durée de vie absolue du refresh token. |
| Compromission du stockage | Les enregistrements de session et les transactions sont chiffrés (XChaCha20-Poly1305, AAD = clé de stockage). Les clés de stockage sont des hachés d'ID de session. | Protéger `BAFFAO_ENCRYPTION_KEYS`. Utiliser Redis ou PostgreSQL avec authentification et TLS (`rediss://`, `sslmode=require`). |
| Injection de paramètres de connexion | `/auth/login` ne transmet `prompt`, `max_age`, `login_hint`, `acr_values` et `ui_locales` que s'ils sont autorisés dans `oauth.allowed_login_params`, avec une vérification des valeurs paramètre par paramètre. Les paramètres de protocole ne peuvent jamais être définis. Les valeurs acceptées vivent dans la transaction de connexion côté serveur, et `max_age` / `acr_values` peuvent être imposés sur l'ID Token au callback. | Imposer `max_age` / `acr_values` quand ce sont des décisions de sécurité (ré-authentification, MFA) : un lien de connexion peut être fabriqué sans eux, donc le resource server ou l'application doit aussi contrôler les claims de la session. |
| Redirection ouverte | `return_to` doit être un chemin relatif de même origine dont le chemin résolu (après suppression des dot-segments) figure dans `oauth.return_to_allowed_paths`. | — |
| Abus du proxy (SSRF, traversée de chemin) | Routes explicites, amonts HTTPS, rejet des dot-segments, des séparateurs encodés et des antislashs, contrôle final de l'URL par rapport au préfixe amont, et aucune redirection suivie. `Cookie`, `Authorization`, les en-têtes hop-by-hop et de forwarding ne sont jamais transmis, et le `Set-Cookie` amont n'est jamais renvoyé, quelles que soient les listes d'autorisation d'en-têtes. | Pointer les routes vers les chemins de base amont les plus étroits. |
| Fuite d'information | Codes d'erreur stables uniquement. Les journaux n'incluent jamais de query string, d'en-têtes ni de tokens. Le `Set-Cookie` amont et les en-têtes non listés sont supprimés. | Garder les journaux d'accès du reverse proxy sans query string (elles contiennent le code d'autorisation sur le callback). |
| Épuisement de ressources | Limites de débit par IP et par session. Stockage en mémoire borné. Limites de taille de corps, timeouts et TTL sur chaque élément stocké. | Configurer `http.trusted_proxies` pour que les IP clientes soient correctes. Limiter aussi le débit en bordure. |

## Règles de déploiement

### Même origine et une application par origine (§9.4)

Servez le frontend et Baffao depuis la **même origine** (par exemple `https://app.example.com` pour la SPA et pour
`/baffao/*`). Les défenses de cookies, CORS et CSRF sont alors les plus simples et les plus strictes. N'hébergez pas
d'autres applications sur la même origine : tout script d'une origine peut utiliser la session BFF de cette origine.
Les cookies avec le préfixe `__Host-` ne peuvent pas être partagés avec les sous-domaines voisins.

### BFF hébergé par un tiers (§6.1.3.4)

Un BFF exploité par un tiers voit chaque token et chaque requête d'API de chaque utilisateur. N'utilisez un BFF
hébergé que s'il est exploité par une partie à qui vous feriez aussi confiance comme client OAuth de votre serveur
d'autorisation. Préférez exécuter Baffao dans votre propre infrastructure, à côté de votre application.

### Resource servers (§6.1.3.5)

Avec le BFF, tout le trafic d'API provient des adresses IP de Baffao : les resource servers perdent donc le signal de
l'IP cliente par utilisateur. Limitez le débit par token d'accès ou par sujet sur le resource server. Activez
`proxy.forwarded: "x_forwarded_for"` ou `"forwarded"` quand les resource servers ont besoin de l'adresse du client (et
ne lui faites confiance que depuis Baffao).

### Transport et clés

- Terminez TLS devant Baffao et activez HSTS. `dev_mode` (qui autorise `http`) ne doit jamais être utilisé en
  production.
- Générez les clés de chiffrement avec `openssl rand -base64 32`. Faites-les tourner en ajoutant une nouvelle clé en
  tête (`k2:…,k1:…`) et en retirant l'ancienne après `session.max_lifetime_secs`. Faire tourner la première clé renouvelle aussi les tokens CSRF des modes `token` et `double_submit` ; le [client JavaScript](/fr/docs/baffao/javascript-client/) le gère.
- Avec plus d'une instance, utilisez le stockage Redis ou PostgreSQL pour que sessions, transactions de connexion,
  verrous de rafraîchissement et limites de débit soient partagés.

### Mode session par cookie

`session.mode: "cookie"` stocke la session chiffrée (tokens inclus) dans le navigateur (§6.1.2.3). La déconnexion et
la déconnexion back-channel fonctionnent toujours grâce aux marqueurs de révocation du stockage partagé. Avec la
rotation des refresh tokens, les requêtes concurrentes sont coordonnées par une copie côté serveur de courte durée. Les
sessions côté serveur restent le choix par défaut et sont recommandées.

## Vérification

Les invariants ci-dessus sont vérifiés par des tests de propriétés (confinement des URL du proxy, filtrage des
en-têtes) et par les cibles de fuzzing de [fuzz/](https://github.com/cerberauth/baffao/blob/main/fuzz/README.md)
(chemins du proxy, `return_to`, ID Tokens, sessions cookie, `X-Forwarded-For`, réponses d'autorisation). Signalez les
vulnérabilités comme décrit dans [SECURITY.md](https://github.com/cerberauth/baffao/blob/main/SECURITY.md).
