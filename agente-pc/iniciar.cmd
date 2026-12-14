@echo off
rem Arranca el agente y lo reinicia si se cae. Registro en agente.log.
cd /d "%~dp0"
if exist agente.log move /y agente.log agente-anterior.log >nul
:otra_vez
node --env-file=.env agente.mjs >> agente.log 2>&1
timeout /t 15 /nobreak >nul
goto otra_vez
