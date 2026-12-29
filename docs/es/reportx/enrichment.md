---
title: "Enriquecimiento con CWE"
---

El subpaquete `enrich` rellena `Finding.CWEName` y `Finding.OwaspTop10` a partir de una base de datos embebida. No hace ninguna llamada de red.

## Mediante Builder

```go
import "github.com/cerberauth/reportx/enrich"

report, err := reportx.NewBuilder().
    Findings(findings).
    Enrich(enrich.EnrichAll).
    Build(ctx)
```

`enrich.EnrichAll` devuelve un slice nuevo; el original no se modifica.

## Directamente sobre un slice

```go
enriched := enrich.EnrichAll(findings)
```

## Qué se rellena

Para cada hallazgo con `CWEID` definido y reconocido:

| Campo | Se rellena con |
|-------|-------------|
| `CWEName` | Nombre corto de la base de datos CWE (p. ej. `"SQL Injection"`) |
| `OwaspTop10` | Categoría de OWASP Top 10 2021 (p. ej. `"A03:2021 – Injection"`) |

Los campos que ya no están vacíos se dejan como están. Los hallazgos con un `CWEID` vacío o no reconocido pasan sin error.

## CWE cubiertos

La base de datos embebida cubre las vulnerabilidades web habituales, entre ellas:

| CWE | Nombre |
|-----|------|
| CWE-79 | Cross-site Scripting (XSS) |
| CWE-89 | Inyección SQL |
| CWE-22 | Path Traversal |
| CWE-352 | Falsificación de petición en sitios cruzados (CSRF) |
| CWE-918 | Falsificación de petición del lado del servidor (SSRF) |
| CWE-200 | Exposición de información sensible |
| y ~15 más | — |

Si tu CWE no está en el conjunto embebido, el enriquecimiento lo omite sin avisar. Puedes definir de antemano `CWEName` y `OwaspTop10` en los hallazgos que crees a mano — el enriquecimiento nunca sobrescribe valores existentes.

## API de bajo nivel

```go
record, ok := enrich.Lookup("CWE-89")
if ok {
    fmt.Println(record.ShortName) // "SQL Injection"
    fmt.Println(record.OWASP2021) // "A03:2021 – Injection"
}
```
