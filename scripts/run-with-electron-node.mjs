import { spawnSync } from 'child_process'
import { existsSync } from 'fs'
import { dirname, join } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = join(__dirname, '..')
const electronCli = join(root, 'node_modules', 'electron', 'cli.js')
const scriptPath = process.argv[2]

if (!scriptPath) {
  console.error('Kullanım: node scripts/run-with-electron-node.mjs <script.ts>')
  process.exit(1)
}

if (!existsSync(electronCli)) {
  console.error('Electron bulunamadı. npm install çalıştırın.')
  process.exit(1)
}

const tsxCli = join(root, 'node_modules', 'tsx', 'dist', 'cli.mjs')
const runnerArgs = existsSync(tsxCli)
  ? [tsxCli, join(root, scriptPath)]
  : ['--import', 'tsx', join(root, scriptPath)]

const electronExe =
  process.platform === 'win32'
    ? join(root, 'node_modules', 'electron', 'dist', 'electron.exe')
    : join(root, 'node_modules', 'electron', 'dist', 'electron')

if (!existsSync(electronExe)) {
  console.error('Electron binary bulunamadı:', electronExe)
  process.exit(1)
}

const result = spawnSync(electronExe, runnerArgs, {
  env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
  stdio: 'inherit',
  cwd: root,
  shell: false
})

if (result.error) {
  console.error(result.error.message)
  process.exit(1)
}

process.exit(result.status ?? 1)
