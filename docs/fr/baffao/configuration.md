---
title: "Référence de configuration"
description: Chaque option de Baffao, sa valeur par défaut et ses variables d'environnement, par section, avec les détails sur les secrets, le stockage et le mode session.
sidebar:
  order: 8
---

`baffao-server` lit un fichier JSON ([`--config`](/fr/docs/baffao/cli/), `BAFFAO_CONFIG`, par défaut `config/default.json`, et `/etc/baffao/config.json` dans l'image de conteneur). Toute valeur peut
être surchargée par une variable d'environnement `BAFFAO__<SECTION>__<CLÉ>`, par exemple
`BAFFAO__OAUTH__CLIENT_ID=my-client` ou `BAFFAO__STORAGE__TYPE=redis`. Le démarrage échoue en cas de réglage invalide
ou non sécurisé, et les constats non bloquants sont journalisés comme avertissements. `baffao-server check-config`
valide la configuration et les métadonnées du serveur d'autorisation sans servir de requêtes.

## Secrets

Les secrets ne sont **jamais** lus depuis le fichier de configuration (`oauth.client_secret` est rejeté). Pour chaque
secret, définissez la variable ou `<VARIABLE>_FILE` (chemin d'un fichier qui le contient), mais pas les deux.

| Variable | Description |
|---|---|
| `BAFFAO_CLIENT_SECRET` | Client secret OAuth (obligatoire). |
| `BAFFAO_ENCRYPTION_KEYS` | Clés de 256 bits `id:base64`, séparées par des virgules. La première chiffre, les autres ne font que déchiffrer (rotation). Obligatoire avec le stockage Redis ou PostgreSQL, ou les sessions cookie, hors `dev_mode`. Sans elle, une clé éphémère est générée. |
| `BAFFAO_REDIS_URL` | URL Redis (`rediss://` recommandé), lorsqu'elle contient un mot de passe. |
| `BAFFAO_POSTGRES_URL` | URL PostgreSQL (`postgres://user:password@host/db?sslmode=require`), lorsqu'elle contient un mot de passe. |
| `BAFFAO_IDENTITY_SIGNING_KEYS` | Mode session : clés privées Ed25519 (PEM PKCS#8, `openssl genpkey -algorithm ed25519`) qui signent le JWT d'identité. La première signe, toutes sont publiées (rotation). Obligatoire avec un stockage partagé hors `dev_mode` quand `upstream.identity_jwt` est défini ; sinon une clé éphémère est générée. |

## Niveau racine

| Clé | Défaut | Description |
|---|---|---|
| `mode` | `"bff"` | `"bff"` (Backend For Frontend), `"tmb"` (Token-Mediating Backend) ou `"session"` (session seule, voir [`upstream`](#upstream-mode-session)). |
| `dev_mode` | `false` | Autorise les URL `http` et des attributs de cookie non sécurisés. Ne jamais utiliser en production. |
| `base_path` | `"/baffao"` | Point de montage des endpoints (`""` pour la racine). |

## `server`

| Clé | Défaut | Description |
|---|---|---|
| `listen` | `"0.0.0.0:3000"` | Adresse d'écoute. |

## `oauth`

| Clé | Défaut | Description |
|---|---|---|
| `issuer` | obligatoire | Identifiant de l'émetteur. Il doit correspondre exactement aux métadonnées découvertes. |
| `client_id` | obligatoire | Identifiant du client. |
| `token_endpoint_auth_method` | `"client_secret_basic"` | Ou `"client_secret_post"`. |
| `redirect_uri` | obligatoire | Doit valoir `https://<origine><base_path>/auth/callback`. |
| `scopes` | `["openid"]` | Portées demandées. Gardez-les minimales. |
| `resources` | `[]` | Indicateurs de ressource RFC 8707 dans la requête d'autorisation. Les ressources des routes de proxy sont ajoutées automatiquement. |
| `default_resource` | `null` | Ressource du token d'accès obtenu à la connexion. |
| `extra_authorization_params` | `{}` | Paramètres supplémentaires de la requête d'autorisation, envoyés à chaque connexion. Les paramètres de protocole (`state`, `redirect_uri`, …) sont refusés. |
| `allowed_login_params` | `{}` | Paramètres par connexion acceptés depuis la query string de `/auth/login`. Voir plus bas. |
| `claims` | `null` | Paramètre de requête OIDC `claims` (objet JSON avec les membres `userinfo` et/ou `id_token`), envoyé à chaque connexion. Nécessite `openid`. |
| `discovery` | `true` | Utilise la découverte RFC 8414 / OIDC. |
| `endpoints` | `{}` | Surcharges : `authorization_endpoint`, `token_endpoint`, `jwks_uri`, `userinfo_endpoint`, `revocation_endpoint`, `end_session_endpoint`. |
| `id_token_signing_algs` | tous les asymétriques | Algorithmes d'ID Token autorisés, croisés avec les métadonnées du serveur d'autorisation. `HS*` est refusé. |
| `fetch_userinfo` | `false` | Récupère les claims depuis le endpoint UserInfo après la connexion. |
| `session_claims` | `["sub"]` | Claims renvoyés par `/auth/check`. |
| `default_access_token_lifetime_secs` | `300` | Durée de vie supposée quand le serveur d'autorisation omet `expires_in`. |
| `refresh_token_max_lifetime_secs` | `86400` | Durée de vie du refresh token (donc de la session) quand le serveur d'autorisation omet `refresh_expires_in`. |
| `refresh_skew_secs` | `30` | Rafraîchit cette durée avant l'expiration (plafonnée à la moitié de la durée de vie du token). |
| `clock_leeway_secs` | `60` | Tolérance de décalage d'horloge pour les ID Tokens. |
| `accepted_token_types` | `["Bearer"]` | Types de token acceptés depuis le token endpoint. |
| `post_login_redirect` | `"/"` | Chemin relatif après la connexion quand aucun `return_to` n'est fourni. |
| `post_logout_redirect` | `"/"` | Chemin relatif renvoyé par la déconnexion (sans RP-initiated logout). |
| `return_to_allowed_paths` | `["/"]` | Préfixes de chemin autorisés pour `return_to`. |
| `rp_initiated_logout` | `false` | Renvoie l'URL `end_session_endpoint` du serveur d'autorisation lors de la déconnexion. |
| `post_logout_redirect_uri` | `null` | URI absolue enregistrée auprès du serveur d'autorisation pour le RP-initiated logout. |
| `backchannel_logout` | `false` | Active `POST <base_path>/auth/backchannel-logout`. |
| `revoke_on_logout` | `true` | Révoque les tokens auprès du serveur d'autorisation (RFC 7009) à la déconnexion. |
| `timeout_secs` | `10` | Timeout des appels au serveur d'autorisation. |

### Paramètres par connexion

`GET <base_path>/auth/login` accepte `prompt`, `max_age`, `login_hint`, `acr_values` et `ui_locales` dans sa query
string, uniquement s'ils figurent dans `oauth.allowed_login_params`. Un paramètre non listé, répété ou invalide fait
échouer la connexion avec `400 invalid_request`. Les valeurs acceptées sont stockées dans la transaction de connexion
et envoyées dans la requête d'autorisation.

| Clé | Description |
|---|---|
| `prompt.values` | Valeurs de `prompt` autorisées parmi `none`, `login`, `consent`, `select_account`, `create`. `none` ne peut pas être combiné. |
| `max_age.max` | Plus grand `max_age` accepté, en secondes. |
| `max_age.enforce` | Rejette le callback quand l'ID Token n'a pas de `auth_time` ou en a un plus ancien que le `max_age` demandé (plus `clock_leeway_secs`). Nécessite `openid`. |
| `acr_values.values` | Références de classe de contexte d'authentification autorisées. |
| `acr_values.enforce` | Rejette le callback quand le `acr` de l'ID Token ne fait pas partie des valeurs demandées. Nécessite `openid`. |
| `login_hint.max_length` | Longueur maximale (256 par défaut, 2048 au plus). |
| `ui_locales.max_length` | Longueur maximale (64 par défaut). Chaque balise ne peut contenir que des lettres, des chiffres et `-`. |

```json
"allowed_login_params": {
  "prompt": { "values": ["login", "select_account"] },
  "max_age": { "max": 3600, "enforce": true },
  "acr_values": { "values": ["urn:example:mfa"], "enforce": true },
  "login_hint": {}
}
```

Un paramètre ne peut pas être à la fois statique (`extra_authorization_params`) et par connexion.

## `session`

| Clé | Défaut | Description |
|---|---|---|
| `mode` | `"server"` | `"server"` (le stockage contient la session, le cookie un ID aléatoire) ou `"cookie"` (session chiffrée dans le cookie). |
| `cookie_name` | `"__Host-Http-baffao-session"` | Nom du cookie de session. |
| `same_site` | `"strict"` | `strict`, `lax` ou `none`. Toute valeur autre que `strict` produit un avertissement. |
| `secure`, `http_only` | `true` | Ne peuvent être désactivés qu'en `dev_mode`. |
| `path`, `domain` | `"/"`, `null` | Les cookies `__Host-` exigent `Path=/` et aucun `Domain`. |
| `max_lifetime_secs` | `86400` | Durée de vie absolue de la session (aussi plafonnée par le refresh token). |
| `transaction_cookie_name` | `"__Host-Http-baffao-tx"` | Cookie de transaction de connexion (toujours `SameSite=Lax`). |
| `transaction_ttl_secs` | `600` | Durée de vie de la transaction de connexion. |
| `cookie_max_chunks` | `4` | Nombre maximal de cookies par session en mode cookie. |

## `csrf`

| Clé | Défaut | Description |
|---|---|---|
| `header_name` | `"x-baffao-csrf"` | En-tête personnalisé exigé sur les endpoints protégés (toutes les méthodes). |
| `header_value` | `"1"` | Valeur statique attendue (mode `header`). |
| `mode` | `"header"` | `"header"` (valeur statique), `"token"` (token lié à la session, obtenu via `/auth/check`) ou `"double_submit"` (cookie signé « double-submit »). |
| `cookie_name` | `"__Host-baffao-csrf"` | Cookie portant le token signé (mode `double_submit`). Il est lu par JavaScript : il ne peut donc pas utiliser le préfixe `__Host-Http-` ou `__Http-`, et son nom doit différer de ceux des cookies de session et de transaction. |
| `reject_cross_site` | `true` | Rejette `Sec-Fetch-Site: cross-site`. |
| `check_origin` | `true` | Rejette les requêtes qui modifient l'état dont l'`Origin` n'est pas autorisée. |

L'en-tête statique est la défense recommandée. En mode `double_submit`, les endpoints protégés exigent que l'en-tête
répète le cookie, et que le cookie soit signé pour la session courante : un cookie injecté ou issu d'une autre session
est refusé. Le cookie est posé à la connexion, renouvelé par `/auth/check` quand il est absent ou non valide, et
supprimé avec la session. Un frontend sur une autre origine ne peut pas le lire : utilisez `header` ou `token` avec
CORS (un avertissement au démarrage le signale). Les tokens liés à la session des modes `token` et `double_submit`
sont dérivés de la première clé de chiffrement : la faire tourner les renouvelle.

## `cors`

| Clé | Défaut | Description |
|---|---|---|
| `allowed_origins` | `[]` | Origines exactes autorisées à appeler Baffao avec des credentials. Laissez vide pour un déploiement en same-origin. |
| `max_age_secs` | `600` | Durée de mise en cache du preflight. |

Les requêtes preflight n'autorisent que les en-têtes `Content-Type`, `Accept`, `Accept-Language` et CSRF.

## `proxy` (BFF)

| Clé | Défaut | Description |
|---|---|---|
| `path` | `"/api"` | Point de montage sous `base_path`. |
| `routes` | obligatoire en mode BFF | `[{ "prefix", "upstream", "methods", "scopes", "resource" }]`, voir ci-dessous. |
| `forwarded` | `"none"` | `"x_forwarded_for"` ou `"forwarded"` pour envoyer l'IP du client à l'amont. |
| `max_request_body_bytes` | `1048576` | Limite du corps de requête. |
| `max_response_body_bytes` | `10485760` | Limite du corps de réponse. |
| `timeout_secs` | `30` | Timeout de l'amont. |
| `retry_on_invalid_token` | `true` | Rafraîchit et réessaie une fois sur `401` avec `invalid_token`. |
| `forward_request_headers` | liste sûre | En-têtes de requête transmis à l'amont. `Cookie`, `Authorization`, `Host`, les en-têtes hop-by-hop et `Forwarded` / `X-Forwarded-*` sont refusés. |
| `forward_response_headers` | liste sûre | En-têtes de réponse renvoyés au navigateur. `Set-Cookie` et les en-têtes hop-by-hop sont refusés. |

Chaque route comporte :

- `prefix` : le chemin sous `proxy.path`. Le préfixe correspondant le plus long l'emporte, et `/` correspond à tout.
- `upstream` : l'URL de base de l'API (HTTPS hors `dev_mode`). Le préfixe est retiré du chemin de la requête et le
  reste est ajouté à cette URL : avec `"prefix": "/orders"` et `"upstream": "https://order-api.example.com/v1"`,
  `/baffao/api/orders/42` appelle `https://order-api.example.com/v1/42`.
- `methods` : obligatoire, parmi `GET`, `HEAD`, `POST`, `PUT`, `PATCH` et `DELETE`.
- `scopes` : portées du token d'accès, un sous-ensemble de `oauth.scopes`. Vide, le token obtenu à la connexion est
  utilisé.
- `resource` : resource indicator RFC 8707 du token.

## `upstream` (mode session)

`mode: "session"` implémente la RFC 10017 §7.1 : connexion OpenID Connect et session par cookie côté serveur, sans
OAuth entre le navigateur et l'application. Baffao garde les endpoints login, callback, check et logout sous
`base_path` (même session, même CSRF et même déconnexion que le BFF) et relaie en reverse proxy **tous les autres
chemins** vers une seule application amont, en ajoutant l'identité de l'utilisateur. L'exception est `/healthz`, auquel Baffao répond lui-même. Aucun token d'accès n'est
transmis, sauf si une route le demande.

| Clé | Défaut | Description |
|---|---|---|
| `url` | obligatoire | URL de base de l'application (HTTPS hors `dev_mode`). |
| `public_paths` | `[]` | Préfixes de chemin transmis sans session. Les autres chemins en exigent une : les navigations sont redirigées vers la connexion (avec `return_to`, s'il est autorisé par `oauth.return_to_allowed_paths`), les autres requêtes reçoivent `401 unauthenticated`. |
| `identity_headers.enabled` | `true` | Envoie les en-têtes d'identité. |
| `identity_headers.prefix` | `"x-baffao-"` | Préfixe du nom des en-têtes. **Tout en-tête entrant avec ce préfixe est supprimé**, les clients ne peuvent donc pas les usurper. |
| `identity_headers.claims` | `[]` | Claims envoyés en plus de `sub` (depuis l'ID Token, puis UserInfo avec `oauth.fetch_userinfo`). `email` devient `x-baffao-email`, `preferred_username` devient `x-baffao-preferred-username`. |
| `identity_jwt` | `null` | JWT d'identité signé, voir plus bas. |
| `access_token_routes` | `[]` | `[{ "prefix", "scopes", "resource" }]` : chemins qui reçoivent aussi `Authorization: Bearer <access token>` (rafraîchi comme dans le BFF), pour les applications qui appellent des API OAuth. |
| `forward_cookies` | `false` | Transmet les cookies du navigateur, sauf ceux de Baffao, et renvoie les `Set-Cookie` de l'application, sauf pour les noms de cookies de Baffao. |
| `forward_request_headers` | liste du BFF + `user-agent`, `cache-control`, `pragma` | En-têtes de requête transmis. `Cookie`, `Authorization`, les en-têtes hop-by-hop, de forwarding et d'identité sont refusés. |
| `forward_response_headers` | liste du BFF + `content-disposition`, `content-security-policy`, `link`, … | En-têtes de réponse renvoyés. |

Les limites de corps, le timeout et la transmission de l'IP du client viennent de `proxy.max_request_body_bytes`,
`proxy.max_response_body_bytes`, `proxy.timeout_secs` et `proxy.forwarded`. Les requêtes qui modifient l'état (`POST`,
`PUT`, `PATCH`, `DELETE`) avec `Sec-Fetch-Site: cross-site` / `same-site` ou une `Origin` étrangère sont refusées avant
d'atteindre l'application ; celle-ci doit tout de même protéger ses formulaires contre le CSRF. Les redirections de
l'application sont renvoyées au navigateur, pas suivies.

Les valeurs des en-têtes d'identité sont en UTF-8, encodées en pourcentage pour `%`, `,`, les espaces, les caractères
de contrôle et non ASCII (décodez-les avec n'importe quel décodeur d'URL). Les tableaux sont séparés par des virgules ;
les nombres, booléens et objets sont en JSON.

`identity_jwt` :

| Clé | Défaut | Description |
|---|---|---|
| `header` | `"x-baffao-identity"` | En-tête qui porte le JWT (supprimé des requêtes entrantes). |
| `audience` | origine de l'amont | Claim `aud`. |
| `lifetime_secs` | `30` | `exp - iat`, 60 au plus. Un nouveau token est signé pour chaque requête. |
| `claims` | `[]` | Claims ajoutés à `iss` (origine de Baffao), `aud`, `sub`, `iat`, `exp` et `jti`. |

Le JWT est signé en `EdDSA` (Ed25519). Les amonts le vérifient avec les clés publiées sur
`GET <base_path>/jwks.json`, en contrôlant `iss`, `aud` et `exp`.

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

Avec `SameSite=Strict` (valeur par défaut), les utilisateurs qui suivent un lien depuis un autre site arrivent sur
l'application sans leur cookie de session et repassent par la connexion ; `lax` l'évite, et les requêtes cross-site
qui modifient l'état restent refusées comme décrit plus haut.

## `tmb` (Token-Mediating Backend)

| Clé | Défaut | Description |
|---|---|---|
| `allowed_scopes` | `[]` | Portées que le frontend peut demander à `POST /auth/token`. |
| `allowed_resources` | `[]` | Indicateurs de ressource que le frontend peut demander. |

## `rate_limit`

`enabled` (`true` par défaut), puis des limites par endpoint `{ "limit": n, "window_secs": s }`, appliquées par IP
client et par session : `login` (30/60 s), `callback` (30/60 s), `check` (300/60 s), `token` (120/60 s), `logout`
(30/60 s, aussi utilisée par la déconnexion back-channel), `proxy` (1200/60 s, aussi utilisée par le mode session). Une
`limit` à `0` désactive la limite.

## `http`

| Clé | Défaut | Description |
|---|---|---|
| `request_body_limit_bytes` | `1048576` | Limite de corps des endpoints d'authentification. |
| `request_timeout_secs` | `60` | Timeout global des requêtes. |
| `trusted_proxies` | `[]` | CIDR des reverse proxies dont le `X-Forwarded-For` est de confiance. |

## `static_files`

| Clé | Défaut | Description |
|---|---|---|
| `path` | obligatoire | Répertoire à servir. |
| `spa_fallback` | `true` | Sert `index.html` pour les chemins inconnus. |
| `content_security_policy` | politique stricte `'self'` | `null` la désactive (avertissement). |
| `headers` | `{}` | En-têtes de réponse supplémentaires. |

## `storage`

| Clé | Défaut | Description |
|---|---|---|
| `type` | `"memory"` | `"memory"` (instance unique), `"redis"` ou `"postgres"`. |
| `redis_url` | `null` | Préférez `BAFFAO_REDIS_URL`. Nécessite Redis ≥ 6.2. |
| `postgres_url` | `null` | Préférez `BAFFAO_POSTGRES_URL`. Hors `dev_mode`, elle doit contenir `sslmode=require` (le certificat du serveur est vérifié). |
| `postgres_ca_file` | `null` | Fichier PEM contenant les certificats d'AC de confiance pour PostgreSQL, en plus des racines système. |
| `postgres_max_connections` | `16` | Taille du pool de connexions PostgreSQL. |
| `key_prefix` | `"baffao:"` | Préfixe des clés (clés Redis, lignes PostgreSQL). |
| `memory_max_entries` | `100000` | Limite du stockage en mémoire. |

### PostgreSQL

Le schéma est créé et mis à jour par une commande explicite et idempotente, à lancer avant le premier démarrage et
après chaque mise à jour :

```bash
BAFFAO_POSTGRES_URL='postgres://baffao:…@db.internal/baffao?sslmode=require' baffao-server migrate
```

`serve` et `check-config` refusent de démarrer tant que des migrations sont en attente. Les entrées vivent dans la
table `baffao_kv` (`key`, `value`, `expires_at`) ; les lignes expirées ne sont jamais renvoyées et sont purgées chaque
minute. Une fois les migrations appliquées, l'utilisateur de la base n'a besoin que de `SELECT`, `INSERT`, `UPDATE` et
`DELETE` sur `baffao_kv`.

Compromis par rapport à Redis :

- **Latence et charge** : chaque chargement de session, mise à jour du cache de tokens et contrôle de limite de débit
  est une requête SQL. Comptez quelques millisecondes par requête au lieu de moins d'une milliseconde, et dimensionnez
  `postgres_max_connections` (par instance) par rapport à la limite de connexions de la base.
- **Les compteurs de limitation de débit** sont des mises à jour de lignes (`INSERT … ON CONFLICT`). Ils sont exacts,
  mais sous fort trafic ils génèrent de la charge en écriture et du turnover dans la table ; gardez les limites de
  débit en bordure devant Baffao, ou utilisez `BackendBuilder::rate_limit_store` avec un stockage en mémoire ou Redis
  pour les compteurs.
- **L'expiration** est paresseuse : les lignes expirées sont invisibles immédiatement mais supprimées par la purge
  périodique, la table contient donc jusqu'à une minute d'entrées expirées. L'autovacuum doit suivre le rythme des
  suppressions.
- **Durabilité** : les sessions survivent aux redémarrages de la base, et aucun service supplémentaire n'est
  nécessaire quand PostgreSQL est déjà exploité.

## `telemetry`

| Clé | Défaut | Description |
|---|---|---|
| `log_format` | `"pretty"` | `"pretty"` ou `"json"`. |
| `log_level` | `"info"` | Filtre par défaut (`RUST_LOG` le surcharge). |
| `metrics.enabled` | `false` | Sert les métriques Prometheus. |
| `metrics.listen` | `"127.0.0.1:9090"` | Listener des métriques (`/metrics`), séparé du listener public. |
| `otlp.endpoint` | `null` | Endpoint des traces OTLP/HTTP. Il nécessite la [fonctionnalité de build](/fr/docs/baffao/installation/#fonctionnalités-cargo) `otel`, que l'image de conteneur n'inclut pas. |
| `otlp.service_name` | `"baffao"` | Attribut de ressource `service.name`. |

Les métriques sont `baffao_http_requests_total` (par méthode et statut), `baffao_http_request_duration_seconds` (par
méthode) et `baffao_events_total` (événements de sécurité, par type). Cette section ne commande pas les données
d'utilisation anonymes qu'envoie l'image officielle, voir [Télémétrie](/fr/docs/baffao/#télémétrie).
