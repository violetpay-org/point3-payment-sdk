import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SDK_TYPES_URLS } from '../scripts/check-types-sync.mjs'
import { CLIENT_KEY, MARKERS, URLS, createPage, loadLoader } from './fakePage'

/**
 * 로더와 SDK 번들 사이의 약속. 로더는 SDK 본체 없이 배포되므로 아래 네 값이 SDK 번들과 어긋나면
 * 가맹점 페이지에서 SDK를 찾지 못한다. 값을 바꾸려면 SDK 번들과 함께, 새 major로 바꾼다.
 * 1. 스크립트 주소: test·live `/v3/standard`
 * 2. 표식 키: `Symbol.for('point3.payments.v3@<위젯 origin>')`
 * 3. 로더가 넣은 script 표시: `data-point3-loader` 속성(값 없음)
 * 4. factory 결과에 필요한 메서드: `embeddedPay`
 */

beforeEach(() => {
  vi.resetModules()
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

describe('SDK와의 약속', () => {
  it.each(['test', 'live'] as const)('1. %s는 정확히 그 환경 /v3/standard 주소를 넣는다', async (environment) => {
    const page = createPage()
    const loadP3 = await loadLoader()

    const loading = loadP3(CLIENT_KEY, { environment })
    expect(page.appended.map((script) => script.src)).toEqual([URLS[environment]])
    page.loadLastScript()
    await loading
  })

  it('1. 주소 원문을 고정한다', () => {
    expect(URLS).toEqual({
      test: 'https://widget.test.point3.io/v3/standard',
      live: 'https://widget.point3.io/v3/standard'
    })
  })

  it('1. 타입 동기화 검사는 로더가 부르는 주소의 .d.ts와 비교한다', () => {
    expect(SDK_TYPES_URLS).toEqual({ test: `${URLS.test}.d.ts`, live: `${URLS.live}.d.ts` })
  })

  it.each(['test', 'live'] as const)(
    '2. %s 표식 키 Symbol.for(point3.payments.v3@<origin>)에 있는 factory를 script 없이 쓴다',
    async (environment) => {
      const page = createPage()
      const factory = page.runBundle(environment)
      const loadP3 = await loadLoader()

      await loadP3(CLIENT_KEY, { environment })
      expect(page.appended).toHaveLength(0)
      expect(factory).toHaveBeenCalledWith(CLIENT_KEY)
      expect(page.accessedKeys).toEqual(new Set([MARKERS[environment]]))
    }
  )

  it('2. 표식 키 원문을 고정한다', () => {
    expect(MARKERS.test).toBe(Symbol.for('point3.payments.v3@https://widget.test.point3.io'))
    expect(MARKERS.live).toBe(Symbol.for('point3.payments.v3@https://widget.point3.io'))
  })

  it('2. load 뒤에는 요청 환경 표식 키에서 factory를 읽는다', async () => {
    const page = createPage()
    const loadP3 = await loadLoader()

    const loading = loadP3(CLIENT_KEY, { environment: 'live' })
    const factory = page.loadLastScript()
    await loading
    expect(factory).toHaveBeenCalledWith(CLIENT_KEY)
  })

  it('3. 로더가 넣은 script에는 값 없는 data-point3-loader 속성이 있다', async () => {
    const page = createPage()
    const loadP3 = await loadLoader()

    const loading = loadP3(CLIENT_KEY, { environment: 'test' })
    expect([...page.appended[0].attributes]).toEqual([['data-point3-loader', '']])
    page.loadLastScript()
    await loading
  })

  it('4. factory 결과에 embeddedPay 함수가 있으면 그 객체를 그대로 돌려준다', async () => {
    const page = createPage()
    const sdk = { embeddedPay: () => ({}) }
    page.runBundle('test', () => sdk)
    const loadP3 = await loadLoader()

    await expect(loadP3(CLIENT_KEY, { environment: 'test' })).resolves.toBe(sdk)
  })

  it.each([
    ['embeddedPay 없음', { brandpay: () => ({}) }],
    ['embeddedPay가 함수가 아님', { embeddedPay: {} }]
  ])('4. factory 결과에 %s → reject한다', async (_name, result) => {
    const page = createPage()
    page.runBundle('test', () => result)
    const loadP3 = await loadLoader()

    await expect(loadP3(CLIENT_KEY, { environment: 'test' })).rejects.toThrow(Error)
  })
})
