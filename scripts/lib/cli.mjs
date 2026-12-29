import { execFileSync } from 'node:child_process'

// A flag line of a cobra help screen:
//   -d, --data string   Description (default "x")
//       --force[=true|false]   Description
const flagLine =
  /^\s+(?:-(\w),\s+)?--([\w.-]+)(?:\[=[^\]]*\])?(?: ([A-Za-z]\w*(?: \w+)*))?(?:\s{2,}(.*))?$/

function parseFlag(line, inherited) {
  const match = line.match(flagLine)
  if (!match) return null
  const [, short, name, type, rest = ''] = match
  // pflag appends the default last, quoted for a string. Anything else in
  // parentheses is part of the description written by hand.
  const fallback = rest.match(
    /\s*\(default ("(?:[^"\\]|\\.)*"|[^\s()"]+)\)\s*$/,
  )
  const raw = fallback ? fallback[1] : ''
  const empty = ['', '""', '[]', '0', '0s', 'false'].includes(raw)
  return {
    name,
    short: short ?? '',
    // pflag prints no type for a boolean.
    type: type ?? 'bool',
    default: empty ? '' : raw.replace(/^"(.*)"$/, '$1'),
    description: (fallback ? rest.slice(0, fallback.index) : rest).trim(),
    inherited,
  }
}

// parseHelp reads the help screen of one command.
export function parseHelp(output) {
  const flags = []
  const commands = []
  let section = ''
  for (const line of output.split('\n')) {
    const heading = line.match(/^([A-Z][A-Za-z ]+):\s*$/)
    if (heading) {
      section = heading[1]
      continue
    }
    if (!line.trim()) continue
    if (section === 'Available Commands') {
      const name = line.trim().split(/\s+/)[0]
      if (name && !['help', 'completion'].includes(name)) commands.push(name)
    } else if (section === 'Flags' || section === 'Global Flags') {
      const flag = parseFlag(line, section === 'Global Flags')
      if (flag) flags.push(flag)
    }
  }
  return { flags, commands }
}

// introspect walks the command tree of a CLI binary through `--help`.
export function introspect(binary, path = []) {
  const output = execFileSync(binary, [...path, '--help'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, NO_COLOR: '1' },
  })
  const { flags, commands } = parseHelp(output)
  return {
    path,
    flags,
    commands: commands.map((name) => introspect(binary, [...path, name])),
  }
}

export function* commandsOf(node) {
  yield node
  for (const child of node.commands) yield* commandsOf(child)
}
