---
title: "Formateadores"
---

Todos los formateadores están en el subpaquete `format` e implementan `reportx.Formatter`.

## Formatos disponibles

| Constructor | Formato | MediaType | FileExtension |
|-------------|--------|-----------|---------------|
| `NewJSONFormatter()` | JSON | `application/json` | `.json` |
| `NewYAMLFormatter()` | YAML | `application/yaml` | `.yaml` |
| `NewJSONLFormatter()` | JSONL | `application/x-ndjson` | `.jsonl` |
| `NewSARIFFormatter()` | SARIF 2.1.0 | `application/sarif+json` | `.sarif.json` |
| `NewMarkdownFormatter()` | Markdown | `text/markdown` | `.md` |
| `NewMarkdownFormatterWithReferrerTag(tag)` | Markdown, con las URL etiquetadas con `?ref=tag` | `text/markdown` | `.md` |
| `NewHTMLFormatter()` | HTML | `text/html` | `.html` |
| `NewHTMLFormatterWithReferrerTag(tag)` | HTML, con las URL etiquetadas con `?ref=tag` | `text/html` | `.html` |
| `NewTerminalFormatter()` | Terminal | `text/plain` | `.txt` |
| `NewTerminalFormatterNoColor()` | Terminal (sin ANSI) | `text/plain` | `.txt` |
| `NewTerminalFormatterWithReferrerTag(tag)` | Terminal, con las URL etiquetadas con `?ref=tag` | `text/plain` | `.txt` |
| `NewJUnitFormatter()` | JUnit XML | `application/xml` | `.junit.xml` |
| `NewJUnitFormatterWithThreshold(sev)` | JUnit XML, que falla a partir de `sev` | `application/xml` | `.junit.xml` |
| `NewGitLabFormatter()` | Informe de seguridad DAST de GitLab | `application/json` | `.gl-dast-report.json` |

---

## JSON

Genera un único objeto JSON con un sobre `metadata` y un array `findings`.

```go
data, err := format.NewJSONFormatter().Format(report)
```

**Forma de la salida:**

```json
{
  "$schema": "https://schemas.cerberauth.com/reportx/v0.5.0/report.schema.json",
  "metadata": {
    "title": "Nightly scan",
    "tool": "MyScanner",
    "version": "1.0.0",
    "scan_date": "2024-11-12T14:00:00Z",
    "target": "https://api.example.com",
    "total": 3,
    "by_severity": { "critical": 1, "high": 2 },
    "generated_by": "cerberauth/reportx"
  },
  "findings": [...]
}
```

La salida incluye un campo `$schema` que apunta al [JSON Schema](https://schemas.cerberauth.com/reportx/v0.5.0/report.schema.json) publicado — los editores y validadores pueden usarlo directamente.

Cuando el informe tiene errores de escaneo o cobertura, se añaden en el nivel superior los objetos `errors` (`check_id`, `resource`, `message`) y `coverage` (`run`, `skipped`, `errored`); en caso contrario se omiten.

El campo `confidence` de un hallazgo (`confirmed`, `firm` o `tentative`) se emite cuando está definido y se omite en caso contrario. Lo mismo ocurre en YAML y JSONL, y los formateadores Terminal, Markdown y HTML lo muestran como un campo "Confidence". Esos tres ordenan los hallazgos por severidad y, después, por confianza.

Ideal para: API REST, paneles, procesamiento programático.

---

## YAML

La misma forma que JSON — un sobre `metadata` más un array `findings` —, pero serializada en YAML. Incluye el mismo campo `$schema`.

```go
data, err := format.NewYAMLFormatter().Format(report)
```

Ideal para: pipelines basados en configuración, flujos GitOps, informes editados a mano.

---

## JSONL

Un objeto JSON por línea (JSON delimitado por saltos de línea). Cada línea es un `Finding`, etiquetado con su propio campo `$schema` que apunta al [esquema de Finding](https://schemas.cerberauth.com/reportx/v0.5.0/finding.schema.json).

```go
data, err := format.NewJSONLFormatter().Format(report)
```

Cuando el informe tiene errores de escaneo o cobertura, tras los hallazgos se añade una última línea `{"type": "scan_summary", "errors": [...], "coverage": {...}}`. Las líneas de hallazgos no tienen la clave `type`.

Ideal para: pipelines en streaming, alimentar `jq`, ingesta en un SIEM.

---

## SARIF

Salida [SARIF 2.1.0](https://docs.oasis-open.org/sarif/sarif/v2.1.0/sarif-v2.1.0.html) válida. Compatible con GitHub Code Scanning y la mayoría de las integraciones con IDE.

```go
data, err := format.NewSARIFFormatter().Format(report)
```

Correspondencia de severidades:

| reportx | Nivel SARIF |
|---------|-------------|
| critical, high | `error` |
| medium | `warning` |
| low, info | `note` |

La confianza se asigna al `rank` del resultado (confirmed 100, firm 70, tentative 30) y a `properties.confidence`, para que las vistas de code scanning puedan ordenar por ella; ambos se omiten cuando no se especifica la confianza.

Los errores de escaneo se convierten en `invocations[0].toolExecutionNotifications` (nivel `error`, `associatedRule.id` = ID de la comprobación, ubicación = recurso) y `executionSuccessful` es `false`; los recuentos de cobertura van a `properties.coverage` de la ejecución.

Ideal para: GitHub Code Scanning, Azure DevOps, plugins de seguridad para IDE.

---

## JUnit XML

JUnit XML para los sistemas de CI que muestran resultados de tests (GitLab, Jenkins, Azure DevOps, CircleCI, ...). Un `<testsuite>` con el nombre del objetivo del informe, con:

- un `<testcase>` por hallazgo, con `classname` igual al ID de CWE (o, en su defecto, el ID del hallazgo) y `name` igual al título más la URL y el parámetro afectados;
- un `<testcase>` con un `<error>` por cada error de escaneo;
- cuando el informe tiene [cobertura](/es/docs/reportx/api-reference/#errores-y-cobertura), un `<testcase>` superado por cada comprobación que se ejecutó sin producir ningún hallazgo (`Coverage.Run` menos el número de hallazgos).

JUnit no tiene el concepto de severidad, así que la opción `FailOn` del formateador define el umbral de fallo: los hallazgos que lo alcanzan o lo superan reciben un `<failure message="title" type="severity">` cuyo cuerpo contiene el título, la severidad, la remediación y otros datos de contexto. Los hallazgos por debajo son casos de prueba superados. El informe todavía no tiene un umbral de fallo propio, así que el valor por defecto (`NewJUnitFormatter()`) marca como fallo todos los hallazgos. Los hallazgos que no están `active` (falso positivo, riesgo aceptado, mitigado) se notifican como `<skipped>`.

```go
// Fail the build only on high and critical findings
data, err := format.NewJUnitFormatterWithThreshold(reportx.SeverityHigh).Format(report)
```

Ideal para: pestañas de resultados de tests de CI y gráficos de tendencia.

---

## Informe de seguridad de GitLab

Un informe DAST de GitLab, para que los hallazgos aparezcan en las merge requests y en el panel de seguridad cuando el archivo se publica como artefacto de informe `dast`:

```yaml
artifacts:
  reports:
    dast: gl-dast-report.json
```

```go
data, err := format.NewGitLabFormatter().Format(report)
```

La salida cumple la versión **15.2.5** del [`dast-report-format.json`](https://gitlab.com/gitlab-org/security-products/security-report-schemas/-/blob/v15.2.5/dist/dast-report-format.json) de GitLab (`format.GitLabSchemaVersion`); los tests la validan contra una copia fijada de ese esquema.

| reportx | GitLab |
|---------|--------|
| severity | `severity` (`Critical`, `High`, `Medium`, `Low`, `Info`; cualquier otra, `Unknown`) |
| `CWEID`, `OwaspTop10` | `identifiers` (un hallazgo sin ninguno recibe uno a partir de su ID) |
| `URL`, `Parameter`, método de la evidencia HTTP | `location` (`hostname`, `path`, `param`, `method`) |
| `Remediation` | `solution` |
| `References` | `links` |
| `CVSS31Vector`, `CVSS40Vector` | `cvss_vectors` |
| evidencia HTTP estructurada | `evidence.request` / `evidence.response` |
| `StatusFalsePositive` | `flags` (`flagged-as-likely-false-positive`) |
| errores de escaneo | `scan.messages` (nivel `warn`), y `scan.status` pasa a `failure` |

`scan.scanned_resources` enumera el objetivo del informe y la URL de cada hallazgo.

Ideal para: widgets de merge request de GitLab y el informe de vulnerabilidades.

---

## Markdown

Agrupa los hallazgos por severidad (critical → info). Cada hallazgo se muestra como un encabezado `###` con una tabla de metadatos y un bloque `<details>` plegable para la evidencia.

```go
data, err := format.NewMarkdownFormatter().Format(report)
```

Ideal para: comentarios en PR, issues de GitHub, wikis.

### Etiquetado de referencia

Define una etiqueta de referencia para saber cuándo alguien hace clic en la `URL` de un hallazgo desde este informe — el formateador añade `?ref=<tag>` (combinado con la cadena de consulta existente) a `Finding.URL` antes de mostrarla:

```go
data, err := format.NewMarkdownFormatterWithReferrerTag("weekly-scan").Format(report)
```

Desactivado por defecto — `Finding.URL` se muestra sin cambios salvo que se defina una etiqueta. Solo afecta a la salida Markdown, HTML y Terminal; JSON, JSONL y SARIF emiten siempre la `Finding.URL` original.

---

## HTML

Un archivo HTML autocontenido — sin CSS ni JS externos. Incluye una barra resumen con insignias y tarjetas de hallazgos plegables agrupadas por severidad. Preparado para imprimir gracias a una hoja de estilos de impresión embebida.

```go
data, err := format.NewHTMLFormatter().Format(report)
```

Ideal para: informes independientes, adjuntos de correo, exportación a PDF desde la impresión del navegador.

Admite el mismo [etiquetado de referencia](#etiquetado-de-referencia) que Markdown, mediante `NewHTMLFormatterWithReferrerTag(tag)`.

---

## Terminal

Salida con colores ANSI para leerla en una terminal. Las etiquetas de severidad llevan un código de colores:

| Severidad | Color |
|----------|-------|
| critical | rojo en negrita |
| high | rojo |
| medium | amarillo |
| low | cian |
| info | azul |

```go
// With ANSI colors
f := format.NewTerminalFormatter()

// Plain text, no escape codes (e.g. for piping to a file)
f := format.NewTerminalFormatterNoColor()
```

Admite el mismo [etiquetado de referencia](#etiquetado-de-referencia) que Markdown, mediante `NewTerminalFormatterWithReferrerTag(tag)`. Para combinarlo con la salida sin color, construye directamente `&format.TerminalFormatter{NoColor: true, ReferrerTag: "weekly-scan"}`.

---

## Elegir un formateador por nombre

Usa `format.NewFormatter(name string)` para obtener un formateador a partir de una cadena — útil cuando el formato viene de una opción de línea de comandos o de un archivo de configuración.

```go
f, err := format.NewFormatter("sarif")  // returns *SARIFFormatter
```

Nombres válidos: `json`, `yaml` (alias: `yml`), `jsonl`, `sarif`, `markdown` (alias: `md`), `html`, `terminal` (alias: `text`, `plain`), `junit`, `gitlab`.

---

## Utilidad CLIFlags

`format.CLIFlags` integra en un `flag.FlagSet` la selección del formato, la ruta de salida y el control del color. Úsalo al crear una herramienta de CLI sobre reportx.

```go
flags := format.RegisterFlags(flag.CommandLine)
flag.Parse()

formatter, err := flags.Formatter()    // resolves format + NoColor
writer, close, err := flags.Writer()  // os.Stdout or a file
defer close()

report.WriteTo(ctx, writer, formatter)
```

Opciones registradas:

| Opción | Predeterminado | Descripción |
|------|---------|-------------|
| `-format` | `terminal` | `json \| yaml \| jsonl \| sarif \| markdown \| html \| terminal \| junit \| gitlab` |
| `-output` | `""` (stdout) | ruta del archivo en el que escribir el informe |
| `-no-color` | `false` | desactiva los colores ANSI en la salida de terminal |
