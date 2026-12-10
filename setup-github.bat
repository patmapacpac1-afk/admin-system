@echo off
setlocal EnableDelayedExpansion
title GitHub Setup - Water Meter Subscriber System
cd /d "%~dp0"

echo =====================================================
echo    GITHUB SETUP  -  Water Meter Subscriber System
echo =====================================================
echo.

rem ---------- 1. Is this the right folder? ----------
if not exist index.html (
  echo [X] index.html was not found in this folder.
  echo     Put this file inside your water-system folder, next to index.html, then run it again.
  pause
  exit /b 1
)

rem ---------- 2. Is Git installed? ----------
where git >nul 2>nul
if errorlevel 1 (
  echo [X] Git is not installed on this computer.
  echo     I will open the download page. Install it with the default options,
  echo     then double-click this file again.
  start https://git-scm.com/download/win
  pause
  exit /b 1
)
echo [OK] Git is installed.

rem ---------- 3. Your name and email for commits ----------
set "GNAME="
set "GMAIL="
for /f "delims=" %%a in ('git config --global user.name 2^>nul') do set "GNAME=%%a"
for /f "delims=" %%a in ('git config --global user.email 2^>nul') do set "GMAIL=%%a"
if not defined GNAME set /p GNAME=Your name, for example Juan Dela Cruz: 
if not defined GMAIL set /p GMAIL=Your GitHub email: 
git config --global user.name "!GNAME!"
git config --global user.email "!GMAIL!"
echo [OK] Commits will be saved as !GNAME!.

rem ---------- 4. Create the repository on this computer ----------
if not exist .git (
  git init -b main >nul 2>nul
  if errorlevel 1 (
    git init >nul
    git branch -M main
  )
  echo [OK] Local repository created.
) else (
  echo [OK] Local repository already exists.
)

rem ---------- 5. .gitignore - keeps personal data OUT of GitHub ----------
if not exist .gitignore (
  > .gitignore echo # Backups and exports can contain personal data. Never upload them.
  >> .gitignore echo *BACKUP*.json
  >> .gitignore echo *backup*.json
  >> .gitignore echo water-meter-subscribers-*.json
  >> .gitignore echo water-meter-subscribers-*.csv
  >> .gitignore echo municipal-subscribers-*.csv
  >> .gitignore echo municipal-subscribers-*.json
  >> .gitignore echo *.xlsx
  >> .gitignore echo *.bak
  >> .gitignore echo Thumbs.db
  >> .gitignore echo .DS_Store
  echo [OK] .gitignore created. Backup files and Excel files will NOT be uploaded.
)

rem ---------- 6. README ----------
if not exist README.md (
  > README.md echo # Water Meter Subscriber System
  >> README.md echo.
  >> README.md echo Office of the Administrator - Waterworks.
  >> README.md echo.
  >> README.md echo Pages: index.html for Water Meter Subscribers and Complaints, municipal.html for Municipal Subscribers and Register Cards, inventory.html for Inventory.
  >> README.md echo.
  >> README.md echo All data is saved in the browser of each computer. It is not stored in this repository. Use the Full Backup button to save your data.
  echo [OK] README.md created.
)

rem ---------- 7. First commit ----------
git add -A
git diff --cached --quiet
if errorlevel 1 (
  git commit -m "Water Meter Subscriber System" >nul
  echo [OK] Files saved in the first commit.
) else (
  echo [OK] Nothing new to commit.
)

echo.
echo -----------------------------------------------------
echo  How do you want to connect to GitHub?
echo.
echo    [1] Create the repository for me   needs GitHub CLI
echo    [2] I already made an EMPTY repository on github.com
echo -----------------------------------------------------
set "CH="
set /p CH=Type 1 or 2 then press Enter: 
if "!CH!"=="1" goto :auto
if "!CH!"=="2" goto :manual
echo Please run this file again and type 1 or 2.
pause
exit /b 1

:auto
where gh >nul 2>nul
if errorlevel 1 (
  echo.
  echo [X] GitHub CLI is not installed.
  echo     Install it from https://cli.github.com then run this file again,
  echo     or run it again and choose option 2.
  start https://cli.github.com
  pause
  exit /b 1
)
gh auth status >nul 2>nul
if errorlevel 1 (
  echo.
  echo You need to log in to GitHub first. Follow the steps that appear.
  gh auth login
)
set "RNAME="
set /p RNAME=Repository name, for example water-system: 
if "!RNAME!"=="" set "RNAME=water-system"
set "VIS=--private"
set "PUB="
set /p PUB=Make it PUBLIC? Type Y for public or press Enter for private: 
if /i "!PUB!"=="Y" set "VIS=--public"
gh repo create "!RNAME!" !VIS! --source=. --remote=origin --push
if errorlevel 1 goto :failed
goto :done

:manual
echo.
echo 1. Go to https://github.com/new
echo 2. Type a name, for example water-system. Do NOT tick README or .gitignore.
echo 3. Click Create repository, then copy the address that looks like
echo    https://github.com/YOURNAME/water-system.git
echo.
set "URL="
set /p URL=Paste the repository address here and press Enter: 
if "!URL!"=="" (
  echo No address typed.
  pause
  exit /b 1
)
git remote remove origin >nul 2>nul
git remote add origin "!URL!"
git branch -M main
echo.
echo Uploading... a GitHub login window may open. Sign in and allow it.
git push -u origin main
if errorlevel 1 goto :failed
goto :done

:failed
echo.
echo [X] The upload did not finish. Common reasons:
echo     - The address is wrong. Check it on github.com.
echo     - The repository is not empty. Create a new empty one without README.
echo     - You were not logged in. Run this file again and sign in when asked.
pause
exit /b 1

:done
echo.
echo =====================================================
echo  DONE! Your system is now on GitHub.
echo =====================================================
echo.
echo  Next time you change something, double-click update-github.bat
echo.
echo  OPTIONAL - put it online with GitHub Pages:
echo   Repository  Settings  Pages  Branch main  folder root  Save
echo   Address will be https://YOURNAME.github.io/REPOSITORY/
echo.
echo  IMPORTANT: your data is saved inside the browser, not in GitHub.
echo  On a new address or computer the system starts empty.
echo  Use Full Backup on the old one, then Restore Full Backup on the new one.
echo.
pause
