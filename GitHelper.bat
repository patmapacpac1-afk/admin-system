@echo off
setlocal EnableExtensions
title Git Helper - Mogpog Admin System
cd /d "%~dp0"

git --version >nul 2>&1
if errorlevel 1 goto no_git
git rev-parse --is-inside-work-tree >nul 2>&1
if errorlevel 1 goto no_repo

rem Keep this helper file out of uploads (local-only rule, never pushed).
if not exist ".git\info" mkdir ".git\info"
findstr /x /c:"GitHelper.bat" ".git\info\exclude" >nul 2>&1
if errorlevel 1 echo GitHelper.bat>>".git\info\exclude"
rem The rule above only works for files GitHub is not already keeping.
rem Offer to stop uploading it, only when there are no other edits.
call :check_dirty
if "%DIRTY%"=="1" goto menu
git ls-files --error-unmatch GitHelper.bat >nul 2>&1
if not errorlevel 1 call :untrack_self

:menu
cls
call :get_branch
echo ==============================================================
echo   GIT HELPER  -  Mogpog Admin System
echo ==============================================================
echo   You are working on branch:  %BRANCH%
if /i "%BRANCH%"=="main" echo   NOTE: main is the LIVE website. Be careful here.
echo --------------------------------------------------------------
echo   1  See what I changed
echo        Shows which files you edited. Changes nothing. Safe.
echo   2  Save and upload my work
echo        Saves your edits with a short note, sends them to GitHub.
echo   3  Get latest from GitHub
echo        Downloads work others uploaded. Do this before editing.
echo   4  Make a new branch
echo        A separate copy to try things without touching the site.
echo   5  Switch branch
echo        Moves you to a different branch.
echo   6  Merge a branch
echo        Brings finished work from another branch into this one.
echo   7  Undo my last saved change
echo        Cancels the latest save. Safe, nothing is deleted.
echo   8  See recent history
echo        Lists the last 10 saves. Changes nothing.
echo   9  What do these words mean?
echo        Plain-English dictionary: branch, merge, push, and more.
echo   P  Apply a patch or tarball
echo        Applies a .patch/.diff or .tar.gz file you were given.
echo   0  Exit
echo --------------------------------------------------------------
choice /c 1234567890P /n /m "Press a key: "
set "R=%errorlevel%"
if "%R%"=="1" goto do_status
if "%R%"=="2" goto do_push
if "%R%"=="3" goto do_pull
if "%R%"=="4" goto do_newbranch
if "%R%"=="5" goto do_switch
if "%R%"=="6" goto do_merge
if "%R%"=="7" goto do_undo
if "%R%"=="8" goto do_history
if "%R%"=="9" goto do_words
if "%R%"=="10" goto bye
if "%R%"=="11" goto do_apply
goto menu

:: ------------------------------------------------------------
:: 1  SEE WHAT I CHANGED
:: ------------------------------------------------------------
:do_status
cls
call :get_branch
echo SEE WHAT I CHANGED  -  branch: %BRANCH%
echo.
call :check_dirty
if "%DIRTY%"=="0" goto status_clean
echo Files changed since your last save:
echo.
git status -s
echo.
echo   M = changed file     A or ?? = new file     D = deleted file
goto status_ahead
:status_clean
echo No new edits. Everything is saved.
:status_ahead
call :calc_ahead
if "%AHEAD%"=="0" goto back
echo.
if "%AHEAD%"=="-1" echo This branch is not on GitHub yet. Use option 2 to upload it.
if not "%AHEAD%"=="-1" echo You have saved work that is not on GitHub yet. Use option 2.
goto back

:: ------------------------------------------------------------
:: 2  SAVE AND UPLOAD MY WORK
:: ------------------------------------------------------------
:do_push
cls
call :get_branch
echo SAVE AND UPLOAD MY WORK  -  branch: %BRANCH%
echo.
call :check_dirty
if "%DIRTY%"=="1" goto push_dirty
call :calc_ahead
if "%AHEAD%"=="0" goto push_nothing
echo You have no new edits, but this branch has saved work that is
echo not on GitHub yet.
echo.
if /i "%BRANCH%"=="main" call :warn_main
choice /c YN /n /m "Upload it now? (Y = yes, N = cancel): "
if errorlevel 2 goto cancelled
echo.
echo Getting any new work from GitHub first...
call :pull_if_tracking
if errorlevel 1 goto pull_fail
goto push_now

:push_nothing
echo Nothing to upload. No new edits, and everything saved is
echo already on GitHub.
goto back

:push_dirty
echo These files will be saved and uploaded:
echo.
git status -s
echo.
echo   M = changed file     A or ?? = new file     D = deleted file
echo.
set "IDX=0"
for /f "delims=" %%a in ('git status --porcelain -- index.html 2^>nul') do set "IDX=1"
if "%IDX%"=="1" call :warn_index
if /i "%BRANCH%"=="main" call :warn_main
echo Describe what you changed in a few words.
echo Example: Added new agenda page
echo.
set "MSG="
set /p "MSG=Short description (Enter = automatic): "
if not defined MSG goto msg_default
set "MSG=%MSG:"=%"
if defined MSG goto msg_done
:msg_default
set "MSG=Update %date% %time%"
:msg_done
echo.
choice /c YN /n /m "Save and upload now? (Y = yes, N = cancel): "
if errorlevel 2 goto cancelled
call :ensure_identity
echo.
echo Step 1 of 3: saving your changes...
git add -A
if errorlevel 1 goto git_fail
call :write_msg
git commit -F "%TEMP%\githelper_msg.txt"
if errorlevel 1 goto git_fail
del "%TEMP%\githelper_msg.txt" >nul 2>&1
echo.
echo Step 2 of 3: getting any new work from GitHub...
call :pull_if_tracking
if errorlevel 1 goto pull_fail

:push_now
echo.
echo Uploading to GitHub...
git push -u origin HEAD
if errorlevel 1 goto push_fail
echo.
echo DONE. Your work is on GitHub.
if /i "%BRANCH%"=="main" echo The live site updates in 1 to 2 minutes. Refresh with Ctrl+Shift+R.
goto back

:push_fail
echo.
echo The upload did not work. Your work is SAFE and saved on this
echo computer. Common reasons: no internet, not signed in to GitHub,
echo or someone uploaded first (try option 3, then option 2 again).
echo Take a screenshot of this window and ask for help.
goto back

:: ------------------------------------------------------------
:: 3  GET LATEST FROM GITHUB
:: ------------------------------------------------------------
:do_pull
cls
call :get_branch
echo GET LATEST FROM GITHUB  -  branch: %BRANCH%
echo.
call :has_upstream
if errorlevel 1 goto pull_no_remote
call :check_dirty
if "%DIRTY%"=="1" echo NOTE: You have unsaved edits. Safest is to save them first (option 2).
echo.
echo Downloading...
git pull --no-rebase --no-edit
if errorlevel 1 goto pull_fail
echo.
echo Done. You have the newest version of this branch.
goto back

:pull_no_remote
echo This branch exists only on your computer. It is not on GitHub
echo yet, so there is nothing to download. Use option 2 to upload it.
goto back

:pull_fail
git merge --abort >nul 2>&1
echo.
echo Could not combine your work with the newest GitHub version.
echo Your work is SAFE on this computer. Nothing was lost.
echo Take a screenshot of this window and ask for help.
goto back

:: ------------------------------------------------------------
:: 4  MAKE A NEW BRANCH
:: ------------------------------------------------------------
:do_newbranch
cls
call :get_branch
echo MAKE A NEW BRANCH
echo.
echo A branch is a separate copy of the work. You can try things there
echo without touching the live website. The new branch starts from
echo where you are now: %BRANCH%
echo Unsaved edits come with you to the new branch.
echo.
echo Use letters, numbers, dash or underscore. Example: new-agenda-page
echo.
set "NEWB="
set /p "NEWB=New branch name (Enter = cancel): "
if not defined NEWB goto cancelled
set "NEWB=%NEWB:"=%"
set "NEWB=%NEWB: =-%"
if not defined NEWB goto nb_badname
set "NOBANG=%NEWB:!=%"
if not "%NOBANG%"=="%NEWB%" goto nb_badname
call :validate_name
if errorlevel 1 goto nb_badname
git check-ref-format --branch "%NEWB%" >nul 2>&1
if errorlevel 1 goto nb_badname
git show-ref --verify --quiet "refs/heads/%NEWB%"
if not errorlevel 1 goto nb_exists
git checkout -b "%NEWB%"
if errorlevel 1 goto git_fail
echo.
echo Done. You are now on branch: %NEWB%
echo Your edits here will not touch main until you merge (option 6).
echo When ready, use option 2 to upload this branch to GitHub.
goto back

:nb_badname
echo.
echo That name will not work. Use only letters, numbers, dash,
echo underscore. Example: new-agenda-page
goto back

:nb_exists
echo.
echo A branch with that name already exists. Pick another name,
echo or use option 5 to switch to it.
goto back

:: ------------------------------------------------------------
:: 5  SWITCH BRANCH
:: ------------------------------------------------------------
:do_switch
cls
call :get_branch
echo SWITCH BRANCH  -  you are on: %BRANCH%
echo.
call :check_dirty
if "%DIRTY%"=="1" goto switch_dirty
git fetch --prune >nul 2>&1
echo Branches:
echo.
git --no-pager branch -a
echo.
echo Lines starting with remotes/origin are on GitHub only.
echo For those, type just the part after origin/
echo.
set "SW="
set /p "SW=Branch to switch to (Enter = cancel): "
if not defined SW goto cancelled
set "SW=%SW:"=%"
if not defined SW goto cancelled
git checkout "%SW%"
if errorlevel 1 goto git_fail
echo.
echo Done. Tip: use option 3 now to get the newest version.
goto back

:switch_dirty
echo You have unsaved edits. Save them first with option 2,
echo then switch. This keeps your work from getting mixed up.
goto back

:: ------------------------------------------------------------
:: 6  MERGE A BRANCH
:: ------------------------------------------------------------
:do_merge
cls
call :get_branch
echo MERGE A BRANCH
echo.
echo Merging copies the finished work from ANOTHER branch INTO the
echo branch you are on now: %BRANCH%
echo Usual way: switch to main (option 5), then merge your branch.
echo.
call :check_dirty
if "%DIRTY%"=="1" goto merge_dirty
git fetch --prune >nul 2>&1
call :pull_if_tracking
if errorlevel 1 goto pull_fail
echo Branches on this computer:
echo.
git --no-pager branch
echo.
set "SRC="
set /p "SRC=Branch to bring in (Enter = cancel): "
if not defined SRC goto cancelled
set "SRC=%SRC:"=%"
if not defined SRC goto cancelled
if /i "%SRC%"=="%BRANCH%" goto merge_same
git show-ref --verify --quiet "refs/heads/%SRC%"
if errorlevel 1 goto merge_missing
echo.
echo This will bring "%SRC%" into "%BRANCH%".
echo.
choice /c YN /n /m "Merge now? (Y = yes, N = cancel): "
if errorlevel 2 goto cancelled
call :ensure_identity
git merge --no-edit "%SRC%"
if errorlevel 1 goto merge_fail
echo.
echo Merge finished. It exists only on your computer until you upload.
echo.
if /i "%BRANCH%"=="main" call :warn_main
choice /c YN /n /m "Upload to GitHub now? (Y = yes, N = later): "
if errorlevel 2 goto upload_later
goto push_now

:upload_later
echo.
echo OK. When ready, use option 2 to upload.
goto back

:merge_dirty
echo You have unsaved edits. Save them first with option 2,
echo then merge.
goto back

:merge_same
echo.
echo That is the branch you are already on. Pick a different one.
goto back

:merge_missing
echo.
echo No branch with that name on this computer. Check the spelling.
echo If it is only on GitHub, use option 5 to switch to it once first.
goto back

:merge_fail
git merge --abort >nul 2>&1
echo.
echo Git could not combine the two branches by itself. Most likely
echo both changed the same part of the same file (a conflict).
echo The merge was cancelled. Nothing is broken, your work is unchanged.
echo Take a screenshot of this window and ask for help.
goto back

:: ------------------------------------------------------------
:: 7  UNDO MY LAST SAVED CHANGE
:: ------------------------------------------------------------
:do_undo
cls
call :get_branch
echo UNDO MY LAST SAVED CHANGE  -  branch: %BRANCH%
echo.
echo This adds a NEW save that cancels the most recent one.
echo Nothing is deleted from history, so it is safe. If that change
echo is already on GitHub, upload the undo too (it asks you after).
echo.
call :check_dirty
if "%DIRTY%"=="1" goto undo_dirty
echo The most recent save on this branch is:
echo.
git --no-pager log -1 --format="  %%h  %%ad  %%s" --date=short
echo.
choice /c YN /n /m "Undo exactly this one? (Y = yes, N = cancel): "
if errorlevel 2 goto cancelled
call :ensure_identity
git revert HEAD --no-edit
if errorlevel 1 goto undo_fail
echo.
echo Undo saved on your computer.
echo.
if /i "%BRANCH%"=="main" call :warn_main
choice /c YN /n /m "Upload the undo to GitHub now? (Y = yes, N = later): "
if errorlevel 2 goto upload_later
goto push_now

:undo_dirty
echo You have unsaved edits. Save them first with option 2,
echo then try the undo.
goto back

:undo_fail
git revert --abort >nul 2>&1
echo.
echo This change could not be undone automatically. It may be a
echo merge, or it overlaps with later work. Nothing was changed.
echo Take a screenshot of this window and ask for help.
goto back

:: ------------------------------------------------------------
:: 8  SEE RECENT HISTORY
:: ------------------------------------------------------------
:do_history
cls
call :get_branch
echo RECENT HISTORY  -  branch: %BRANCH%
echo Each line: short ID, date, and the note written for that save.
echo.
git --no-pager log -10 --format="  %%h  %%ad  %%s" --date=short
goto back

:: ------------------------------------------------------------
:: 9  WORDS EXPLAINED
:: ------------------------------------------------------------
:do_words
cls
echo WHAT DO THESE WORDS MEAN?
echo --------------------------------------------------------------
echo  Repository   The project folder. Git tracks every change in it,
echo               and a copy lives on GitHub.
echo  Branch       A separate copy of the work. Try things there
echo               without breaking the main one.
echo  main         The main branch. For this project it is the LIVE
echo               website. Treat it carefully.
echo  Save         Git calls it a commit. A saved snapshot with a
echo               short note about what changed.
echo  Upload       Git calls it push. Sends your saves to GitHub.
echo  Download     Git calls it pull. Gets other people's saves.
echo  Merge        Combine one branch into another.
echo  Conflict     Two people changed the same line. Git cannot pick
echo               alone, so it stops. Ask for help.
echo  Undo         Git calls it revert. Adds a save that cancels an
echo               earlier one. History is kept.
echo  Patch        A small file listing exact edits to make. Its name
echo               ends in .patch or .diff.
echo  Tarball      One file bundling many files (.tar.gz). It is
echo               unpacked into this folder.
echo --------------------------------------------------------------
echo  Safe routine:  3 (get latest)  then edit  then 4 (new branch)
echo                 then 2 (upload)  then 6 (merge into main)
echo --------------------------------------------------------------
goto back

:: ------------------------------------------------------------
:: P  APPLY A PATCH OR TARBALL
:: ------------------------------------------------------------
:do_apply
cls
call :get_branch
echo APPLY A PATCH OR TARBALL  -  branch: %BRANCH%
echo.
echo   Patch     A .patch or .diff file. A list of edits to make.
echo   Tarball   A .tar.gz, .tgz or .tar file. A bundle of files that
echo             is unpacked here. Same-name files are replaced.
echo.
call :check_dirty
if "%DIRTY%"=="1" goto apply_dirty
if /i "%BRANCH%"=="main" call :warn_main
echo Drag the file into this window, or paste its full path.
echo.
set "PF="
set /p "PF=File (Enter = cancel): "
if not defined PF goto cancelled
set "PF=%PF:"=%"
if not defined PF goto cancelled
if not exist "%PF%" goto apply_nofile
if exist "%PF%\" goto apply_nofile
for %%f in ("%PF%") do set "PF=%%~ff"
for %%f in ("%PF%") do set "PFNAME=%%~nxf"
set "KIND="
echo %PFNAME%| findstr /i /e /c:".patch" /c:".diff" >nul && set "KIND=patch"
echo %PFNAME%| findstr /i /e /c:".tar.gz" /c:".tgz" /c:".tar" >nul && set "KIND=tar"
if not defined KIND goto apply_badtype
set "MAIL=0"
set "OLDHEAD="
for /f %%h in ('git rev-parse HEAD 2^>nul') do set "OLDHEAD=%%h"
if not defined OLDHEAD goto git_fail
if "%KIND%"=="tar" goto apply_tar

:apply_patch
findstr /b /r /c:"From [0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f]" "%PF%" >nul 2>&1
if not errorlevel 1 set "MAIL=1"
if "%MAIL%"=="1" goto apply_mail
echo.
echo Checking that the patch fits. Nothing is changed yet...
set "AFLAGS="
git apply --check "%PF%" >nul 2>&1
if not errorlevel 1 goto apply_patch_go
set "AFLAGS=--ignore-whitespace"
git apply --check %AFLAGS% "%PF%" >nul 2>&1
if errorlevel 1 goto apply_patch_bad

:apply_patch_go
echo The patch fits. Files it will change:
echo.
git apply --stat %AFLAGS% "%PF%"
echo.
choice /c YN /n /m "Apply it now? (Y = yes, N = cancel): "
if errorlevel 2 goto cancelled
git apply %AFLAGS% "%PF%"
if errorlevel 1 goto apply_fail
goto apply_review

:apply_patch_bad
echo.
echo This patch does not fit your current files. Most likely it was
echo made from a different version of the project. Nothing was changed.
echo Try option 3 (get latest) first, or ask for a fresh patch.
goto back

:apply_mail
echo.
echo This patch carries its own save notes (made by git format-patch).
echo It will be applied as saves, one per note:
echo.
findstr /b /c:"Subject:" "%PF%"
echo.
choice /c YN /n /m "Apply it now? (Y = yes, N = cancel): "
if errorlevel 2 goto cancelled
call :ensure_identity
git am --3way "%PF%"
if errorlevel 1 goto apply_mail_fail
goto apply_review

:apply_mail_fail
git am --abort >nul 2>&1
echo.
echo This patch could not be applied. It may not match your files,
echo or it may overlap with work already here. Nothing was changed.
echo Try option 3 (get latest) first, or ask for a fresh patch.
goto back

:apply_tar
set "TAR=tar"
if exist "%SystemRoot%\System32\tar.exe" set "TAR=%SystemRoot%\System32\tar.exe"
"%TAR%" --version >nul 2>&1
if errorlevel 1 goto apply_notar
set "LIST=%TEMP%\githelper_list.txt"
"%TAR%" -tf "%PF%" >"%LIST%" 2>nul
if errorlevel 1 goto apply_tarbad
findstr /l /b /c:".git/" /c:"./.git/" "%LIST%" >nul 2>&1
if not errorlevel 1 goto apply_unsafe
findstr /l /b /c:"/" "%LIST%" >nul 2>&1
if not errorlevel 1 goto apply_unsafe
findstr /l /c:"../" "%LIST%" >nul 2>&1
if not errorlevel 1 goto apply_unsafe
findstr /l /c:"..\\" "%LIST%" >nul 2>&1
if not errorlevel 1 goto apply_unsafe
findstr /l /b /c:"\\" "%LIST%" >nul 2>&1
if not errorlevel 1 goto apply_unsafe
findstr /r /b /c:"[A-Za-z]:" "%LIST%" >nul 2>&1
if not errorlevel 1 goto apply_unsafe
findstr /l /e /c:"GitHelper.bat" "%LIST%" >nul 2>&1
if not errorlevel 1 goto apply_self
echo.
echo This tarball contains (first 30 items):
echo.
set "CNT=0"
for /f "usebackq delims=" %%a in ("%LIST%") do call :show_entry "%%a"
del "%LIST%" >nul 2>&1
if "%CNT%"=="0" goto apply_tarbad
if %CNT% GTR 30 echo   ... and more. Total items: %CNT%
echo.
echo These will be unpacked into this folder. Files with the same name
echo are replaced. You can still discard everything afterwards.
echo.
choice /c YN /n /m "Unpack now? (Y = yes, N = cancel): "
if errorlevel 2 goto cancelled
"%TAR%" -xf "%PF%"
if errorlevel 1 goto apply_fail
goto apply_review

:show_entry
set /a CNT+=1
if %CNT% LEQ 30 echo   %~1
exit /b 0

:apply_review
echo.
echo DONE. Here is what changed:
echo.
if "%MAIL%"=="1" git --no-pager log %OLDHEAD%..HEAD --format="  %%h  %%s"
if not "%MAIL%"=="1" git status -s
echo.
echo   M = changed file     A or ?? = new file     D = deleted file
echo.
choice /c YN /n /m "Keep these changes? (Y = keep, N = discard them): "
if errorlevel 2 goto apply_discard
echo.
echo Kept. They are not on GitHub yet.
echo Use option 2 to upload them, or option 1 to look at them first.
goto back

:apply_discard
call :rollback
echo.
echo Discarded. Everything is back exactly as it was before.
goto back

:apply_fail
call :rollback
echo.
echo Something went wrong while applying. Everything was put back
echo exactly as it was. Nothing was uploaded.
echo Take a screenshot of this window and ask for help.
goto back

:rollback
git reset --hard %OLDHEAD% >nul 2>&1
git clean -fd >nul 2>&1
exit /b 0

:apply_dirty
echo You have unsaved edits. Save them first with option 2,
echo then apply the patch or tarball. This keeps the two apart,
echo so you can discard the new changes cleanly if needed.
goto back

:apply_nofile
echo.
echo That file was not found. Check the path, or drag the file
echo into this window again.
goto back

:apply_badtype
echo.
echo Unknown file type. Use a .patch or .diff file, or a
echo .tar.gz, .tgz or .tar file.
goto back

:apply_notar
echo.
echo The tar tool was not found. It comes with Windows 10 and 11.
echo Update Windows, or unpack the tarball by hand instead.
goto back

:apply_tarbad
echo.
echo That tarball could not be read, or it is empty. Nothing was changed.
goto back

:apply_unsafe
del "%LIST%" >nul 2>&1
echo.
echo This tarball is not safe to unpack here. It contains git internal
echo files or paths that point outside this folder. Nothing was changed.
goto back

:apply_self
del "%LIST%" >nul 2>&1
echo.
echo This tarball contains GitHelper.bat, which is running right now.
echo Replacing it mid-run would break this window. Nothing was changed.
echo Remove GitHelper.bat from the tarball, or replace it by hand.
goto back

:: ------------------------------------------------------------
:: SHARED ENDINGS
:: ------------------------------------------------------------
:cancelled
echo.
echo Cancelled. Nothing was changed.
goto back

:git_fail
echo.
echo Something went wrong. Nothing was uploaded.
echo Take a screenshot of this window and ask for help.
goto back

:back
echo.
pause
goto menu

:bye
exit /b 0

:: ------------------------------------------------------------
:: HELPER ROUTINES
:: ------------------------------------------------------------
:get_branch
set "BRANCH="
for /f "delims=" %%b in ('git rev-parse --abbrev-ref HEAD 2^>nul') do set "BRANCH=%%b"
if not defined BRANCH set "BRANCH=unknown"
exit /b 0

:check_dirty
set "DIRTY=0"
for /f "delims=" %%a in ('git status --porcelain 2^>nul') do set "DIRTY=1"
exit /b 0

:validate_name
setlocal EnableDelayedExpansion
set "CHK=!NEWB!"
for %%c in (a b c d e f g h i j k l m n o p q r s t u v w x y z 0 1 2 3 4 5 6 7 8 9 - _ . /) do set "CHK=!CHK:%%c=!"
if defined CHK goto vn_bad
endlocal
exit /b 0
:vn_bad
endlocal
exit /b 1

:has_upstream
git rev-parse --abbrev-ref --symbolic-full-name @{u} >nul 2>&1
exit /b %errorlevel%

:calc_ahead
set "AHEAD=-1"
call :has_upstream
if errorlevel 1 exit /b 0
set "AHEAD=0"
for /f %%n in ('git rev-list --count @{u}..HEAD 2^>nul') do set "AHEAD=%%n"
exit /b 0

:pull_if_tracking
call :has_upstream
if errorlevel 1 exit /b 0
git pull --no-rebase --no-edit
exit /b %errorlevel%

:ensure_identity
set "NEEDID=0"
git config user.name >nul 2>&1
if errorlevel 1 set "NEEDID=1"
git config user.email >nul 2>&1
if errorlevel 1 set "NEEDID=1"
if "%NEEDID%"=="0" exit /b 0
echo.
echo Git needs your name and email to sign your saves.
echo Use the same email as your GitHub account. Asked only once.
echo.
set "GN="
set "GE="
set /p "GN=Your name: "
set /p "GE=Your email: "
set "GN=%GN:"=%"
set "GE=%GE:"=%"
git config user.name "%GN%"
git config user.email "%GE%"
exit /b 0

:write_msg
rem Delayed expansion prints the note exactly as typed, symbols included.
setlocal EnableDelayedExpansion
>"%TEMP%\githelper_msg.txt" echo(!MSG!
endlocal
exit /b 0

:untrack_self
echo ************************************************************
echo   GitHelper.bat is being uploaded to GitHub with your work,
echo   so every change to this helper goes into the website's repo.
echo.
echo   Y = stop uploading it. Your copy here stays. Anyone else who
echo       downloads that change loses their copy and needs it
echo       sent to them again.
echo   N = keep uploading it. This question will come back.
echo ************************************************************
choice /c YN /n /m "Stop uploading GitHelper.bat? (Y = yes, N = no): "
if errorlevel 2 exit /b 0
call :ensure_identity
git rm --cached -q GitHelper.bat
if errorlevel 1 exit /b 0
git commit -q -m "Stop tracking GitHelper.bat (local helper)"
if errorlevel 1 git reset -q -- GitHelper.bat >nul 2>&1
echo.
echo Done. Use option 2 to send this change to GitHub.
pause
exit /b 0

:warn_index
echo ************************************************************
echo   HEADS UP: index.html is part of this upload.
echo   That file is the Dashboard home page of the live website.
echo   Only continue if you meant to change it.
echo ************************************************************
echo.
exit /b 0

:warn_main
echo ************************************************************
echo   HEADS UP: you are on main, the LIVE website.
echo   Uploading from here updates the real site in 1 to 2 minutes.
echo   Safer: make a branch (option 4), work there, then merge.
echo ************************************************************
echo.
exit /b 0

:no_git
echo Git is not installed, or Windows cannot find it.
echo Install Git for Windows from https://git-scm.com/download/win
echo then double-click this file again.
pause
exit /b 1

:no_repo
echo This file must sit inside the admin-system folder
echo (the same folder that has index.html and the css and js folders).
echo Move it there, then double-click it again.
pause
exit /b 1
