@echo off
setlocal
cd /d "%~dp0"
title PodoGestor Pro V4
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js nao encontrado. Instale Node.js 22 LTS.
  pause
  exit /b 1
)
where npm >nul 2>nul
if errorlevel 1 (
  echo npm nao encontrado. Reinstale o Node.js com npm.
  pause
  exit /b 1
)
if not exist ".env" (
  copy /y ".env.example" ".env" >nul
  echo Arquivo .env criado. Informe o host, usuario, senha e banco MySQL; salve o arquivo.
  echo Se a tabela usuarios estiver vazia, informe a senha inicial do administrador.
  start "" /wait notepad.exe "%CD%\.env"
)
if not exist "node_modules\mysql2\package.json" goto install
if not exist "node_modules\express\package.json" goto install
if not exist "node_modules\dotenv\package.json" goto install
if not exist "node_modules\csv-parse\package.json" goto install
goto run
:install
echo Instalando dependencias...
call npm ci --include=dev --no-audit --no-fund
if errorlevel 1 (
  echo Falha ao instalar dependencias. Confira a internet e tente novamente.
  pause
  exit /b 1
)
:run
echo.
echo NAO feche esta janela enquanto estiver usando o PodoGestor.
echo O endereco da aplicacao sera exibido abaixo.
node server.js --open
echo.
echo Servidor encerrado. Confira as mensagens acima.
pause
