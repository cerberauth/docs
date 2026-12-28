---
title: "Déployer derrière un reverse proxy"
description: Exécuter Baffao derrière Nginx, Apache ou Traefik, en relayant son chemin de base ou avec l'authentification déléguée (forward auth).
sidebar:
  order: 5
---

Baffao est généralement placé derrière un reverse proxy qui termine TLS. Choisissez comment les deux coopèrent :

| Montage | Qui transmet à vos API ou à votre application | Ce que reçoit votre application | Nginx | Apache | Traefik |
|---|---|---|---|---|---|
| [Relayer le chemin de base](#relayer-le-chemin-de-base) (BFF, TMB) | Baffao, pour les appels d'API | Le token d'accès, sur les routes autorisées | Oui | Oui | Oui |
| [Authentification déléguée](#authentification-déléguée-forward-auth) | Le reverse proxy | Les en-têtes d'identité, et le token d'accès sur les chemins listés | Oui | Non | Oui |
| [Mode session seule](#mode-session-seule) | Baffao, pour chaque requête | Les en-têtes d'identité ou un JWT d'identité | Oui | Oui | Oui |

Des configurations complètes et exécutables se trouvent dans le dépôt :
[`examples/reverse-proxy`](https://github.com/cerberauth/baffao/tree/main/examples/reverse-proxy) et
[`examples/forward-auth`](https://github.com/cerberauth/baffao/tree/main/examples/forward-auth).

## Règles communes à tous les montages

- **Une seule origine.** Servez votre frontend et `/baffao/` sur le même hôte, sans retirer le préfixe `/baffao`.
  L'URI de redirection est `https://<hôte>/baffao/auth/callback`.
- **Adresse du client.** Faites envoyer `X-Forwarded-For` par le proxy, et déclarez son adresse, et rien de plus
  large, dans [`http.trusted_proxies`](/fr/docs/baffao/configuration/#http). Sinon, tous les utilisateurs partagent
  les limites de débit du proxy.
- **Journaux.** La query string du callback contient le code d'autorisation : excluez les query strings des journaux
  d'accès.
- **Ports privés.** Seul le proxy atteint Baffao. Dirigez les contrôles de santé vers `/healthz`.
- **En-têtes et cookies.** Baffao définit `Cache-Control`, `Referrer-Policy` et les attributs de ses cookies : ne les
  réécrivez pas. Ajoutez `Strict-Transport-Security` au niveau du proxy.
- **Cookies volumineux.** Avec `session.mode: "cookie"`, réglez `large_client_header_buffers 4 32k;`,
  `proxy_buffer_size 32k;` et `proxy_buffers 8 32k;` dans Nginx, ou `LimitRequestFieldSize 32768` dans Apache.

## Relayer le chemin de base

Envoyez `/baffao/` à Baffao, et servez votre frontend comme vous le faites déjà.

### Nginx

```nginx
log_format no_query '$remote_addr [$time_local] "$request_method $uri" $status $body_bytes_sent';

server {
    listen 443 ssl;
    server_name app.example.com;
    ssl_certificate     /etc/nginx/tls/fullchain.pem;
    ssl_certificate_key /etc/nginx/tls/privkey.pem;
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
    access_log /var/log/nginx/access.log no_query;

    location /baffao/ {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }

    location / {
        root /var/www/app;
        try_files $uri $uri/ /index.html;
    }
}
```

### Apache

Activez `ssl`, `headers`, `proxy` et `proxy_http`. `mod_proxy` ajoute l'adresse du client à `X-Forwarded-For`.

```apache
<VirtualHost *:443>
    ServerName app.example.com
    SSLEngine on
    SSLCertificateFile    /etc/apache2/tls/fullchain.pem
    SSLCertificateKeyFile /etc/apache2/tls/privkey.pem
    Header always set Strict-Transport-Security "max-age=31536000; includeSubDomains"

    DocumentRoot /var/www/app
    ProxyRequests Off
    ProxyPreserveHost On
    ProxyPass        /baffao/ http://127.0.0.1:3000/baffao/
    ProxyPassReverse /baffao/ http://127.0.0.1:3000/baffao/

    LogFormat "%a %t \"%m %U\" %>s %b" no_query
    CustomLog ${APACHE_LOG_DIR}/access.log no_query
</VirtualHost>
```

### Traefik

```yaml
http:
  routers:
    baffao:
      rule: Host(`app.example.com`) && PathPrefix(`/baffao/`)
      entryPoints: [websecure]
      tls: {}
      service: baffao
  services:
    baffao:
      loadBalancer:
        servers:
          - url: http://baffao:3000
```

Routez le reste de l'hôte vers votre frontend. Le dépôt contient aussi un
[déploiement Docker Swarm](https://github.com/cerberauth/baffao/blob/main/docker-compose.prod.yml) avec Traefik,
Let's Encrypt et des en-têtes de sécurité.

## Authentification déléguée (forward auth)

Le proxy continue de transmettre les requêtes à votre application, et interroge d'abord Baffao pour chacune. Il faut
une version de Baffao postérieure à la 0.1.0.

Configurez [`forward_auth`](/fr/docs/baffao/configuration/#forward_auth), et écoutez sur une adresse privée :

```json
{
  "server": { "forward_auth_listen": "0.0.0.0:4180" },
  "session": { "same_site": "lax" },
  "forward_auth": {
    "identity_headers": { "claims": ["email"] },
    "access_token_routes": [{ "prefix": "/api" }]
  }
}
```

Fusionnez ces réglages avec vos réglages `oauth`. Les autres réglages gardent leur sens ; les routes du proxy BFF
deviennent facultatives.

Pour chaque requête, Baffao répond :

| Requête | `/forward-auth` (Traefik, Caddy) | `/auth-request` (Nginx) |
|---|---|---|
| Avec une session | `200` avec les en-têtes d'identité, et `Authorization` sur les chemins listés | Idem |
| Navigation vers une page sans session | `302` vers la connexion | `401` avec l'URL de connexion dans `Location` |
| Autre requête sans session | `401` | `401` |
| `POST`, `PUT`, `PATCH` ou `DELETE` intersite | `403` | `403` |

Le proxy décrit la requête d'origine avec `X-Forwarded-Method` et `X-Forwarded-Uri`. Traefik le fait de lui-même ;
avec Nginx, définissez les deux comme ci-dessous.

:::caution
Les réponses contiennent des tokens d'accès. Ne publiez jamais le port de forward auth et ne routez aucun chemin
public vers lui : seul le proxy doit l'atteindre.
:::

### Nginx `auth_request`

Ajoutez ceci au bloc server [ci-dessus](#nginx), à la place de son `location /` :

```nginx
location = /_baffao_auth {
    internal;
    proxy_pass http://127.0.0.1:4180/auth-request;
    proxy_pass_request_body off;
    proxy_set_header Content-Length "";
    proxy_set_header X-Forwarded-Method $request_method;
    proxy_set_header X-Forwarded-Uri $request_uri;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
}

location / {
    auth_request /_baffao_auth;
    auth_request_set $baffao_sub $upstream_http_x_baffao_sub;
    auth_request_set $baffao_email $upstream_http_x_baffao_email;
    auth_request_set $baffao_authorization $upstream_http_authorization;
    auth_request_set $baffao_login $upstream_http_location;
    error_page 401 = @baffao_login;

    # Une valeur vide supprime l'en-tête envoyé par le navigateur.
    proxy_set_header X-Baffao-Sub $baffao_sub;
    proxy_set_header X-Baffao-Email $baffao_email;
    proxy_set_header X-Baffao-Identity "";
    proxy_set_header Authorization $baffao_authorization;
    proxy_set_header Cookie "";
    proxy_pass http://127.0.0.1:8080;
}

location @baffao_login {
    if ($baffao_login) {
        return 302 $baffao_login;
    }
    return 401;
}
```

Nginx n'accepte que `2xx`, `401` et `403` de la part d'`auth_request` : les autres réponses, comme une requête limitée
en débit ou un chemin refusé par Baffao (`..`, `//` ou un `/` encodé), deviennent `500`.

### Traefik `forwardAuth`

```yaml
http:
  routers:
    app:
      rule: Host(`app.example.com`)
      entryPoints: [websecure]
      tls: {}
      middlewares: [baffao-auth]
      service: app
  middlewares:
    baffao-auth:
      forwardAuth:
        address: http://baffao:4180/forward-auth
        authResponseHeadersRegex: ^X-Baffao-
        authResponseHeaders:
          - Authorization
          - Cookie
  services:
    app:
      loadBalancer:
        servers:
          - url: http://app:8080
```

Ajoutez-y le [routeur `baffao`](#traefik) ci-dessus. Traefik supprime les en-têtes listés envoyés par le navigateur
avant de copier la réponse de Baffao. Gardez les trois réglages, pour qu'aucune identité, aucun token ni aucun cookie
de session falsifié n'atteigne l'application.

### Points à vérifier

- Votre application ne doit faire confiance qu'aux en-têtes que le proxy définit ou supprime. Pour ne pas dépendre
  uniquement du réseau, vérifiez le [JWT d'identité](/fr/docs/baffao/configuration/#forward_auth).
- Pour transmettre les cookies propres à l'application, activez `forward_auth.forward_cookies`. Traefik n'a besoin de
  rien d'autre ; avec Nginx, ajoutez `auth_request_set $app_cookie $upstream_http_cookie;` et
  `proxy_set_header Cookie $app_cookie;`. Les cookies de Baffao ne sont jamais inclus.
- L'application détient le token d'accès : elle ne doit pas le renvoyer au navigateur.
- La déconnexion reste gérée par Baffao : `POST /baffao/auth/logout`, par exemple avec le
  [client JavaScript](/fr/docs/baffao/getting-started/).
- Les sessions doivent être stockées côté serveur (`session.mode: "server"`), car le proxy ne transmet pas au
  navigateur les cookies de session renouvelés.
- Apache n'a pas de sous-requête d'authentification HTTP de ce type : faites passer les requêtes par Baffao.

## Mode session seule

Avec [`mode: "session"`](/fr/docs/baffao/choose-a-pattern/), Baffao est le dernier maillon avant une seule
application. Envoyez tous les chemins de l'hôte à Baffao, pas seulement `/baffao/`, et indiquez l'application dans
[`upstream.url`](/fr/docs/baffao/configuration/#upstream-mode-session).
