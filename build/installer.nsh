; O que falta no instalador do electron-builder 24. Conferido em script/ensaio-windows.mjs.

; Ele não percebe o programa aberto na instalação por usuário (chama "%SYSTEMROOT%\...", que ali não é traduzido), e a
; troca de versão parava em "Falha ao remover os arquivos da versão antiga". Fecha sozinho, inclusive o escondido na bandeja.
!macro customCheckAppRunning
  ${if} ${isUpdated}
    Sleep 1500 ; na atualização automática o programa já está saindo por conta própria
  ${endIf}
  nsExec::Exec '"$SYSDIR\taskkill.exe" /f /im "${APP_EXECUTABLE_FILENAME}"'
  Pop $R0
  Sleep 1000 ; o Windows ainda leva um instante para soltar os arquivos
!macroend

; A 3.x deixava instalar "para todos os usuários", em Arquivos de Programas. Tira essa cópia, senão ficam duas no computador.
; Pede a permissão do Windows; se negarem, a instalação segue e só uma abre por vez. As configurações não são tocadas.
!macro customInit
  ReadRegStr $1 HKLM "${INSTALL_REGISTRY_KEY}" InstallLocation
  ${if} $1 != ""
  ${andIfNot} ${Silent} ; a atualização automática não abre janela de permissão do nada
    ExecShellWait "runas" "$SYSDIR\cmd.exe" '/c taskkill /f /im "${APP_EXECUTABLE_FILENAME}" & if exist "$1\${UNINSTALL_FILENAME}" (start "" /wait "$1\${UNINSTALL_FILENAME}" /S /allusers _?=$1) & rd /s /q "$1"' SW_HIDE
  ${endIf}
!macroend

; O Windows guarda o desenho do ícone pelo caminho do programa: sem isto, a versão nova fica com o ícone da anterior.
; Sysnative: o instalador é de 32 bits, e este comando só existe na pasta de 64.
!macro customInstall
  nsExec::Exec '"$WINDIR\Sysnative\ie4uinit.exe" -show'
  Pop $R0
!macroend

; Desinstalou de verdade (não é troca de versão): sai também do início do Windows.
!macro customUnInstall
  ${ifNot} ${isUpdated}
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${APP_ID}"
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "${APP_ID}"
  ${endIf}
!macroend
