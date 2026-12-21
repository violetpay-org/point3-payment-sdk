/**
 * point3 임베디드 페이 SDK 공개 타입.
 *
 * - 스크립트 태그: `<script src="https://widget.point3.io/v3/standard">`로
 *   불러온 전역 `P3`의 타입이다. 이 파일을 내려받아 tsconfig `include`에 넣거나
 *   `/// <reference path="..." />`로 참조하면 전역 `P3`·`window.P3`가 타입 검사된다.
 * - npm 패키지: 같은 타입을 패키지가 함께 내보낸다. 패키지 타입에는 전역 선언이 없다.
 *
 * 버전·호환: 이 타입은 `/v3` 주소와 패키지 major 3에 묶인다. 그 안에서는 하위 호환 변경(선택 필드·새 메서드 추가)만 한다.
 * 내려받은 파일은 자동으로 갱신되지 않으니 새 기능을 쓸 때 다시 내려받는다.
 */

/** 등록창과 결제창의 표시 설정. 초기화 시점에 고정된다. */
export interface P3EmbeddedPayAppearance {
  /**
   * 색 모드. 생략하거나 `'system'`이면 결제자 기기 설정을 따르고 설정을 바꾸면 바로 반영된다. `'light'`·`'dark'`는
   * 기기 설정과 상관없이 고정한다. 그 밖의 값은 거절하지 않고 콘솔 경고 뒤 `'system'`으로 표시한다. 색 지정은 지원하지 않는다.
   */
  theme?: 'light' | 'dark' | 'system'
}

/** `embeddedPay()` 초기화 옵션. 모든 값은 초기화 시점에 고정된다. */
export interface P3EmbeddedPayOptions {
  /** 가맹점 회원 ID 또는 `payer:`로 시작하는 point3 결제자 ID. 공백 없는 출력 가능 ASCII 1~255자. */
  customerKey: string
  /**
   * 가입 세션 확인을 받을 가맹점 서버 주소(출처와 경로만, query·fragment 없음).
   * 타입은 선택이지만 customerKey가 가맹점 회원 ID이면 실행 시 필수다.
   */
  redirectUrl?: string
  /** 등록창(`addPaymentMethod()`)과 결제창(`requestPayment()`)의 표시 설정. 생략하면 기기 설정을 따른다. */
  appearance?: P3EmbeddedPayAppearance
}

/**
 * 결제 요청. 결과는 successUrl·failUrl 이동으로 알린다. 금액과 상품명은 가맹점 서버가 결제 세션을 만들 때 정한다.
 */
export interface P3EmbeddedPayPaymentRequest {
  /** 가맹점 서버가 만든 point3 결제 세션 ID(결제 세션 생성 응답의 `id`). */
  sessionId: string
  /** 결제할 등록 수단 ID(결제 수단 조회 응답의 `methods[].id`). */
  methodId: string
  /** 결제 승인 준비가 끝나면 `?sessionId=<결제 세션 ID>`를 붙여 이동할 주소. */
  successUrl: string
  /** 결제를 완료하지 못하면 `?code=…&message=…`를 붙여 이동할 주소. */
  failUrl: string
}

export interface P3EmbeddedPay {
  /** 초기화한 customerKey. 바뀌지 않는다. */
  readonly customerKey: string
  /** 가입·본인 확인·결제수단 등록을 마치면 resolve한다. 실패는 `code`가 있는 오류로 reject한다. */
  addPaymentMethod(): Promise<void>
  /** 결과 URL 이동을 시도한 뒤 끝난다. Promise의 fulfill만으로 결제 성공을 판단하지 않는다. */
  requestPayment(request: P3EmbeddedPayPaymentRequest): Promise<void>
}

/** `P3(clientId)`가 돌려주는 객체. */
export interface P3Sdk {
  embeddedPay(options: P3EmbeddedPayOptions): P3EmbeddedPay
}

export interface P3Factory {
  (clientId: string): P3Sdk
}

// script-global:start
declare global {
  /**
   * `/v3/standard` 스크립트가 로드되면 생기는 전역 factory. `window.P3`와 같다.
   * 같은 페이지에 기존 결제창 SDK(`/v2/standard`) 스크립트가 먼저 있으면 생기지 않는다(npm 로더를 쓴다).
   */
  var P3: P3Factory
}
// script-global:end
