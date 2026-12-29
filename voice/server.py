"""The voice service of OwnFrame. It listens on this computer only and holds nothing after a request is answered.

GET  /health     {"loaded": bool}
POST /voiceover  form: spec (JSON: text, voice, mood, seed, keepSound) and video -> the new video
POST /speak      JSON: text, voice, mood, seed -> the speech as wav, with a second of silence at the end
POST /unload     closes Maya, which frees the graphics card
"""
import asyncio
import io
import json
import multiprocessing as mp
import time
import wave

from aiohttp import web

from dub import dub
from speaker import run

IDLE = 180  # seconds without work before Maya is closed
ctx = mp.get_context('spawn')
state = {'process': None, 'pipe': None, 'used': 0.0}
lock = asyncio.Lock()


def unload():
    if state['process']:
        state['process'].kill()
        state['process'].join()
    state.update(process=None, pipe=None)


def wait_for(pipe, process, seconds):
    end = time.time() + seconds
    while time.time() < end:
        if pipe.poll(1):
            return pipe.recv()
        if not process.is_alive():
            break
    raise RuntimeError('the voice stopped')


def speak(spec):
    if not (state['process'] and state['process'].is_alive()):
        unload()
        ours, theirs = ctx.Pipe()
        p = ctx.Process(target=run, args=(theirs,), daemon=True)
        p.start()
        state.update(process=p, pipe=ours)
        wait_for(ours, p, 300)
    state['pipe'].send((spec['text'], spec['voice'], spec.get('mood') or '', int(spec.get('seed', 0)) % 2**31))
    answer = wait_for(state['pipe'], state['process'], 300)
    if isinstance(answer, str):
        raise RuntimeError(answer)
    return answer


async def spoken(spec):
    """The speech, or an answer that says what went wrong."""
    async with lock:
        try:
            return await asyncio.to_thread(speak, spec)
        except (RuntimeError, EOFError, OSError) as e:
            unload()
            print('[voice]', e, flush=True)
            return web.json_response({'error': 'out of memory' if 'memory' in str(e) else 'voice'}, status=500)
        finally:
            state['used'] = time.time()


async def only_speech(request):
    speech = await spoken(await request.json())
    if isinstance(speech, web.Response):
        return speech
    with wave.open(io.BytesIO(speech)) as r:
        rate, sound = r.getframerate(), r.readframes(r.getnframes())
    out = io.BytesIO()
    with wave.open(out, 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(sound + bytes(rate * 2))
    return web.Response(body=out.getvalue(), content_type='audio/wav')


async def voiceover(request):
    form = await request.post()
    spec, video = json.loads(form['spec']), form['video'].file.read()
    speech = await spoken(spec)
    if isinstance(speech, web.Response):
        return speech
    try:
        made = await asyncio.to_thread(dub, video, speech, bool(spec.get('keepSound')))
    except Exception as e:
        print('[dub]', e, flush=True)
        return web.json_response({'error': 'video'}, status=422)
    return web.Response(body=made, content_type='video/mp4')


async def health(_):
    return web.json_response({'loaded': bool(state['process'])})


async def free(_):
    async with lock:
        unload()
    return web.json_response({'ok': True})


async def idle(app):
    async def watch():
        while True:
            await asyncio.sleep(15)
            if state['process'] and not lock.locked() and time.time() - state['used'] > IDLE:
                unload()
    task = asyncio.create_task(watch())
    yield
    task.cancel()
    unload()

if __name__ == '__main__':
    app = web.Application(client_max_size=200 * 1024 * 1024)
    app.add_routes([web.get('/health', health), web.post('/voiceover', voiceover), web.post('/speak', only_speech), web.post('/unload', free)])
    app.cleanup_ctx.append(idle)
    web.run_app(app, host='127.0.0.1', port=8189, print=None)
