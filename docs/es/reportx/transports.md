---
title: "Transportes"
---

Los transportes envían un informe formateado a un destino. Implementan `reportx.Transport` (o `transport.Transport` — las dos interfaces son idénticas).

```go
type Transport interface {
    Send(ctx context.Context, r *Report, f Formatter) error
}
```

---

## FSTransport

Escribe un informe formateado en el sistema de archivos.

```go
import "github.com/cerberauth/reportx/transport"

tr := transport.NewFSTransport("/var/reports")
err := report.Send(ctx, tr, format.NewSARIFFormatter())
// writes: /var/reports/report.sarif.json
```

**Campos:**

```go
type FSTransport struct {
    Dir      string // destination directory (created if missing)
    Filename string // optional; defaults to "report" + formatter.FileExtension()
}
```

Cambiar el nombre del archivo:

```go
tr := &transport.FSTransport{
    Dir:      "/var/reports",
    Filename: "2024-11-12-nightly.sarif.json",
}
```

FSTransport crea los directorios intermedios con `os.MkdirAll` y escribe los archivos con modo `0600`.

---

## HTTPTransport

Envía mediante POST un informe formateado a la URL de un webhook.

```go
tr := transport.NewHTTPTransport("https://hooks.example.com/security-reports")
err := report.Send(ctx, tr, format.NewJSONFormatter())
```

**Campos:**

```go
type HTTPTransport struct {
    URL     string            // POST destination
    Headers map[string]string // extra request headers (e.g. Authorization)
    Client  *http.Client      // optional; defaults to http.DefaultClient
}
```

La cabecera `Content-Type` se define automáticamente a partir del `MediaType()` del formateador. Siempre se añade una cabecera `X-Generated-By: cerberauth/reportx`.

**Añadir autenticación:**

```go
tr := transport.NewHTTPTransport("https://hooks.example.com/reports")
tr.Headers = map[string]string{
    "Authorization": "Bearer " + token,
}
```

**Cliente HTTP personalizado** (p. ej. tiempos de espera, configuración TLS):

```go
tr := transport.NewHTTPTransport("https://hooks.example.com/reports")
tr.Client = &http.Client{Timeout: 10 * time.Second}
```

HTTPTransport devuelve un error ante cualquier respuesta que no sea 2xx.

---

## Transportes personalizados

Implementa la interfaz para enviar informes a cualquier sitio — S3, Slack, una base de datos, etc.:

```go
type S3Transport struct {
    Bucket string
    Key    string
}

func (t *S3Transport) Send(ctx context.Context, r *reportx.Report, f reportx.Formatter) error {
    data, err := f.Format(r)
    if err != nil {
        return err
    }
    // upload data to S3...
    return nil
}
```

Después úsalo del mismo modo:

```go
err := report.Send(ctx, &S3Transport{Bucket: "my-bucket", Key: "report.json"}, format.NewJSONFormatter())
```

---

## Entregar a varios destinos

Un `Sink` empareja un `Formatter` con un destino — un `Writer` o un `Transport` — y `Report.DeliverAll` ejecuta una lista de ellos en una sola llamada, cada uno con su propio formato:

```go
sinks := []reportx.Sink{
    {Formatter: format.NewTerminalFormatter(), Writer: os.Stdout},
    {Formatter: format.NewJSONFormatter(), Transport: transport.NewFSTransport("/var/reports")},
    {Formatter: format.NewSARIFFormatter(), Transport: transport.NewHTTPTransport(webhookURL)},
}

if err := report.DeliverAll(ctx, sinks); err != nil {
    // errors.Join of every sink that failed; the rest still ran
    log.Printf("some sinks failed: %v", err)
}
```

Cada `Sink` define `Writer` o `Transport`, nunca ambos. Un sink que falla no detiene a los demás — `DeliverAll` recoge todos los errores con `errors.Join` y los devuelve cuando se han ejecutado todos los sinks. Consulta la [referencia de la API](/es/docs/reportx/api-reference/#sink) para el tipo `Sink`.
