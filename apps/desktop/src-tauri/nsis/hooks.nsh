; Added to the Windows installer (tauri.windows.conf.json). Windows can't replace a program that is running, and Tauri's
; installer only closes Jarvis itself. After an update starts, the agent gets a moment to save, then its helpers are
; closed, with the ones other AI apps started (`jarvis mcp`).
; Never add taskkill's switch for "and everything it started": Jarvis started this installer.
!macro NSIS_HOOK_PREINSTALL
  ${If} $UpdateMode = 1
    Sleep 3500
    nsExec::Exec 'taskkill /F /IM jarvis.exe'
    Pop $0
    nsExec::Exec 'taskkill /F /IM jarvis-node.exe'
    Pop $0
    nsExec::Exec 'taskkill /F /IM jarvis-voice.exe'
    Pop $0
    nsExec::Exec 'taskkill /F /IM jarvis-hands.exe'
    Pop $0
    Sleep 500
  ${EndIf}
!macroend
