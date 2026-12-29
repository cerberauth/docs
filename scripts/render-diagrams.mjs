// Renders the diagrams of `diagrams/<tool>/` to SVG files next to the pages that embed them.
//
//   - `*.mmd`        Mermaid, rendered with @mermaid-js/mermaid-cli
//   - `*.excalidraw` Excalidraw, exported with @excalidraw/excalidraw in a headless Chrome
//
// Sources in `diagrams/<tool>/<locale>/` are the translated versions (`fr`, `es`),
// rendered next to the pages of `docs/<locale>/<tool>/`.
//
// The site does not render Mermaid or Excalidraw itself: pages embed the SVG with
// `![alt](./name.svg)`. Edit the source, run this script and commit both files.
//
// The rendering dependencies are not part of package.json, they are heavy and only needed here:
//
//   npm install --no-save @mermaid-js/mermaid-cli playwright-core
//   CHROME_PATH=/usr/bin/google-chrome npm run diagrams            # every diagram
//   CHROME_PATH=/usr/bin/google-chrome npm run diagrams -- baffao  # one tool
//
// The Excalidraw export loads the library from esm.sh, so it needs network access.

import { execFileSync } from 'node:child_process'
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const sources = join(root, 'diagrams')
const pages = join(root, 'docs', 'en')
const chrome = process.env.CHROME_PATH ?? '/usr/bin/google-chrome'
const excalidrawVersion = '0.18.1'
const only = process.argv[2]

const tools = readdirSync(sources, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && (!only || entry.name === only))
  .map((entry) => entry.name)

const work = mkdtempSync(join(tmpdir(), 'render-diagrams-'))
const puppeteerConfig = join(work, 'puppeteer.json')
writeFileSync(
  puppeteerConfig,
  JSON.stringify({ executablePath: chrome, args: ['--no-sandbox'] }),
)

const mermaidBin = join(root, 'node_modules', '.bin', 'mmdc')

async function exportExcalidraw(files) {
  const { chromium } = await import('playwright-core')
  const browser = await chromium.launch({
    executablePath: chrome,
    args: ['--no-sandbox'],
  })
  const page = await browser.newPage()
  await page.setContent('<html><body></body></html>')
  for (const { input, output } of files) {
    const scene = JSON.parse(readFileSync(input, 'utf8'))
    const svg = await page.evaluate(
      async ({ elements, version }) => {
        window.EXCALIDRAW_ASSET_PATH = `https://esm.sh/@excalidraw/excalidraw@${version}/dist/prod/`
        const mod = await import(
          `https://esm.sh/@excalidraw/excalidraw@${version}?deps=react@19.0.0,react-dom@19.0.0`
        )
        const appState = {
          exportBackground: true,
          viewBackgroundColor: '#ffffff',
          exportWithDarkMode: false,
        }
        const element = await mod.exportToSvg({
          elements,
          appState,
          files: {},
          exportPadding: 40,
        })
        return element.outerHTML
      },
      { elements: scene.elements, version: excalidrawVersion },
    )
    writeFileSync(output, svg)
    console.log(`excalidraw  ${output.replace(`${root}/`, '')}`)
  }
  await browser.close()
}

const locales = ['fr', 'es']

for (const tool of tools) {
  const excalidraw = []
  for (const [dir, target] of [
    [join(sources, tool), join(pages, tool)],
    ...locales.map((locale) => [
      join(sources, tool, locale),
      join(root, 'docs', locale, tool),
    ]),
  ]) {
    if (!existsSync(dir)) continue
    for (const name of readdirSync(dir).sort()) {
      const input = join(dir, name)
      if (name.endsWith('.mmd')) {
        const output = join(target, name.replace(/\.mmd$/, '.svg'))
        execFileSync(
          mermaidBin,
          [
            '-i',
            input,
            '-o',
            output,
            '-b',
            'white',
            '-c',
            join(sources, 'mermaid.config.json'),
            '-p',
            puppeteerConfig,
            '-q',
          ],
          { stdio: 'inherit' },
        )
        console.log(`mermaid     ${output.replace(`${root}/`, '')}`)
      } else if (name.endsWith('.excalidraw')) {
        excalidraw.push({
          input,
          output: join(target, name.replace(/\.excalidraw$/, '.svg')),
        })
      }
    }
  }
  if (excalidraw.length > 0) await exportExcalidraw(excalidraw)
}
