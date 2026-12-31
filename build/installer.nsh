; O electron-builder 24 não percebe o programa aberto na instalação por usuário (chama "%SYSTEMROOT%\...", que
; ali não é traduzido), e a troca de versão parava em "Falha ao remover os arquivos da versão antiga".
; Aqui o instalador fecha o programa sozinho, inclusive escondido na bandeja. Conferido em script/ensaio-windows.mjs.
!macro customCheckAppRunning
  ${if} ${isUpdated}
    Sleep 1500 ; na atualização automática o programa já está saindo por conta própria
  ${endIf}
  nsExec::Exec '"$SYSDIR\taskkill.exe" /f /im "${APP_EXECUTABLE_FILENAME}"'
  Pop $R0
  Sleep 1000 ; o Windows ainda leva um instante para soltar os arquivos
!macroend
