---
title: Introducción
---

Biblioteca de Go para transformar los hallazgos en bruto de herramientas DAST en informes estandarizados. Impórtala en envoltorios de OWASP ZAP, posprocesadores de Nuclei o escáneres propios.

```
go get github.com/cerberauth/reportx
```

## Guías

- [Referencia de la API](/es/docs/reportx/api-reference/) — `Finding`, `Report`, `Builder`, `Formatter`, `Transport`, `Sink`
- [Evidencias](/es/docs/reportx/evidence/) — `HTTPEvidence`, `CustomEvidence`, tipos de evidencia personalizados
- [Formateadores](/es/docs/reportx/formatters/) — JSON, YAML, JSONL, SARIF, JUnit XML, GitLab, Markdown, HTML, Terminal, CLIFlags
- [Transportes](/es/docs/reportx/transports/) — `FSTransport`, `HTTPTransport`, transportes personalizados
- [Enriquecimiento con CWE](/es/docs/reportx/enrichment/) — rellena automáticamente `CWEName` y `OwaspTop10`
- [Deduplicación](/es/docs/reportx/deduplication/) — huellas y eliminación de duplicados
- [Puntuación CVSS](/es/docs/reportx/cvss/) — cálculo de la puntuación base CVSS 3.1 y 4.0
- [OpenTelemetry](/es/docs/reportx/otel/) — spans, atributos, configuración
- [Extender](/es/docs/reportx/extending/) — formateadores, transportes, enriquecimiento, deduplicación y evidencias personalizados
- [Esquemas](https://schemas.cerberauth.com/) — JSON Schemas de la salida JSON/JSONL, publicados en schemas.cerberauth.com

## Inicio rápido

```go
package main

import (
    "context"
    "log"
    "os"

    "github.com/cerberauth/reportx"
    "github.com/cerberauth/reportx/dedup"
    "github.com/cerberauth/reportx/enrich"
    "github.com/cerberauth/reportx/format"
)

func main() {
    ctx := context.Background()

    findings := []reportx.Finding{
        {
            Title:       "SQL Injection",
            Severity:    reportx.SeverityCritical,
            CWEID:       "CWE-89",
            URL:         "https://api.example.com/users",
            Parameter:   "id",
            Description: "User-controlled input passed to SQL query.",
            Remediation: "Use parameterized queries.",
            Status:      reportx.StatusActive,
        },
    }

    report, err := reportx.NewBuilder().
        Tool("MyScanner", "1.0.0").
        Target("https://api.example.com").
        Title("Nightly scan").
        Findings(findings).
        Enrich(enrich.EnrichAll).
        Deduplicate(dedup.Deduplicate).
        Build(ctx)
    if err != nil {
        log.Fatal(err)
    }

    if err := report.WriteTo(ctx, os.Stdout, format.NewSARIFFormatter()); err != nil {
        log.Fatal(err)
    }
}
```

## Subpaquetes

| Paquete | Finalidad |
|---------|---------|
| `github.com/cerberauth/reportx` | Tipos principales: `Finding`, `Report`, `Builder` |
| `github.com/cerberauth/reportx/evidence` | `HTTPEvidence`, `CustomEvidence` |
| `github.com/cerberauth/reportx/format` | Todos los formateadores + la utilidad `CLIFlags` |
| `github.com/cerberauth/reportx/transport` | `FSTransport`, `HTTPTransport` |
| `github.com/cerberauth/reportx/enrich` | Enriquecimiento con nombre de CWE y OWASP Top 10 |
| `github.com/cerberauth/reportx/dedup` | Huellas y deduplicación |
| `github.com/cerberauth/reportx/score` | Cálculo de puntuaciones CVSS 3.1 y 4.0 |
