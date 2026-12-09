import { vi } from 'vitest'

/**
 * 테스트용 가짜 가맹점 페이지. 로더가 넣은 script의 load·error를 테스트가 직접 일으키고,
 * SDK 번들 실행은 "그 주소 환경의 표식 키에 factory를 둔다"로 흉내 낸다.
 * 값은 로더 소스에서 가져오지 않고 글자 그대로 적는다. 로더가 바뀌면 테스트가 실패해야 하기 때문이다.
 */

export const CLIENT_KEY = 'client-019fdaa2-943a-72b9-a2e1-46dea0819da4'

/** SDK 번들이 배포되는 주소. */
export const URLS = {
  test: 'https://widget.test.point3.io/v3/standard',
  live: 'https://widget.point3.io/v3/standard'
} as const

/** SDK 번들이 factory를 두는 window 표식 키. `Symbol.for('point3.payments.v3@<위젯 origin>')`. */
export const MARKERS = {
  test: Symbol.for('point3.payments.v3@https://widget.test.point3.io'),
  live: Symbol.for('point3.payments.v3@https://widget.point3.io')
} as const

export type Environment = keyof typeof URLS

const environmentOf = (src: string): Environment => {
  if (src === URLS.test) return 'test'
  if (src === URLS.live) return 'live'
  throw new Error(`Unexpected script src: ${src}`)
}

/** SDK 번들의 factory를 흉내 낸다. clientKey 형식이 틀리면 SDK처럼 `code`가 있는 오류를 던진다. */
export const createFakeFactory = () =>
  vi.fn((clientKey: string) => {
    if (!clientKey.startsWith('client-')) throw Object.assign(new Error('invalid client key'), { code: 'INVALID_CLIENT_KEY' })
    return { embeddedPay: () => ({}) }
  })

type Listener = () => void

export class FakeScriptElement {
  src = ''
  async = false
  readonly attributes = new Map<string, string>()
  readonly listeners = new Map<string, Listener[]>()
  readonly remove = vi.fn()

  setAttribute(name: string, value: string) {
    this.attributes.set(name, value)
  }

  addEventListener(type: string, listener: Listener) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener])
  }

  fire(type: 'load' | 'error') {
    this.listeners.get(type)?.forEach((listener) => listener())
  }
}

/** 가맹점 페이지를 만들고 전역 window·document를 바꾼다. window에서 읽거나 쓴 키를 기록한다. */
export const createPage = ({ head = true, body = true } = {}) => {
  const appended: FakeScriptElement[] = []
  const globals: Record<PropertyKey, unknown> = {}
  const accessedKeys = new Set<PropertyKey>()
  const win = new Proxy(globals, {
    get(target, key) {
      accessedKeys.add(key)
      return target[key]
    },
    set(target, key, value) {
      accessedKeys.add(key)
      target[key] = value
      return true
    },
    has(target, key) {
      accessedKeys.add(key)
      return key in target
    }
  })
  const container = { appendChild: (child: FakeScriptElement) => appended.push(child) }
  const doc: Record<string, unknown> = {
    head: head ? container : null,
    body: body ? container : null,
    createElement: vi.fn((tagName: string) => {
      if (tagName !== 'script') throw new Error(`Unexpected element: ${tagName}`)
      return new FakeScriptElement()
    })
  }
  vi.stubGlobal('window', win)
  vi.stubGlobal('document', doc)

  /** 그 환경 SDK 번들이 실행된 것처럼 표식 키에 factory를 둔다(로더 접근 기록에는 남기지 않는다). */
  const runBundle = (environment: Environment, factory: unknown = createFakeFactory()) => {
    globals[MARKERS[environment]] = factory
    return factory
  }
  /** 로더가 넣은 마지막 script를 SDK 번들로 실행하고 load를 알린다. */
  const loadLastScript = (factory?: unknown) => {
    const script = appended[appended.length - 1]
    const placed = runBundle(environmentOf(script.src), factory)
    script.fire('load')
    return placed
  }

  return { globals, accessedKeys, doc, appended, container, runBundle, loadLastScript }
}

export const loadLoader = async () => (await import('../src/index')).loadP3
