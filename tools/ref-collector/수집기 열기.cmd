@echo off
rem 나도보드 레퍼런스 수집기 프로그램 열기 (두 번 누르기)
cd /d "%~dp0..\.."
if not exist node_moduleslectron\distlectron.exe call npm install
npm run refs-app
