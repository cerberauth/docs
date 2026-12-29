---
title: "Comparaison avec d'autres approches de session, de BFF et de proxy"
description: Comment Baffao se compare à oauth2-proxy, Duende BFF, Curity Token Handler, au backend hébergé de FusionAuth et à mod_auth_openidc, et quand choisir lequel.
sidebar:
  order: 12
---

Comment Baffao se compare aux autres moyens de garder les tokens OAuth hors du navigateur. Les cellules concernant les
autres projets ont été vérifiées dans leur propre documentation le 2026-12-07 (sources en fin de page). Une cellule
marquée *non vérifié* n'a pas été trouvée dans cette documentation : la fonctionnalité est peut-être prise en charge,
mais nous ne l'affirmons ni ne l'infirmons. Les corrections sont les bienvenues sous forme de pull requests avec un
lien vers la documentation de l'éditeur.

| | Baffao | oauth2-proxy | Duende BFF | Curity Token Handler | Backend hébergé FusionAuth | mod_auth_openidc |
|---|---|---|---|---|---|---|
| Forme | Serveur autonome | Reverse proxy, ou endpoint d'authentification pour `auth_request` de Nginx [1] | Bibliothèque .NET pour ASP.NET Core [2] | OAuth Agent plus OAuth Proxy, généralement un plugin de passerelle d'API [3] | Endpoints hébergés par FusionAuth (`/app/login`, `/app/callback`, …) [4] | Module Apache HTTP Server, relying party OpenID Connect [5] |
| Patterns de la RFC 10017 | BFF (§6.1), token-mediating backend (§6.2) et session seule (§7.1) | Reverse proxy devant l'application (le plus proche du §7.1) | BFF (§6.1) | BFF (§6.1), séparé en agent et proxy | Tokens dans des cookies envoyés directement aux API | Relying party devant l'application (le plus proche du §7.1) |
| Tokens tenus à l'écart du JavaScript | Oui | Oui, dans le stockage de session [1] | Oui [2] | Oui, « tokens will not reach the SPA at all » [3] | Tokens d'accès et de rafraîchissement dans des cookies `HttpOnly` ; le cookie de l'ID Token est lisible par le JavaScript [4] | *non vérifié* |
| Appels aux API | Routes de proxy autorisées explicitement, avec méthodes, portées et ressource par route | Token d'accès transmis à l'amont dans `X-Forwarded-Access-Token` (`pass_access_token`) [1] | Reverse proxy qui échange le cookie contre un token d'accès [2] | L'OAuth Proxy traduit le cookie en token d'accès [3] | Pas de proxy : les API reçoivent directement les cookies, ce qui exige un domaine partagé [4] | Token d'accès transmis à l'application (`OIDC_access_token`) [6] |
| Identité transmise à l'amont | En mode session : `x-baffao-sub` et les claims autorisés en en-têtes, et un JWT d'identité signé optionnel | `X-Forwarded-User`, `X-Forwarded-Email`, … (`pass_user_headers`) [1] | *non vérifié* | *non vérifié* | `/app/me` renvoie UserInfo [4] | Claims en en-têtes et/ou en variables d'environnement [5] |
| Défense CSRF pour les appels d'API | En-tête personnalisé sur chaque requête, liste d'autorisation CORS, contrôles `Sec-Fetch-Site` et `Origin`, `SameSite=Strict` | Cookie CSRF pour le flux de connexion [1] ; pour les appels d'API *non vérifié* | En-tête `X-CSRF: 1` et cookies `SameSite` [2] | `SameSite=Strict` et CORS [3] ; en-tête personnalisé *non vérifié* | Cookies `SameSite=Lax` [4] ; le reste *non vérifié* | *non vérifié* |
| PKCE | S256 uniquement | `plain` ou `S256`, configurable [1] | *non vérifié* | *non vérifié* | Oui [4] | `S256`, `plain` ou aucun, configurable [6] |
| Stockage des sessions | Mémoire, Redis, PostgreSQL ou cookie chiffré | Cookie ou Redis [1] | Sessions côté serveur disponibles [2] | Cookies chiffrés (sans état) ou base de données (avec état) [3] | Cookies [4] | Cache serveur (shm, memcache, fichier, Redis) ou cookie client [6] |
| Rafraîchissement des tokens | Avant l'expiration et sur `401 invalid_token`, single-flight entre instances, rotation | `cookie_refresh`, non pris en charge par tous les fournisseurs [1] | Via la bibliothèque Access Token Management [2] | *non vérifié* | Endpoint `/app/refresh` [4] | `OIDCRefreshAccessTokenBeforeExpiry` [6] |
| Déconnexion back-channel OIDC | Oui | Absent de la référence de configuration [1] | Oui [2] | *non vérifié* | *non vérifié* | Oui [5] |
| Licence | MIT ou Apache-2.0 | MIT [7] | Licence commerciale pour un usage en production [2] | OAuth Agent d'exemple : Apache-2.0 [8] ; autres composants *non vérifié* | Fait partie de FusionAuth ; *non vérifié* | Apache-2.0, versions commerciales disponibles [5] |

Quand choisir quoi :

- **Une application monopage qui appelle des API protégées par OAuth** : un BFF (Baffao, Duende BFF, Curity Token
  Handler). Choisissez selon la plateforme : Duende BFF si le backend est ASP.NET Core, le Curity Token Handler si une
  passerelle d'API est déjà devant les API, Baffao pour un composant autonome et indépendant du langage.
- **Une application rendue côté serveur ou ancienne qui a seulement besoin d'une connexion** : un reverse proxy
  d'authentification (Baffao en mode session, oauth2-proxy, mod_auth_openidc), qui transmet l'identité de
  l'utilisateur à l'application.
- **Aucun backend** : le backend hébergé de FusionAuth, si l'application et FusionAuth partagent un domaine.

## Sources

1. Présentation de la configuration d'oauth2-proxy : <https://oauth2-proxy.github.io/oauth2-proxy/configuration/overview>
2. Documentation de Duende BFF : <https://docs.duendesoftware.com/bff/>
3. Curity, « The Token Handler Pattern » : <https://curity.io/resources/learn/the-token-handler-pattern/>
4. API du backend hébergé de FusionAuth : <https://fusionauth.io/docs/apis/hosted-backend>
5. README de mod_auth_openidc : <https://github.com/OpenIDC/mod_auth_openidc>
6. Référence de configuration de mod_auth_openidc : <https://github.com/OpenIDC/mod_auth_openidc/blob/master/auth_openidc.conf>
7. Licence du dépôt oauth2-proxy : <https://github.com/oauth2-proxy/oauth2-proxy>
8. Licence du dépôt Curity OAuth Agent (Node.js) : <https://github.com/curityio/oauth-agent-node-express>
