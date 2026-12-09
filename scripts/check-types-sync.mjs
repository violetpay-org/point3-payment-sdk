// 패키지 공개 타입이 point3 test 환경이 내려주는 SDK 공개 타입과 같은지 본다. npm run build 뒤에 실행한다.
// - types/standard.d.ts = 내려받은 파일 그대로
// - dist/{esm,cjs}/standard.d.ts = 내려받은 파일에서 전역 선언 블록(script-global)만 뺀 것
// 하나라도 다르면 0이 아닌 코드로 끝난다.
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { stripScriptGlobal } from './build.mjs'

const SDK_TYPES_URL = 'https://widget.test.point3.io/v3/standard.d.ts'
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

const response = await fetch(SDK_TYPES_URL, { cache: 'no-store' })
if (!response.ok) {
  console.error(`check:types-sync 실패: ${SDK_TYPES_URL} 응답 ${response.status}`)
  process.exit(1)
}
const remote = await response.text()
const remoteWithoutGlobal = stripScriptGlobal(remote)

const failures = []
if (readFileSync(path.join(root, 'types/standard.d.ts'), 'utf8') !== remote) {
  failures.push(`types/standard.d.ts가 ${SDK_TYPES_URL}와 다르다`)
}
for (const format of ['esm', 'cjs']) {
  const file = path.join(root, 'dist', format, 'standard.d.ts')
  if (!existsSync(file)) failures.push(`dist/${format}/standard.d.ts가 없다(npm run build를 먼저 실행한다)`)
  else if (readFileSync(file, 'utf8') !== remoteWithoutGlobal) {
    failures.push(`dist/${format}/standard.d.ts가 ${SDK_TYPES_URL}에서 전역 블록을 뺀 것과 다르다`)
  }
}

if (failures.length > 0) {
  console.error(`check:types-sync 실패 ${failures.length}건\n- ${failures.join('\n- ')}`)
  process.exit(1)
}
console.log(`check:types-sync 통과: ${SDK_TYPES_URL}`)
