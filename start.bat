
@echo off
title NovaProxy - Fix Git and Upload
color 0B

cd /d "%~dp0"

echo Setting Git identity...
git config --global user.name "NovaProxy"
git config --global user.email "smithcdisme@gmail.com"

echo.
echo Adding project files...
git add .

echo.
echo Creating commit...
git commit -m "Initial NovaProxy deployment"

echo.
echo Uploading to GitHub...
git branch -M main
git push -u origin main

echo.
echo Finished. Check for errors above.
pause
