# Models and their licences

OwnFrame contains no models. `get-models.bat` and `get-voice.bat` download them from their makers, and each one keeps its own licence. This is a summary, not legal advice: read the linked licence before you use results commercially. Checked on 29 December 2026.

| Used for | Model | Licence |
|---|---|---|
| Edit a photo, Restore (very pixelated), Improve my words | [FLUX.3 Klein](https://huggingface.co/black-forest-labs/flux-3-image-klein) and its prompt writer, by Black Forest Labs | **FLUX Kommunity License: not open source, see below** |
| Reading words for FLUX.3 | [Qwen3-VL 4B](https://huggingface.co/Qwen/Qwen3-VL-4B-Instruct), by Qwen | Apache 2.0 |
| Quick create | [FLUX.2 Klein 4B](https://huggingface.co/black-forest-labs/FLUX.2-klein-4B), by Black Forest Labs | Apache 2.0 |
| SDXL create | [Stable Diffusion XL](https://huggingface.co/stabilityai/stable-diffusion-xl-base-1.0), by Stability AI | OpenRAIL++-M: open, with rules on harmful use |
| Photo to video, Bring a photo to life, Extend | [Wan 2.2](https://huggingface.co/Wan-AI/Wan2.2-I2V-A14B), by Alibaba, with [4-step add-ons](https://huggingface.co/lightx2v/Wan2.2-Lightning) by lightx2v | Apache 2.0 |
| The Fast video mode and the video editor's quick steps | Two add-ons from [Kijai's collection](https://huggingface.co/Kijai/WanVideo_comfy) | None stated |
| Edit a video | [Bernini-R](https://huggingface.co/ByteDance/Bernini-R), by ByteDance | Apache 2.0 |
| Enhance a video | [RelayVSR](https://huggingface.co/lightx2v/RelayVSR_X2) and [FILM](https://huggingface.co/Comfy-Org/frame_interpolation) | Apache 2.0; MIT and Apache 2.0 |
| Restore a photo | [SeedVR2](https://huggingface.co/ByteDance-Seed/SeedVR2-3B), by ByteDance | Apache 2.0 |
| Chat, Turn into Telugu | [Gemma 4 E4B](https://huggingface.co/google/gemma-4-E4B-it), by Google | Apache 2.0 |
| Telugu voices | [Maya 2 Native](https://huggingface.co/maya-research/maya2-native), by Maya Research | Apache 2.0 |
| Talking photo | [InfiniteTalk](https://huggingface.co/MeiGen-AI/InfiniteTalk), by MeiGen, on [Wan 2.1](https://huggingface.co/Wan-AI/Wan2.1-I2V-14B-480P), by Alibaba | Apache 2.0 |
| Talking photo: quick steps and listening to speech | An add-on and a speech model from [Kijai's collection](https://huggingface.co/Kijai) | None stated |
| Parts of the voice | [Mimi](https://huggingface.co/kyutai/mimi), by Kyutai, and [ECAPA-TDNN](https://huggingface.co/speechbrain/spkrec-ecapa-voxceleb), by SpeechBrain | CC BY 4.0; Apache 2.0 |

## FLUX.3 Klein
Its weights are free to download after accepting the terms, but the [licence](https://huggingface.co/black-forest-labs/flux-3-image-klein/blob/main/LICENSE.md) has limits. In short:

- Personal, non-commercial use is allowed.
- Commercial use of the pictures is allowed for people and companies with less than US$5 million revenue a year, if they filter or review content and say that results are AI-made where the law asks for it.
- The rules in `lib/safety.js` help with that filtering. They are basic and do not replace looking at the results.

Everything it does could move to another model by changing `config/models.json` and the features that use it.

## Programs
[ComfyUI](https://github.com/comfyanonymous/ComfyUI) runs the models and is GPL-3.0. It is installed separately; OwnFrame only talks to it over the network. The voice service uses [ffmpeg](https://ffmpeg.org/legal.html) through imageio-ffmpeg.
