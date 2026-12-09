// npm 패키지를 빌드한다. typescript만 쓰고 의존성을 더하지 않는다.
// dist 비우기 → tsc ESM·CJS(JS는 주석 제거, d.ts는 JSDoc 유지) → 공개 타입 사본(전역 선언 블록 제거) → dist/cjs/package.json
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dist = path.join(root, 'dist')
const tsc = path.join(root, 'node_modules/typescript/bin/tsc')

/**
 * npm 사본에서 `// script-global:start` ~ `// script-global:end` 블록을 뺀다. npm 사용자는 전역을 쓰지 않고,
 * 기존 결제창 SDK와 같은 페이지에서는 전역이 그 SDK의 것이기 때문이다. 블록이 정확히 하나가 아니면 멈춘다.
 */
export const stripScriptGlobal = (source) => {
  const pattern = /\n\/\/ script-global:start\n[\s\S]*?\n\/\/ script-global:end\n/g
  const blocks = source.match(pattern) ?? []
  if (blocks.length !== 1) throw new Error(`script-global 블록이 ${blocks.length}개다`)
  return `${source.replace(pattern, '\n').trimEnd()}\n`
}

const runTsc = (...args) => execFileSync(process.execPath, [tsc, ...args], { cwd: root, stdio: 'inherit' })

const build = () => {
  rmSync(dist, { recursive: true, force: true })
  // removeComments는 d.ts의 JSDoc까지 지우므로 JS와 d.ts를 따로 낸다.
  for (const project of ['tsconfig.json', 'tsconfig.cjs.json']) {
    runTsc('-p', project, '--declaration', 'false', '--removeComments')
    runTsc('-p', project, '--emitDeclarationOnly')
  }

  const types = stripScriptGlobal(readFileSync(path.join(root, 'types/standard.d.ts'), 'utf8'))
  for (const format of ['esm', 'cjs']) {
    mkdirSync(path.join(dist, format), { recursive: true })
    writeFileSync(path.join(dist, format, 'standard.d.ts'), types)
  }
  writeFileSync(path.join(dist, 'cjs/package.json'), `${JSON.stringify({ type: 'commonjs' })}\n`)
  console.log('build 완료: dist/{esm,cjs}')
}

if (process.argv[1] === fileURLToPath(import.meta.url)) build()
