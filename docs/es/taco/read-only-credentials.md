---
title: "Credenciales de solo lectura"
---

El informe de postura de seguridad de Taco solo **lee** tu proveedor de identidad. Esta página indica, para cada proveedor, el permiso más reducido con el que funcionan el listado de clientes y las comprobaciones de postura, para que puedas apuntar Taco a un tenant de producción con una credencial que no pueda cambiar nada.

Dos capas protegen un tenant, y deberías usar ambas:

1. **La credencial** solo puede leer (esta página).
2. **El despliegue** no puede escribir aunque la credencial pueda: define `TACO_READ_ONLY=true` (Helm `readOnly: true`, Terraform `read_only = true`). Entonces toda escritura en el proveedor (crear, clonar, actualizar, eliminar, rotar un secreto, desactivar un cliente, crear, actualizar o eliminar una API) se rechaza con `403 This deployment is read-only` antes de llamar al proveedor, y la interfaz oculta los controles que se rechazarían. Los escaneos, las exportaciones CSV/JSON/HTML y la asignación de propietarios (en la base de datos del propio Taco) siguen funcionando.

Qué llama un escaneo: el **listado de clientes** del proveedor y nada más (sigue la paginación hasta `PROVIDER_CLIENTS_MAX`). Las comprobaciones cuyos datos no puede proporcionar el proveedor figuran como _no evaluadas_, nunca como superadas. Las páginas que necesitan algo más que el listado (la página de detalle de un cliente, la lista de API) se degradan cuando falta un permiso: el cliente se muestra igualmente, sin la parte que falta.

| Proveedor                              | Permiso mínimo para el escaneo                                                                | Permisos adicionales para el resto de la interfaz (opcionales) |
| -------------------------------------- | --------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Auth0                                  | Scope de la Management API `read:clients`                                                     | `read:resource_servers` (API), `read:client_grants` (audiencias y scopes de un cliente) |
| Microsoft Entra ID                     | Permiso de Graph de tipo **application** `Application.Read.All` (aplicaciones y service principals) | ninguno                                                                          |
| Okta                                   | Token de API de un administrador con el rol **read-only administrator**                       | ninguno                                                                                |
| Keycloak                               | Cuenta de servicio con el rol de realm-management `view-clients`                              | ninguno                                                                                |
| Amazon Cognito                         | IAM `cognito-idp:ListUserPoolClients`, `cognito-idp:DescribeUserPoolClient` sobre el user pool | `cognito-idp:ListResourceServers`, `cognito-idp:DescribeResourceServer` (API)         |
| Ory Hydra                              | Acceso de lectura a `GET /admin/clients` de la API de administración (ver más abajo)          | ninguno                                                                                |
| RFC 7592 (registro dinámico de clientes) | No se aplica                                                                                | —                                                                                      |

## Auth0

Crea una aplicación machine-to-machine autorizada en la **Auth0 Management API** con el scope `read:clients`. El listado usa `GET /api/v2/clients`; no se llama a ningún scope de escritura. Añade `read:resource_servers` para ver las API y `read:client_grants` para ver en su página las audiencias y scopes de un cliente; se tolera un `403` en cualquiera de ellos (la página se muestra sin ese dato).

`read:logs` todavía no se usa: es lo que necesitaría una futura comprobación "cliente sin usar durante N días", que de momento figura como _no evaluada_.

## Microsoft Entra ID

Registra una aplicación con el permiso de Microsoft Graph de tipo **application** `Application.Read.All` y concede el consentimiento de administrador. El listado usa `GET /applications` y `GET /servicePrincipals`. Si se rechaza la consulta de service principals, los clientes se listan igualmente (entonces no se puede detectar SAML).

## Okta

Taco se autentica en Okta con un token de API (`SSWS`). Crea el token para un administrador que solo tenga el rol **read-only administrator**; Taco solo llama a `GET /api/v1/apps`. El scope de OAuth 2.0 `okta.apps.read` es el permiso equivalente para una aplicación de servicio, pero Taco todavía no usa aplicaciones de servicio OAuth con Okta.

## Keycloak

Crea en el realm un cliente confidencial con las **cuentas de servicio activadas** y da a su cuenta de servicio el rol de realm-management `view-clients` (y nada más). El listado usa `GET /admin/realms/{realm}/clients`. Leer el secreto de un cliente en su página de detalle requiere más que `view-clients`; cuando se rechaza, el cliente se muestra igualmente, sin su secreto.

## Amazon Cognito

Da a la identidad con la que se ejecuta Taco (claves en el entorno, perfil de instancia, IRSA...) una política como esta:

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

Añade `cognito-idp:ListResourceServers` y `cognito-idp:DescribeResourceServer` para ver las API.

## Ory Hydra

La API de administración de Hydra no tiene un rol de solo lectura: el acceso se controla a nivel de red. Expón `GET /admin/clients` a través de un gateway o proxy que solo permita `GET`, o restringe la ruta de red hacia Taco. En **Ory Network**, usa una clave de API de solo lectura si tu proyecto la ofrece. En cualquier caso, `TACO_READ_ONLY=true` garantiza que el propio Taco no envíe nada más que lecturas.

## RFC 7592

La gestión del registro dinámico de clientes necesita un token de acceso de registro por cada cliente para leerlo, así que no existe ninguna credencial que liste los clientes de un tenant. **El informe de postura no está disponible con este proveedor.**

## Comprobar una credencial

Con `TACO_READ_ONLY=true` y la credencial configurada, abre **Security** y ejecuta un escaneo. Un `403`/`401` del proveedor se muestra como un error de autorización: revisa el permiso indicado arriba. Para probarlo sin instalar nada, consulta `docker-compose.trial.yml`.
