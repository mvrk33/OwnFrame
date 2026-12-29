#!/bin/bash
# Starts the voice service inside Ubuntu. scripts/engine.ps1 calls this.
cd "$(dirname "$0")" || exit 1
V="$HOME/pip-voice"
[ -f "$V/ready" ] || { echo 'The voice is not set up. Double-click get-voice.bat.'; exit 1; }
export CC="$V/bin/cc" PIP_PY_INCLUDE="$V/headers/usr/include" LIBRARY_PATH=/usr/lib/wsl/lib TRITON_CACHE_DIR="$V/triton-cache"
export PYTORCH_CUDA_ALLOC_CONF=expandable_segments:True HF_HUB_OFFLINE=1 PYTHONDONTWRITEBYTECODE=1
exec "$V/venv/bin/python" server.py
