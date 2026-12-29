// Keeps track of the releases of the tools and of the documentation each one
// required.
//
// `releases/<tool>.yml` is the ledger of one tool: its repository, the folders
// of `docs/<locale>/` that document it, and one entry per release published
// since `since` (the date the documentation was imported, earlier releases are
// covered by that import). An entry has a status:
//
//   pending      the release has been published and the documentation has not
//                changed since
//   documented   the documentation changed after the release. `docs` lists the
//                pages (relative to `docs/<locale>/`), `pr` the pull request
//   not-needed   nothing to document (a fix, a dependency bump). `reason` says why
//
// A new release is added as `documented` when a commit touched the folders of
// the tool after it was published (`source: auto`, to review: a typo fix counts
// too), and as `pending` otherwise. A `pending` entry becomes `documented` the
// same way once the documentation changes.
//
// Usage: node scripts/release-sync.mjs [options]
//
//   --write            record the new releases in the ledgers
//   --offline          only validate the ledgers, do not ask GitHub for releases
//   --no-pending       fail while a release is pending
//   --body <file>      write the description of the pull request (the pending
//                      releases) to <file>
//   --tool <name>      only this tool
//   --verbose          print every problem
//
// A private repository is not disclosed. Its ledger has `private: true` (set
// from the visibility of the repository), and its releases are recorded under
// `private-<hash>`, a hash of the repository and the tag, with no date. In a
// workflow, whose log and pull request are public, they show as "a release".
// Run `npm run releases` locally to see the tags.
//
// The releases are read with `gh api`, so `gh` must be authenticated (GH_TOKEN
// in a workflow).

import { execFileSync } from 'node:child_process'
import {
  appendFileSync,
  existsSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from 'node:fs'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { parseDocument } from 'yaml'
import { setup } from './lib/sync.mjs'

const { root, flag, option, write, fail, warn, finish } = setup()
const ledgerDir = join(root, 'releases')
const statuses = ['pending', 'documented', 'not-needed']
const offline = flag('--offline')
const only = option('--tool')[0]
// The log of a workflow is public, like this repository.
const ci = Boolean(process.env.GITHUB_ACTIONS)
const keyOf = (repo, tag) =>
  `private-${createHash('sha256').update(`${repo}@${tag}`).digest('hex').slice(0, 10)}`

const git = (...args) =>
  execFileSync('git', args, { cwd: root, encoding: 'utf8' })
const gh = (path) =>
  JSON.parse(
    execFileSync('gh', ['api', path], {
      encoding: 'utf8',
      // The release notes of a tool can be long.
      maxBuffer: 64 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    }),
  )

// The pages (relative to `docs/<locale>/`) changed after `since` in the
// folders of a tool. Merge commits are skipped, their changes are in the
// commits they merge. A new translation of a page does not document a release,
// so an added file only counts in `en`.
function changedPages(folders, since) {
  const changed = (locale, ...filter) =>
    git(
      'log',
      '--no-merges',
      `--since=${since}`,
      '--format=',
      '--name-only',
      ...filter,
      '--',
      ...folders.map((folder) => `docs/${locale}/${folder}`),
    )
  const files = [
    changed('en'),
    changed('fr', '--diff-filter=a'),
    changed('es', '--diff-filter=a'),
  ]
    .join('\n')
    .split('\n')
    .filter(Boolean)
    .map((file) => file.replace(/^docs\/(en|fr|es)\//, ''))
  return [...new Set(files)].sort()
}

const files = existsSync(ledgerDir)
  ? readdirSync(ledgerDir)
      .filter((name) => name.endsWith('.yml'))
      .sort()
  : []
if (!files.length) {
  fail('ledger', ledgerDir, 'no ledger, add releases/<tool>.yml')
}

const pending = []
let updated = 0

for (const file of files) {
  const name = file.replace(/\.yml$/, '')
  if (only && only !== name) continue
  const path = join(ledgerDir, file)
  const doc = parseDocument(readFileSync(path, 'utf8'))
  const ledger = doc.toJS() ?? {}
  const releases = ledger.releases ?? {}
  let changed = 0
  const tags = {}

  if (!/^[\w.-]+\/[\w.-]+$/.test(ledger.repo ?? '')) {
    fail('ledger', path, '`repo` must be <owner>/<repository>')
    continue
  }
  if (!Array.isArray(ledger.docs) || !ledger.docs.length) {
    fail('ledger', path, '`docs` must list the folders of docs/<locale>/')
    continue
  }
  for (const folder of ledger.docs) {
    if (!existsSync(join(root, 'docs/en', folder))) {
      fail('ledger', path, `docs/en/${folder} does not exist`)
    }
  }
  const since = new Date(ledger.since)
  if (Number.isNaN(since.getTime())) {
    fail('ledger', path, '`since` must be a date')
    continue
  }

  // What is recorded.
  for (const [tag, entry] of Object.entries(releases)) {
    const where = `${name} ${ledger.private ? 'release' : ''} ${tag}`.replace(
      /\s+/g,
      ' ',
    )
    if (!ledger.private && Number.isNaN(new Date(entry?.published).getTime())) {
      fail('ledger', path, `${where}: \`published\` must be a date`)
    }
    if (!statuses.includes(entry?.status)) {
      fail(
        'ledger',
        path,
        `${where}: \`status\` is one of ${statuses.join(', ')}`,
      )
      continue
    }
    if (entry.status === 'not-needed' && !entry.reason) {
      fail('ledger', path, `${where}: \`not-needed\` needs a \`reason\``)
    }
    if (entry.status === 'documented' && !entry.docs?.length) {
      fail(
        'ledger',
        path,
        `${where}: \`documented\` needs the \`docs\` it changed`,
      )
    }
    for (const page of entry.docs ?? []) {
      if (!existsSync(join(root, 'docs/en', page))) {
        warn('ledger', path, `${where}: docs/en/${page} does not exist anymore`)
      }
    }
  }

  // What GitHub has, and what the documentation did since.
  if (!offline) {
    let published
    try {
      // Whether the repository is private is read each time: it can change.
      const isPrivate = gh(`repos/${ledger.repo}`).private
      if (Boolean(ledger.private) !== isPrivate) {
        ledger.private = isPrivate
        doc.set('private', isPrivate)
        changed++
      }
      published = gh(`repos/${ledger.repo}/releases?per_page=100`)
    } catch (cause) {
      const reason = String(cause.stderr || cause.message).split('\n')[0]
      // Nothing about a private repository goes to the log, not even its name.
      const report = ledger.private ? warn : fail
      report(
        'github',
        path,
        ledger.private
          ? `cannot list the releases of the private repository, check that the token reads it`
          : `cannot list the releases of ${ledger.repo}: ${reason}`,
      )
      continue
    }
    for (const release of published) {
      if (release.draft || release.prerelease) continue
      if (new Date(release.published_at) < since) continue
      const tag = release.tag_name
      const key = ledger.private ? keyOf(ledger.repo, tag) : tag
      tags[key] = tag
      const known = releases[key]
      if (known && known.status !== 'pending') continue

      const pages = changedPages(ledger.docs, release.published_at).filter(
        (page) => existsSync(join(root, 'docs/en', page)),
      )
      const entry = known ?? {
        ...(ledger.private ? {} : { published: release.published_at }),
        status: 'pending',
      }
      if (pages.length) {
        Object.assign(entry, {
          status: 'documented',
          docs: pages,
          source: 'auto',
        })
      }
      if (!known || entry.status !== known.status) {
        releases[key] = entry
        changed++
      }
    }
  }

  for (const [key, entry] of Object.entries(releases)) {
    if (entry.status === 'pending') {
      pending.push({
        tool: name,
        repo: ledger.repo,
        private: Boolean(ledger.private),
        // The tag of a private release is only shown on a local run.
        tag: ledger.private && ci ? null : (tags[key] ?? key),
        published: ledger.private ? '' : String(entry.published),
        file: path,
      })
    }
  }

  updated += changed
  if (write && changed) {
    // Newest first.
    const sorted = Object.fromEntries(
      Object.entries(releases).sort(
        ([, a], [, b]) =>
          (new Date(b.published).getTime() || 0) -
          (new Date(a.published).getTime() || 0),
      ),
    )
    doc.set('releases', doc.createNode(sorted))
    writeFileSync(path, doc.toString())
  }
}

for (const release of pending) {
  const level = flag('--no-pending') ? fail : warn
  level(
    'pending',
    release.file,
    release.private
      ? `${release.tool} ${release.tag ?? 'a release'} is released and its documentation did not change`
      : `${release.tool} ${release.tag} (${release.published.slice(0, 10)}) is released and its documentation did not change`,
  )
}

if (option('--body')[0]) {
  pending.sort(
    (a, b) =>
      a.tool.localeCompare(b.tool) || b.published.localeCompare(a.published),
  )
  // The private releases of a tool are counted, not listed.
  const shown = pending.filter((release) => !release.private)
  const hidden = Object.entries(
    Object.groupBy(
      pending.filter((release) => release.private),
      (release) => release.tool,
    ),
  )
  const lines = [
    '## What changes',
    '',
    'These releases are published and their documentation did not change since. They are recorded as `pending` in `releases/<tool>.yml`.',
    '',
    '| Tool | Release | Published |',
    '| ---- | ------- | --------- |',
    ...pending.map((release) =>
      release.private
        ? // No tag, link or date: the repository is private.
          `| ${release.tool} | a release | |`
        : `| ${release.tool} | [${release.tag}](https://github.com/${release.repo}/releases/tag/${release.tag}) | ${release.published.slice(0, 10)} |`,
    ),
    '',
    '## To do',
    '',
    ...shown.map(
      (release) =>
        `- [ ] \`${release.tool}\` ${release.tag}: document it, or mark it \`not-needed\``,
    ),
    ...hidden.map(
      ([tool, list]) =>
        `- [ ] \`${tool}\`: ${list.length} release(s), document them or mark them \`not-needed\``,
    ),
    '',
    'For each release, in `releases/<tool>.yml`:',
    '',
    '- document the change in `docs/en/`, `docs/fr/` and `docs/es/`, then set `status: documented`, list the pages in `docs` and the pull request in `pr`;',
    '- or set `status: not-needed` and say why in `reason`.',
    '',
    'The repository of a private tool is not disclosed here: its releases show as "a release". Run `npm run releases` locally to see which ones.',
    '',
    '`npm run releases -- --no-pending` fails until every release is handled. This pull request is updated every week while releases are pending.',
    '',
  ]
  writeFileSync(option('--body')[0], lines.join('\n'))
}

if (process.env.GITHUB_OUTPUT) {
  appendFileSync(process.env.GITHUB_OUTPUT, `pending=${pending.length}\n`)
}

const done = finish(
  `${files.length} ledger(s), ${pending.length} pending release(s)${
    write
      ? `, ${updated} updated`
      : updated
        ? `, ${updated} to record (--write)`
        : ''
  }`,
)
done()
