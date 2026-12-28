---
title: "Deploy behind a reverse proxy"
description: Run Baffao behind Nginx, Apache or Traefik, by proxying its base path or with forward authentication.
sidebar:
  order: 5
---

Baffao usually sits behind a reverse proxy that terminates TLS. Pick how the two work together:

| Setup | Who forwards to your APIs or application | Your application receives | Nginx | Apache | Traefik |
|---|---|---|---|---|---|
| [Proxy the base path](#proxy-the-base-path) (BFF, TMB) | Baffao, for API calls | The access token, on allow-listed routes | Yes | Yes | Yes |
| [Forward authentication](#forward-authentication) | The reverse proxy | Identity headers, and the access token on listed paths | Yes | No | Yes |
| [Session-only mode](#session-only-mode) | Baffao, for every request | Identity headers or an identity JWT | Yes | Yes | Yes |

Complete, runnable configurations are in the repository:
[`examples/reverse-proxy`](https://github.com/cerberauth/baffao/tree/main/examples/reverse-proxy) and
[`examples/forward-auth`](https://github.com/cerberauth/baffao/tree/main/examples/forward-auth).

## Rules for every setup

- **One origin.** Serve your frontend and `/baffao/` on the same host, and do not strip the `/baffao` prefix. The
  redirect URI is `https://<host>/baffao/auth/callback`.
- **Client address.** Have the proxy send `X-Forwarded-For`, and list its address, and nothing wider, in
  [`http.trusted_proxies`](/docs/baffao/configuration/#http). Without it, every user shares the proxy's rate limits.
- **Logs.** The callback's query string carries the authorization code: keep query strings out of access logs.
- **Private ports.** Only the proxy reaches Baffao. Point health checks at `/healthz`.
- **Headers and cookies.** Baffao sets `Cache-Control`, `Referrer-Policy` and its cookie attributes: do not rewrite
  them. Add `Strict-Transport-Security` at the proxy.
- **Large cookies.** With `session.mode: "cookie"`, set `large_client_header_buffers 4 32k;`,
  `proxy_buffer_size 32k;` and `proxy_buffers 8 32k;` in Nginx, or `LimitRequestFieldSize 32768` in Apache.

## Proxy the base path

Send `/baffao/` to Baffao, and serve your frontend as you already do.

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

Enable `ssl`, `headers`, `proxy` and `proxy_http`. `mod_proxy` appends the client address to `X-Forwarded-For`.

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

Route the rest of the host to your frontend. The repository also has a
[Docker Swarm deployment](https://github.com/cerberauth/baffao/blob/main/docker-compose.prod.yml) with Traefik,
Let's Encrypt and security headers.

## Forward authentication

The proxy keeps forwarding requests to your application, and asks Baffao about each one first. It needs a Baffao
release newer than 0.1.0.

Configure [`forward_auth`](/docs/baffao/configuration/#forward_auth), and listen on a private address:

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

Merge it with your `oauth` settings. The other settings keep their meaning; BFF proxy routes become optional.

For each request, Baffao answers:

| Request | `/forward-auth` (Traefik, Caddy) | `/auth-request` (Nginx) |
|---|---|---|
| With a session | `200` with the identity headers, and `Authorization` on listed paths | Same |
| Page navigation without a session | `302` to the login | `401` with the login URL in `Location` |
| Other request without a session | `401` | `401` |
| Cross-site `POST`, `PUT`, `PATCH` or `DELETE` | `403` | `403` |

The proxy describes the original request with `X-Forwarded-Method` and `X-Forwarded-Uri`. Traefik does it itself;
with Nginx, set both as below.

:::caution
The responses carry access tokens. Never publish the forward-auth port or route a public path to it: only the proxy
may reach it.
:::

### Nginx `auth_request`

Add this to the server block [above](#nginx), in place of its `location /`:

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

    # An empty value removes the header the browser sent.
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

Nginx accepts only `2xx`, `401` and `403` from `auth_request`: other answers, such as a rate-limited request or a
path Baffao refuses (`..`, `//` or an encoded `/`), become `500`.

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

Add it to the [`baffao` router](#traefik) above. Traefik removes the browser's listed headers before it copies
Baffao's answer. Keep all three settings, so that no forged identity, token or session cookie reaches the application.

### What to check

- Your application must trust only headers the proxy sets or removes. To rely on more than the network, verify the
  [identity JWT](/docs/baffao/configuration/#forward_auth).
- To forward the application's own cookies, set `forward_auth.forward_cookies`. Traefik needs nothing more; with
  Nginx, add `auth_request_set $app_cookie $upstream_http_cookie;` and `proxy_set_header Cookie $app_cookie;`.
  Baffao's cookies are never included.
- The application holds the access token: it must not return it to the browser.
- Logout stays on Baffao: `POST /baffao/auth/logout`, for instance with the
  [JavaScript client](/docs/baffao/getting-started/).
- Sessions must be stored server-side (`session.mode: "server"`), because the proxy does not hand refreshed session
  cookies to the browser.
- Apache has no HTTP authentication subrequest like these: proxy through Baffao instead.

## Session-only mode

With [`mode: "session"`](/docs/baffao/choose-a-pattern/), Baffao is the last hop before one application. Send every
path of the host to Baffao, not only `/baffao/`, and set
[`upstream.url`](/docs/baffao/configuration/#upstream-session-mode) to the application.
