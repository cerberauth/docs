// Keeps the CLI reference of each security tool in step with its real flags.
//
// The binary of each tool is built from its checkout and its command tree is
// read through `--help`. Every command is then matched with its reference page
// (`<tool>/reference/cli/<command>.mdx`, the commands of a group joined by `-`,
// `index.mdx` for the root command), in each locale, and the flag tables of the
// page are compared with the flags of the command:
//
//   missing     a flag of the command that the page does not document
//   stale       a flag the page documents that the command no longer has
//   short       the short alias of a flag differs
//   default     the default value differs from the one of the page
//
// The commands of the code blocks of every page are checked too: an example
// must not use a flag its command does not have.
//
// A flag documented in `index.mdx` (global and common flags) is documented
// once, so the pages of the commands do not repeat it. Flags that come from a
// library listed in `cli.external` (the curl flags of cobracurl) are not
// documented one by one. A group of commands without a page of its own
// documents its subcommands in `## <subcommand>` sections of the group page.
// `cli.include` lists the flags to document despite that.
//
// Usage: node scripts/cli-sync.mjs [options]
//
//   --write            add the missing rows, remove the stale ones and fix the
//                      short aliases and the defaults (every locale). New rows
//                      carry the English help text of the flag: translate it
//   --sources <dir>    directory with one checkout per tool (default: the
//                      parent of this repository, or CERBERAUTH_SOURCES)
//   --tool <name=dir>  checkout of one tool, overrides --sources
//   --bin <name=path>  binary of one tool, instead of building its checkout
//   --require-all      fail when the checkout of a tool is missing
//   --strict           fail on warnings too
//   --verbose          print every problem

import { execFileSync } from 'node:child_process'
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative, resolve } from 'node:path'
import { walk } from './lib/files.mjs'
import { setup } from './lib/sync.mjs'
import { commandsOf, introspect } from './lib/cli.mjs'
import {
  flagCell,
  normalizeHeading,
  readTables,
  row,
  splitRow,
} from './lib/clidocs.mjs'

const {
  root,
  config,
  flag,
  option,
  write,
  locate,
  problems,
  fail,
  warn,
  finish,
} = setup()
const content = join(root, 'docs')
const locales = ['en', 'fr', 'es']
const binaries = Object.fromEntries(
  option('--bin').map((entry) => entry.split('=')),
)

const ignored = new Set(['help', 'version'])

// The flags a library registers, read from its checkout.
function libraryFlags(name) {
  const dir = locate(name)
  if (!existsSync(dir)) return null
  const names = new Set()
  for (const file of walk(dir)) {
    if (!file.endsWith('.go') || file.endsWith('_test.go')) continue
    const source = readFileSync(file, 'utf8')
    for (const match of source.matchAll(
      /\.\w+?P?(?:Var)?P?\(\s*(?:&?[\w.]+,\s*)?"([\w.-]+)"/g,
    )) {
      names.add(match[1])
    }
  }
  return names
}

function build(tool, scratch) {
  if (binaries[tool]) return resolve(binaries[tool])
  const out = join(scratch, tool)
  execFileSync('go', ['build', '-o', out, '.'], {
    cwd: locate(tool),
    stdio: ['ignore', 'ignore', 'pipe'],
  })
  return out
}

const sentence = (path) => (path.length ? path.join(' ') : '(root)')

function normalizeDefault(value) {
  if (value === null || value === undefined) return ''
  let text = String(value).replace(/^`|`$/g, '').trim()
  if (['false', '0', '""', '[]', '0s'].includes(text)) return ''
  if (/^\d+(\.\d+)?$/.test(text)) return String(Number(text))
  const duration = text.match(
    /^(?:(\d+(?:\.\d+)?)h)?(?:(\d+(?:\.\d+)?)m(?!s))?(?:(\d+(?:\.\d+)?)s)?(?:(\d+(?:\.\d+)?)ms)?$/,
  )
  if (duration && text) {
    const [, h = 0, m = 0, s = 0, ms = 0] = duration
    text = `${Number(h) * 3600000 + Number(m) * 60000 + Number(s) * 1000 + Number(ms)}ms`
  }
  return text
}

// The tables of a page that document the command itself: those of a group
// page that sit in the section of a subcommand belong to the subcommand.
function tablesOf(page, command) {
  const children = new Set(command.commands.map((c) => c.path.at(-1)))
  return page.tables.filter((table) => !children.has(table.section))
}

// Splits a shell line into words, keeping quoted text together.
function words(line) {
  return [...line.matchAll(/"(?:[^"\\]|\\.)*"|'[^']*'|\S+/g)].map((m) => m[0])
}

// The commands of the code blocks of a page: continuation lines are joined, a
// pipe or `&&` ends the command.
function* commandsIn(source, tool) {
  let fenced = false
  let pending = null
  const lines = source.split('\n')
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index]
    if (/^\s*```/.test(line)) {
      fenced = !fenced
      pending = null
      continue
    }
    if (!fenced) continue
    const text = line.trim().replace(/^\$ /, '')
    if (pending) {
      pending.text += ` ${text.replace(/\\$/, '')}`
      if (!text.endsWith('\\')) {
        yield pending
        pending = null
      }
      continue
    }
    if (!(text === tool || text.startsWith(`${tool} `))) continue
    if (text.endsWith('\\')) {
      pending = { line: index + 1, text: text.replace(/\\$/, '') }
    } else yield { line: index + 1, text }
  }
  if (pending) yield pending
}

// A flag used by an example that its command does not have.
function checkExamples(tool, tree, files) {
  const byPath = new Map(
    [...commandsOf(tree)].map((c) => [c.path.join(' '), c]),
  )
  for (const file of files) {
    const source = readFileSync(file, 'utf8')
    for (const { line, text } of commandsIn(source, tool)) {
      const tokens = words(text.split(/\s(?:\||&&|;|>)\s/)[0]).slice(1)
      let command = tree
      const used = []
      let unknown = false
      for (const token of tokens) {
        const child = command.commands.find((c) => c.path.at(-1) === token)
        if (child && !used.length) command = child
        else if (token.startsWith('-')) used.push(token)
        else if (!command.path.length && !used.length) {
          // A removed or hidden command (`vulnapi jwt`), not in the tree.
          unknown = true
          break
        }
      }
      if (unknown) continue
      for (const token of used) {
        const name = token.match(/^--([\w.-]+)/)?.[1]
        const short = token.match(/^-(\w)(?:$|=)/)?.[1]
        if (!name && !short) continue
        const known = command.flags.some((f) =>
          name ? f.name === name : f.short === short,
        )
        if (known || ignored.has(name)) continue
        if (!name && short === 'h') continue
        fail(
          'examples',
          file,
          `line ${line}: \`${tool} ${command.path.join(' ')}\` has no flag ${name ? `--${name}` : `-${short}`}`,
        )
      }
    }
  }
}

const edits = new Map()
const edit = (file, change) =>
  edits.set(file, [...(edits.get(file) ?? []), change])

function check({ file, tables, flags, required, allowed, label, target = 0 }) {
  const documented = new Map()
  for (const table of tables) {
    for (const row of table.rows) documented.set(row.name, { table, row })
  }
  const byName = new Map(flags.map((f) => [f.name, f]))

  for (const name of required) {
    if (documented.has(name)) continue
    const missing = byName.get(name)
    fail('missing', file, `${label}: --${name} is not documented`)
    const table = tables[target] ?? tables[0]
    if (table) edit(file, { type: 'add', table, flag: missing })
    else
      warn('missing', file, `${label}: no table of flags to document --${name}`)
  }

  for (const [name, { table, row }] of documented) {
    const actual = byName.get(name)
    if (!actual || !allowed.has(name)) {
      fail('stale', file, `${label}: --${name} is not a flag of the command`)
      edit(file, { type: 'remove', row })
      continue
    }
    if (row.short !== actual.short) {
      fail(
        'short',
        file,
        `${label}: --${name} has the short alias ${actual.short ? `-${actual.short}` : 'none'}, the page has ${row.short ? `-${row.short}` : 'none'}`,
      )
      edit(file, { type: 'short', table, row, flag: actual })
    }
    const expected = normalizeDefault(actual.default)
    // The help of a flag prints no default when it is the zero value, and the
    // page may describe a default computed at run time in words.
    const literal = (value) =>
      value !== null &&
      !/^\*|\s{2}|[a-z] [a-z]/i.test(
        value.replace(/^`|`$/g, '').replace(/ $/, ''),
      )
    if (!expected && row.default !== null && actual.type !== 'bool') continue
    if (row.default !== null) {
      if (literal(row.default) && normalizeDefault(row.default) !== expected) {
        fail(
          'default',
          file,
          `${label}: --${name} defaults to ${expected || '(nothing)'}, the page says ${row.default || '(nothing)'}`,
        )
        edit(file, { type: 'default', table, row, flag: actual })
      }
    } else if (expected) {
      warn(
        'default',
        file,
        `${label}: --${name} defaults to ${expected}, the page does not say so`,
      )
    }
  }
}

function apply(file, changes) {
  const { lines } = readTables(readFileSync(file, 'utf8'))
  const removed = new Set()
  const inserts = new Map()
  for (const change of changes) {
    if (change.type === 'remove') removed.add(change.row.line)
    else if (change.type === 'add') {
      const { table, flag } = change
      inserts.set(table.end, [
        ...(inserts.get(table.end) ?? []),
        row(table, flag),
      ])
    } else {
      const cells = [...change.row.cells]
      if (change.type === 'short') {
        const typed = / </.test(cells[0])
        cells[0] = flagCell(change.flag, typed)
      } else {
        const index = change.table.column
        const value = change.flag.default
        if (index === -1) {
          cells[cells.length - 1] = cells
            .at(-1)
            .replace(
              /\((default|par défaut|défaut)[: ]+`[^`]*`/i,
              `($1 \`${value}\``,
            )
        } else cells[index] = `\`${value}\``
      }
      lines[change.row.line] = `| ${cells.join(' | ')} |`
    }
  }
  const out = []
  lines.forEach((line, index) => {
    if (!removed.has(index)) out.push(line)
    out.push(...(inserts.get(index) ?? []))
  })
  writeFileSync(file, out.join('\n'))
}

const scratch = mkdtempSync(join(tmpdir(), 'cli-sync-'))
let commandCount = 0
let toolCount = 0
try {
  for (const [tool, settings] of Object.entries(config.tools)) {
    if (!settings.cli) continue
    const checkout = locate(tool)
    if (!binaries[tool] && !existsSync(checkout)) {
      const message = `no checkout of ${tool} in ${checkout}`
      if (flag('--require-all')) fail('sources', null, message)
      else warn('sources', null, `${message}, its flags are not verified`)
      continue
    }
    const external = new Set()
    for (const name of settings.cli.external ?? []) {
      const found = libraryFlags(name)
      if (found) for (const flagName of found) external.add(flagName)
      else if (flag('--require-all'))
        fail('sources', null, `no checkout of ${name} in ${locate(name)}`)
      else
        warn('sources', null, `no checkout of ${name}, its flags are unknown`)
    }

    let tree
    try {
      tree = introspect(build(tool, scratch))
    } catch (cause) {
      fail(
        'build',
        null,
        `cannot read the commands of ${tool}: ${cause.message}`,
      )
      continue
    }
    toolCount++
    const pagesOf = locales.flatMap((locale) => {
      const base = join(content, locale)
      return existsSync(base)
        ? [...walk(base)].filter((file) => file.endsWith('.mdx'))
        : []
    })
    checkExamples(tool, tree, pagesOf)
    const skipped = new Set(settings.cli.skip ?? [])
    const include = new Set(settings.cli.include ?? [])
    let commonTable = 0

    for (const locale of locales) {
      const dir = join(content, locale, settings.cli.docs)
      if (!existsSync(dir)) continue
      const pages = new Map()
      const read = (name) => {
        const file = join(dir, `${name}.mdx`)
        if (!existsSync(file)) return null
        if (!pages.has(file)) {
          pages.set(file, { file, ...readTables(readFileSync(file, 'utf8')) })
        }
        return pages.get(file)
      }

      // The flags documented once, in the index.
      const index = read('index')
      const shared = new Set(
        (index?.tables ?? []).flatMap((table) => table.rows.map((r) => r.name)),
      )
      const everyFlag = new Set(
        [...commandsOf(tree)].flatMap((c) => c.flags.map((f) => f.name)),
      )
      // The first definition of a flag, the root command first.
      const everyCommandFlag = [
        ...[...commandsOf(tree)]
          .flatMap((c) => c.flags)
          .reduce(
            (all, f) => (all.has(f.name) ? all : all.set(f.name, f)),
            new Map(),
          )
          .values(),
      ]
      // The flags of every command that runs a scan or a discovery are
      // documented once, in the index.
      const leaves = [...commandsOf(tree)].filter(
        (c) =>
          c.path.length && !c.commands.length && !skipped.has(c.path.join(' ')),
      )
      const common = settings.cli.common
        ? leaves[0].flags
            .filter((f) => !f.inherited)
            .map((f) => f.name)
            .filter(
              (name) =>
                !ignored.has(name) &&
                (!external.has(name) || include.has(name)) &&
                leaves.every((c) =>
                  c.flags.some((f) => f.name === name && !f.inherited),
                ),
            )
        : []

      for (const command of commandsOf(tree)) {
        const path = command.path
        const key = path.join(' ')
        if (skipped.has(key)) continue
        commandCount++
        const local = command.flags.filter((f) => !f.inherited)
        const allowed = new Set(command.flags.map((f) => f.name))

        if (!path.length) {
          if (!index) {
            fail('pages', dir, `no index page for ${tool}`)
            continue
          }
          if (locale === 'en')
            commonTable = index.tables.findIndex(
              (t) => t.heading === settings.cli.common,
            )
          check({
            file: index.file,
            tables: index.tables,
            flags: everyCommandFlag,
            required: [...local.map((f) => f.name), ...common],
            allowed: everyFlag,
            label: 'root',
            target: commonTable,
          })
          continue
        }

        const required = local
          .map((f) => f.name)
          .filter(
            (name) =>
              !ignored.has(name) &&
              !shared.has(name) &&
              (!external.has(name) || include.has(name)) &&
              !common.includes(name),
          )
        let page = read(path.join('-'))
        let tables
        if (page) tables = tablesOf(page, command)
        else if (path.length > 1) {
          // A section of the page of the group.
          page = read(path.slice(0, -1).join('-'))
          tables = page?.tables.filter(
            (table) => table.section === normalizeHeading(path.at(-1)),
          )
          if (page && !tables.length && !required.length) continue
          if (page && !tables.length) {
            fail(
              'pages',
              page.file,
              `${sentence(path)} has no table of flags, it needs ${required.map((n) => `--${n}`).join(', ')}`,
            )
            continue
          }
        }
        if (!page) {
          if (command.commands.length || !required.length) continue
          fail(
            'pages',
            dir,
            `no page for \`${tool} ${sentence(path)}\` (${path.join('-')}.mdx)`,
          )
          continue
        }
        if (!tables.length && !required.length) continue
        if (!tables.length) {
          fail(
            'pages',
            page.file,
            `${sentence(path)} has no table of flags, it needs ${required.map((n) => `--${n}`).join(', ')}`,
          )
          continue
        }
        check({
          file: page.file,
          tables,
          flags: command.flags,
          required,
          allowed,
          label: sentence(path),
        })
      }
    }
  }
} finally {
  rmSync(scratch, { recursive: true, force: true })
}

if (write) {
  for (const [file, changes] of edits) apply(file, changes)
}

const exit = finish(
  `${toolCount} tools, ${commandCount} commands`,
  ({ error }) =>
    error.some((problem) => problem.group !== 'sources')
      ? 'Run `npm run cli:sync` to rewrite the flag tables.'
      : '',
)
if (write) console.log(`${edits.size} page(s) rewritten`)
else exit()
