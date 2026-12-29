"""Puts speech on a video with ffmpeg."""
import re
import subprocess
import tempfile
from pathlib import Path

import imageio_ffmpeg

FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()


def _run(args):
    return subprocess.run([FFMPEG, '-hide_banner', '-nostdin', '-protocol_whitelist', 'file', *args], capture_output=True, text=True, timeout=600)


def _seconds(info):
    m = re.search(r'Duration: (\d+):(\d+):([\d.]+)', info)
    return int(m[1]) * 3600 + int(m[2]) * 60 + float(m[3]) if m else 0


def dub(video: bytes, speech: bytes, keep_sound: bool) -> bytes:
    """The video with the speech on it. When the speech is longer, the last picture stays until it is finished."""
    with tempfile.TemporaryDirectory() as d:
        src, wav, out = Path(d, 'in.mp4'), Path(d, 'speech.wav'), Path(d, 'out.mp4')
        src.write_bytes(video)
        wav.write_bytes(speech)
        info = _run(['-i', str(src)]).stderr
        length, spoken = _seconds(info), _seconds(_run(['-i', str(wav)]).stderr) + .3
        if not length or 'Video:' not in info:
            raise ValueError('not a video')
        total = max(length, spoken)
        # Copying the pictures keeps their quality. It only works for the usual format, and when nothing has to be added.
        if spoken <= length and re.search(r'Video: h264', info):
            graph, pictures = [], ['-map', '0:v:0', '-c:v', 'copy']
        else:
            graph = [f'[0:v:0]tpad=stop_mode=clone:stop_duration={max(0, spoken - length):.3f},pad=ceil(iw/2)*2:ceil(ih/2)*2[v]']
            pictures = ['-map', '[v]', '-c:v', 'libx264', '-crf', '17', '-preset', 'medium', '-pix_fmt', 'yuv420p']
        if keep_sound and 'Audio:' in info:
            graph.append('[0:a:0]volume=0.2,apad[a0];[1:a]loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000,apad[a1];[a0][a1]amix=inputs=2:duration=longest:normalize=0[a]')
        else:
            graph.append('[1:a]loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000,apad[a]')
        r = _run(['-i', str(src), '-i', str(wav), '-filter_complex', ';'.join(graph), *pictures, '-map', '[a]', '-c:a', 'aac', '-b:a', '160k',
                  '-t', f'{total:.3f}', '-map_metadata', '-1', '-movflags', '+faststart', '-y', str(out)])
        if r.returncode:
            raise RuntimeError(r.stderr[-600:])
        return out.read_bytes()
