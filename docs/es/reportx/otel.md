---
title: "OpenTelemetry"
---

reportx está instrumentado con [OpenTelemetry](https://opentelemetry.io/). Cuando hay un proveedor de trazas configurado en el proceso que lo llama, reportx emite spans automáticamente. No hace falta configurar nada dentro de la biblioteca.

## Spans emitidos

| Nombre del span | Emitido por |
|-----------|------------|
| `reportx.Build` | `Builder.Build()` |
| `reportx.WriteTo` | `Report.WriteTo()` |
| `reportx.WriteToFile` | `Report.WriteToFile()` |
| `reportx.Send` | `Report.Send()` |
| `reportx.FSTransport.Send` | `transport.FSTransport.Send()` |
| `reportx.HTTPTransport.Send` | `transport.HTTPTransport.Send()` |

`Report.DeliverAll()` no tiene span propio — delega cada `Sink` en `WriteTo` o `Send`, así que cada destino tiene su propio span como de costumbre.

## Atributos de los spans

### `reportx.Build`

| Atributo | Valor |
|-----------|-------|
| `reportx.findings.count` | número de hallazgos antes del enriquecimiento y la deduplicación |
| `reportx.tool.name` | nombre de la herramienta de `Builder.Tool()` |
| `reportx.target` | objetivo de `Builder.Target()` |

### `reportx.WriteTo` / `reportx.WriteToFile`

| Atributo | Valor |
|-----------|-------|
| `reportx.format` | `MediaType()` del formateador |
| `reportx.output.path` | ruta del archivo (solo WriteToFile) |

### `reportx.FSTransport.Send`

| Atributo | Valor |
|-----------|-------|
| `reportx.output.dir` | directorio de destino |
| `reportx.output.filename` | nombre del archivo de salida |

### `reportx.HTTPTransport.Send`

| Atributo | Valor |
|-----------|-------|
| `http.request.method` | `POST` |
| `server.address` | URL de destino |
| `http.response.status_code` | estado HTTP de la respuesta |

Los errores se registran en los spans con `span.RecordError(err)` y el estado del span se establece en `codes.Error`.

## Activar las trazas

reportx usa `otel.Tracer()` — toma el proveedor global que esté registrado. Configura un proveedor una sola vez al arrancar el proceso:

```go
import (
    "go.opentelemetry.io/otel"
    "go.opentelemetry.io/otel/exporters/stdout/stdouttrace"
    "go.opentelemetry.io/otel/sdk/trace"
)

func initTracer(ctx context.Context) (func(context.Context) error, error) {
    exp, err := stdouttrace.New(stdouttrace.WithPrettyPrint())
    if err != nil {
        return nil, err
    }
    tp := trace.NewTracerProvider(trace.WithBatcher(exp))
    otel.SetTracerProvider(tp)
    return tp.Shutdown, nil
}
```

No hace falta cambiar ninguna llamada a reportx — pasa el `context.Context` como de costumbre.

## Propagar el contexto

Todos los métodos de reportx reciben un `context.Context` como primer argumento. Pasa un contexto que lleve un span activo para anidar los spans de reportx dentro de tu propia traza:

```go
ctx, span := tracer.Start(ctx, "my-scanner.scan")
defer span.End()

report, err := builder.Build(ctx)              // nested under my-scanner.scan
err = report.WriteTo(ctx, w, formatter)        // same trace
```

## Desactivar la telemetría

Si no hay ningún proveedor registrado (por defecto), todas las llamadas a OTEL no hacen nada. No hay ninguna penalización de rendimiento.
