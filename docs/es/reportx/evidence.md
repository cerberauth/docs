---
title: "Evidencias"
---

El subpaquete `evidence` proporciona tipos de evidencia concretos que se adjuntan a un `Finding`. La evidencia es polimórfica — `Finding.Evidence` es una interfaz, así que puedes usar los tipos integrados o implementar los tuyos.

```go
import "github.com/cerberauth/reportx/evidence"
```

---

## HTTPEvidence

Úsalo cuando el hallazgo se haya descubierto mediante una petición y respuesta HTTP.

```go
type HTTPEvidence struct {
    Summary  string        // what the exchange shows
    Baseline *HTTPEvidence // the exchange it was compared to
    // Raw strings — full HTTP message text
    RawRequest  string
    RawResponse string

    // Structured fields
    RequestMethod   string
    RequestURL      string
    RequestBody     []byte
    ResponseStatus  int
    ResponseHeaders map[string][]string
    ResponseBody    []byte
}
```

Puedes rellenar cadenas en bruto, campos estructurados o ambos. Los formateadores muestran los campos estructurados (método, URL, estado, cabeceras, cuerpo) cuando hay alguno definido; en caso contrario, recurren a las cadenas en bruto.

### Ejemplo — solo en bruto

```go
finding.Evidence = &evidence.HTTPEvidence{
    RawRequest:  "GET /users?id=1' HTTP/1.1\r\nHost: api.example.com",
    RawResponse: "HTTP/1.1 500 Internal Server Error\r\n\r\nSQLite error: syntax error",
}
```

### Ejemplo — estructurado

```go
finding.Evidence = &evidence.HTTPEvidence{
    RequestMethod:  "POST",
    RequestURL:     "https://api.example.com/auth/login",
    RequestBody:    []byte(`{"username":"' OR 1=1--","password":"x"}`),
    ResponseStatus: 500,
    ResponseBody:   []byte("SQLite error: near \"OR\": syntax error"),
}
```

### Métodos auxiliares

```go
func (e *HTTPEvidence) IsEmpty() bool       // true when all fields are zero
func (e *HTTPEvidence) HasStructured() bool // true when any structured field is set
```

---

## Referencia y ocultación

Usa `Summary` para resumir en una línea lo que muestra el intercambio, y `Baseline` cuando el hallazgo procede de comparar dos respuestas: todos los formateadores muestran ambos intercambios. `enrich.RedactCredentials` oculta las credenciales de los dos, en cabeceras, parámetros de consulta y campos del cuerpo; pasa `enrich.WithSecrets` para ocultar los valores que enviaste dondequiera que aparezcan.

## CustomEvidence

Úsalo para cualquier evidencia que no sea un intercambio HTTP — una diferencia entre binarios, un fragmento de configuración, una línea de log, una medición de tiempos, etc.

```go
type CustomEvidence struct {
    Data map[string]any
}
```

### Ejemplo

```go
finding.Evidence = &evidence.CustomEvidence{
    Data: map[string]any{
        "payload":       `{"__proto__":{"admin":true}}`,
        "response_time": "4.2s",
        "notes":         "Server took 4x longer with prototype pollution payload",
    },
}
```

Los formateadores muestran `CustomEvidence` como una tabla de clave-valor (HTML, Markdown) o como pares `key=value` separados por espacios (terminal).

### Métodos auxiliares

```go
func (e *CustomEvidence) IsEmpty() bool // true when Data is nil or empty
```

---

## Tipos de evidencia personalizados

`Finding.Evidence` acepta cualquier tipo que cumpla:

```go
type Evidence interface {
    IsEmpty() bool
}
```

Implementa esta interfaz para adjuntar evidencias específicas de tu dominio. Los formateadores ignoran por defecto los tipos desconocidos (sin panic y sin salida), así que mostrarlos requiere un formateador personalizado o contribuir uno.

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

---

## Salida de los formateadores

| Formateador | HTTPEvidence | CustomEvidence |
|-----------|-------------|----------------|
| JSON | objeto `evidence` con campos HTTP | objeto `evidence` con las claves de `Data` |
| HTML | `<details>` con bloques `<pre>` | `<details>` con una lista de clave-valor `<dl>` |
| Markdown | `<details>` con bloques ` ```http ` | `<details>` con una tabla markdown |
| Terminal | una línea `Method URL → Status` | pares `key=value` en una línea |
| SARIF | no se incluye | no se incluye |
