---
title: "Checklist de configuration du serveur d'autorisation"
description: Comment enregistrer et configurer le client OAuth que Baffao utilise auprès de votre serveur d'autorisation, sous forme de checklist.
sidebar:
  order: 10
---

Configurez le client que Baffao utilise auprès de votre serveur d'autorisation comme suit (RFC 10017 §6.1.3.1,
§6.3.2.3, §9.1, et RFC 9700).

## Enregistrement du client

- [ ] **Client confidentiel** : `token_endpoint_auth_method` vaut `client_secret_basic` (valeur par défaut de Baffao)
      ou `client_secret_post`, avec un secret fort généré aléatoirement. N'enregistrez jamais Baffao comme client
      public.
- [ ] **Grant types** : `authorization_code` et, si les sessions doivent survivre au premier token d'accès,
      `refresh_token`. N'activez jamais `implicit` ni `password`.
- [ ] **Response types** : `code` uniquement.
- [ ] **Redirect URI exacte** : exactement `https://<votre-origine><base_path>/auth/callback` (par défaut
      `/baffao/auth/callback`), sans wildcard ni correspondance par motif.
- [ ] **Post-logout redirect URI** (RP-initiated logout uniquement) : la valeur exacte de
      `oauth.post_logout_redirect_uri`.
- [ ] **URI de déconnexion back-channel** (optionnelle) : `https://<votre-origine><base_path>/auth/backchannel-logout`,
      avec `backchannel_logout_session_required: true` pour que les logout tokens portent `sid`.

## Sécurité du protocole

- [ ] **PKCE imposé** pour ce client (ou globalement) avec `S256`. Annoncez `code_challenge_methods_supported`.
- [ ] **`iss` dans les réponses d'autorisation** (RFC 9207) : annoncez `authorization_response_iss_parameter_supported`.
      Baffao l'exige alors et le vérifie.
- [ ] **HTTPS** pour l'issuer et chaque endpoint. Baffao refuse `http` hors `dev_mode`.
- [ ] **Signatures d'ID Token asymétriques** (`RS256`, `PS256`, `ES256`, `EdDSA`, …) avec des clés publiées dans
      `jwks_uri`. Baffao n'accepte jamais `HS*` ni `none`.
- [ ] **Endpoint de révocation de tokens** (RFC 7009) activé, pour que la déconnexion puisse révoquer les tokens.

## Durées de vie et liaison des tokens

- [ ] **Tokens d'accès de courte durée** (quelques minutes). Envoyez `expires_in`, sinon Baffao suppose
      `oauth.default_access_token_lifetime_secs`.
- [ ] **Rotation des refresh tokens** (ou refresh tokens liés à l'émetteur). Baffao sérialise les rafraîchissements par
      session. Si vous utilisez des sessions cookie, autorisez un court intervalle de réutilisation.
- [ ] **Durée de vie absolue du refresh token** qui met fin à la session. Envoyez `refresh_expires_in` si votre serveur
      le permet ; sinon, définissez `oauth.refresh_token_max_lifetime_secs` à la même valeur. Baffao ne prolonge jamais
      une session au-delà.
- [ ] **Restriction d'audience** : prenez en charge `resource` (RFC 8707) pour que les tokens d'accès soient restreints
      à une seule API (`proxy.routes[].resource`, `tmb.allowed_resources`).
- [ ] **Réduction de portée au rafraîchissement** : le serveur d'autorisation doit respecter une `scope` plus étroite
      dans les requêtes de rafraîchissement. Baffao rejette les réponses qui accordent plus que ce qui a été demandé.

## Données minimales (§9.1)

- [ ] N'accordez que les portées dont l'application a besoin. Gardez `oauth.scopes` minimal (`openid` plus les portées
      d'API ; `offline_access` si votre serveur d'autorisation l'exige pour les refresh tokens).
- [ ] **Claims d'ID Token minimaux** : Baffao n'expose au frontend que `oauth.session_claims` (par défaut `sub`), mais
      l'ID Token ne devrait pas non plus contenir plus de données personnelles que nécessaire.
- [ ] Les écrans de consentement décrivent l'accès aux API que le BFF obtient au nom de l'utilisateur.

## Vérification

Lancez `baffao-server check-config` : il découvre et valide les métadonnées, puis affiche des avertissements (prise en
charge de `iss` absente, PKCE non annoncé, méthode d'authentification non annoncée, endpoint de révocation absent, …).
