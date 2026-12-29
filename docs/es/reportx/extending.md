---
title: Extender la salida de informes
---

## Formateador personalizado

Implementa `format.Formatter` (o `reportx.Formatter`, que es idéntico) para añadir un nuevo formato de salida:

```go
package myformat

import (
    "bytes"
    "fmt"

    "github.com/cerberauth/reportx"
)

type CSVFormatter struct{}

func (f *CSVFormatter) Format(r *reportx.Report) ([]byte, error) {
    var buf bytes.Buffer
    buf.WriteString("id,title,severity,url,cwe\n")
    for _, finding := range r.Findings {
        fmt.Fprintf(&buf, "%s,%s,%s,%s,%s\n",
            finding.ID, finding.Title, string(finding.Severity),
            finding.URL, finding.CWEID,
        )
    }
    return buf.Bytes(), nil
}

func (f *CSVFormatter) MediaType() string     { return "text/csv" }
func (f *CSVFormatter) FileExtension() string { return ".csv" }
```

Úsalo en cualquier sitio donde se acepte un `Formatter`:

```go
// Format to bytes
data, err := new(myformat.CSVFormatter).Format(report)

// Write to file
err = report.WriteToFile(ctx, "findings.csv", new(myformat.CSVFormatter))

// Send via transport
err = report.Send(ctx, tr, new(myformat.CSVFormatter))
```

---

## Transporte personalizado

Implementa `transport.Transport` para enviar informes a cualquier destino:

```go
package mytransport

import (
    "context"
    "github.com/cerberauth/reportx"
)

type SlackTransport struct {
    WebhookURL string
}

func (t *SlackTransport) Send(ctx context.Context, r *reportx.Report, f reportx.Formatter) error {
    data, err := f.Format(r)
    if err != nil {
        return err
    }
    // POST data to Slack webhook...
    return nil
}
```

Úsalo mediante `report.Send()`:

```go
err := report.Send(ctx, &mytransport.SlackTransport{WebhookURL: url}, format.NewJSONFormatter())
```

---

## Enriquecimiento personalizado

Pasa a `Builder.Enrich()` cualquier función con la firma `func([]Finding) []Finding`:

```go
func myEnrich(findings []reportx.Finding) []reportx.Finding {
    out := make([]reportx.Finding, len(findings))
    copy(out, findings)
    for i := range out {
        if out[i].CWEID == "CWE-89" && out[i].OwaspTop10 == "" {
            out[i].OwaspTop10 = "A03:2021 – Injection"
        }
    }
    return out
}

report, err := reportx.NewBuilder().
    Findings(findings).
    Enrich(myEnrich).
    Build(ctx)
```

---

## Deduplicación personalizada

Pasa a `Builder.Deduplicate()` cualquier función con la firma `func([]Finding) []Finding`:

```go
func myDedup(findings []reportx.Finding) []reportx.Finding {
    // your deduplication logic
    return findings
}

report, err := reportx.NewBuilder().
    Findings(findings).
    Deduplicate(myDedup).
    Build(ctx)
```

---

## Tipo de evidencia personalizado

`Finding.Evidence` acepta cualquier tipo que implemente `reportx.Evidence`:

```go
type Evidence interface {
    IsEmpty() bool
}
```

Ejemplo — adjuntar una diferencia entre binarios como evidencia:

```go
type BinaryDiffEvidence struct {
    Before []byte
    After  []byte
}

func (e *BinaryDiffEvidence) IsEmpty() bool {
    return len(e.Before) == 0 && len(e.After) == 0
}

finding.Evidence = &BinaryDiffEvidence{
    Before: originalBytes,
    After:  mutatedBytes,
}
```

Los formateadores integrados no muestran nada para los tipos de evidencia desconocidos (sin panic). Para mostrar tu tipo personalizado, implementa un formateador propio que haga una aserción de tipo sobre `f.Evidence`:

```go
func (f *MyFormatter) Format(r *reportx.Report) ([]byte, error) {
    for _, finding := range r.Findings {
        switch ev := finding.Evidence.(type) {
        case *evidence.HTTPEvidence:
            // HTTP rendering
        case *BinaryDiffEvidence:
            // binary diff rendering
        }
    }
    // ...
}
```
