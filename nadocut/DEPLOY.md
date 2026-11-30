# 나도컷(nadocut.com) 연결·배포 계획

> 2026-11-30 정리, 같은 날 사용자 승인("응, 올려줘")으로 **배포함**: 저장소 atr2023korea-creator/nadocut 생성·push(main), Pages = main/(root)·사용자 도메인 nadocut.com, 카페24 DNS에 A @ 185.199.108.153 + CNAME www → atr2023korea-creator.github.io. https://nadocut.com 열림 확인, 같은 날 인증서가 나와 **Enforce HTTPS 켬** (www → nadocut.com 301).
> 다시 올릴 때: 고침 → 커밋 → `node nadocut/build.js` → dist/nadocut 내용을 nadocut 저장소 main에 커밋·push (사용자에게 묻고).
> 산 도메인: **nadocut.com만** (.kr은 안 삼), **카페24**에서 삼 (2026-11-30 확인).

## 1. 무엇을 어디에
| 주소 | 내용 | 원본 |
|---|---|---|
| nadocut.com/ | 나도컷 첫 화면 | `nadocut/index.html` |
| nadocut.com/webtoon/ | 웹툰관 (설치형 앱) | `webtoon/` (문서·게시 도구 빼고) |
| www.nadocut.com | nadocut.com으로 | DNS 별칭 |
| nadotool.com | 나도보드 홈페이지 (지금 그대로) | `site/` (홈페이지 세션) |

`node nadocut/build.js` → `dist/nadocut/` 폴더 하나에 위 짜임이 다 들어간다 (`CNAME`, `.nojekyll` 포함). 이 폴더를 그대로 올리면 된다.

## 2. 호스팅: GitHub Pages, 새 공개 저장소 (추천)
- **왜 새 저장소인가:** GitHub Pages는 저장소 하나에 사용자 도메인 하나만 붙는다. 지금 `atr2023korea-creator/nadoboard`는 nadotool.com이 쓰고 있다.
- **새 저장소:** `atr2023korea-creator/nadocut` (공개, 무료). 내용은 `dist/nadocut/`만 (코드 원본은 지금처럼 nadoboard 저장소에 둔다).
- 다른 방법: Cloudflare Pages·Netlify(무료, 같은 저장소에서 폴더만 골라 배포 가능). 계정을 새로 만들어야 해서 두 번째 안으로 둔다.
- 서버비: 0원 (정적 호스팅). 로그인·결제가 들어가는 3단계부터 서버를 따로 정한다.

### 순서 (각 단계 사용자 확인)
1. GitHub에 `nadocut` 저장소 만들기 (사용자 승인)
2. `node nadocut/build.js` → `dist/nadocut/`를 새 저장소 `main`에 push (사용자 승인)
3. 저장소 Settings → Pages: Source = `main` / `(root)`, Custom domain = `nadocut.com`
4. 아래 DNS 기록 넣기 (사용자 승인, 도메인 산 곳의 DNS 관리 화면)
5. 인증서가 나오면(보통 몇 분~하루) **Enforce HTTPS** 켜기
6. 휴대폰에서 nadocut.com/webtoon/ 열어 📲 설치 확인 (설치형 앱은 https에서만 됨)

이후 고칠 때: 고침 → 커밋 → `node nadocut/build.js` → 새 저장소에 push.

## 3. DNS에 넣을 값 (GitHub Pages)
| 종류 | 이름(호스트) | 값 |
|---|---|---|
| A | @ (nadocut.com) | 185.199.108.153 |
| A | @ | 185.199.109.153 |
| A | @ | 185.199.110.153 |
| A | @ | 185.199.111.153 |
| CNAME | www | atr2023korea-creator.github.io |

- **카페24에서 샀다면:** 카페24는 루트 A 기록을 **1개만** 받는다 → `185.199.108.153` 하나만 넣는다 (nadotool.com과 같은 방식, 그래도 동작함).
- 카페24 DNS 창(별칭 추가)은 입력칸이 화면에 비어 보이는 문제가 있다(nadotool.com 때 겪음). 막히면 Claude가 크롬에서 도와준다.
- **확정: 카페24** → 루트 A 기록은 `185.199.108.153` 1개, www는 CNAME `atr2023korea-creator.github.io`.
- (선택) AAAA 기록: 2606:50c0:8000::153, 8001::153, 8002::153, 8003::153 — 카페24가 받으면 넣는다.

## 4. 확인할 것 (배포 뒤)
- [ ] https://nadocut.com 첫 화면, 웹툰 목록에 작품이 뜨는지
- [ ] https://nadocut.com/webtoon/ 웹툰관, 읽기·자동 스크롤
- [ ] 휴대폰 크롬에서 📲 설치 → 홈 화면 아이콘
- [ ] www.nadocut.com → nadocut.com
- [ ] nadotool.com 쪽 링크(필요하면 홈페이지 세션에 요청)

## 5. 아직 정하지 않은 것
- nadotool.com에서 나도컷으로 가는 링크 (홈페이지 세션 몫)
- 작가 신청 창구 (폼 서비스 또는 이메일 — 사용자 결정)
- 앱 아이콘의 "NADO" 글자를 "NADOCUT"으로 바꿀지
