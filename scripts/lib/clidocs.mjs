// Reads the flag tables of a CLI reference page, and renders new rows.

// Splits a table row into cells, ignoring the pipes inside inline code.
export function splitRow(line) {
  const cells = []
  let current = ''
  let code = false
  const body = line.trim().replace(/^\|/, '').replace(/\|$/, '')
  for (let i = 0; i < body.length; i++) {
    const char = body[i]
    if (char === '`') code = !code
    if (char === '\\' && body[i + 1] === '|') {
      current += '\\|'
      i++
    } else if (char === '|' && !code) {
      cells.push(current.trim())
      current = ''
    } else current += char
  }
  cells.push(current.trim())
  return cells
}

// "`-d, --data <data>`" gives the short and long names of the flag.
export function parseFlagCell(cell) {
  const match = cell.match(
    /^`(?:-(\w),\s*)?--([\w.-]+)(?:\[=[^\]]*\]|\s+[^`]*)?`$/,
  )
  return match ? { short: match[1] ?? '', name: match[2] } : null
}

const heading = (line) => line.match(/^(#{1,6})\s+(.*?)\s*$/)
export const normalizeHeading = (text) =>
  text.replace(/`/g, '').trim().toLowerCase()

const defaultColumn =
  /^(default|par défaut|défaut|predeterminad[oa]|por defecto)$/i
const mention =
  /\((?:default|par défaut|défaut|(?:de forma )?predeterminad[oa]|por defecto)[: ]+`([^`]*)`|\(`([^`]*)` (?:par défaut|by default|por defecto|predeterminad[oa])\)/i

// readTables returns every table of flags of a page, with the section (the
// last level 2 heading) it sits in.
export function readTables(source) {
  const lines = source.split('\n')
  const tables = []
  let section = ''
  let current = ''
  let fenced = false
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index]
    if (/^\s*```/.test(line)) fenced = !fenced
    if (fenced) continue
    const h = heading(line)
    if (h) {
      current = normalizeHeading(h[2])
      if (h[1].length === 2) section = current
      continue
    }
    if (!line.startsWith('|')) continue
    const start = index
    while (index + 1 < lines.length && lines[index + 1].startsWith('|')) index++
    const header = splitRow(lines[start])
    if (
      !/^(flags?|options?|opción|opciones)$/i.test(header[0].replace(/`/g, ''))
    )
      continue
    const column = header.findIndex((cell) => defaultColumn.test(cell))
    const rows = []
    for (let row = start + 2; row <= index; row++) {
      const cells = splitRow(lines[row])
      const flag = parseFlagCell(cells[0])
      if (!flag) continue
      const description = cells.at(-1)
      const value =
        column === -1
          ? description.match(mention)?.slice(1).find(Boolean)
          : cells[column].replace(/^`|`$/g, '')
      rows.push({
        ...flag,
        line: row,
        cells,
        default: value ?? null,
      })
    }
    tables.push({
      heading: current,
      section,
      start,
      end: index,
      header,
      column,
      rows,
    })
  }
  return { lines, tables }
}

const placeholders = {
  string: 'value',
  stringArray: 'value',
  stringToString: 'key=value',
  int: 'n',
  int64: 'n',
  uint: 'n',
  float64: 'n',
  duration: 'duration',
}

// flagCell renders the first cell of a row: `-x, --name <value>`.
export function flagCell(flag, typed) {
  const names = `${flag.short ? `-${flag.short}, ` : ''}--${flag.name}`
  const value =
    typed && flag.type !== 'bool'
      ? ` <${placeholders[flag.type] ?? 'value'}>`
      : ''
  return `\`${names}${value}\``
}

const sentence = (text) => text.charAt(0).toUpperCase() + text.slice(1)

// row renders a new row for a table, in the style of its other rows.
export function row(table, flag) {
  const typed = table.rows.some((existing) => / </.test(existing.cells[0]))
  // A pipe would split the cell.
  const description = sentence(
    flag.description
      .replace(/ \| /g, ', ')
      .replace(/(?<![`\w-])(--[\w][\w.-]*)/g, '`$1`'),
  )
  const cells = [flagCell(flag, typed)]
  if (table.column !== -1) cells.push(`\`${flag.default}\``)
  cells.push(
    table.column === -1 && flag.default
      ? `${description} (default \`${flag.default}\`)`
      : description,
  )
  return `| ${cells.join(' | ')} |`
}
