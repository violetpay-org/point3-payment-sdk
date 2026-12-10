// npm pack 결과물을 임시 소비자에 풀어 실제로 불러 본다.
// 파일 목록·package.json 필드·공개 타입 사본·JS 주석 없음, Node ESM·CJS import, TypeScript node16·bundler(strict, skipLibCheck false).
// publish·로그인·레지스트리 접근은 하지 않는다. 하나라도 어긋나면 0이 아닌 코드로 끝난다.
// 인자로 .tgz 경로를 주면(`npm run check:package -- /path/sdk.tgz`) 검사를 모두 통과했을 때만 검사한 아카이브를 바이트 그대로 그 경로에 남긴다.
// 이미 있는 파일은 덮어쓰지 않는다. 인자가 없으면 아무것도 남기지 않는다.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { constants, copyFileSync, existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { stripScriptGlobal } from './build.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const tsc = path.join(root, 'node_modules/typescript/bin/tsc')
const ts = createRequire(import.meta.url)('typescript')
const REPOSITORY_URL = 'git+https://github.com/violetpay-org/point3-payment-sdk.git'
const EXPECTED_FILES = [
  'LICENSE',
  'README.md',
  'dist/cjs/index.d.ts',
  'dist/cjs/index.js',
  'dist/cjs/package.json',
  'dist/cjs/standard.d.ts',
  'dist/esm/index.d.ts',
  'dist/esm/index.js',
  'dist/esm/standard.d.ts',
  'package.json'
]

const failures = []
const check = (condition, message) => {
  if (!condition) failures.push(message)
}
const run = (command, args, options = {}) =>
  execFileSync(command, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...options })

/** JS 파일에 남은 주석 수. TypeScript 스캐너로 세어 문자열 안의 `//`는 주석으로 보지 않는다. */
const countComments = (source) => {
  const scanner = ts.createScanner(ts.ScriptTarget.Latest, false, ts.LanguageVariant.Standard, source)
  let count = 0
  for (let kind = scanner.scan(); kind !== ts.SyntaxKind.EndOfFileToken; kind = scanner.scan()) {
    if (kind === ts.SyntaxKind.SingleLineCommentTrivia || kind === ts.SyntaxKind.MultiLineCommentTrivia) count += 1
  }
  return count
}

const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex')

/** 남길 아카이브 경로. 인자가 없으면 null. 상대 경로는 npm을 부른 위치(INIT_CWD) 기준이다. */
const resolveOutput = (args) => {
  if (args.length === 0) return null
  const [arg] = args
  if (args.length > 1 || arg.startsWith('-') || !arg.endsWith('.tgz')) {
    throw new Error(`인자는 .tgz 경로 하나만 받는다: ${args.join(' ')}`)
  }
  const output = path.resolve(process.env.INIT_CWD ?? process.cwd(), arg)
  if (existsSync(output)) throw new Error(`이미 있는 파일은 덮어쓰지 않는다: ${output}`)
  if (!statSync(path.dirname(output), { throwIfNoEntry: false })?.isDirectory()) {
    throw new Error(`아카이브를 남길 디렉터리가 없다: ${path.dirname(output)}`)
  }
  return output
}

let output
try {
  output = resolveOutput(process.argv.slice(2))
} catch (error) {
  console.error(`check:package 실패 1건\n- ${error.message}`)
  process.exit(1)
}

/** 검사한 tarball을 output에 바이트 그대로 남긴다. 같은 디렉터리 임시 파일에 복사·확인한 뒤 link로 옮겨 기존 파일을 덮어쓰지 않는다. */
const keepArchive = (tarball, digest) => {
  const staging = path.join(path.dirname(output), `.${path.basename(output)}.${process.pid}.tmp`)
  try {
    copyFileSync(tarball, staging, constants.COPYFILE_EXCL)
    if (sha256(staging) !== digest) throw new Error('복사한 아카이브가 검사한 아카이브와 다르다')
    linkSync(staging, output)
  } catch (error) {
    failures.push(`아카이브를 ${output}에 남기지 못했다: ${error.message}`)
  } finally {
    rmSync(staging, { force: true })
  }
}

const work = mkdtempSync(path.join(tmpdir(), 'point3-payment-sdk-check-'))
try {
  // 1. pack(prepack이 build를 돌린다). prepack 출력이 JSON 앞에 섞일 수 있으므로 JSON 배열 시작부터 읽는다.
  const packOutput = run('npm', ['pack', '--json', '--pack-destination', work], { cwd: root })
  const [packed] = JSON.parse(packOutput.slice(packOutput.indexOf('[\n')))
  const tarball = path.join(work, packed.filename)
  const digest = sha256(tarball)
  const files = packed.files.map((file) => file.path).sort()
  check(JSON.stringify(files) === JSON.stringify(EXPECTED_FILES), `pack 파일 목록이 다르다: ${files.join(', ')}`)

  // 2. package.json 필드
  const manifest = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'))
  check(packed.name === manifest.name, `pack name이 원본과 다르다: ${packed.name}`)
  check(packed.version === manifest.version, `pack version이 원본과 다르다: ${packed.version}`)
  check(manifest.name === '@point3/payment-sdk', `name이 다르다: ${manifest.name}`)
  check(!('private' in manifest), 'private가 있다')
  check(manifest.repository?.url === REPOSITORY_URL, `repository.url이 다르다: ${manifest.repository?.url}`)
  check(manifest.publishConfig?.access === 'public', 'publishConfig.access가 public이 아니다')
  check(manifest.license === 'MIT', 'license가 MIT가 아니다')
  check(Object.keys(manifest.dependencies ?? {}).length === 0, '의존성이 있다')

  // 3. 공개 타입 사본 = 원본에서 script-global 블록을 뺀 것. JS에는 주석이 없다.
  const withoutGlobal = stripScriptGlobal(readFileSync(path.join(root, 'types/standard.d.ts'), 'utf8'))
  check(!withoutGlobal.includes('declare global'), '원본에서 전역 블록을 빼지 못했다')
  for (const format of ['esm', 'cjs']) {
    const copy = readFileSync(path.join(root, 'dist', format, 'standard.d.ts'), 'utf8')
    check(copy === withoutGlobal, `dist/${format}/standard.d.ts가 원본에서 전역 블록을 뺀 것과 다르다`)
    const comments = countComments(readFileSync(path.join(root, 'dist', format, 'index.js'), 'utf8'))
    check(comments === 0, `dist/${format}/index.js에 주석이 ${comments}개 있다`)
  }

  // 4. 임시 소비자에 풀기
  const consumer = path.join(work, 'consumer')
  const installed = path.join(consumer, 'node_modules/@point3')
  mkdirSync(installed, { recursive: true })
  run('tar', ['-xzf', tarball, '-C', work])
  renameSync(path.join(work, 'package'), path.join(installed, 'payment-sdk'))
  const archived = JSON.parse(readFileSync(path.join(installed, 'payment-sdk/package.json'), 'utf8'))
  check(archived.name === manifest.name, `아카이브 name이 원본과 다르다: ${archived.name}`)
  check(archived.version === manifest.version, `아카이브 version이 원본과 다르다: ${archived.version}`)
  writeFileSync(path.join(consumer, 'package.json'), '{ "name": "consumer", "private": true, "type": "module" }\n')

  // 5. Node ESM·CJS: 함수이고 브라우저가 아니므로 null을 돌려준다.
  const esm = run(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      "import { loadP3 } from '@point3/payment-sdk'; console.log(typeof loadP3, await loadP3('client-x', { environment: 'test' }))"
    ],
    { cwd: consumer }
  ).trim()
  check(esm === 'function null', `ESM import 결과가 다르다: ${esm}`)
  const cjs = run(
    process.execPath,
    [
      '--input-type=commonjs',
      '-e',
      "const { loadP3 } = require('@point3/payment-sdk'); loadP3('client-x', { environment: 'live' }).then((sdk) => console.log(typeof loadP3, sdk))"
    ],
    { cwd: consumer }
  ).trim()
  check(cjs === 'function null', `CJS require 결과가 다르다: ${cjs}`)

  // 6. TypeScript: node16(.mts·.cts 한 프로그램)과 bundler. 잘못된 사용은 실제 오류여야 한다.
  const usage = `import { loadP3, type P3EmbeddedPay, type P3Sdk } from '@point3/payment-sdk'
export const run = async (): Promise<void> => {
  const point3 = await loadP3('client-x', { environment: 'test' })
  if (!point3) return
  const embeddedPay: P3EmbeddedPay = point3.embeddedPay({ customerKey: 'payer:1' })
  const sdk: P3Sdk = point3
  await embeddedPay.addPaymentMethod()
  await embeddedPay.requestPayment({ sessionId: 'session-1234', methodId: 'method_1', successUrl: 'https://merchant.example/success', failUrl: 'https://merchant.example/fail' })
  void sdk
  // @ts-expect-error orderId는 sessionId로 바뀌었다
  await embeddedPay.requestPayment({ orderId: 'session-1234', methodId: 'method_1', successUrl: 'https://merchant.example/success', failUrl: 'https://merchant.example/fail' })
  // @ts-expect-error environment는 필수다
  await loadP3('client-x', {})
  // @ts-expect-error brandpay()는 없다
  void point3.brandpay
  // @ts-expect-error widgets()는 없다
  void point3.widgets
  // @ts-expect-error 패키지 타입은 전역 P3를 선언하지 않는다
  void P3
}
`
  const compilerOptions = { strict: true, noEmit: true, skipLibCheck: false, target: 'ES2022', lib: ['ES2022', 'DOM'], types: [] }
  const node16 = path.join(consumer, 'node16')
  mkdirSync(node16)
  writeFileSync(path.join(node16, 'esm.mts'), usage)
  writeFileSync(path.join(node16, 'cjs.cts'), usage)
  writeFileSync(
    path.join(node16, 'tsconfig.json'),
    JSON.stringify({ compilerOptions: { ...compilerOptions, module: 'node16', moduleResolution: 'node16' }, include: ['*.mts', '*.cts'] })
  )
  const bundler = path.join(consumer, 'bundler')
  mkdirSync(bundler)
  writeFileSync(path.join(bundler, 'index.ts'), usage)
  writeFileSync(
    path.join(bundler, 'tsconfig.json'),
    JSON.stringify({ compilerOptions: { ...compilerOptions, module: 'ESNext', moduleResolution: 'bundler' }, include: ['*.ts'] })
  )
  for (const project of [node16, bundler]) {
    try {
      run(process.execPath, [tsc, '-p', project])
    } catch (error) {
      failures.push(`TypeScript ${path.basename(project)} 검사 실패:\n${error.stdout ?? ''}${error.stderr ?? ''}`)
    }
  }

  // 7. 통과했을 때만, 검사 중 바뀌지 않은 아카이브를 남긴다.
  if (failures.length === 0 && output) {
    check(sha256(tarball) === digest, '검사 중 아카이브가 바뀌었다')
    if (failures.length === 0) keepArchive(tarball, digest)
  }

  if (failures.length === 0) {
    console.log(`check:package 통과: ${packed.filename} 파일 ${files.length}개, JS 주석 0, ESM·CJS null, TypeScript node16·bundler`)
    console.log(`- ${files.join('\n- ')}`)
    if (output) console.log(`아카이브: ${output} (sha256 ${digest})`)
  }
} finally {
  rmSync(work, { recursive: true, force: true })
}

if (failures.length > 0) {
  console.error(`check:package 실패 ${failures.length}건\n- ${failures.join('\n- ')}`)
  process.exit(1)
}
