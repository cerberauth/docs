# CerberAuth docs

Content of the CerberAuth documentation, published at `https://www.cerberauth.com/docs`. This repository only holds content: the site that renders it is maintained separately.

## Structure

| Path       | Published at   |
| ---------- | -------------- |
| `docs/en/` | `/docs/...`    |
| `docs/fr/` | `/fr/docs/...` |
| `docs/es/` | `/es/docs/...` |

A page without a French or Spanish file falls back to English.

Every tool lives at the root of `docs/en/`, so its URL is `/docs/<tool>/` and never changes when the menu grouping does. The grouping in the left menu is configured in the site, not by the folder layout.

| Path                                                                  | Contents                                                                                              |
| --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `vulnapi/`, `jwtop/`, `baasguard/`, `proxyaudit/`, `cache-detective/` | Security testing tools, one folder each                                                               |
| `aums/`, `taco/`                                                      | IAM administration products, one folder each                                                          |
| `stubidp/`, `iamigrate/`, `scimply/`                                  | One product each. `scimply/` documents the service, `scimply/library/` the Go library                 |
| `harnessx/`, `reportx/`, `baffao/`, `openapi-oathkeeper/`, `pashly/`  | Go libraries and smaller open source projects, one folder each                                        |
| `security-testing/`, `libraries/`, `open-source/`                     | Section landing pages, plus the vulnerability catalog                                                 |
| `diagrams/<tool>/`                                                    | Sources of the diagrams (Mermaid, Excalidraw), rendered to SVG next to the pages. See CONTRIBUTING.md |

Sidebar labels and order come from `_meta.yml` files and `sidebar.order` frontmatter. Images sit next to the page that uses them.

### Vulnerability catalog

`security-testing/vulnerabilities/` has one page per vulnerability, and it comes first in the Security Testing menu. Pages are grouped by classification, not by tool: one folder per CWE weakness (`cwe-284-improper-access-control/`, `cwe-200-exposure-of-sensitive-information/`, and so on), the folder of the page's first `cwe` entry. `jwt.mdx` and `firebase.mdx` are overview pages that group vulnerabilities by technology.

Metadata (severity, tools, check IDs, CWE, CAPEC, OWASP, CVEs, CVSS, tags) is in the `vulnerability` frontmatter, validated by the content checks and rendered under the page title. Do not repeat the OWASP, CWE, CAPEC or CVE links in the body: the header already shows them. Do not add internal product codes: the check IDs identify the checks.

#### Keeping the catalog in step with the tools

The findings of the tools are the source of truth. Each tool defines its findings in `findings/<id>.yaml` (name, description, CVSS 4.0 vector and score, CWE, CAPEC, OWASP category and `link`), and each `check.yaml` lists the findings the check reports; a check without findings is reconnaissance. A finding is defined once, in the tool the others import (jwtop for the `jwt-*` findings, cache-detective for the caching ones, proxyaudit for TLS and headers). A finding has exactly one page, found through its `link`, and `scripts/vulnerability-sync.mjs` derives the page's `vulnerability` block:

| Field                   | Derived as                                                                                                         |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `finding`               | The finding ID                                                                                                     |
| `severity`, `cvss`      | The CVSS score and vector of the finding (Info for 0, Low below 4, Medium below 7, High below 9, Critical from 9)  |
| `tools`, `checks`       | The tools and checks that report the finding. VulnAPI runs the `jwt.*` checks of jwtop (`embeds`)                  |
| `cwe`, `capec`, `owasp` | The classification of the finding, with the name and link of each. Entries only the page has are kept and reported |

Variants of a vulnerability (`cors-wildcard-origin` and `cors-origin-reflection` next to `cors-misconfiguration`) share a page: their `link` points to it, and they only add their tools and checks to the `finding` the page declares. When a `link` points elsewhere than the catalog, `pages` in `vulnerability-sources.json` gives the page of the finding. A tool that has released no `findings/` yet keeps the checks the pages list for it, with a warning for the ones it does not have.

A vulnerability that no tool detects yet has no finding, `checks: {}`, and keeps its metadata by hand. `vulnerability-sources.json` lists the tools, the checks a tool embeds from another, and the name and example command used to scaffold pages.

```bash
npm run catalog                                     # verify, with the tools checked out next to this repository
npm run catalog:sync                                # rewrite the derived frontmatter in every locale
npm run catalog -- --scaffold <finding-id>          # create the en, fr and es pages of a new finding
```

`--scaffold` (or `--scaffold all` for every finding without a page) writes the page at the category of the finding's `link`, with its title, description, classification and a `How to detect it?` section per tool. Translate the French and Spanish pages and add the impact and remediation before publishing.

The `Catalog` workflow runs on every pull request and every day against the default branch of each tool, so a finding added to a tool without a page, or a score changed in a tool, fails it. It reports **errors** for a finding without a page, a check reporting an unknown finding, a finding defined by two tools, a `link` that is not the URL of its page (`npm run catalog -- --fix-links` rewrites it in the tool checkouts) and frontmatter that is out of date (`npm run catalog:sync`), and **warnings** for classification only the page has. `--strict` turns warnings into errors.

#### Keeping the CLI reference in step with the tools

The flags of each tool's CLI are checked too. `scripts/cli-sync.mjs` builds the binary of each tool from its checkout (Go is required), reads its command tree through `--help`, and compares the flags of every command with the tables of its reference page, in en, fr and es: `<tool>/reference/cli/<command>.mdx` (the words of a subcommand joined by `-`), `index.mdx` for the root command and for the flags shared by every `scan` and `discover` command, or a `## <subcommand>` section of the page of its group (`jwtop exploit`). It reports a flag the page does not document, a flag the page documents that the command no longer has, a different short alias or default, and a code block of any page that uses a flag its command does not have. The curl flags VulnAPI inherits from cobracurl are not documented one by one (`cli.external`, `cli.include` in `vulnerability-sources.json`).

```bash
npm run cli                                         # verify, with the tools checked out next to this repository
npm run cli:sync                                    # add the missing rows, remove the stale ones, fix aliases and defaults
```

`cli:sync` adds new rows with the English help text of the flag, in every locale: translate the French and Spanish rows, and check the other pages that mention the flag. The `Catalog` workflow runs it, in its own `cli` job against the default branch of each tool (the reference documents the development version), on every pull request and every day.

`tags` are lowercase kebab-case labels for filtering across folders: a technology (`jwt`, `firestore`, `graphql`), a protocol feature (`cors`, `tls`, `cookies`) or a kind of weakness or attack (`cache-poisoning`, `ssrf`, `access-control`). Reuse an existing tag before creating one. The catalog index has a tag filter (`<VulnerabilityFilter />`, also usable with `?tag=jwt`), and `<VulnerabilityTable tag="jwt" />` lists the pages with a tag.

A vulnerability detected by several tools has one page, whatever the tool, with a `How to detect it?` section per tool and every tool in `vulnerability.tools`. `How to remediate?` is a single section that does not depend on the tool that found the issue. Do not describe how a tool is built (the libraries it embeds, its check engine) in these pages.

`<VulnerabilityTable category="cwe-284-improper-access-control" />` lists the pages of a folder, and `tool="..."` the pages a tool detects. When a tool gets a new check, point its `findings` at an existing finding if it detects a known vulnerability, and define a new finding, then scaffold its page, only for a new one (`Catalog` fails until you do).

### AUMS and Taco

AUMS and Taco each have their own folder, `aums/` and `taco/`, and nothing is shared between them: every page covers one product only. Each folder has `installation`, `features/` (including `organizations` and `webhooks`), `providers/` (one page per provider) and `reference/` (the configuration), and the product-specific pages (`api`, and `read-only-credentials` for Taco).

## Tracking the releases

`releases/<tool>.yml` is the ledger of one tool: its repository, the `docs` folders that document it, and an entry per release published since `since` (the date the documentation was imported). Each entry has a status:

| Status       | Meaning                                                                                                                                              |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pending`    | The release is published and the documentation did not change since                                                                                  |
| `documented` | The documentation changed. `docs` lists the pages (relative to `docs/<locale>/`), `pr` the pull request, `source: auto` is inferred from the history |
| `not-needed` | Nothing to document (a fix, a dependency bump). `reason` is required                                                                                 |

```bash
npm run releases                                    # list the releases still to document (needs an authenticated `gh`)
npm run releases:sync                               # record the new releases in the ledgers
npm run releases:check                              # validate the ledgers, offline (runs in CI)
npm run releases -- --no-pending                    # fail while a release is pending
```

The `Releases` workflow runs every Monday. It records each new release of each tool: `documented` when a commit changed the `docs/en/<tool>/`, `docs/fr/<tool>/` or `docs/es/<tool>/` folders after the release, a newly added translation aside (`source: auto`: review it, a typo fix counts too), `pending` otherwise. While a release is pending, it opens the pull request `docs: document the pending releases` from `docs/release-tracking`, or updates it, with a checklist. Document each release on that branch and update its entry (`status`, `docs`, `pr`, or `not-needed` with a `reason`). The pull request check fails until no release is pending.

Pull requests opened with the default token do not start the other workflows. Add a `RELEASES_TOKEN` secret (a fine-grained token with contents and pull requests write access) so that CI runs on them. It must also read the private repositories of the tools, otherwise their releases are not seen. To track a new tool, add `releases/<tool>.yml`.

A private tool is not disclosed in this public repository: its ledger has `private: true` (set from the visibility of the repository), its releases are recorded under a hash with no date, and the log and the pull request of the workflow only say how many releases are pending. `npm run releases` shows the tags on a local run.

## Writing

- Import components from `@/components/docs`: `Aside`, `Card`, `CardGrid`, `LinkCard`, `Steps`, `Tabs`, `TabItem`, `VulnerabilityTable` and the other Starlight components re-exported there.
- In MDX, keep `<TabItem>` and `</TabItem>` at the start of the line. An indented closing tag after a list is swallowed by the list and silently breaks the page.
- Write links as absolute paths, `/docs/vulnapi/` in English pages, `/fr/docs/...` in French pages and `/es/docs/...` in Spanish pages.
- Escape literal `{` and `}` in prose, or put them in code.

## Checks

```bash
npm ci
npm run lint
```

`npm run check` runs `scripts/check-content.mjs`: required frontmatter, `_meta.yml` keys, the `vulnerability` schema, a French or Spanish page without an English one, broken internal links and images, and the `TabItem` pitfall. `npm run format:check` covers the repository configuration only: Prettier skips `docs/` because it breaks MDX components.

CI (`.github/workflows/ci.yml`) runs both. Pull request titles follow Conventional Commits. See [CONTRIBUTING.md](CONTRIBUTING.md).
