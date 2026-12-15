import type { P3Factory, P3Sdk } from './standard.js'

export type {
  P3EmbeddedPay,
  P3EmbeddedPayAppearance,
  P3EmbeddedPayOptions,
  P3EmbeddedPayPaymentRequest,
  P3Factory,
  P3Sdk
} from './standard.js'

/** 가맹점은 `'live'`를 쓴다. `'test'`는 point3 내부 확인용이라 가맹점 아이디로는 동작하지 않는다. */
export type P3Environment = 'test' | 'live'

export interface LoadP3Options {
  /** 연결할 point3 환경. 기본값이 없어 반드시 정한다. 가맹점은 `'live'`를 넣는다(`'test'`는 point3 내부 확인용). */
  environment: P3Environment
}

/** 이름·주소는 이 블록에서만 바꾼다. 주소·표식 키·속성·메서드는 SDK 번들과 같아야 한다(test/contract.test.ts로 고정). */
const SCRIPT_URLS: Readonly<Record<P3Environment, string>> = {
  test: 'https://widget.test.point3.io/v3/standard',
  live: 'https://widget.point3.io/v3/standard'
}
const factoryKeyOf = (environment: P3Environment): symbol =>
  Symbol.for(`point3.payments.v3@${new URL(SCRIPT_URLS[environment]).origin}`)
const REQUIRED_METHOD = 'embeddedPay'
/** 로더가 넣은 script 표시. SDK 번들은 이 속성이 없을 때만 "기존 결제창 SDK와 같은 페이지" 경고를 낸다. */
const LOADER_ATTRIBUTE = 'data-point3-loader'

/** 로더 자체 오류는 `code` 없는 Error다. 가맹점 입력값(clientId 등)은 싣지 않는다. */
const LOADER_ERRORS = {
  environment: "[point3 SDK] loadP3의 environment는 'test' 또는 'live'여야 합니다.",
  noParent: '[point3 SDK] SDK 스크립트를 넣을 document.head 또는 document.body가 없습니다.',
  scriptFailed: '[point3 SDK] point3 SDK 스크립트를 불러오지 못했습니다. 네트워크와 CSP(script-src)를 확인해 주세요.',
  notFound: '[point3 SDK] point3 SDK 스크립트를 불러왔지만 SDK를 찾지 못했습니다.',
  incompatible: '[point3 SDK] 불러온 point3 SDK가 embeddedPay를 지원하지 않습니다.'
} as const

/** 주소별로 진행 중인 script 하나. 동시 호출이 같이 기다린다. 실패하면 지워 다음 호출이 다시 넣는다. */
const pendingScripts = new Map<string, Promise<unknown>>()

const readFactory = (environment: P3Environment): unknown =>
  (window as unknown as Record<PropertyKey, unknown>)[factoryKeyOf(environment)]

const injectScript = (environment: P3Environment): Promise<unknown> => {
  const url = SCRIPT_URLS[environment]
  const pending = pendingScripts.get(url)
  if (pending) return pending

  const parent = document.head ?? document.body
  if (!parent) return Promise.reject(new Error(LOADER_ERRORS.noParent))

  const loading = new Promise<unknown>((resolve, reject) => {
    const script = document.createElement('script')
    // 실패하면 자기 script와 진행 기록을 지워 다음 호출이 새 script로 다시 시도하게 한다. 시간 제한은 두지 않는다.
    const fail = (message: string) => {
      script.remove()
      pendingScripts.delete(url)
      reject(new Error(message))
    }
    script.src = url
    script.async = true
    script.setAttribute(LOADER_ATTRIBUTE, '')
    script.addEventListener('load', () => {
      const factory = readFactory(environment)
      if (factory === undefined) fail(LOADER_ERRORS.notFound)
      else resolve(factory)
    })
    script.addEventListener('error', () => fail(LOADER_ERRORS.scriptFailed))
    parent.appendChild(script)
  })
  pendingScripts.set(url, loading)
  return loading
}

/**
 * 요청한 환경의 point3 임베디드 페이 SDK를 불러와 `P3(clientId)` 결과를 돌려준다.
 * - clientId는 point3에서 발급받은 `client-...` 형식의 가맹점 아이디다.
 * - 브라우저가 아니면(SSR) 아무것도 검사하지 않고 null이다.
 * - 페이지에 그 환경 SDK가 이미 있으면 그것을 쓰고, 없으면 그 환경 `/v3/standard` script를 하나 넣는다.
 *   전역(`window.P3`, 기존 결제창 SDK의 전역)은 보지도 바꾸지도 않으므로 기존 결제창 SDK와 같은 페이지에서도 쓸 수 있다.
 *   로더가 넣은 script에는 `data-point3-loader`가 있어, 기존 결제창 SDK가 있으면 SDK는 `P3`를 만들지 않고 경고도 하지 않는다.
 * - clientId 형식은 SDK가 검사해 `code`가 있는 오류로 reject한다.
 */
export const loadP3 = async (clientId: string, options: LoadP3Options): Promise<P3Sdk | null> => {
  if (typeof window === 'undefined' || typeof document === 'undefined') return null

  const environment = options?.environment
  if (typeof environment !== 'string' || !Object.prototype.hasOwnProperty.call(SCRIPT_URLS, environment)) {
    throw new Error(LOADER_ERRORS.environment)
  }

  const factory = readFactory(environment) ?? (await injectScript(environment))
  if (typeof factory !== 'function') throw new Error(LOADER_ERRORS.incompatible)
  const sdk: unknown = (factory as P3Factory)(clientId)
  if (typeof sdk !== 'object' || sdk === null || typeof (sdk as Record<string, unknown>)[REQUIRED_METHOD] !== 'function') {
    throw new Error(LOADER_ERRORS.incompatible)
  }
  return sdk as P3Sdk
}
