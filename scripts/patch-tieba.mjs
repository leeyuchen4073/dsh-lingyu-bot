import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

let root = ''
try {
  root = dirname(fileURLToPath(import.meta.resolve('tieba.js')))
} catch {
  process.exit(0)
}
if (!existsSync(root)) process.exit(0)

function walk(dir) {
  for (const name of readdirSync(dir)) {
    const file = join(dir, name)
    if (statSync(file).isDirectory()) walk(file)
    else if (name.endsWith('.js')) patch(file)
  }
}

function patch(file) {
  const before = readFileSync(file, 'utf8')
  const after = before.replace(/(from\s+["'])(\.\.?\/[^"']+)(["'])/g, (match, head, spec, tail) => {
    if (/\.(?:js|mjs|cjs|json)$/.test(spec)) return match
    const target = resolve(dirname(file), spec)
    if (existsSync(target + '.js')) return head + spec + '.js' + tail
    if (existsSync(join(target, 'index.js'))) return head + spec + '/index.js' + tail
    return match
  })
  if (after !== before) writeFileSync(file, after, 'utf8')
}

walk(root)
