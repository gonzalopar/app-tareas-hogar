@echo off
rem Crea un acceso directo en la carpeta Inicio de Windows para que el agente arranque al iniciar sesion.
cd /d "%~dp0"
powershell -NoProfile -Command "$s=(New-Object -ComObject WScript.Shell).CreateShortcut([Environment]::GetFolderPath('Startup')+'\Agente casa.lnk'); $s.TargetPath='wscript.exe'; $s.Arguments=[char]34+(Resolve-Path iniciar-oculto.vbs).Path+[char]34; $s.WorkingDirectory=(Get-Location).Path; $s.Save()"
echo Listo: el agente arrancara solo al iniciar sesion. Para iniciarlo ahora, haz doble clic en iniciar-oculto.vbs.
pause
