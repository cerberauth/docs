---
title: "Puntuación CVSS"
---

El subpaquete `score` calcula las puntuaciones base CVSS a partir de cadenas vectoriales y las asigna a etiquetas de severidad.

## CVSS 3.1

```go
import "github.com/cerberauth/reportx/score"

s, err := score.CalculateV31("CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H")
// s = 9.8
```

## CVSS 4.0

```go
s, err := score.CalculateV40("CVSS:4.0/AV:N/AC:L/AT:N/PR:N/UI:N/VC:H/VI:H/VA:H/SC:H/SI:H/SA:H")
// s = 10.0
```

Ambas funciones devuelven `(float64, error)`. Se devuelve un error para las cadenas vectoriales mal formadas o no reconocidas.

## Puntuación → etiqueta de severidad

```go
severity := score.Label(s)
```

| Rango de puntuación | Severidad |
|-------------|----------|
| ≥ 9.0 | `SeverityCritical` |
| 7.0 – 8.9 | `SeverityHigh` |
| 4.0 – 6.9 | `SeverityMedium` |
| 0.1 – 3.9 | `SeverityLow` |
| 0.0 | `SeverityInfo` |

## Uso habitual

Puntúa el hallazgo y después deriva la severidad y guarda el vector:

```go
vec := "CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H"
s, err := score.CalculateV31(vec)
if err != nil {
    log.Fatal(err)
}

finding := reportx.Finding{
    Title:        "SQL Injection",
    Severity:     score.Label(s),
    CVSS31Score:  s,
    CVSS31Vector: vec,
    // ...
}
```
