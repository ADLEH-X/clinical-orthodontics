@echo off
title OrthoClinical (Offline Edition)
cd /d "%~dp0"
echo Starting OrthoClinical Offline Clinical Knowledge Base on http://localhost:3040 ...
node server.js --open
pause
