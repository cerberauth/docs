// What the sync scripts share: the options, the checkouts of the tools, the
// config listing them, and the report of the problems found.
import { readFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..', '..')

export function setup() {
  const args = process.argv.slice(2)
  const flag = (name) => args.includes(name)
  const option = (name) =>
    args.flatMap((arg, index) => (arg === name ? [args[index + 1]] : []))

  const sourcesDir = resolve(
    option('--sources')[0] ??
      process.env.CERBERAUTH_SOURCES ??
      join(root, '..'),
  )
  const toolPaths = Object.fromEntries(
    option('--tool').map((entry) => entry.split('=')),
  )

  const problems = { error: [], warning: [] }
  const report = (level, group, file, message) =>
    problems[level].push({
      group,
      text: `${file ? relative(root, file) : '-'}  ${message}`,
    })

  return {
    root,
    config: JSON.parse(
      readFileSync(join(root, 'scripts/vulnerability-sources.json'), 'utf8'),
    ),
    flag,
    option,
    write: flag('--write'),
    // The checkout of a tool or a library.
    locate: (name) => resolve(toolPaths[name] ?? join(sourcesDir, name)),
    problems,
    fail: (group, file, message) => report('error', group, file, message),
    warn: (group, file, message) => report('warning', group, file, message),
    // Prints the problems, then the summary, and exits `1` on an error (or on
    // a warning with --strict). `hint` is printed before failing.
    finish(summary, hint) {
      const limit = flag('--verbose') ? Infinity : 12
      for (const level of ['error', 'warning']) {
        const groups = Object.groupBy(problems[level], (p) => p.group)
        for (const [group, list] of Object.entries(groups)) {
          for (const problem of list.slice(0, limit)) {
            console.error(`${level.padEnd(8)} [${group}] ${problem.text}`)
          }
          if (list.length > limit) {
            console.error(
              `${level.padEnd(8)} [${group}] ... and ${list.length - limit} more (--verbose)`,
            )
          }
        }
      }
      console.log(
        `${summary}, ${problems.error.length} error(s), ${problems.warning.length} warning(s)`,
      )
      return () => {
        if (
          problems.error.length ||
          (flag('--strict') && problems.warning.length)
        ) {
          const message = hint?.(problems)
          if (message) console.error(message)
          process.exit(1)
        }
      }
    },
  }
}
