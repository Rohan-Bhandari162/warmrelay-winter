@echo off
setlocal
cd /d "%~dp0.."
set "AWS_REGION=ap-south-1"
set "AWS_PROFILE=warmrelay"
set "AWS_PAGER="
set "CLI=aws"
if exist ".tools\cli\SourceDir\Amazon\AWSCLIV2\aws.exe" set "CLI=.tools\cli\SourceDir\Amazon\AWSCLIV2\aws.exe"
echo WarmRelay - AWS Mumbai - stack warmrelay-winter
echo This publishes a public website. AWS usage can incur charges.
"%CLI%" --version || goto failed
"%CLI%" sts get-caller-identity >nul 2>nul
if errorlevel 1 (
  echo Sign in to the intended deployment account in your browser.
  "%CLI%" login --profile warmrelay --region ap-south-1 || goto failed
)
if not exist node_modules\fflate (
  call npm ci || goto failed
)
call npm test || goto failed
call npm run build:aws || goto failed
call npm run deploy:aws || goto failed
echo Deployment verified. Use the Amplify link printed above.
pause
exit /b 0
:failed
echo Deployment did not finish. See cloud/README.md for recovery.
pause
exit /b 1
