# 나도 클라우드 실서버 시험

서버를 배포한 뒤나 PC판을 새로 설치한 뒤, 실서버 + 설치판으로 클라우드를 끝까지 시험한다. 돈 드는 호출은 없다.

1. 설치판이 꺼져 있을 때(켜져 있으면 저장 안 한 고침이 없는지 보고 정상 종료) 시험 포트로 띄운다.
   ```powershell
   Start-Process "$env:LOCALAPPDATA\Programs\NadoBoard\NadoBoard.exe" -ArgumentList '--remote-debugging-port=9333','--disable-renderer-backgrounding'
   ```
2. 설치판이 나도 AI에 로그인돼 있어야 한다(설정 → 나도 AI 로그인).
3. `node cloud/live-test/run.mjs` → 줄마다 PASS/FAIL. 하나라도 FAIL이면 끝 코드 1.
4. 끝나면 설치판을 정상 종료한다(창 닫기).

시험 내용(`check.js`): 40MB 영상 16MB 조각 올리기·새 기기 받기·서버가 이어 보내기, 나도그림(.ndx)·mov, 지난 판이 솎인 뒤 가짜 충돌 없음, 같은 파일 충돌은 사본으로, 대량 지우기 멈춤, 지난 판·되돌리기·휴지통·되살리기, `/v1/convert` 거절 경로(공급사 호출 전).
시험 작품(`클라우드시험-시각`)은 끝에 휴지통으로 옮긴다. 휴지통 30일 동안 용량에 약 85MB가 잡힌다.

로그인 토큰은 앱 안에서만 쓰인다. `run.mjs`는 토큰을 읽거나 출력하지 않는다.

## 2026-12-04 결과 (실서버 da5f3da, 설치판 12-03 22:41)
- 위 항목 모두 PASS.
- 실제 디스크 폴더로 편집기 [동기화](`cloudSync`)도 시험: 예시 작품 + 40MB 영상 7개 올림(17초, 해시 같음) → 다른 기기에서 2화·영상·나도그림을 바꿈 → 디스크로 3개 받음(해시 같음, 바뀐 파일은 `.nado-backup/`에 남음).
- `/v1/convert` 실제 변환(대표님 허락): `node cloud/live-test/run.mjs cloud/live-test/convert-paid.js` → 1.5초 webm(7KB) → 9초 만에 mp4(ftyp 확인), cost 0, 같은 requestId는 같은 작업. 모두 PASS. WaveSpeed 호출은 3번(앞 2번은 시험 스크립트 실수로 기다리기만 실패, 변환은 성공), 합쳐 약 $0.0006.
- 유료 시험(`convert-paid.js`)은 돌릴 때마다 WaveSpeed에 돈이 든다. 대표님 허락이 있을 때만.
