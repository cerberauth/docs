---
title: "Referencia de la API"
---

## Paquete `reportx`

### Finding

`Finding` es el tipo de datos principal. Todos los campos son opcionales salvo `Title` y `Severity`.

```go
type Finding struct {
    // Identity
    ID    string   // optional; stable identifier across scans
    Title string   // short human-readable label

    // Risk scoring
    Severity     Severity // critical | high | medium | low | info
    Confidence   Confidence // confirmed | firm | tentative; empty = unspecified. Not part of the fingerprint
    CVSS31Score  float64  // base score 0–10
    CVSS31Vector string   // e.g. "CVSS:3.1/AV:N/AC:L/..."
    CVSS40Score  float64  // base score 0–10
    CVSS40Vector string   // e.g. "CVSS:4.0/AV:N/AC:L/..."

    // Classification
    CWEID      string // e.g. "CWE-89"; filled by scanner
    CWEName    string // e.g. "SQL Injection"; filled by Enrich()
    OwaspTop10 string // e.g. "A03:2021 – Injection"; filled by Enrich()

    // Location
    URL       string // affected endpoint (not an advisory link; use References)
    Parameter string // query/body parameter, header name, etc.

    // Evidence
    Evidence Evidence // any evidence.HTTPEvidence, evidence.CustomEvidence, or custom type

    // Narrative
    Description string // what was found and why it matters
    Remediation string // how to fix it
    References  []string // advisory/doc links; References[0] becomes the SARIF rule helpUri

    // Lifecycle
    FirstSeen       time.Time
    LastSeen        time.Time
    Status          Status // active | false_positive | accepted_risk | mitigated
    FingerprintHash string // SHA-256 hex; set by Deduplicate() or manually

    // Metadata
    Tags  []string          // free-form labels, e.g. ["injection", "auth"]
    Extra map[string]string // scanner-specific key/value pairs
}
```

`URL` se muestra tal cual en todos los formatos por defecto. Los formateadores Markdown, HTML y Terminal pueden etiquetarla opcionalmente con un parámetro de consulta `?ref=<tag>` para identificar los clics procedentes de informes — consulta [Etiquetado de referencia](/es/docs/reportx/formatters/#etiquetado-de-referencia).

#### Constantes de severidad

```go
SeverityCritical Severity = "critical"
SeverityHigh     Severity = "high"
SeverityMedium   Severity = "medium"
SeverityLow      Severity = "low"
SeverityInfo     Severity = "info"
```

#### Constantes de estado

```go
StatusActive        Status = "active"
StatusFalsePositive Status = "false_positive"
StatusAcceptedRisk  Status = "accepted_risk"
StatusMitigated     Status = "mitigated"
```

---

### Evidence

`Evidence` es una interfaz. Asigna a `Finding.Evidence` cualquier valor del subpaquete `evidence` (o tu propio tipo).

```go
type Evidence interface {
    IsEmpty() bool
}
```

Consulta [Evidencias](/es/docs/reportx/evidence/) para la referencia completa de `HTTPEvidence`, `CustomEvidence` y los tipos personalizados.

Ejemplos rápidos:

```go
import "github.com/cerberauth/reportx/evidence"

// HTTP finding
finding.Evidence = &evidence.HTTPEvidence{
    RequestMethod:  "POST",
    RequestURL:     "https://api.example.com/login",
    ResponseStatus: 500,
    RequestBody:    []byte(`{"username":"' OR 1=1--"}`),
}

// Non-HTTP finding
finding.Evidence = &evidence.CustomEvidence{
    Data: map[string]any{
        "payload": `{"__proto__":{"admin":true}}`,
        "timing":  "4.2s",
    },
}
```

---

### Report

```go
type Report struct {
    Title       string
    ScanDate    time.Time
    ToolName    string
    ToolVersion string
    Target      string
    Findings    []Finding
}
```

#### Métodos

```go
// Write serialized output to any io.Writer.
func (r *Report) WriteTo(ctx context.Context, w io.Writer, f Formatter) error

// Write serialized output to a file at path (creates or truncates).
func (r *Report) WriteToFile(ctx context.Context, path string, f Formatter) error

// Send via a Transport.
func (r *Report) Send(ctx context.Context, t Transport, f Formatter) error

// Deliver to every Sink, continuing past individual failures.
func (r *Report) DeliverAll(ctx context.Context, sinks []Sink) error

// Count findings by severity.
func (r *Report) SeverityCounts() map[Severity]int

// Filter findings to a single severity band.
func (r *Report) FindingsBySeverity(s Severity) []Finding

// Findings with exactly this confidence ("" selects unspecified ones).
func (r *Report) FindingsByConfidence(c Confidence) []Finding

// Findings at least as certain as min; unspecified confidence is kept.
func (r *Report) FindingsAtLeast(min Confidence) []Finding
```

#### Errores y cobertura

`Report.Errors` (`[]ScanError{CheckID, Resource, Message}`) y `Report.Coverage` (`{Run, Skipped, Errored}`) describen las comprobaciones que no se completaron. Todos los formateadores las muestran en una sección "Errors / Coverage"; cuando ambos están vacíos no se muestra nada.

---

### Builder

Constructor fluido para crear un `Report`. Todos los métodos devuelven `*Builder` para poder encadenarlos.

```go
func NewBuilder() *Builder

func (b *Builder) Title(title string) *Builder
func (b *Builder) Tool(name, version string) *Builder
func (b *Builder) Target(target string) *Builder
func (b *Builder) Findings(findings []Finding) *Builder
func (b *Builder) ScanDate(t time.Time) *Builder

// Errors records checks that failed or timed out, so they do not read as "no issue".
func (b *Builder) Errors(errs []ScanError) *Builder

// Coverage records how many checks were run, skipped, and errored.
func (b *Builder) Coverage(run, skipped, errored int) *Builder

// Enrich fills CWEName and OwaspTop10 on each finding.
// Pass enrich.EnrichAll from the enrich sub-package.
func (b *Builder) Enrich(fn EnrichFunc) *Builder

// Deduplicate computes fingerprints and drops duplicates.
// Pass dedup.Deduplicate from the dedup sub-package.
func (b *Builder) Deduplicate(fn DedupFunc) *Builder

// MinConfidence drops findings less certain than c. Findings with
// unspecified confidence are kept.
func (b *Builder) MinConfidence(c Confidence) *Builder

// Build validates input and constructs the Report.
// ScanDate defaults to time.Now() when not set.
func (b *Builder) Build(ctx context.Context) (*Report, error)
```

**Ejemplo:**

```go
report, err := reportx.NewBuilder().
    Tool("MyScanner", "1.0.0").
    Target("https://api.example.com").
    Title("Nightly scan").
    Findings(findings).
    Enrich(enrich.EnrichAll).
    Deduplicate(dedup.Deduplicate).
    Build(ctx)
```

---

### Interfaz Formatter

```go
type Formatter interface {
    Format(r *Report) ([]byte, error)
    MediaType() string
    FileExtension() string
}
```

---

### Interfaz Transport

```go
type Transport interface {
    Send(ctx context.Context, r *Report, f Formatter) error
}
```

---

### Sink

Empareja un `Formatter` con un destino — un `Writer` o un `Transport`, mutuamente excluyentes. Se usa con `Report.DeliverAll` para enviar un informe a varios destinos en una sola llamada.

```go
type Sink struct {
    Formatter Formatter
    Writer    io.Writer // mutually exclusive with Transport
    Transport Transport // mutually exclusive with Writer
}
```

`DeliverAll` ejecuta todos los sinks, recoge los errores con `errors.Join` y devuelve `nil` solo si todos tuvieron éxito.

**Ejemplo:**

```go
var buf bytes.Buffer
sinks := []reportx.Sink{
    {Formatter: format.NewTerminalFormatter(), Writer: os.Stdout},
    {Formatter: format.NewJSONFormatter(), Writer: &buf},
    {Formatter: format.NewSARIFFormatter(), Transport: transport.NewHTTPTransport(webhookURL)},
}

if err := report.DeliverAll(ctx, sinks); err != nil {
    log.Printf("some sinks failed: %v", err)
}
```
