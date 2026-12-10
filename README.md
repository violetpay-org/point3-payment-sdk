# @point3/payment-sdk

point3 임베디드 페이 SDK를 페이지에 불러오는 로더입니다. 패키지에는 SDK 본체가 들어 있지 않습니다. 호출하면 point3가 배포하는 SDK 스크립트를 불러와 `embeddedPay()`를 쓸 수 있는 객체를 돌려줍니다.

## 설치

```bash
npm install @point3/payment-sdk
```

## 사용

```typescript
import { loadP3 } from '@point3/payment-sdk'

const point3 = await loadP3('client-...', { environment: 'test' })

if (point3) {
  const embeddedPay = point3.embeddedPay({
    customerKey: memberId, // 로그인한 회원의 회원 아이디
    redirectUrl: window.location.origin + '/point3/signup' // 가입 확인 요청을 받을 가맹점 서버 주소
  })

  await embeddedPay.addPaymentMethod()
}
```

- `environment`는 필수입니다. 개발·검증에는 `'test'`, 운영에는 `'live'`를 넣습니다. 기본값이 없어 다른 환경으로 연결되지 않습니다.
- 브라우저가 아닌 곳(서버 렌더링 등)에서 부르면 아무것도 불러오지 않고 `null`을 돌려줍니다. 브라우저에서 다시 부르세요.
- 페이지에 같은 환경 SDK가 이미 있으면 다시 불러오지 않습니다. 동시에 여러 번 불러도 스크립트는 하나만 넣습니다.
- 스크립트를 불러오지 못하면 `Error`로 reject합니다. 다음 호출이 다시 시도합니다.
- 클라이언트 키 형식이 맞지 않으면 SDK가 `code: 'INVALID_CLIENT_KEY'`인 오류로 reject합니다. 그 밖의 오류 `code`는 연동 문서를 따릅니다.

## 기존 결제창 SDK와 같은 페이지

기존 결제창 SDK(`https://widget.point3.io/v2/standard`)를 스크립트 태그로 쓰는 페이지에서 임베디드 페이도 쓰려면 이 패키지를 쓰세요.

- 이 로더는 기존 결제창 SDK의 전역 `window.Point3Payments`를 읽거나 바꾸지 않습니다. 기존 결제창 코드는 그대로 동작합니다.
- 같은 페이지에 `/v3/standard` 스크립트 태그를 함께 넣지 마세요. 기존 결제창 SDK가 먼저 있으면 SDK가 전역 `P3`를 만들지 않고 콘솔에 경고를 남깁니다.
- 타입은 이 패키지의 타입을 쓰세요. 이 패키지는 전역 타입을 선언하지 않습니다.
- 기존 결제창과 임베디드 페이 창을 동시에 열지 말고, 결제 결과로 이동하는 중에는 다른 창을 열지 마세요.

## CSP

Content-Security-Policy를 쓰면 환경의 point3 주소를 허용해야 합니다.

| 지시어 | test | live |
| --- | --- | --- |
| `script-src` | `https://widget.test.point3.io` | `https://widget.point3.io` |
| `frame-src` | `https://widget.test.point3.io` | `https://widget.point3.io` |

## 타입

TypeScript 타입이 함께 들어 있습니다(ESM·CommonJS 모두). `P3Sdk`, `P3EmbeddedPay`, `P3EmbeddedPayOptions`, `P3EmbeddedPayPaymentRequest`를 `import type`으로 쓸 수 있습니다.

## 버전

패키지 3.x는 `https://widget.point3.io/v3/standard`(test는 `https://widget.test.point3.io/v3/standard`)를 불러옵니다. 불러오는 SDK는 point3가 배포하며, 같은 major 안에서는 하위 호환 변경만 합니다.

## 문서

연동 방법과 오류 코드는 [point3 연동 문서](https://docs.point3.io)를 보세요.

## 기여

브랜치, 리뷰, 배포 절차는 [CONTRIBUTING.md](https://github.com/violetpay-org/point3-payment-sdk/blob/main/CONTRIBUTING.md)를 보세요.
