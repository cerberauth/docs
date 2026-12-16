import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { parse as parseYaml } from 'yaml'
import { walk } from './files.mjs'

function loadFindings(tool, root, dir) {
  const base = join(root, dir)
  if (!existsSync(base)) return []
  return readdirSync(base)
    .filter((name) => name.endsWith('.yaml'))
    .map((name) => {
      const path = join(base, name)
      const def = parseYaml(readFileSync(path, 'utf8'))
      return {
        tool,
        id: def.id,
        name: def.name ?? '',
        description: def.description ?? '',
        link: def.link ?? '',
        cvssVector: def.cvss_vector ?? '',
        cvssScore: Number(def.cvss_score ?? 0),
        cwe: def.cwe_id ?? '',
        capec: def.capec_id ?? '',
        owasp: def.owasp ?? '',
        tags: def.tags ?? [],
        implies: def.implies ?? [],
        source: relative(root, path),
        path,
      }
    })
}

function loadChecks(tool, root) {
  return [...walk(root)]
    .filter((file) => file.endsWith('/check.yaml'))
    .map((file) => {
      const def = parseYaml(readFileSync(file, 'utf8'))
      return {
        tool,
        id: def.id,
        name: def.name ?? '',
        findings: def.findings ?? [],
        internal: def.internal === true,
        source: relative(root, file),
      }
    })
}

// loadSources reads the finding definitions and the checks of every tool.
// A tool that embeds the checks of another (`embeds`) reports their findings
// too, under the same check IDs.
export function loadSources(config, locate) {
  const findings = new Map()
  const checks = new Map()
  const missing = []
  const duplicates = []
  for (const [tool, settings] of Object.entries(config.tools)) {
    const root = locate(tool)
    if (!root || !existsSync(root)) {
      missing.push(tool)
      continue
    }
    for (const finding of loadFindings(
      tool,
      root,
      settings.findings ?? 'findings',
    )) {
      const other = findings.get(finding.id)
      if (other) duplicates.push({ finding, other })
      else findings.set(finding.id, finding)
    }
    const base = settings.root ? join(root, settings.root) : root
    for (const check of loadChecks(tool, base)) {
      if (checks.has(`${tool}:${check.id}`)) {
        throw new Error(`${tool}: duplicate check id ${check.id}`)
      }
      checks.set(`${tool}:${check.id}`, check)
    }
  }
  for (const [tool, settings] of Object.entries(config.tools)) {
    for (const { tool: from, prefix } of settings.embeds ?? []) {
      for (const check of [...checks.values()]) {
        if (check.tool === from && check.id.startsWith(prefix)) {
          checks.set(`${tool}:${check.id}`, {
            ...check,
            tool,
            embedded: true,
          })
        }
      }
    }
  }
  return { findings, checks, missing, duplicates }
}

export function severityOf(score) {
  if (score <= 0) return 'Info'
  if (score < 4) return 'Low'
  if (score < 7) return 'Medium'
  if (score < 9) return 'High'
  return 'Critical'
}
