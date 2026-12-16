import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const file = join(import.meta.dirname, '..', 'data', 'taxonomy.json')

const apiTop10 = {
  1: ['Broken Object Level Authorization', 'broken-object-level-authorization'],
  2: ['Broken Authentication', 'broken-authentication'],
  3: [
    'Broken Object Property Level Authorization',
    'broken-object-property-level-authorization',
  ],
  4: ['Unrestricted Resource Consumption', 'unrestricted-resource-consumption'],
  5: [
    'Broken Function Level Authorization',
    'broken-function-level-authorization',
  ],
  6: [
    'Unrestricted Access to Sensitive Business Flows',
    'unrestricted-access-to-sensitive-business-flows',
  ],
  7: ['Server Side Request Forgery', 'server-side-request-forgery'],
  8: ['Security Misconfiguration', 'security-misconfiguration'],
  9: ['Improper Inventory Management', 'improper-inventory-management'],
  10: ['Unsafe Consumption of APIs', 'unsafe-consumption-of-apis'],
}

const webTop10 = {
  1: ['Broken Access Control', 'Broken_Access_Control'],
  2: ['Cryptographic Failures', 'Cryptographic_Failures'],
  3: ['Injection', 'Injection'],
  4: ['Insecure Design', 'Insecure_Design'],
  5: ['Security Misconfiguration', 'Security_Misconfiguration'],
  6: [
    'Vulnerable and Outdated Components',
    'Vulnerable_and_Outdated_Components',
  ],
  7: [
    'Identification and Authentication Failures',
    'Identification_and_Authentication_Failures',
  ],
  8: [
    'Software and Data Integrity Failures',
    'Software_and_Data_Integrity_Failures',
  ],
  9: [
    'Security Logging and Monitoring Failures',
    'Security_Logging_and_Monitoring_Failures',
  ],
  10: [
    'Server-Side Request Forgery (SSRF)',
    'Server-Side_Request_Forgery_%28SSRF%29',
  ],
}

export function loadTaxonomy() {
  try {
    return JSON.parse(readFileSync(file, 'utf8'))
  } catch {
    return { cwe: {}, capec: {} }
  }
}

export function saveTaxonomy(taxonomy) {
  const sorted = Object.fromEntries(
    Object.entries(taxonomy).map(([kind, names]) => [
      kind,
      Object.fromEntries(
        Object.entries(names).sort(
          ([a], [b]) => Number(a.split('-')[1]) - Number(b.split('-')[1]),
        ),
      ),
    ]),
  )
  writeFileSync(file, `${JSON.stringify(sorted, null, 2)}\n`)
}

export async function fetchName(kind, id) {
  const number = id.split('-')[1]
  const host = kind === 'cwe' ? 'cwe.mitre.org' : 'capec.mitre.org'
  const response = await fetch(
    `https://${host}/data/definitions/${number}.html`,
  )
  if (!response.ok) throw new Error(`${id}: HTTP ${response.status}`)
  const html = await response.text()
  const title = html.match(
    /<title>\s*(?:CWE|CAPEC)\s*-\s*[A-Z]+-\d+:\s*([\s\S]*?)\s*\((?:Version\s*)?[\d.]+\)\s*<\/title>/,
  )
  if (!title) throw new Error(`${id}: title not found`)
  return title[1]
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
}

export function reference(kind, id, taxonomy) {
  const number = id.split('-')[1]
  if (kind === 'cwe' || kind === 'capec') {
    const name = taxonomy[kind][id]
    if (!name) return null
    const host = kind === 'cwe' ? 'cwe.mitre.org' : 'capec.mitre.org'
    return {
      text: `${id}: ${name}`,
      href: `https://${host}/data/definitions/${number}.html`,
    }
  }
  return null
}

export function owaspReference(id) {
  const api = id.match(/^API(\d+):2023/)
  if (api && apiTop10[api[1]]) {
    const [name, slug] = apiTop10[api[1]]
    return {
      text: `OWASP API${api[1]}:2023 ${name}`,
      href: `https://owasp.org/API-Security/editions/2023/en/0xa${api[1]}-${slug}/`,
    }
  }
  const web = id.match(/^A(\d+):2021/)
  if (web && webTop10[Number(web[1])]) {
    const number = Number(web[1])
    const [name, slug] = webTop10[number]
    return {
      text: `OWASP A${String(number).padStart(2, '0')}:2021 ${name}`,
      href: `https://owasp.org/Top10/A${String(number).padStart(2, '0')}_2021-${slug}/`,
    }
  }
  return null
}
