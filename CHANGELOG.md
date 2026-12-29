# What changed

## Not released yet
- **Talking photo:** someone in a photo says your words in Telugu.
- Six male Telugu voices.
- Chat helps with anything, also code, which gets its own box and a Copy button.
- Every prompt is in one file, `config/prompts.md`.
- Best videos are roughly 10 to 25 percent faster.
- Moving diagrams of how it all works.

## 1.0.0 (29 December 2026)

### New
- **OwnFrame**, formerly Pip Studio, with a new design: start from a photo or video and see what fits it.
- **Telugu voice-over** in five voices with moods, from English, Telugu or Tinglish.
- **Chat** for ideas, captions, prompts and words to speak.
- **Edit a video**, **Enhance a video**, **Restore a photo** and **Bring a photo to life**.
- Several files at once, up to 4 versions of each, and a second photo in **Edit a photo**.
- **Improve my words**, and saved words that stay in the browser.
- One-command installer, and model downloads that can be stopped and continued.

### Better
- Settings, models, helper instructions and blocked words are in the `config` folder.
- Every video setting stays within what an 8 GB graphics card can finish.
- One check for all prompt rules, in `lib/safety.js`.

### Fixed
- The prompt check was switched off and let everything through.
- **Improve my words** could wait for a whole video to finish.
- The main button could stay switched off after picking files twice quickly.
- iPhone HEIC photos were taken for videos.
