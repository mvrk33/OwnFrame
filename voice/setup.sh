#!/bin/bash
# Sets up Maya 2 in Ubuntu, in ~/pip-voice. Needs no password. Safe to run again: it only does what is missing.
set -e
V="$HOME/pip-voice"; mkdir -p "$V/bin"; cd "$V"
CODE=c6b376868e268551d065c4206193e96257bef4a1   # github.com/MayaResearch/maya2-native
MODEL=87a83efdd6551e038246b6b37836a6264713eec3  # huggingface.co/maya-research/maya2-native
if [ ! -f venv/bin/activate ]; then
  echo '  Making a separate Python...'
  curl -sSfLo virtualenv.pyz https://bootstrap.pypa.io/virtualenv.pyz; python3 virtualenv.pyz -q venv
fi
. venv/bin/activate
echo '  Getting the voice software (about 3 GB the first time)...'
pip install -q --disable-pip-version-check "maya3[server] @ git+https://github.com/MayaResearch/maya2-native@$CODE" soundfile imageio-ffmpeg ziglang --extra-index-url https://download.pytorch.org/whl/cu128
# Maya builds its graphics code on the first start. That needs a compiler and Python's own build files.
cat > bin/cc <<'W'
#!/bin/sh
exec "$HOME/pip-voice/venv/bin/python" -m ziglang cc ${PIP_PY_INCLUDE:+-I"$PIP_PY_INCLUDE" -I"$PIP_PY_INCLUDE/python3.12"} "$@"
W
chmod +x bin/cc
if [ ! -f headers/usr/include/python3.12/Python.h ]; then
  mkdir -p headers; (cd headers && apt-get download libpython3.12-dev >/dev/null && dpkg -x libpython3.12-dev*.deb . && rm -f ./*.deb)
fi
echo '  Getting Maya 2 (about 5 GB the first time)...'
python - "$MODEL" <<'P'
import sys
from huggingface_hub import snapshot_download
snapshot_download('maya-research/maya2-native', revision=sys.argv[1], ignore_patterns=['samples/*', '*.mp4', '*.png'])
snapshot_download('kyutai/mimi')
snapshot_download('speechbrain/spkrec-ecapa-voxceleb')
P
touch ready; echo '  The voice is ready.'
