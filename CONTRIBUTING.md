# Working on OwnFrame

## Before you start
- Node 24 or newer. The dashboard has no packages to install.
- Most tests need ComfyUI running with the models. `node tests/safety.mjs` needs nothing.
- [README.md](README.md) explains where the code is and how to add a feature.

## Ground rules
- **Local only.** No cloud services, no analytics, nothing loaded from other sites. Use free models and note their licence in [MODELS.md](MODELS.md).
- **Private by default.** The server keeps files only until the browser has saved them. Never log words or pictures.
- **One place for safety.** Every prompt goes through `refuse()` in `lib/safety.js`. Add tests with any change to it. Features that put a real person's face on someone else, or copy a real person's voice, are not accepted.
- **Settings are not code.** Model files go in `config/models.json`, limits in `config/settings.json`, and helper instructions in `config/helper`.
- **Fits on 8 GB.** Try new settings on the smallest supported graphics card, and leave out what cannot finish.
- **Plain words** in everything people read. Buttons are at least 44 pixels high, and screens must work at 320 pixels wide.

## Tests
| Command | Checks |
|---|---|
| `node tests/safety.mjs` | The prompt rules |
| `node tests/privacy.mjs` | That two people never see each other's things |
| `node tests/api.mjs <address> samples/test_image.png` | The whole server; the first lines of the file say how to start it |
| `node tests/chat.mjs <address> [photo]` | The chat |
| `node tests/voice.mjs <address> video.mp4 out.mp4 "words"` | A Telugu voice-over |
| `node tests/talk.mjs <address> photo.png out.mp4 "words"` | A talking photo |
