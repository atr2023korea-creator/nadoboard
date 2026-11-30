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
