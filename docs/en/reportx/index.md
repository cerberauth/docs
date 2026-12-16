---
title: Introduction
---

Go library for transforming raw DAST tool findings into standardized report output. Import it into OWASP ZAP wrappers, Nuclei post-processors, or custom scanners.

```
go get github.com/cerberauth/reportx
```

## Guides

- [API Reference](/docs/reportx/api-reference/) — `Finding`, `Report`, `Builder`, `Formatter`, `Transport`, `Sink`
- [Evidence](/docs/reportx/evidence/) — `HTTPEvidence`, `CustomEvidence`, custom evidence types
- [Formatters](/docs/reportx/formatters/) — JSON, YAML, JSONL, SARIF, JUnit XML, GitLab, Markdown, HTML, Terminal, CLIFlags
- [Transports](/docs/reportx/transports/) — `FSTransport`, `HTTPTransport`, custom transports
- [CWE Enrichment](/docs/reportx/enrichment/) — auto-fill `CWEName` and `OwaspTop10`
- [Deduplication](/docs/reportx/deduplication/) — fingerprinting and duplicate removal
- [CVSS Scoring](/docs/reportx/cvss/) — CVSS 3.1 and 4.0 base score calculation
- [OpenTelemetry](/docs/reportx/otel/) — spans, attributes, setup
- [Extending](/docs/reportx/extending/) — custom formatters, transports, enrichment, dedup, evidence
- [Schemas](https://schemas.cerberauth.com/) — JSON Schemas for the JSON/JSONL output, published at schemas.cerberauth.com

## Quick start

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

## Sub-packages

| Package | Purpose |
|---------|---------|
| `github.com/cerberauth/reportx` | Core types: `Finding`, `Report`, `Builder` |
| `github.com/cerberauth/reportx/evidence` | `HTTPEvidence`, `CustomEvidence` |
| `github.com/cerberauth/reportx/format` | All formatters + `CLIFlags` helper |
| `github.com/cerberauth/reportx/transport` | `FSTransport`, `HTTPTransport` |
| `github.com/cerberauth/reportx/enrich` | CWE name and OWASP Top 10 enrichment |
| `github.com/cerberauth/reportx/dedup` | Fingerprinting and deduplication |
| `github.com/cerberauth/reportx/score` | CVSS 3.1 and 4.0 score calculation |
