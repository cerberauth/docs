---
title: "Read-only credentials"
---

Taco's security posture report only **reads** your identity provider. This page lists, for each provider, the smallest grant that lets the client listing and the posture checks work, so you can point taco at a production tenant with a credential that cannot change anything.

Two layers protect a tenant, and you should use both:

1. **The credential** can only read (this page).
2. **The deployment** cannot write even if the credential could: set `TACO_READ_ONLY=true` (Helm `readOnly: true`, Terraform `read_only = true`). Every write to the provider (create, clone, update, delete, rotate a secret, disable a client, create/update/delete an API) is then refused with `403 This deployment is read-only` before the provider is called, and the UI hides the controls that would be refused. Scans, CSV/JSON/HTML exports and ownership assignment (taco's own database) keep working.

What a scan calls: the provider's **client listing** and nothing else (it follows pagination up to `PROVIDER_CLIENTS_MAX`). Checks whose data the provider cannot supply are reported as _not evaluated_, never as passing. Pages that need more than the listing (a client's detail page, the APIs list) degrade when a permission is missing: the client still shows, without the missing part.

| Provider                               | Smallest grant for the scan                                                                   | Extra for the rest of the UI (optional)                                                |
| -------------------------------------- | --------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Auth0                                  | Management API scope `read:clients`                                                           | `read:resource_servers` (APIs), `read:client_grants` (a client's audiences and scopes) |
| Microsoft Entra ID                     | Graph **application** permission `Application.Read.All` (applications and service principals) | none                                                                                   |
| Okta                                   | API token of an administrator with the **read-only administrator** role                       | none                                                                                   |
| Keycloak                               | Service account with the realm-management role `view-clients`                                 | none                                                                                   |
| Amazon Cognito                         | IAM `cognito-idp:ListUserPoolClients`, `cognito-idp:DescribeUserPoolClient` on the user pool  | `cognito-idp:ListResourceServers`, `cognito-idp:DescribeResourceServer` (APIs)         |
| Ory Hydra                              | Read access to the admin API's `GET /admin/clients` (see below)                               | none                                                                                   |
| RFC 7592 (dynamic client registration) | Not applicable                                                                                | —                                                                                      |

## Auth0

Create a machine-to-machine application authorized on the **Auth0 Management API** with the scope `read:clients`. Listing uses `GET /api/v2/clients`; no write scope is called. Add `read:resource_servers` to see APIs and `read:client_grants` to see a client's audiences and scopes on its page; a `403` on either is tolerated (the page shows without it).

`read:logs` is not used yet: it is what a future "client unused for N days" check would need, and that check is currently reported as _not evaluated_.

## Microsoft Entra ID

Register an application with the Microsoft Graph **application** permission `Application.Read.All` and grant admin consent. Listing uses `GET /applications` and `GET /servicePrincipals`. If the service principal lookup is refused, clients still list (SAML detection is then unavailable).

## Okta

Taco authenticates to Okta with an API token (`SSWS`). Create the token for an administrator holding only the **read-only administrator** role; taco only calls `GET /api/v1/apps`. The OAuth 2.0 scope `okta.apps.read` is the equivalent grant for a service app, but taco does not use OAuth service apps for Okta yet.

## Keycloak

Create a confidential client in the realm with **service accounts enabled**, and give its service account the realm-management role `view-clients` (and nothing else). Listing uses `GET /admin/realms/{realm}/clients`. Reading a client's secret on its detail page needs more than `view-clients`; when it is refused the client still shows, without its secret.

## Amazon Cognito

Give the identity taco runs under (environment keys, instance profile, IRSA...) a policy like:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "cognito-idp:ListUserPoolClients",
        "cognito-idp:DescribeUserPoolClient"
      ],
      "Resource": "arn:aws:cognito-idp:REGION:ACCOUNT:userpool/USER_POOL_ID"
    }
  ]
}
```

Add `cognito-idp:ListResourceServers` and `cognito-idp:DescribeResourceServer` to see APIs.

## Ory Hydra

Hydra's admin API has no read-only role: access to it is controlled at the network level. Expose `GET /admin/clients` through a gateway or proxy that only allows `GET`, or restrict the network path to taco. On **Ory Network**, use a read-only API key if your project offers one. Either way, `TACO_READ_ONLY=true` makes sure taco itself sends nothing but reads.

## RFC 7592

Dynamic client registration management needs a per-client registration access token to read a client, so there is no credential that lists a tenant's clients. **The posture report is not available for this provider.**

## Checking a credential

With `TACO_READ_ONLY=true` and the credential in place, open **Security** and run a scan. A `403`/`401` from the provider is shown as an authorization error: re-check the grant above. To try it without installing anything, see `docker-compose.trial.yml`.
