// Validates the documentation content.
//
// It catches the common content mistakes early, with the file and line to fix:
//
//   - frontmatter: `title` and `description` are required, and the
//     `vulnerability` block (with its tags) follows the content schema
//   - `_meta.yml`: valid keys, `label` is required
//   - translations: every `fr/` and `es/` page has an `en/` page
//   - links: absolute internal links point to a page that exists, use the
//     right locale prefix, and relative images exist
//   - MDX: `<TabItem>`/`</TabItem>` sit at the start of the line
//   - vulnerability pages: an example, how to detect it and how to remediate
//     it, and the technology (Firebase) in the title and the path
//
// Usage: node scripts/check-content.mjs [--warnings-as-errors]

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { parse as parseYaml } from 'yaml'

const root = resolve(import.meta.dirname, '..')
const content = join(root, 'docs')
const locales = ['en', 'fr', 'es']
const languages = { en: 'English', fr: 'French', es: 'Spanish' }
const pageExtensions = ['.mdx', '.md']

const severities = ['Critical', 'High', 'Medium', 'Low', 'Info']
const tools = ['vulnapi', 'jwtop', 'baasguard', 'proxyaudit', 'cache-detective']
const metaKeys = ['label', 'order', 'collapsed']

// A vulnerability about one of these technologies names it in its title and its
// path: `firebase-firestore-global-public-read`, "Firebase Firestore: ...".
const technologies = { firebase: 'Firebase' }

// Every vulnerability page has these sections, in each locale.
const vulnerabilitySections = {
  en: [
    ['an example', /^## Example\s*$/m],
    ['how to detect it', /^## How to detect it\?\s*$/m],
    ['how to remediate it', /^## How to remediate\?\s*$/m],
  ],
  fr: [
    ['an example', /^## Exemple\s*$/m],
    ['how to detect it', /^## Comment le détecter \?\s*$/m],
    ['how to remediate it', /^## Comment corriger \?\s*$/m],
  ],
  es: [
    ['an example', /^## Ejemplo\s*$/m],
    ['how to detect it', /^## ¿Cómo detectarla\?\s*$/m],
    ['how to remediate it', /^## ¿Cómo remediarla\?\s*$/m],
  ],
}

const errors = []
const warnings = []
const report = (list, file, line, message) =>
  list.push(`${relative(root, file)}${line ? `:${line}` : ''}  ${message}`)
const error = (file, line, message) => report(errors, file, line, message)
const warn = (file, line, message) => report(warnings, file, line, message)

function* walk(dir) {
  for (const name of readdirSync(dir).sort()) {
    if (name === 'node_modules' || name.startsWith('.')) continue
    const path = join(dir, name)
    if (statSync(path).isDirectory()) yield* walk(path)
    else yield path
  }
}

const isPage = (file) => pageExtensions.some((ext) => file.endsWith(ext))

// Slugs of every page, per locale: `vulnapi/installation`.
const slugs = Object.fromEntries(locales.map((locale) => [locale, new Set()]))
const files = []
for (const locale of locales) {
  const base = join(content, locale)
  if (!existsSync(base)) continue
  for (const file of walk(base)) {
    files.push({ file, locale })
    if (!isPage(file)) continue
    const slug = relative(base, file)
      .replace(/\.mdx?$/, '')
      .replace(/(^|\/)index$/, '')
    slugs[locale].add(slug)
  }
}

// A translated page that does not exist falls back to the English one.
const pageExists = (locale, slug) =>
  slugs[locale].has(slug) || slugs.en.has(slug)

function splitFrontmatter(source) {
  const match = source.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/)
  if (!match) return { data: null, body: source, bodyOffset: 0 }
  const bodyOffset = match[0].split('\n').length - 1
  let data
  try {
    data = parseYaml(match[1]) ?? {}
  } catch (cause) {
    return {
      data: null,
      body: source.slice(match[0].length),
      bodyOffset,
      cause,
    }
  }
  return { data, body: source.slice(match[0].length), bodyOffset }
}

// Blank out fenced code and inline code so that their content is not scanned,
// while keeping line numbers intact.
function stripCode(body) {
  const lines = body.split('\n')
  let fence = null
  return lines.map((line) => {
    const marker = line.match(/^\s*(```+|~~~+)/)
    if (marker) {
      if (!fence) fence = marker[1][0]
      else if (marker[1][0] === fence) fence = null
      // Keep the fence's indentation: a fence at column 0 ends a list.
      return `${line.match(/^\s*/)[0]}\u0000`
    }
    if (fence) return ''
    return line.replace(/`[^`]*`/g, (code) => ' '.repeat(code.length))
  })
}

function checkFrontmatter(file, data, cause) {
  if (cause) return error(file, 1, `invalid frontmatter YAML: ${cause.message}`)
  if (!data) return error(file, 1, 'missing frontmatter')
  if (typeof data.title !== 'string' || !data.title.trim()) {
    error(file, 1, 'frontmatter `title` is required')
  }
  if (typeof data.description !== 'string' || !data.description.trim()) {
    // `.md` pages are mostly generated or synced from other repositories
    // (CLI references, reportx, baffao), so only hand-written `.mdx` must have one.
    if (file.endsWith('.mdx')) {
      error(file, 1, 'frontmatter `description` is required')
    } else {
      warn(file, 1, 'frontmatter `description` is missing')
    }
  }
  if (data.vulnerability) checkVulnerability(file, data.vulnerability)
}

function checkVulnerability(file, vulnerability) {
  if (!severities.includes(vulnerability.severity)) {
    error(
      file,
      1,
      `vulnerability.severity must be one of ${severities.join(', ')}`,
    )
  }
  if (!Array.isArray(vulnerability.tools) || !vulnerability.tools.length) {
    error(file, 1, 'vulnerability.tools must list at least one tool')
  } else {
    for (const tool of vulnerability.tools) {
      if (!tools.includes(tool)) {
        error(file, 1, `vulnerability.tools: unknown tool \`${tool}\``)
      }
    }
  }
  if (
    !Array.isArray(vulnerability.tags) ||
    !vulnerability.tags.length ||
    vulnerability.tags.some((tag) => !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(tag))
  ) {
    error(
      file,
      1,
      'vulnerability.tags must list at least one lowercase kebab-case tag',
    )
  }
  for (const key of ['owasp', 'cwe', 'capec', 'cves']) {
    for (const entry of vulnerability[key] ?? []) {
      if (typeof entry?.text !== 'string') {
        error(file, 1, `vulnerability.${key} entries need a \`text\``)
      }
    }
  }
}

function checkVulnerabilityPage(file, locale, data, lines) {
  const text = lines.join('\n')
  for (const [name, heading] of vulnerabilitySections[locale]) {
    if (!heading.test(text)) {
      error(file, 1, `vulnerability page is missing ${name}`)
    }
  }
  if (/\{\/\*\s*TODO/.test(text)) {
    warn(file, 1, 'vulnerability page still has a TODO to write')
  }
  const slug = file
    .replace(/\.mdx?$/, '')
    .split('/')
    .pop()
  for (const tag of data.vulnerability.tags ?? []) {
    const name = technologies[tag]
    if (!name) continue
    if (!slug.startsWith(`${tag}-`)) {
      error(
        file,
        1,
        `slug of a ${name} vulnerability must start with \`${tag}-\``,
      )
    }
    if (!String(data.title).includes(name)) {
      error(file, 1, `title of a ${name} vulnerability must mention ${name}`)
    }
  }
}

function checkMeta(file) {
  let data
  try {
    data = parseYaml(readFileSync(file, 'utf8'))
  } catch (cause) {
    return error(file, 1, `invalid YAML: ${cause.message}`)
  }
  if (!data || typeof data !== 'object')
    return error(file, 1, 'empty _meta.yml')
  if (typeof data.label !== 'string' || !data.label.trim()) {
    error(file, 1, '`label` is required')
  }
  if ('order' in data && !Number.isInteger(data.order)) {
    error(file, 1, '`order` must be an integer')
  }
  for (const key of Object.keys(data)) {
    if (!metaKeys.includes(key)) {
      warn(file, 1, `unknown key \`${key}\` (known: ${metaKeys.join(', ')})`)
    }
  }
}

function checkLinks(file, locale, lines, bodyOffset) {
  const prefixOf = (name) => (name === 'en' ? '/docs/' : `/${name}/docs/`)
  const prefix = prefixOf(locale)
  const link = /\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)|\bhref="([^"]+)"/g

  lines.forEach((text, index) => {
    const line = index + 1 + bodyOffset
    for (const match of text.matchAll(link)) {
      const target = match[1] ?? match[2]
      const path = target.split(/[#?]/)[0]

      const other = locales.find(
        (name) =>
          name !== locale &&
          (path.startsWith(prefixOf(name)) ||
            path === prefixOf(name).slice(0, -1)),
      )
      if (other) {
        error(
          file,
          line,
          `\`${target}\` uses the ${languages[other]} prefix, expected \`${prefix}\``,
        )
        continue
      }
      if (path.startsWith(prefix) || path === prefix.slice(0, -1)) {
        const slug = path.slice(prefix.length).replace(/\/+$/, '')
        if (!pageExists(locale, slug)) {
          error(file, line, `broken link \`${target}\`, no such page`)
        }
        continue
      }
    }
    // Relative images sit next to the page.
    for (const image of text.matchAll(
      /!\[[^\]]*\]\(\s*(\.{0,2}\/?[^)\s:]+)\s*\)/g,
    )) {
      const path = image[1].split(/[#?]/)[0]
      if (path.startsWith('/')) continue
      if (!existsSync(resolve(dirname(file), path))) {
        error(file, line, `missing image \`${image[1]}\``)
      }
    }
  })
}

// An indented tag is fine after a paragraph or a code block, but a tag indented
// as far as the content of the list item before it becomes part of that item.
// The closing tag then goes missing and the page silently breaks.
function checkTabItems(file, lines, bodyOffset) {
  let listIndent = null
  lines.forEach((text, index) => {
    if (!text.trim()) return
    const indent = text.match(/^\s*/)[0].length
    const item = text.match(/^(\s*)([-*+]|\d+[.)])\s+/)
    if (item) {
      listIndent = item[0].length
      return
    }
    if (/^\s*<\/?TabItem[\s>]/.test(text)) {
      if (listIndent !== null && indent > 0 && indent >= listIndent) {
        error(
          file,
          index + 1 + bodyOffset,
          '`<TabItem>` tag is indented into the list item above, move it to the start of the line',
        )
      }
      listIndent = null
    } else if (indent < (listIndent ?? 0)) {
      listIndent = null
    }
  })
}

for (const { file, locale } of files) {
  if (file.endsWith('_meta.yml')) {
    checkMeta(file)
    continue
  }
  if (!isPage(file)) continue

  const { data, body, bodyOffset, cause } = splitFrontmatter(
    readFileSync(file, 'utf8'),
  )
  checkFrontmatter(file, data, cause)

  const lines = stripCode(body)
  checkLinks(file, locale, lines, bodyOffset)
  checkTabItems(file, lines, bodyOffset)
  if (data?.vulnerability && /\/cwe-[^/]+\/[^/]+\.mdx?$/.test(file)) {
    checkVulnerabilityPage(file, locale, data, lines)
  }

  if (locale !== 'en') {
    const slug = relative(join(content, locale), file)
      .replace(/\.mdx?$/, '')
      .replace(/(^|\/)index$/, '')
    if (!slugs.en.has(slug)) {
      error(file, 0, `${languages[locale]} page without an English page`)
    }
  }
}

// A `_meta.yml` only makes sense next to pages.
for (const { file } of files.filter(({ file }) => file.endsWith('_meta.yml'))) {
  const dir = dirname(file)
  if (!readdirSync(dir).some((name) => name !== '_meta.yml')) {
    warn(file, 0, 'directory only contains _meta.yml')
  }
}

const total = locales.reduce((sum, locale) => sum + slugs[locale].size, 0)
const translated = locales
  .filter((locale) => locale !== 'en')
  .map((locale) => {
    const count = [...slugs[locale]].filter((slug) => slugs.en.has(slug)).length
    return `${count}/${slugs.en.size} translated to ${locale}`
  })
console.log(
  `Checked ${total} pages (${slugs.en.size} en, ${translated.join(', ')})`,
)

for (const message of warnings) console.warn(`warning  ${message}`)
for (const message of errors) console.error(`error    ${message}`)

const strict = process.argv.includes('--warnings-as-errors')
if (errors.length || (strict && warnings.length)) {
  console.error(`\n${errors.length} error(s), ${warnings.length} warning(s)`)
  process.exit(1)
}
console.log(`OK, ${warnings.length} warning(s)`)
