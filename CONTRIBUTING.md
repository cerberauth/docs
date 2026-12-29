# Contributing to the CerberAuth documentation

Fixes and improvements to the documentation are welcome. Open an issue for
something unclear, or a pull request for a fix.

## Quick fix

Every published page has its source in this repository. `docs/en/<path>.mdx` is
published at `/docs/<path>/`, `docs/fr/<path>.mdx` at `/fr/docs/<path>/` and
`docs/es/<path>.mdx` at `/es/docs/<path>/`. Edit the
file on GitHub and open a pull request.

## Working locally

You need Node.js 22 or later (`.nvmrc` pins 24).

```bash
npm ci
npm run lint
```

- `npm run check` validates frontmatter, `_meta.yml`, translations and links.
- `npm run format` formats the repository configuration. MDX content is
  deliberately not touched by Prettier.

To see the page rendered, follow "Preview" in the [README](README.md).

## Security testing tool pages

The documentation of every security testing tool (`vulnapi/`, `jwtop/`, `baasguard/`,
`proxyaudit/`, `cache-detective/`) follows the same structure, modeled on VulnAPI, in
each locale. When a tool lacks one of these pages, add it rather than a page of
another kind, and keep the `sidebar.order` (or the `order` of the folder's `_meta.yml`):

| Order | Page                                     | Content                                                                                                                       |
| ----- | ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| 1     | `index.mdx`, "Introduction"              | What is the tool, Installation, Usage, Output, Vulnerabilities Detected, Additional Options, Telemetry, Disclaimer            |
| 2     | `getting-started.mdx`, "Getting Started" | Four steps (install, first scan, read the report, automate) and link cards                                                    |
| 3     | `installation.mdx`, "Installation"       | Linux, macOS, Windows, Docker, Go, From source, Verify the installation, GitHub Actions, Upgrading                            |
| 4     | `first-scan.mdx`, "Your First Scan"      | Basic scan, tool-specific variants, Reading the report, No findings?, Next steps                                              |
| 5–9   | Tool-specific how-to pages               | For example `vulnapi/authenticated-scanning.mdx`                                                                              |
| 10    | `github-actions.mdx`, "GitHub Actions"   | The action and its inputs, a pull request example, a SARIF example, Using the CLI directly. VulnAPI keeps `github-action.mdx` |
| 11    | `docker.mdx`, "Docker"                   | Quick start, mounting files, networking, Compose, build from source, GitHub Actions                                           |
| 12    | `agent-skills.mdx`, "Agent Skills"       | When the tool ships Agent Skills                                                                                              |
| 20    | `guides/`                                | Task-oriented guides                                                                                                          |
| 21    | `best-practices/`                        |                                                                                                                               |
| 30+   | Labs, practice targets, benchmark        |                                                                                                                               |
| 90    | `reference/`                             | `cli/` (1), `output-formats.mdx` (2), then the other references                                                               |
| 100   | `vulnerabilities.mdx`                    | The catalog pages of the tool, with `<VulnerabilityTable tool="..." />`                                                       |

A CLI command page has `## Usage`, `## Flags`, `## Examples` and `## Exit codes`, in this
order. Installation lists a package channel (Snap, Chocolatey, AUR, winget) only once the
tool is published there, and examples of terminal output follow the real output of the tool.

## Vulnerability pages

Every page of the vulnerability catalog (`docs/<locale>/security-testing/vulnerabilities/`) has:

- a short description, as the first paragraph;
- `## Example`, with a schema or a code block when relevant;
- `## How to detect it?`, with a `###` section per tool;
- `## What is the impact?` and `## How to remediate?`.

French pages use `Exemple`, `Comment le détecter ?`, `Quel est l'impact ?` and
`Comment corriger ?`. Spanish pages use `Ejemplo`, `¿Cómo detectarla?`,
`¿Cuál es el impacto?` and `¿Cómo remediarla?`. When the vulnerability is about a technology such as Firebase,
the technology is in the title (`Firebase Firestore: Global Public Read`) and at the
start of the file name (`firebase-firestore-global-public-read.mdx`). The page is
matched with its finding by the `link` of the finding, so the finding ID does not
change when a page is renamed: only its `link` does (`npm run catalog -- --fix-links`).
`npm run check` enforces all of this.

## Diagrams

Diagrams are images, because the site does not render Mermaid or Excalidraw itself. The
source lives in `diagrams/<tool>/` and the rendered SVG next to the page that embeds it
with `![description](./name.svg)`:

- `*.mmd` is [Mermaid](https://mermaid.js.org/), for sequences, flows and decisions.
- `*.excalidraw` is [Excalidraw](https://excalidraw.com/) (open it there or in the VS Code
  extension), for architecture pictures.

Translated versions go in `diagrams/<tool>/fr/` and `diagrams/<tool>/es/`, and are
rendered next to the pages of `docs/fr/<tool>/` and `docs/es/<tool>/`. Write a description of the diagram as the alt text. After editing a source,
render it and commit both files:

```bash
npm install --no-save @mermaid-js/mermaid-cli playwright-core
CHROME_PATH=/usr/bin/google-chrome npm run diagrams -- baffao
```

## Pull requests

- The title follows [Conventional Commits](https://www.conventionalcommits.org),
  for example `docs: explain authenticated scans`, with a lowercase subject.
  Allowed types: `docs`, `feat`, `fix`, `chore`, `ci`, `build`, `revert`.
- CI runs the content checks on your changes.

## Security

Do not report a vulnerability in a public issue. Use
[GitHub private reporting](https://github.com/cerberauth/docs/security/advisories/new).
