"""Runs Maya 2 (maya-research/maya2-native, Apache-2.0) in its own process, so closing it gives all graphics memory back."""
import copy
import gc
import os
import types


def _fit_8gb(torch):
    """Maya copies its depth decoder on the graphics card in full size before shrinking it, which needs over 9 GB for a moment.
    Doing that in normal memory avoids the peak. The engine throws the originals of HEAVY away right afterwards."""
    import serve.fast_depth as fast_depth
    heavy = ('groups', 'cross', 'heads', 'code_lo', 'code_up', 'in_proj', 'level_emb', 'norm')

    def light_copy(m):
        for name in heavy:
            x = getattr(m, name, None)
            if isinstance(x, torch.nn.Module):
                x.cpu()
            elif isinstance(x, torch.Tensor):
                x.data = x.data.cpu()
        gc.collect()
        torch.cuda.empty_cache()
        return copy.deepcopy(m).half().to('cuda')
    fast_depth.copy = types.SimpleNamespace(deepcopy=light_copy)


def run(pipe):
    """Answers (text, voice, mood tag, seed) with a wav file as bytes, or with the error as text."""
    import io
    import soundfile as sf
    import torch
    from maya3 import Maya3TTS
    _fit_8gb(torch)
    tts = Maya3TTS.from_pretrained(os.environ.get('MAYA_MODEL', 'maya-research/maya2-native'), max_seats=1, capacity=1024)
    pipe.send('ready')
    while True:
        text, voice, tag, seed = pipe.recv()
        try:
            audio = tts.generate(f'[{tag}] {text}' if tag else text, lang='te', voice=voice, normalize=True, seed=seed)
            out = io.BytesIO()
            sf.write(out, audio, 24000, format='WAV')
            pipe.send(out.getvalue())
        except Exception as e:  # one bad sentence must not end the voice
            pipe.send(f'{type(e).__name__}: {e}')
