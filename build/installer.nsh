; Otalk installer theme
; Tier 1: AMOLED welcome/finish pages, branded sidebar/header art (build\*.bmp),
; and a custom "shortcut options" page wired into the assisted installer.
; Loaded by electron-builder before MUI2, in both the installer and the
; uninstaller compile pass (BUILD_UNINSTALLER is defined for the latter), so
; page titles are split per pass - each pass shares the MUI_* names.

!include "LogicLib.nsh"
!include "nsDialogs.nsh"

; --- AMOLED colors apply to every page in both passes ----------------------
!define MUI_BGCOLOR "000000"
!define MUI_TEXTCOLOR "F4EFE4"

!ifdef BUILD_UNINSTALLER

  ; --- Uninstaller pages ---------------------------------------------------
  !define MUI_WELCOMEPAGE_TITLE "Leaving the clubhouse?"
  !define MUI_WELCOMEPAGE_TEXT "This removes Otalk from this PC and takes down its shortcuts.$\r$\n$\r$\nYour local preview shelf stays in app storage, so the door is still open if you come back.$\r$\n$\r$\nClick Uninstall to continue."
  !define MUI_FINISHPAGE_TITLE "Until next episode."
  !define MUI_FINISHPAGE_TEXT "Otalk is off this PC. Your preview shelf was left untouched in app storage.$\r$\n$\r$\nThanks for stopping by the clubhouse."
  !define MUI_FINISHPAGE_BUTTON "Close"

!else

  ; --- Installer welcome / finish pages ------------------------------------
  !define MUI_WELCOMEPAGE_TITLE "Welcome to the clubhouse."
  !define MUI_WELCOMEPAGE_TEXT "Otalk is a private anime and manga clubhouse: one mixed shelf for AniList and MyAnimeList, with private chat and 1:1 voice calls over your own clubhouse relay.$\r$\n$\r$\nThis Windows preview installs on this PC and keeps your shelf in local app storage.$\r$\n$\r$\nClick Next to step inside."

  !define MUI_FINISHPAGE_TITLE "You're in."
  !define MUI_FINISHPAGE_TEXT "Otalk is installed and the clubhouse door is open.$\r$\nYour preview shelf stays on this PC. Invite key: OTALK-2026."
  !define MUI_FINISHPAGE_RUN_TEXT "Launch Otalk now"
  !define MUI_FINISHPAGE_BUTTON "Step inside"

  ; The stock MUI finish page applies its dark-mode checkbox theme before the
  ; page is shown, which leaves the "Launch Otalk now" label black-on-black.
  ; Inserting the same MUI finish page from customFinishPage lets us hook SHOW
  ; and apply the theme once the control exists. StartApp is not defined on
  ; this code path, so the run action reuses electron-builder's StartApp macro.
  !macro customFinishPage
    Function OtalkStartApp
      ${if} ${isUpdated}
        StrCpy $1 "--updated"
      ${else}
        StrCpy $1 ""
      ${endif}
      ; Per-user installer, so a direct shell open is safe and does not stall
      ; when the launch target is Otalk.exe (Start menu shortcut removed).
      ExecShell "open" "$launchLink" "$1"
    FunctionEnd

    !define MUI_FINISHPAGE_RUN
    !define MUI_FINISHPAGE_RUN_FUNCTION "OtalkStartApp"
    !define MUI_PAGE_CUSTOMFUNCTION_SHOW OtalkFinishShow
    !insertmacro MUI_PAGE_FINISH

    ; Declared after the page so MUI's mui.FinishPage.Run variable exists.
    Function OtalkFinishShow
      System::Call 'UXTHEME::SetWindowTheme(p$mui.FinishPage.Run,w" ",w" ")'
    FunctionEnd
  !macroend

  ; --- Shortcut choices ----------------------------------------------------
  Var otalkDesktopCheck
  Var otalkStartMenuCheck
  Var otalkDesktopChoice
  Var otalkStartMenuChoice

  !macro customWelcomePage
    !insertmacro MUI_PAGE_WELCOME
  !macroend

  !macro customInit
    StrCpy $otalkDesktopChoice "1"
    StrCpy $otalkStartMenuChoice "1"
  !macroend

  ; Expanded inside assistedInstaller.nsh after MUI2 is available, so the
  ; custom page functions can use MUI_HEADER_TEXT and the nsDialogs macros.
  !macro customPageAfterChangeDir
    Function OtalkExtrasCreate
      !insertmacro MUI_HEADER_TEXT "Make it yours" "Choose how Otalk should show up on this PC."
      nsDialogs::Create 1018
      Pop $0
      ${If} $0 == error
        Abort
      ${EndIf}
      ; Paint both the page shell and the inner dialog AMOLED black.
      SetCtlColors $HWNDPARENT "" "${MUI_BGCOLOR}"
      SetCtlColors $0 "" "${MUI_BGCOLOR}"

      ${NSD_CreateLabel} 0u 0u 100% 20u "Pick your shortcuts. You can change these anytime by reinstalling."
      Pop $1
      SetCtlColors $1 "${MUI_TEXTCOLOR}" "${MUI_BGCOLOR}"

      ${NSD_CreateCheckbox} 0u 30u 100% 16u "Create a desktop shortcut"
      Pop $otalkDesktopCheck
      ${If} $otalkDesktopChoice == "1"
        ${NSD_Check} $otalkDesktopCheck
      ${EndIf}
      SetCtlColors $otalkDesktopCheck "${MUI_TEXTCOLOR}" "${MUI_BGCOLOR}"
      System::Call 'UXTHEME::SetWindowTheme(p $otalkDesktopCheck, w " ", w " ")'

      ${NSD_CreateCheckbox} 0u 52u 100% 16u "Add Otalk to the Start menu"
      Pop $otalkStartMenuCheck
      ${If} $otalkStartMenuChoice == "1"
        ${NSD_Check} $otalkStartMenuCheck
      ${EndIf}
      SetCtlColors $otalkStartMenuCheck "${MUI_TEXTCOLOR}" "${MUI_BGCOLOR}"
      System::Call 'UXTHEME::SetWindowTheme(p $otalkStartMenuCheck, w " ", w " ")'

      ${NSD_CreateLabel} 0u 84u 100% 30u "The last page has a 'Launch Otalk now' checkbox so you can step straight into the clubhouse."
      Pop $1
      SetCtlColors $1 "${MUI_TEXTCOLOR}" "${MUI_BGCOLOR}"

      nsDialogs::Show
    FunctionEnd

    Function OtalkExtrasLeave
      ${NSD_GetState} $otalkDesktopCheck $0
      ${If} $0 == ${BST_CHECKED}
        StrCpy $otalkDesktopChoice "1"
      ${Else}
        StrCpy $otalkDesktopChoice "0"
      ${EndIf}

      ${NSD_GetState} $otalkStartMenuCheck $0
      ${If} $0 == ${BST_CHECKED}
        StrCpy $otalkStartMenuChoice "1"
      ${Else}
        StrCpy $otalkStartMenuChoice "0"
      ${EndIf}
    FunctionEnd

    Page custom OtalkExtrasCreate OtalkExtrasLeave
  !macroend

  ; electron-builder always creates the configured shortcuts; drop the ones
  ; the user unchecked right after install. Keep the finish-page launcher
  ; valid even when the Start menu shortcut is removed.
  !macro customInstall
    ${If} $otalkDesktopChoice != "1"
      Delete "$newDesktopLink"
    ${EndIf}
    ${If} $otalkStartMenuChoice != "1"
      Delete "$newStartMenuLink"
      StrCpy $launchLink "$appExe"
    ${EndIf}
  !macroend

!endif
