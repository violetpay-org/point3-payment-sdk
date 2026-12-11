# 기여 안내

이 저장소는 `@point3/payment-sdk` 패키지 하나만 다룹니다. 패키지는 브라우저에서 `https://widget.point3.io/v3/standard`(test는 `https://widget.test.point3.io/v3/standard`)를 불러오는 로더입니다. 패키지 3.x는 `/v3/standard`에 묶이며, 현재 버전은 `package.json`의 `version`입니다.

> 이 문서의 저장소 ruleset, GitHub environment, npm 패키지 설정은 이 절차가 요구하는 **목표 상태**입니다. 이 문서는 그 설정이 이미 적용되었다고 보장하지 않습니다. 배포 전에 관리자가 [배포 전 점검](#배포-전-점검)으로 직접 확인합니다. `.github/workflows/pr-check.yml`과 `.github/workflows/publish.yml`은 이 문서의 절차를 따르도록 만듭니다.

## 로컬 확인

```bash
npm ci
npm run typecheck
npm test
npm run build
npm run check:types-sync   # test 환경 /v3/standard.d.ts와 공개 타입이 같은지 확인(-- --env live면 live)
npm run check:package      # npm pack 결과를 임시 소비자에 풀어 ESM·CJS·TypeScript로 불러 봄
```

`check:package`는 pack만 하고 publish, 로그인, 레지스트리 쓰기는 하지 않습니다.

## 브랜치

- 기준 브랜치는 `main` 하나입니다. `main`에 직접 push하지 않고 PR로만 바꿉니다.
- 작업 브랜치는 짧게 유지합니다. 한 PR에 한 가지 변경을 담고, 머지한 뒤 바로 지웁니다.
  - 기능·수정: `feat/<요약>`, `fix/<요약>`, `chore/<요약>` 등
  - 배포 준비: `release/<버전>` (예: `release/3.0.0`)
- 오래 사는 `develop`, 버전별 유지보수 브랜치는 두지 않습니다.

## 작성자와 리뷰어

- PR 작성자와 승인자는 다른 사람이어야 합니다. 작성자는 자기 PR을 승인할 수 없고, 마지막 커밋을 push한 사람의 승인도 독립 승인으로 치지 않습니다.
- 승인 뒤 새 커밋이 들어오면 승인이 무효가 되고 다시 승인받아야 합니다.
- 리뷰어는 코드뿐 아니라 이 PR이 머지되면 npm에 무엇이 나가는지(버전, dist-tag, 묶여 들어가는 변경)를 확인합니다.

### `main` ruleset (목표 상태)

| 항목 | 설정 |
| --- | --- |
| PR 필수 | 직접 push 금지 |
| 승인 | 1명 이상, 작성자·마지막 push한 사람이 아닌 사람(독립 승인) |
| stale approval | 새 커밋이 들어오면 기존 승인 해제 |
| 최신 상태 | 머지 전 브랜치가 `main` 최신 커밋을 포함해야 함 |
| 필수 상태 검사 | `loader-check` (`pr-check.yml`) |
| 우회 | 없음. 관리자·앱·역할 누구도 bypass 목록에 두지 않음 |
| 강제 push·삭제 | 금지 |

## 기능 PR과 release PR

두 종류의 PR을 섞지 않습니다.

| | 기능 PR (`feat/…`, `fix/…`) | release PR (`release/3.0.0`) |
| --- | --- | --- |
| 바꾸는 것 | `src/`, `types/`, `test/`, `scripts/`, 문서 | `package.json`, `package-lock.json`의 `version`만 |
| `version` | 바꾸지 않음 | 다음 버전으로 올림 |
| 머지 뒤 npm | 배포하지 않음(이미 배포된 버전이므로) | 새 버전 배포 |
| 본문 | 변경 이유와 확인 방법 | release note |

기능 PR이 머지되어도 npm에는 아무것도 나가지 않습니다. 쌓인 변경은 다음 release PR이 머지될 때 한꺼번에 나갑니다.

### release PR 만들기

1. 최신 `main`에서 `release/<버전>` 브랜치를 만듭니다.
2. git tag를 만들지 않고 버전과 lockfile을 함께 올립니다.

   ```bash
   npm version 3.0.0 --no-git-tag-version
   ```

   `--no-git-tag-version`이면 git 커밋과 tag를 만들지 않고 `package.json`과 `package-lock.json`(루트 `version` 두 곳)만 바꿉니다. 손으로 `package.json`만 고치지 마세요. lockfile과 버전이 어긋납니다.
3. `git diff`에 두 파일의 `version` 줄만 바뀌었는지 확인하고 커밋합니다.
4. tag는 직접 만들거나 push하지 않습니다. 배포 기준은 `main`의 머지 커밋입니다.

### release note

release PR 본문에 release note를 씁니다. npm에 나가는 tarball은 그 시점 `main` 전체이므로, release PR의 diff(버전 줄)가 아니라 **직전 배포 이후 `main`에 머지된 전체 내용**을 적습니다.

```bash
# 직전 배포 버전이 레지스트리에 있으면, 배포본과 현재 main을 비교합니다.
npm diff --diff=@point3/payment-sdk@latest --diff=.

# 직전 release PR 머지 커밋 이후 main에 들어온 PR 목록
git log --oneline -- package.json          # 직전 버전 변경 커밋 찾기
git log --first-parent --oneline <직전 release 머지 커밋>..origin/main
```

release note에 넣을 것:

- 새 버전과 dist-tag(`latest` 또는 정식이 아닌 tag)
- 포함된 PR 목록과 각 변경의 사용자 영향
- 공개 타입(`P3Sdk` 등) 변경 여부, 불러오는 주소(`/v3/standard`) 변경 여부
- 가맹점이 해야 할 일(없으면 "없음")

## 배포

### 흐름

1. release PR이 `loader-check`를 통과하고 독립 승인을 받아 `main`에 머지됩니다.
2. `main` 머지 커밋에서 `publish.yml`이 실행됩니다. 브랜치 PR, fork, 수동 tag에서는 배포하지 않습니다.
3. `publish.yml`은 그 커밋으로 `npm ci`와 검사를 다시 돌리고, `npm pack`으로 tarball(`.tgz`)을 **한 번만** 만듭니다.
4. 그 tgz를 임시 소비자에 풀어 검증합니다(`check:package`와 같은 기준).
5. 검증한 **그 tgz 파일을 그대로** publish합니다(`npm publish <파일>.tgz`). 검증 뒤 다시 build하거나 pack하지 않습니다.
6. `package.json` 버전이 레지스트리에 이미 있으면 publish하지 않습니다. 기능 PR 머지는 이 경우입니다.

### dist-tag

- 정식 버전(`3.0.0`)만 `latest`로 나갑니다.
- RC 같은 prerelease(`3.0.0-rc.1`)는 `latest`가 아닌 tag(예: `next`)로 나갑니다. RC가 `latest`에 걸리면 안 됩니다.
- 버전 문자열에 `-`가 있으면 prerelease로 봅니다.

### OIDC trusted publishing

배포에 npm 토큰을 쓰지 않습니다. `publish.yml`이 GitHub Actions OIDC로 인증합니다.

npm 패키지 trusted publisher (목표 상태):

| 항목 | 값 |
| --- | --- |
| Provider | GitHub Actions |
| Organization or user | `violetpay-org` |
| Repository | `point3-payment-sdk` |
| Workflow filename | `publish.yml` (경로 없이 파일 이름만, 대소문자까지 정확히) |
| Environment name | `npm-production` |
| Allowed actions | `npm publish` 허용 |

- 2026-09-03 이후 만든 trusted publisher 설정은 기본으로 `npm stage publish`만 허용합니다. `npm publish`를 허용하지 않으면 `publish.yml`의 publish가 거부됩니다.
- 새로 만든 설정은 2일 안에 첫 publish가 성공해야 합니다. 지나면 만료되어 지우고 다시 만들어야 합니다. 그래서 설정은 배포 직전에 만듭니다.
- npm은 설정을 저장할 때 값을 검증하지 않습니다. 오타는 publish할 때 `ENEEDAUTH` 등으로 드러납니다.
- `package.json`의 `repository.url`(`git+https://github.com/violetpay-org/point3-payment-sdk.git`)이 저장소와 정확히 같아야 합니다.
- `publish.yml` 요건: `permissions: id-token: write`, GitHub-hosted runner, npm CLI 11.5.1 이상과 Node 22.14.0 이상, job의 `environment: npm-production`.
- 첫 OIDC publish가 성공하면 패키지 Settings → Publishing access에서 "Require two-factor authentication and disallow tokens"로 토큰 publish를 막고, 남은 publish 토큰을 폐기합니다.

### GitHub environment `npm-production` (목표 상태)

- Deployment branches: 제한하지 않습니다. 배포 job은 release PR의 `pull_request`(closed) 이벤트로 실행되고, 이때 배포 대상 ref가 `refs/pull/<번호>/merge`라 `main`만 허용하면 배포가 거절됩니다. 대신 `publish.yml`의 verify가 머지 여부, 같은 저장소의 `release/X.Y.Z` 브랜치, 머지 커밋이 `main`에 있는지를 확인합니다.
- Required reviewers: 두지 않습니다. 승인은 release PR의 독립 승인 한 번이며, 배포 단계에서 두 번째 승인을 받지 않습니다.
- environment secret에 npm 토큰을 두지 않습니다.

### 패키지 이름이 아직 등록되지 않았을 때(최초 1회)

현재 npm 문서 기준으로 trusted publisher는 이미 레지스트리에 있는 패키지에만 설정할 수 있습니다(웹 설정 화면과 `npm trust` 모두). 먼저 등록 여부를 확인합니다.

```bash
npm view @point3/payment-sdk versions --json   # 읽기 전용
```

이름이 없으면(`E404`) 최초 1회만 다음 순서로 진행합니다.

1. 첫 publish는 관리자가 2FA로 수동 진행합니다. CI에 토큰을 넣지 않습니다.
2. 새 패키지의 첫 버전은 `--tag`와 관계없이 `latest`가 될 수 있습니다. RC가 `latest`에 걸리지 않도록, 최초 publish는 `latest`가 되어도 되는 정식 버전으로만 합니다. 그 전까지 RC는 npm에 내지 않습니다.
3. 수동 publish도 `main` 머지 커밋에서 만들고 [흐름](#흐름) 4번처럼 검증한 tgz로만 합니다. 작업 트리에서 바로 `npm publish`하지 않습니다.
4. 등록 직후 위 trusted publisher를 설정하고, 다음 버전부터 `publish.yml`로 배포합니다. 설정 뒤 2일 안에 첫 OIDC publish가 없으면 설정이 만료되니 다음 release 일정에 맞춰 만듭니다.
5. OIDC 배포를 한 번 확인한 뒤 토큰 publish를 막습니다.

이름이 이미 있으면 이 절차는 건너뛰고 trusted publisher 설정만 확인합니다.

## 위젯만 바뀌는 경우

이 패키지는 SDK 본체를 담지 않고, 실행할 때 `/v3/standard`를 불러옵니다. 그래서:

- 위젯(`/v3/standard`) 쪽만 바뀌는 변경은 npm 배포가 필요 없습니다. 이 저장소에 release PR을 만들지 않습니다.
- 그 대신 위젯 배포 파이프라인에서 init smoke를 돌립니다. test 환경에 배포한 `/v3/standard`를 이 로더로 불러 `loadP3(...)`가 `P3Sdk`를 돌려주고 `embeddedPay(...)` 초기화가 되는지 확인한 뒤 live로 올립니다.
- 위젯 변경으로 공개 타입(`/v3/standard.d.ts`)이 바뀌면 이 저장소의 `check:types-sync`가 실패합니다. PR 검사(`loader-check`)는 test·live 두 환경을 비교해 경고만 남기고, release PR의 `publish.yml`은 live와 다르면 배포를 멈춥니다.
  - 위젯이 test에 배포되면 `types/standard.d.ts`를 test에 맞추는 기능 PR을 올립니다. 위젯이 운영에 반영되기 전까지 이 PR의 live 경고는 정상입니다.
  - 위젯이 운영에 반영된 뒤 release PR로 npm 버전을 냅니다. 그 전에는 live와 달라 배포가 막힙니다.
- `/v3`의 하위 호환을 깨는 변경은 3.x에 넣지 않습니다.

## 배포 전 점검

release PR을 머지하기 전에 리뷰어와 작성자가 확인합니다.

- [ ] `main` ruleset이 위 표대로인지(독립 승인, stale approval 해제, 최신 상태, `loader-check`, bypass 없음)
- [ ] `npm-production` environment에 배포 브랜치 제한과 required reviewer가 없는지
- [ ] trusted publisher가 `violetpay-org` / `point3-payment-sdk` / `publish.yml` / `npm-production` / `npm publish` 허용인지(이름이 등록되지 않았으면 [최초 1회](#패키지-이름이-아직-등록되지-않았을-때최초-1회))
- [ ] 올릴 버전이 레지스트리에 없는지: `npm view @point3/payment-sdk@<버전> version`이 비어 있어야 함
- [ ] `package.json`과 `package-lock.json`의 버전이 같고, release PR diff가 두 파일의 `version` 줄뿐인지
- [ ] prerelease면 `latest`가 아닌 tag로 나가는지
- [ ] `npm run check:types-sync -- --env live`, `npm run check:package`가 로컬에서도 통과하는지
- [ ] 불러오는 `/v3/standard`가 test·live에 배포되어 있는지
- [ ] release note가 직전 배포 이후 머지된 전체 내용을 담는지

## 복구

- **publish 전에 실패**(검사·검증·인증 실패): 레지스트리에는 아무것도 나가지 않았습니다. 원인이 설정(trusted publisher 오타, environment, 권한)이면 설정을 고치고 같은 `main` 커밋의 `publish.yml`을 다시 실행합니다. 코드가 원인이면 기능 PR로 고친 뒤 release PR을 다시 머지합니다(버전은 아직 레지스트리에 없으므로 그대로 써도 됩니다).
- **trusted publisher 설정 만료**: 설정을 지우고 새로 만든 뒤 2일 안에 다시 실행합니다.
- **잘못된 내용이 publish됨**: 같은 버전은 다시 쓸 수 없습니다. unpublish하지 않습니다. 관리자가 2FA로 `npm deprecate @point3/payment-sdk@<버전> "<사유>"`를 걸고, 고친 내용을 다음 버전(정식이면 patch, RC면 다음 `rc.N`) release PR로 냅니다.
- **RC가 `latest`에 걸림**: 관리자가 2FA로 `npm dist-tag add @point3/payment-sdk@<직전 정식 버전> latest`를 실행해 되돌리고, RC는 정식이 아닌 tag에 둡니다. trusted publisher에는 dist-tag 권한을 기본으로 주지 않으므로 수동으로 합니다.
- **`main`에 잘못 머지됨(배포 전)**: revert PR로 되돌립니다. `main`을 force push하거나 tag로 되돌리지 않습니다.
- 복구한 내용은 해당 release PR이나 후속 PR 본문에 남깁니다.
