rem Ejecuta iniciar.cmd sin ventana. Lo usa el acceso directo de Inicio.
Set sh = CreateObject("WScript.Shell")
carpeta = CreateObject("Scripting.FileSystemObject").GetParentFolderName(WScript.ScriptFullName)
sh.Run """" & carpeta & "\iniciar.cmd""", 0, False
