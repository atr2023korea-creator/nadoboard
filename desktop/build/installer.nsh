; 설치 마지막 "나도보드 실행" 고침: electron-builder 기본은 한글 이름 바로 가기(나도보드.lnk)를
; StdUtils로 여는데, 이것이 한글 경로를 못 찾는다("...나도보드.lnk을(를) 찾을 수 없습니다").
; 바로 가기 대신 설치된 프로그램을 NSIS 자체 Exec(유니코드 안전)로 직접 켠다.
!macro customFinishPage
  Function StartApp
    Exec '"$INSTDIR\${APP_EXECUTABLE_FILENAME}"'
  FunctionEnd
  !define MUI_FINISHPAGE_RUN
  !define MUI_FINISHPAGE_RUN_FUNCTION "StartApp"
  !insertmacro MUI_PAGE_FINISH
!macroend

; 새 판을 덮어 깔아도 작업 표시줄 고정·바탕 화면·시작 메뉴 바로 가기를 그대로 둔다 (대표님 12-05).
; electron-builder는 "설치 폴더 고르기"를 켜 두면 --updated(자동 업데이트) 없이 깐 설치(설치 파일을 다시 받아 깔기, /S)에서
; 이전 판 제거기를 --keep-shortcuts 없이 돌려 바로 가기를 지우고(WinShell::UninstShortcut = 고정도 풂) 새로 만든다.
; 폴더 고르기 화면은 이미 만들어진 뒤라 여기서 그 표시를 지우면, 화면은 그대로 두고 바로 가기 유지만 켜진다.
; (다른 폴더를 고르면 그 폴더에 프로그램이 아직 없어서 유지하지 않고 새로 만든다: installSection의 FileExists "$appExe")
!macro customPageAfterChangeDir
  !ifdef allowToChangeInstallationDirectory
    !undef allowToChangeInstallationDirectory
  !endif
!macroend
