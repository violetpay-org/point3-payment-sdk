// 패키지 공개 타입이 point3 위젯이 내려주는 SDK 공개 타입과 같은지 본다. npm run build 뒤에 실행한다.
//   npm run check:types-sync               test 환경과 비교(기본값)
//   npm run check:types-sync -- --env live live 환경과 비교(배포 전 필수 검사)
// - types/standard.d.ts = 내려받은 파일 그대로
// - dist/{esm,cjs}/standard.d.ts = 내려받은 파일에서 전역 선언 블록(script-global)만 뺀 것
// 하나라도 다르거나 --env 값이 test·live가 아니면 0이 아닌 코드로 끝난다.
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { stripScriptGlobal } from './build.mjs'

/**
 * 비교할 SDK 공개 타입 주소. 로더가 부르는 `/v3/standard` 주소에 `.d.ts`를 붙인 것이어야 한다.
 * test/contract.test.ts가 로더 주소와 같은지 고정한다.
 */
export const SDK_TYPES_URLS = {
  test: 'https://widget.test.point3.io/v3/standard.d.ts',
  live: 'https://widget.point3.io/v3/standard.d.ts'
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

/**
 * `--env <값>`이나 `--env=<값>`을 읽는다. 없으면 test.
 * 오타를 test로 조용히 바꾸면 배포 검사가 live 대신 test를 보게 되므로, 모르는 값은 실패시킨다.
 */
const readEnvironment = (args) => {
  const index = args.findIndex((arg) => arg === '--env' || arg.startsWith('--env='))
  if (index === -1) return 'test'
  const value = args[index].startsWith('--env=') ? args[index].slice('--env='.length) : args[index + 1]
  if (!Object.hasOwn(SDK_TYPES_URLS, value ?? '')) {
    console.error(`check:types-sync 실패: --env는 test 또는 live여야 한다(받은 값: ${value ?? '없음'})`)
    process.exit(1)
  }
  return value
}

const main = async () => {
  const environment = readEnvironment(process.argv.slice(2))
  const sdkTypesUrl = SDK_TYPES_URLS[environment]

  const response = await fetch(sdkTypesUrl, { cache: 'no-store' })
  if (!response.ok) {
    console.error(`check:types-sync 실패: ${sdkTypesUrl} 응답 ${response.status}`)
    process.exit(1)
  }
  const remote = await response.text()
  const remoteWithoutGlobal = stripScriptGlobal(remote)

  const failures = []
  if (readFileSync(path.join(root, 'types/standard.d.ts'), 'utf8') !== remote) {
    failures.push(`types/standard.d.ts가 ${sdkTypesUrl}와 다르다`)
  }
  for (const format of ['esm', 'cjs']) {
    const file = path.join(root, 'dist', format, 'standard.d.ts')
    if (!existsSync(file)) failures.push(`dist/${format}/standard.d.ts가 없다(npm run build를 먼저 실행한다)`)
    else if (readFileSync(file, 'utf8') !== remoteWithoutGlobal) {
      failures.push(`dist/${format}/standard.d.ts가 ${sdkTypesUrl}에서 전역 블록을 뺀 것과 다르다`)
    }
  }

  if (failures.length > 0) {
    console.error(`check:types-sync(${environment}) 실패 ${failures.length}건\n- ${failures.join('\n- ')}`)
    process.exit(1)
  }
  console.log(`check:types-sync(${environment}) 통과: ${sdkTypesUrl}`)
}

// 테스트가 주소 표만 import할 때는 검사를 돌리지 않는다.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main()
