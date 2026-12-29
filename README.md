# OwnFrame

Edit and create photos and videos on your own computer, from any phone or laptop on your network. Nothing is sent to a cloud: every model is free, open and runs on this machine.

It is a phone-friendly dashboard for ComfyUI. The dashboard runs in Docker; ComfyUI runs on Windows, where the GPU works.

![OwnFrame on a phone: home, picking what to do with a photo, the Telugu voice-over and the chat](docs/phone.webp)

<details><summary>On a computer</summary>

![OwnFrame on a computer](docs/desktop.webp)
</details>

## What it does

| | |
|---|---|
| **Edit a photo** with plain words, even using something from a second photo | ![A cabin from a second photo placed behind a runner](docs/second-photo.webp) |
| **Restore a photo** that is blurry, pixelated or old | ![A blurry portrait and its restored version](docs/restore.webp) |
| **Bring a photo to life:** blinks, a smile, or a runner who keeps running | ![A portrait that slowly starts to smile](docs/bring-to-life.webp) |
| **Make a photo talk** in Telugu, with one of 11 voices | ![A portrait whose lips follow the words](docs/talking.webp) |
| **Edit a video** with plain words | ![A lake video turned into a snowy evening](docs/edit-video.webp) |

It also makes pictures from words, turns photos into videos, extends and enhances videos, adds Telugu voice-overs, and has a chat for ideas and prompts.

These are real results from an 8 GB laptop graphics card, only cropped and scaled down to fit here. The people in them are not real: OwnFrame made them.

## How it works

![How a request travels from a phone through OwnFrame to ComfyUI or the voice, and back](docs/architecture.svg)

Your phone only shows the pages; your computer does the work. Every request is checked, waits in one line, and gets the graphics card to itself, because the models do not fit on it together.

## Install on a new computer
You need Windows 11, an NVIDIA graphics card with at least 8 GB, about 210 GB of free space and [Git](https://git-scm.com). Then, in PowerShell:

```
git clone https://github.com/mvrk33/OwnFrame.git; cd OwnFrame; .\install.bat
```

It asks before it installs Docker Desktop and ComfyUI or downloads the model files, and you can run it again at any time: it only does what is still missing. `.\install.bat -Check` shows what is missing and changes nothing. Two FLUX.3 files need a free Hugging Face account; the installer says what to do. Your gallery, saved words and password do not move with the project.

### More memory for videos
Docker and the voice run in WSL, which may take half of the memory. With 32 GB or less, give it a limit: make the file `.wslconfig` in your user folder with the lines below, then run `wsl --shutdown` and start Docker Desktop again. It counts for everything that uses WSL.

```
[wsl2]
memory=10GB

[experimental]
autoMemoryReclaim=gradual
```

## Every day
Double-click `start-ownframe.bat`, then open http://localhost:8500. It starts the ComfyUI engine without its window, then Docker and the dashboard. Quit Comfy Desktop first: the two cannot run together.

Double-click `stop-ownframe.bat` to turn everything off and free the memory. Engine messages are in the `logs` folder.

The container starts again by itself whenever Docker Desktop starts.

| Do this | Command (in this folder) |
|---|---|
| Start, or apply changes | Double-click `rebuild-restart.bat`, or run `docker compose up -d --build` |
| Stop | `docker compose stop` |
| See messages | `docker compose logs --tail 50` |
| Forget the password | Set `PIP_BIND=127.0.0.1` in `.env`, run `docker compose down -v` and `docker compose up -d`, choose a new one at http://localhost:8500, then set `PIP_BIND` back and run `docker compose up -d` |

## Many photos or videos at once
In "Edit a photo", "Photo to video", "Bring a photo to life" and "Edit a video" you can pick up to 20 files together. Each one becomes its own job with the same words and choices, and they run one after another. **Stop all** is on the home page while more than one is waiting. To change the limit, edit `filesAtOnce` in `config/settings.json`.

## Bring a photo to life
Pick a photo and choose *Natural* (blinks, breathing, small movements), *Smile* or *Keep moving* (a runner keeps running). Words are optional: a helper looks at the photo and works out the movement. Faces that are large and clear in the photo hold up best.

## Edit a video
Takes MP4 videos up to 60 MB and 1080p, and edits the first 2, 3 or 5 seconds. On *Faster* it uses at most 81 frames, which is under 3 seconds of a normal 30-frames-a-second phone video, and on *Sharper* at most 49. On 8 GB graphics and 32 GB memory, 2 seconds takes about 3 minutes, 3 seconds 5½, 5 seconds 7, and *Sharper* 6. Close other apps first: it needs nearly all the memory.

## Telugu voice-over
Double-click `get-voice.bat` once. It sets up Maya 2, a free and open voice model, in Ubuntu (WSL), about 8 GB. After that `start-ownframe.bat` starts it too.

Type in English, Telugu or Tinglish. **Turn into Telugu** shows the Telugu words first, so you can correct them; without it, the app does that step by itself. Choose a voice, five women or six men, and a mood. The moods are the makers' own and work best effort. When the speech is longer than the video, the last picture stays until it is finished. The voice needs nearly the whole graphics card, so it is loaded only while it speaks.

## Talking photo
Someone in a photo says your words in Telugu, for up to 12 seconds. It needs the voice (see above) and about 23 GB of models from `get-models.bat`.

![The six steps from your words to a talking photo](docs/talking-photo.svg)

- A clear face that looks at the camera works best. Faces that are small, turned away or covered do not work well.
- On an 8 GB card, 3 seconds of speech takes about 4 minutes on *Fast* and 8 on *Best*. Every 3 seconds more is another round.
- **Only use photos of people who agreed, or who are not real.** The app asks you to confirm this each time. People speak with one of the built-in voices, never with a copy of their own.
- A small star badge in the corner marks the video as AI-made. The picture is `lib/ai-label.svg`. When you post it, also use the AI label of that site.

## Chat
Ask Pip anything: ideas, captions, prompts, words to speak, code or everyday questions, in English, Telugu or Tinglish, with a photo if you like. Prompts and spoken words in an answer get buttons that open the right feature. The conversation is kept only in that browser. It uses the same graphics card, so it cannot answer while something is being made. What Pip is told is under `chat` in `config/prompts.md`.

## Versions, restoring and enhancing
- **How many versions?** makes 2 or 4 results from the same words, so you can keep the best. Files times versions can be at most 20.
- **Restore a photo:** *A bit soft* enlarges and sharpens and stays close to the original. *Very pixelated* repaints missing detail first. That detail is a guess, so faces may change a little.
- **Enhance a video:** twice as large and sharper, and slow videos (16 frames a second) become smoother. Up to 8 seconds.
- **Second photo:** in "Edit a photo", take an object, place or style from another photo.
- **Saved words:** kept only in the browser that saved them, never on the server.

## Where things are kept
- **Gallery and history:** only in each visitor's browser. Clearing browser data deletes them, and they do not move between devices.
- **People stay apart:** each browser gets its own private ID when it signs in. The network address is never used to tell people apart, so two browsers behind the same address cannot see each other's things. Two people sharing one browser do share its gallery.
- **Server:** a photo, its words and its result stay only until that browser has saved them, or 24 hours if it never comes back (`keepHours`). The job is also removed from ComfyUI's history list. ComfyUI keeps the latest input photo and video, its temporary pictures until it restarts, and every finished video in its `output/pip-studio` folder.
- **Usage log:** time, a random device number, the feature, the outcome and how long it took. No words or pictures. Deleted after 90 days.

## Add a feature (such as video)
Copy a file in `flows/`, change it, then run `docker compose restart`. Nothing else needs to change: the form, queue, progress, gallery and download all come from that file.

- `fields`: what people fill in. Types: `image`, `video` (from the gallery, or also from the device with `pick: true`), `text`, `choice`, `seed`. `many: true` on an `image` or a `pick` video allows several files at once.
- A feature is listed under Photo, Video or Words by its first `image` or `video` field. Choices are under *Options* unless they have `main: true`, or `menu: true` for a dropdown.
- `needs`: model files that must be installed, written as `need('name', ...)` with the short names from `config/models.json`; `model('name')` gives the file name. If one is missing, the feature says so and stays off.
- `reuse`: optional button text, such as "Edit it", shown on finished pictures to send them to this feature.
- `build(p, n)`: returns the ComfyUI workflow. `p` holds the answers and `n(type, inputs)` makes a node. ComfyUI's *Export (API)* shows the nodes and inputs of an existing workflow.
- `kind: 'video'` and `timeoutMin: 60` suit slow video jobs. `tests/flows/video-check.js` is a tiny working video example.

## Add detail to my words
An Off/On choice, on by default, in every feature except "Bring a photo to life", which always uses it. A second model rewrites a short, plain request as a full description, looking at the picture if there is one, which adds about 15 to 30 seconds. Its instructions are in `config/prompts.md`. Changes apply to the next request.

**Improve my words** does the same thing on request: it puts the detailed version in the box so you can read, change or undo it first, and then turns the automatic step off. It looks at the first file if you picked several, and it cannot run while something else is being made. Its answer goes through the prompt check too. In a flow file, `helper` turns the button on.

## Change settings without code
Everything is in the `config` folder. Open the files in Notepad.

| File | What it is for | When it applies |
|---|---|---|
| `settings.json` | Files at once, upload size, how long results wait | After `docker compose restart` |
| `models.json` | The model file behind each short name, its folder and its download address. Change it once and every feature follows. `get-models.bat` downloads what is missing | After `docker compose restart` |
| `prompts.md` | Every prompt in one file: what the helper, the chat and the video models are told, one section each | The next request |
| `rules.json` | Your own blocked words | The next request |

A mistake in `settings.json` or `models.json` stops the start and says which line to fix in `docker compose logs`.

## Where the code is
- `flows/`: one file per feature. `lib/wan.js` and `lib/detail.js` hold what several features share.
- `server.js` starts everything. In `lib/`: `api.js` answers the browser, `queue.js` runs the jobs, `comfy.js` talks to ComfyUI, `voice.js` talks to the voice, `chat.js` prepares the chat, `auth.js` is sign-in, `uploads.js` and `params.js` check what comes in, `config.js` reads the settings.
- `voice/`: the voice service, which runs in Ubuntu.
- `public/js/`: the browser part, with one file per page in `pages/`.
- `tests/`: `node tests/safety.mjs` needs nothing; the others need ComfyUI running.

## Your own rules
Open `config/rules.json` in Notepad and add words or phrases in quotes, separated by commas. They apply to the next request, with no restart.

- `blockEverywhere`: refused in every feature.
- `blockInPhotos`: refused only when a photo is used.
- `message`: what people see.

These add to the built-in rules in `lib/safety.js`. Capitals do not matter, and only whole words count: "gun" does not block "gunmetal". If the file has a mistake, the last good rules stay in use and the mistake shows in `docker compose logs`.

## More computers
Put several ComfyUI addresses in `PIP_COMFY`, separated by commas. Each one takes the next waiting job.

## Sharing on your network
`PIP_BIND` in `.env` controls this: `0.0.0.0` shares it, `127.0.0.1` keeps it on this laptop. Run `docker compose up -d` after changing it.

Windows Firewall has two rules named "Pip Studio": one allows port 8500 from the local network on private networks, the other blocks it on public ones. Never forward the port on your router: traffic is plain HTTP.

To remove the rules, run this in PowerShell as administrator: `Remove-NetFirewallRule -Name 'PipStudio-*'`

## More
- [What changed](CHANGELOG.md)
- [Models and their licences](MODELS.md)
- [Working on the code](CONTRIBUTING.md)
- [Security](SECURITY.md)

## Licence
The code of OwnFrame is under the [MIT licence](LICENSE). The models it downloads are not part of it and keep their own licences, listed in [MODELS.md](MODELS.md). The photo editor, FLUX.3 Klein, is free for personal use but not open source.
