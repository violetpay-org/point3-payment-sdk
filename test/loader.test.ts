import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CLIENT_KEY, FakeScriptElement, MARKERS, URLS, createPage, loadLoader } from './fakePage'

/** 로더 동작. SDK 번들 실행은 fakePage가 표식 키에 가짜 factory를 두는 것으로 흉내 낸다. */

beforeEach(() => {
  vi.resetModules()
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.resetModules()
})

describe('SSR', () => {
  it('window가 없으면 document를 읽지 않고 null을 돌려준다', async () => {
    const loadP3 = await loadLoader()
    const documentGetter = vi.fn(() => undefined)
    Object.defineProperty(globalThis, 'document', { get: documentGetter, configurable: true })
    try {
      await expect(loadP3(CLIENT_KEY, { environment: 'test' })).resolves.toBeNull()
      await expect(loadP3(CLIENT_KEY, { environment: 'prod' as never })).resolves.toBeNull()
      expect(documentGetter).not.toHaveBeenCalled()
    } finally {
      Reflect.deleteProperty(globalThis, 'document')
    }
  })

  it('window는 있고 document가 없어도 null이다', async () => {
    vi.stubGlobal('window', {})
    const loadP3 = await loadLoader()
    await expect(loadP3(CLIENT_KEY, { environment: 'live' })).resolves.toBeNull()
  })
})

describe('주입과 재사용', () => {
  it.each(['test', 'live'] as const)('%s: script를 async로 넣고, load 뒤 window에서는 그 환경 표식만 읽는다', async (environment) => {
    const page = createPage()
    const loadP3 = await loadLoader()

    const loading = loadP3(CLIENT_KEY, { environment })
    expect(page.appended).toHaveLength(1)
    expect(page.appended[0].async).toBe(true)
    page.loadLastScript()

    await expect(loading).resolves.toMatchObject({ embeddedPay: expect.any(Function) })
    // 전역(window.P3, 기존 결제창 SDK의 전역)은 읽지도 쓰지도 않는다.
    expect(page.accessedKeys).toEqual(new Set([MARKERS[environment]]))
  })

  it('다른 환경 표식만 있으면 요청 환경 script를 넣고 그 환경 factory를 쓴다', async () => {
    const page = createPage()
    const testFactory = page.runBundle('test')
    const loadP3 = await loadLoader()

    const loading = loadP3(CLIENT_KEY, { environment: 'live' })
    expect(page.appended.map((script) => script.src)).toEqual([URLS.live])
    const liveFactory = page.loadLastScript()
    await loading

    expect(liveFactory).toHaveBeenCalledOnce()
    expect(testFactory).not.toHaveBeenCalled()
  })

  it.each([
    ['표식이 함수가 아님', { embeddedPay: () => undefined }],
    ['표식 결과가 객체가 아님', () => null]
  ])('%s → reject하고 script를 넣지 않는다', async (_name, marker) => {
    const page = createPage()
    page.runBundle('test', marker)
    const loadP3 = await loadLoader()

    await expect(loadP3(CLIENT_KEY, { environment: 'test' })).rejects.toThrow(Error)
    expect(page.appended).toHaveLength(0)
  })

  it.each([
    ['prod', { environment: 'prod' }],
    ['environment 없음', {}],
    ['toString(상속 키)', { environment: 'toString' }],
    ['옵션 없음', undefined]
  ])('잘못된 environment(%s)는 code 없는 Error로 reject하고 script를 넣지 않는다', async (_name, options) => {
    const page = createPage()
    const loadP3 = await loadLoader()

    const error = await loadP3(CLIENT_KEY, options as never).catch((reason: unknown) => reason)
    expect(error).toBeInstanceOf(Error)
    expect(error).not.toHaveProperty('code')
    expect(page.appended).toHaveLength(0)
  })

  it('동시 호출은 script 하나를 같이 기다린다', async () => {
    const page = createPage()
    const loadP3 = await loadLoader()

    const loads = [
      loadP3(CLIENT_KEY, { environment: 'test' }),
      loadP3(CLIENT_KEY, { environment: 'test' }),
      loadP3('client-other', { environment: 'test' })
    ]
    expect(page.appended).toHaveLength(1)
    const factory = page.loadLastScript()

    for (const sdk of await Promise.all(loads)) expect(sdk).toMatchObject({ embeddedPay: expect.any(Function) })
    expect(factory).toHaveBeenCalledTimes(3)
  })

  it('factory가 던진 clientKey 오류는 그대로 reject하고, 다음 호출은 script를 더 넣지 않는다', async () => {
    const page = createPage()
    const loadP3 = await loadLoader()

    const loading = loadP3('public_key', { environment: 'test' })
    page.loadLastScript()
    await expect(loading).rejects.toMatchObject({ code: 'INVALID_CLIENT_KEY' })

    await expect(loadP3(CLIENT_KEY, { environment: 'test' })).resolves.toMatchObject({ embeddedPay: expect.any(Function) })
    expect(page.appended).toHaveLength(1)
  })

  it('가맹점이 넣은 같은 주소 script는 건드리지 않고 로더 script를 하나 넣는다', async () => {
    const page = createPage()
    const merchantTag = new FakeScriptElement()
    merchantTag.src = URLS.test
    const loadP3 = await loadLoader()

    const loading = loadP3(CLIENT_KEY, { environment: 'test' })
    expect(page.appended).toHaveLength(1)
    expect(page.appended[0]).not.toBe(merchantTag)
    page.loadLastScript()
    await loading
    expect(merchantTag.remove).not.toHaveBeenCalled()
  })

  it('head가 없으면 body에 넣는다', async () => {
    const page = createPage({ head: false })
    const loadP3 = await loadLoader()

    const loading = loadP3(CLIENT_KEY, { environment: 'test' })
    expect(page.appended).toHaveLength(1)
    page.loadLastScript()
    await expect(loading).resolves.toMatchObject({ embeddedPay: expect.any(Function) })
  })

  it('head·body가 모두 없으면 reject하고 다음 호출이 다시 시도한다', async () => {
    const page = createPage({ head: false, body: false })
    const loadP3 = await loadLoader()

    await expect(loadP3(CLIENT_KEY, { environment: 'test' })).rejects.toThrow(Error)
    expect(page.appended).toHaveLength(0)

    page.doc.head = page.container
    const loading = loadP3(CLIENT_KEY, { environment: 'test' })
    expect(page.appended).toHaveLength(1)
    page.loadLastScript()
    await expect(loading).resolves.toMatchObject({ embeddedPay: expect.any(Function) })
  })
})

describe('실패와 재시도', () => {
  it('로더 자체 오류 문구는 [point3 SDK] 접두어로 시작하고 서로 다르다', async () => {
    const page = createPage({ head: false, body: false })
    const loadP3 = await loadLoader()
    const messages: string[] = []
    const collect = async (load: Promise<unknown>) => {
      const error = await load.catch((reason: unknown) => reason)
      messages.push((error as Error).message)
    }

    await collect(loadP3(CLIENT_KEY, { environment: 'prod' as never }))
    await collect(loadP3(CLIENT_KEY, { environment: 'test' }))
    page.doc.head = page.container
    const failed = loadP3(CLIENT_KEY, { environment: 'test' })
    page.appended[0].fire('error')
    await collect(failed)
    const missing = loadP3(CLIENT_KEY, { environment: 'test' })
    page.appended[1].fire('load')
    await collect(missing)
    page.runBundle('live', {})
    await collect(loadP3(CLIENT_KEY, { environment: 'live' }))

    expect(messages).toHaveLength(5)
    for (const message of messages) expect(message.startsWith('[point3 SDK] ')).toBe(true)
    expect(new Set(messages).size).toBe(5)
  })

  it('script error는 reject하고 로더 script를 지운 뒤, 다음 호출이 새 script로 성공한다', async () => {
    const page = createPage()
    const loadP3 = await loadLoader()

    const failed = loadP3(CLIENT_KEY, { environment: 'test' })
    const [first] = page.appended
    first.fire('error')
    const error = await failed.catch((reason: unknown) => reason)
    expect(error).toBeInstanceOf(Error)
    expect(error).not.toHaveProperty('code')
    expect(String((error as Error).message)).not.toContain(CLIENT_KEY)
    expect(first.remove).toHaveBeenCalledOnce()

    const retried = loadP3(CLIENT_KEY, { environment: 'test' })
    expect(page.appended).toHaveLength(2)
    expect(page.appended[1]).not.toBe(first)
    page.loadLastScript()
    await expect(retried).resolves.toMatchObject({ embeddedPay: expect.any(Function) })
  })

  it('load 뒤 요청 환경 표식이 없으면 reject하고 로더 script를 지운 뒤 다음 호출이 다시 넣는다', async () => {
    const page = createPage()
    const loadP3 = await loadLoader()

    const failed = loadP3(CLIENT_KEY, { environment: 'live' })
    const [first] = page.appended
    // 다른 환경 번들이 실행돼도 요청 환경 표식이 아니므로 실패다.
    page.runBundle('test')
    first.fire('load')
    await expect(failed).rejects.toThrow(Error)
    expect(first.remove).toHaveBeenCalledOnce()

    const retried = loadP3(CLIENT_KEY, { environment: 'live' })
    expect(page.appended).toHaveLength(2)
    expect(page.appended[1].src).toBe(URLS.live)
    page.loadLastScript()
    await expect(retried).resolves.toMatchObject({ embeddedPay: expect.any(Function) })
  })
})
