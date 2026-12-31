---
title: "Deduplicación"
---

El subpaquete `dedup` calcula huellas estables y elimina hallazgos duplicados.

## Mediante Builder

```go
import "github.com/cerberauth/reportx/dedup"

report, err := reportx.NewBuilder().
    Findings(findings).
    Deduplicate(dedup.Deduplicate).
    Build(ctx)
```

## Directamente sobre un slice

```go
deduped := dedup.Deduplicate(findings)
```

El slice de entrada no se modifica. Los hallazgos que ya tienen un valor de `FingerprintHash` se usan tal cual; las huellas solo se calculan para los hallazgos con `FingerprintHash` vacío.

## Entradas de la huella

La huella SHA-256 se calcula a partir de tres campos, todos normalizados a minúsculas:

| Entrada | Normalización |
|-------|---------------|
| `CWEID` | en minúsculas (p. ej. `cwe-89`) |
| `URL` | esquema + host + ruta, sin cadena de consulta ni fragmento, y sin la barra final |
| `Parameter` | sin espacios sobrantes |

Dos hallazgos se consideran duplicados cuando los tres coinciden — sin importar el título, la descripción, la severidad, la evidencia o los metadatos del escáner.

**Ejemplos:**

```
CWE-89 + https://api.example.com/login?foo=1 + username
CWE-89 + https://api.example.com/login + username
→ same fingerprint (query string ignored)

CWE-89 + https://api.example.com/login + username
CWE-89 + https://api.example.com/login + password
→ different fingerprints (different parameter)
```

## Orden de deduplicación

Se conserva un solo hallazgo, en la posición de la **primera aparición**: el de **mayor confianza**, con su propia severidad, por lo que un `low` confirmado sustituye a un `critical` tentativo. Entre duplicados con la misma confianza gana el más severo y, después, el primero. Un hallazgo sin nivel de confianza se sitúa entre `confirmed` y `firm`. Un duplicado cuyo estado difiere del conservado nunca lo sustituye.

## Calcular una huella sin deduplicar

```go
hash := dedup.Fingerprint(&finding)
```

Útil para marcar de antemano los hallazgos antes de combinar los resultados de varios escáneres.

## Cuándo omitir la deduplicación

- Tu escáner ya deduplica internamente.
- Quieres expresamente varios hallazgos por endpoint (p. ej. para hacer seguimiento de cada aparición por separado).

Simplemente omite `.Deduplicate(dedup.Deduplicate)` de la cadena del builder.
