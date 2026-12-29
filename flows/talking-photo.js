// A photo that speaks Telugu: Maya 2 speaks the words, then InfiniteTalk (on Wan 2.1 14B, 6 quick steps) moves the face to them.
// Settings follow ComfyUI's video_wan2_1_infinitetalk template. lib/queue.js makes the speech first and passes it on as
// p.speech (an audio file) with p.seconds (its length), and p.label (the small star badge that marks it as AI-made).
import { model, need } from '../lib/config.js';
import { teluguHelper, voiceFields } from '../lib/telugu.js';
import { saveVideo } from '../lib/wan.js';

const FPS = 25; const LONGEST = 81; const OVERLAP = 9; const SPARE = 8; // the model makes up to 81 frames at a time and carries on from the last 9
const HOW = { excited: 'excited and lively', laughs: 'laughing and happy', whispers: 'whispering softly', sighs: 'sighing, thoughtful', sad: 'sad and quiet' };
const whole = (frames) => Math.min(LONGEST, Math.ceil((frames - 1) / 4) * 4 + 1); // lengths must be 4 times something plus 1

export default {
  id: 'talking-photo',
  order: 4.3,
  name: 'Talking photo',
  emoji: '💬',
  tagline: 'Someone in a photo says your words in Telugu. A clear face looking at the camera works best.',
  action: 'Make it talk',
  reuse: 'Make it talk',
  kind: 'video',
  engine: 'voice',
  timeoutMin: 60,
  maxSpeech: 12, // seconds; longer speech would take too long
  needs: [...need('translator', 'talk', 'talkLora', 'talkLips', 'talkEars', 'videoText', 'videoVae')],
  weights: { SamplerCustomAdvanced: 40, VAEDecodeTiled: 4 },
  helper: teluguHelper,
  fields: [
    { name: 'image', type: 'image', label: 'Your photo', required: true },
    {
      name: 'prompt', type: 'text', label: 'What should the person say?', required: true, max: 250,
      placeholder: 'hi ra, ela unnav? em chestunnav?',
      ideas: ['Hi ra, ela unnav? Em chestunnav?', 'Happy birthday! Have a wonderful day!', 'Andariki namaskaram, ela unnaru?'],
    },
    ...voiceFields,
    { name: 'speed', type: 'choice', label: 'Quality', default: 'fast', options: [{ value: 'fast', label: 'Fast' }, { value: 'best', label: 'Best' }] },
    { name: 'agreed', type: 'confirm', label: 'This person agreed to this, or is not a real person', required: true, why: 'Tick the box first: only use photos of people who agreed, or who are not real.' },
    { name: 'seed', type: 'seed', label: 'Seed', advanced: true },
  ],
  build: (p, n) => {
    const best = p.speed === 'best'; let total = Math.ceil(p.seconds * FPS);
    // A few frames more than fit would need a whole extra round, so the quiet end is cut a little shorter instead.
    const over = total <= LONGEST ? 0 : (total - LONGEST) % (LONGEST - OVERLAP); if (over <= SPARE) total -= over;
    const g = {
      photo: n('LoadImage', { image: p.image }),
      scaled: n('ImageScaleToTotalPixels', { image: ['photo', 0], upscale_method: 'lanczos', megapixels: best ? 0.3 : 0.2, resolution_steps: 16 }),
      dims: n('GetImageSize', { image: ['scaled', 0] }),
      speech: n('LoadAudio', { audio: p.speech }),
      ears: n('AudioEncoderLoader', { audio_encoder_name: model('talkEars') }),
      heard: n('AudioEncoderEncode', { audio_encoder: ['ears', 0], audio: ['speech', 0] }),
      clip: n('CLIPLoader', { clip_name: model('videoText'), type: 'wan', device: 'default' }),
      vae: n('VAELoader', { vae_name: model('videoVae') }),
      words: n('CLIPTextEncode', { clip: ['clip', 0], text: `The person looks at the camera and talks, ${HOW[p.mood] ?? 'relaxed and friendly'}. Natural blinking, small head movements, clear lip movements. The camera stays still.` }),
      avoid: n('ConditioningZeroOut', { conditioning: ['words', 0] }),
      unet: n('UNETLoader', { unet_name: model('talk'), weight_dtype: 'default' }),
      quick: n('LoraLoaderModelOnly', { model: ['unet', 0], lora_name: model('talkLora'), strength_model: 1 }),
      lips: n('ModelPatchLoader', { name: model('talkLips') }),
      sampler: n('KSamplerSelect', { sampler_name: 'euler' }),
    };
    let made = 0; let all = null;
    for (let i = 0; made < total; i++) {
      const length = whole(Math.min(LONGEST, total - made + (all ? OVERLAP : 0))); const at = (name) => `${name}${i}`;
      Object.assign(g, {
        [at('talk')]: n('WanInfiniteTalkToVideo', {
          mode: 'single_speaker', model: ['quick', 0], model_patch: ['lips', 0], positive: ['words', 0], negative: ['avoid', 0], vae: ['vae', 0], width: ['dims', 0], height: ['dims', 1],
          length, audio_encoder_output_1: ['heard', 0], motion_frame_count: OVERLAP, audio_scale: 1, start_image: ['scaled', 0], ...(all && { previous_frames: all }),
        }),
        [at('guide')]: n('CFGGuider', { model: [at('talk'), 0], positive: [at('talk'), 1], negative: [at('talk'), 2], cfg: 1 }),
        [at('steps')]: n('BasicScheduler', { model: [at('talk'), 0], scheduler: 'normal', steps: best ? 6 : 4, denoise: 1 }),
        [at('noise')]: n('RandomNoise', { noise_seed: p.seed + i }),
        [at('paint')]: n('SamplerCustomAdvanced', { noise: [at('noise'), 0], guider: [at('guide'), 0], sampler: ['sampler', 0], sigmas: [at('steps'), 0], latent_image: [at('talk'), 3] }),
        [at('decoded')]: n('VAEDecodeTiled', { samples: [at('paint'), 0], vae: ['vae', 0], tile_size: 256, overlap: 64, temporal_size: 64, temporal_overlap: 8 }),
      });
      if (!all) { all = [at('decoded'), 0]; made = length; } else {
        g[at('fresh')] = n('ImageFromBatch', { image: [at('decoded'), 0], batch_index: OVERLAP, length: 4096 }); // the first frames repeat the last part
        g[at('all')] = n('BatchImagesNode', { 'images.image0': all, 'images.image1': [at('fresh'), 0] });
        all = [at('all'), 0]; made += length - OVERLAP;
      }
    }
    return {
      ...g,
      mark: n('LoadImage', { image: p.label }),
      seen: n('InvertMask', { mask: ['mark', 1] }),
      marked: n('ImageCompositeMasked', { destination: all, source: ['mark', 0], x: 12, y: 12, resize_source: false, mask: ['seen', 0] }),
      clipOut: n('CreateVideo', { images: ['marked', 0], fps: FPS, audio: ['speech', 0] }),
      out: saveVideo(n, ['clipOut', 0]),
    };
  },
};
