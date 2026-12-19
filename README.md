# CerberAuth docs

Content of the CerberAuth documentation, published at `https://www.cerberauth.com/docs`. This repository only holds content. The Astro/Starlight site, components, schema and build live in [cerberauth.com](https://github.com/cerberauth/cerberauth.com), which fetches this repository at build time.

## Structure

| Path       | Published at   |
| ---------- | -------------- |
| `docs/en/` | `/docs/...`    |
| `docs/fr/` | `/fr/docs/...` |

A page without a French file falls back to English.

Every tool lives at the root of `docs/en/`, so its URL is `/docs/<tool>/` and never changes when the menu grouping does. The grouping in the left menu is configured in cerberauth.com (`src/config/docs-topics.mjs`), not by the folder layout.

| Path                                                                  | Contents                                                                                              |
| --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `vulnapi/`, `jwtop/`, `baasguard/`, `proxyaudit/`, `cache-detective/` | Security testing tools, one folder each                                                               |
| `aums/`, `taco/`                                                      | IAM administration products, one folder each                                                          |
| `stubidp/`, `iamigrate/`, `scimply/`                                  | One product each. `scimply/` documents the service, `scimply/library/` the Go library                 |
| `harnessx/`, `reportx/`, `baffao/`, `openapi-oathkeeper/`             | Go libraries and smaller open source projects, one folder each                                        |
| `security-testing/`, `libraries/`, `open-source/`                     | Section landing pages, plus the vulnerability catalog                                                 |
| `diagrams/<tool>/`                                                    | Sources of the diagrams (Mermaid, Excalidraw), rendered to SVG next to the pages. See CONTRIBUTING.md |

Sidebar labels and order come from `_meta.yml` files and `sidebar.order` frontmatter. Images sit next to the page that uses them.

### Vulnerability catalog

`security-testing/vulnerabilities/` has one page per vulnerability, and it comes first in the Security Testing menu. Pages are grouped by classification, not by tool: one folder per CWE weakness (`cwe-284-improper-access-control/`, `cwe-200-exposure-of-sensitive-information/`, and so on), the folder of the page's first `cwe` entry. `jwt.mdx` and `firebase.mdx` are overview pages that group vulnerabilities by technology.

Metadata (severity, tools, check IDs, CWE, CAPEC, OWASP, CVEs, CVSS, tags) is in the `vulnerability` frontmatter, validated by the schema in cerberauth.com and rendered under the page title. Do not repeat the OWASP, CWE, CAPEC or CVE links in the body: the header already shows them. Do not add internal product codes: the check IDs identify the checks.

#### Keeping the catalog in step with the tools

The findings of the tools are the source of truth. Each tool defines its findings in `findings/<id>.yaml` (name, description, CVSS 4.0 vector and score, CWE, CAPEC, OWASP category and `link`), and each `check.yaml` lists the findings the check reports; a check without findings is reconnaissance. A finding is defined once, in the tool the others import (jwtop for the `jwt-*` findings, cache-detective for the caching ones, proxyaudit for TLS and headers). A finding has exactly one page, whose file name is the finding ID, and `scripts/vulnerability-sync.mjs` derives its `vulnerability` block:

| Field                   | Derived as                                                                                                         |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `finding`               | The finding ID, the page file name                                                                                 |
| `severity`, `cvss`      | The CVSS score and vector of the finding (Info for 0, Low below 4, Medium below 7, High below 9, Critical from 9)  |
| `tools`, `checks`       | The tools and checks that report the finding. VulnAPI runs the `jwt.*` checks of jwtop (`embeds`)                  |
| `cwe`, `capec`, `owasp` | The classification of the finding, with the name and link of each. Entries only the page has are kept and reported |

A vulnerability that no tool detects yet has no finding, `checks: {}`, and keeps its metadata by hand. `vulnerability-sources.json` lists the tools, the checks a tool embeds from another, and the name and example command used to scaffold pages.

```bash
npm run catalog                                     # verify, with the tools checked out next to this repository
npm run catalog:sync                                # rewrite the derived frontmatter in en/ and fr/
npm run catalog -- --scaffold <finding-id>          # create the en and fr pages of a new finding
```

`--scaffold` (or `--scaffold all` for every finding without a page) writes the page at the category of the finding's `link`, with its title, description, classification and a `How to detect it?` section per tool. Translate the French page and add the impact and remediation before publishing.

The `Catalog` workflow runs on every pull request and every day against the default branch of each tool, so a finding added to a tool without a page, or a score changed in a tool, fails it. It reports **errors** for a finding without a page, a check reporting an unknown finding, a finding defined by two tools, a `link` that is not the URL of its page (`npm run catalog -- --fix-links` rewrites it in the tool checkouts) and frontmatter that is out of date (`npm run catalog:sync`), and **warnings** for classification only the page has. `--strict` turns warnings into errors.

`tags` are lowercase kebab-case labels for filtering across folders: a technology (`jwt`, `firestore`, `graphql`), a protocol feature (`cors`, `tls`, `cookies`) or a kind of weakness or attack (`cache-poisoning`, `ssrf`, `access-control`). Reuse an existing tag before creating one. The catalog index has a tag filter (`<VulnerabilityFilter />`, also usable with `?tag=jwt`), and `<VulnerabilityTable tag="jwt" />` lists the pages with a tag.

A vulnerability detected by several tools has one page, whatever the tool, with a `How to detect it?` section per tool and every tool in `vulnerability.tools`. `How to remediate?` is a single section that does not depend on the tool that found the issue. Do not describe how a tool is built (the libraries it embeds, its check engine) in these pages.

`<VulnerabilityTable category="cwe-284-improper-access-control" />` lists the pages of a folder, and `tool="..."` the pages a tool detects. When a tool gets a new check, point its `findings` at an existing finding if it detects a known vulnerability, and define a new finding, then scaffold its page, only for a new one (`Catalog` fails until you do).

### AUMS and Taco

AUMS and Taco each have their own folder, `aums/` and `taco/`, and nothing is shared between them: every page covers one product only. Each folder has `installation`, `features/` (including `organizations` and `webhooks`), `providers/` (one page per provider) and `reference/` (the configuration), and the product-specific pages (`api`, and `read-only-credentials` for Taco).

## Writing

- Import components from `@/components/docs`: `Aside`, `Card`, `CardGrid`, `LinkCard`, `Steps`, `Tabs`, `TabItem`, `VulnerabilityTable` and the other Starlight components re-exported there.
- In MDX, keep `<TabItem>` and `</TabItem>` at the start of the line. An indented closing tag after a list is swallowed by the list and silently breaks the page.
- Write links as absolute paths, `/docs/vulnapi/` in English pages and `/fr/docs/...` in French pages.
- Escape literal `{` and `}` in prose, or put them in code.

## Checks

```bash
npm ci
npm run lint
```

`npm run check` runs `scripts/check-content.mjs`: required frontmatter, `_meta.yml` keys, the `vulnerability` schema, a French page without an English one, broken internal links and images, and the `TabItem` pitfall. `npm run format:check` covers the repository configuration only: Prettier skips `docs/` because it breaks MDX components.

CI (`.github/workflows/ci.yml`) runs both, then builds cerberauth.com against the pull request checkout. That job needs the `PAT` secret to clone the private site, so it does not run for forks. Pull request titles follow Conventional Commits. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Preview

Clone cerberauth.com next to this repository and run it. `npm run dev` and `npm run build` copy this repository into `src/content/docs` first, and the build fails on broken docs links. Run `npm run docs:sync` after editing content while the dev server is running.

```bash
cd ../cerberauth.com
npm install
npm run dev
```

Set `DOCS_PATH` to the `docs/` directory (the one holding `en/` and `fr/`) of another checkout, or `DOCS_REF` to build another branch of the GitHub repository.
