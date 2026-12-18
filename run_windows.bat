@echo off
cd /d "%~dp0"
title CentAccess AI Studio (Port 8000)

if not exist ".venv\Scripts\python.exe" (
    echo [INFO] Creating Python virtual environment...
    py -3.11 -m venv .venv 2>nul || python -m venv .venv
    if errorlevel 1 (
        echo [ERROR] Python 3.11 not found. Please install Python 3.11 and add to PATH.
        pause
        exit /b 1
    )
    call ".venv\Scripts\activate.bat"
    python -m pip install --upgrade pip
    pip install -r requirements.txt
    echo [INFO] Installing PyTorch CUDA 12.4 and Local TTS...
    pip install torch torchaudio --index-url https://download.pytorch.org/whl/cu124
    pip install -r requirements-local-tts.txt
    pip install --upgrade nvidia-cudnn-cu12 nvidia-cublas-cu12
) else (
    call ".venv\Scripts\activate.bat"
)

if not exist ".venv\Lib\site-packages\nvidia\cudnn\bin" (
    echo [INFO] Installing NVIDIA cuDNN / cuBLAS runtime DLLs...
    pip install --upgrade nvidia-cudnn-cu12 nvidia-cublas-cu12
)

set "PATH=%CD%\.venv\Lib\site-packages\nvidia\cudnn\bin;%CD%\.venv\Lib\site-packages\nvidia\cublas\bin;%PATH%"

echo [INFO] Starting CentAccess AI Studio on http://0.0.0.0:8000 ...
python -c "import asyncio, uvicorn; cfg = uvicorn.Config('app.main:app', host='0.0.0.0', port=8000); srv = uvicorn.Server(cfg); r = asyncio.Runner(loop_factory=asyncio.SelectorEventLoop); r.run(srv.serve())"
pause
