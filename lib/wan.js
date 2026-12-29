// Everything the photo-based video features share. Fast is Wan 2.2 5B with its Turbo add-on (4 steps); Best is Wan 2.2 14B with
// its 4-step add-on, where one model paints the movement and a second one the detail. Settings follow ComfyUI's own templates,
// with tiled decoding so they fit an 8 GB graphics card.
import { model, need } from './config.js';

export const AVOID = '色调艳丽，过曝，静态，细节模糊不清，字幕，风格，作品，画作，画面，静止，整体发灰，最差质量，低质量，JPEG压缩残留，丑陋的，残缺的，多余的手指，画得不好的手部，画得不好的脸部，畸形的，毁容的，形态畸形的肢体，手指融合，静止不动的画面，杂乱的背景，三条腿，背景人很多，倒着走';

export const FPS = 24;
const BEST_FPS = 16; // what the Best model was trained on
export const videoNeeds = need('videoFast', 'videoText', 'videoFastVae', 'videoFastLora', 'videoBestHigh', 'videoBestLow', 'videoBestHighLora', 'videoBestLowLora', 'videoVae');
export const videoWeights = { KSampler: 85, VAEDecodeTiled: 12, KSamplerAdvanced: 43 };

export const lengthField = {
  name: 'length', type: 'choice', label: 'Length', default: '49',
  options: [{ value: '49', label: '2 sec' }, { value: '73', label: '3 sec' }, { value: '121', label: '5 sec' }],
};
export const speedField = {
  name: 'speed', type: 'choice', label: 'Speed', default: 'fast',
  options: [{ value: 'fast', label: 'Fast' }, { value: 'best', label: 'Best' }],
};
export const qualityField = { ...speedField, label: 'Quality', options: [{ value: 'fast', label: 'Fast' }, { value: 'sharper', label: 'Fast, sharper' }, { value: 'best', label: 'Best' }] };

/** Nodes that make frames from the first frame `start`; the result is ['decoded', 0]. */
const fastFrames = (p, n, start) => ({
  unet: n('UNETLoader', { unet_name: model('videoFast'), weight_dtype: 'default' }),
  clip: n('CLIPLoader', { clip_name: model('videoText'), type: 'wan', device: 'default' }),
  vae: n('VAELoader', { vae_name: model('videoFastVae') }),
  dims: n('GetImageSize', { image: start }),
  words: n('CLIPTextEncode', { clip: ['clip', 0], text: p.prompt }),
  avoid: n('CLIPTextEncode', { clip: ['clip', 0], text: AVOID }),
  latent: n('Wan22ImageToVideoLatent', { vae: ['vae', 0], width: ['dims', 0], height: ['dims', 1], length: Number(p.length), batch_size: 1, start_image: start }),
  turbo: n('LoraLoaderModelOnly', { model: ['unet', 0], lora_name: model('videoFastLora'), strength_model: 1 }),
  shift: n('ModelSamplingSD3', { model: ['turbo', 0], shift: 5 }),
  paint: n('KSampler', {
    model: ['shift', 0], positive: ['words', 0], negative: ['avoid', 0], latent_image: ['latent', 0],
    seed: p.seed, steps: 4, cfg: 1, sampler_name: 'euler', scheduler: 'simple', denoise: 1,
  }),
  decoded: n('VAEDecodeTiled', { samples: ['paint', 0], vae: ['vae', 0], tile_size: 256, overlap: 64, temporal_size: 64, temporal_overlap: 8 }),
});

const bestFrames = (p, n, start) => {
  const half = (from, more) => n('KSamplerAdvanced', { model: [from, 0], positive: ['start', 0], negative: ['start', 1], steps: 4, cfg: 1, sampler_name: 'euler', scheduler: 'simple', ...more });
  return {
    clip: n('CLIPLoader', { clip_name: model('videoText'), type: 'wan', device: 'default' }),
    vae: n('VAELoader', { vae_name: model('videoVae') }),
    dims: n('GetImageSize', { image: start }),
    words: n('CLIPTextEncode', { clip: ['clip', 0], text: p.prompt }),
    avoid: n('ConditioningZeroOut', { conditioning: ['words', 0] }), // unused at cfg 1
    // The lengths on the form are counted at 24 frames a second.
    start: n('WanImageToVideo', { positive: ['words', 0], negative: ['avoid', 0], vae: ['vae', 0], width: ['dims', 0], height: ['dims', 1], length: ((Number(p.length) - 1) / FPS) * BEST_FPS + 1, batch_size: 1, start_image: start }),
    high: n('UNETLoader', { unet_name: model('videoBestHigh'), weight_dtype: 'default' }),
    highQuick: n('LoraLoaderModelOnly', { model: ['high', 0], lora_name: model('videoBestHighLora'), strength_model: 1 }),
    highShift: n('ModelSamplingSD3', { model: ['highQuick', 0], shift: 5 }),
    low: n('UNETLoader', { unet_name: model('videoBestLow'), weight_dtype: 'default' }),
    lowQuick: n('LoraLoaderModelOnly', { model: ['low', 0], lora_name: model('videoBestLowLora'), strength_model: 1 }),
    lowShift: n('ModelSamplingSD3', { model: ['lowQuick', 0], shift: 5 }),
    rough: half('highShift', { add_noise: 'enable', noise_seed: p.seed, latent_image: ['start', 2], start_at_step: 0, end_at_step: 2, return_with_leftover_noise: 'enable' }),
    paint: half('lowShift', { add_noise: 'disable', noise_seed: 0, latent_image: ['rough', 0], start_at_step: 2, end_at_step: 4, return_with_leftover_noise: 'disable' }),
    decoded: n('VAEDecodeTiled', { samples: ['paint', 0], vae: ['vae', 0], tile_size: 256, overlap: 64, temporal_size: 64, temporal_overlap: 8 }),
  };
};

/** Frames that follow from the first frame `start`: ['decoded', 0], at fpsOf(p) frames a second. */
export const makeFrames = (p, n, start) => (p.speed === 'best' ? bestFrames : fastFrames)(p, n, start);
export const fpsOf = (p) => (p.speed === 'best' ? BEST_FPS : FPS);

/** A whole feature: photo in, clip out. The video keeps the photo's own shape. `extra` comes from addDetail, which looks at ['scaled', 0]. */
export const clipFromPhoto = (p, n, extra) => ({
  photo: n('LoadImage', { image: p.image }),
  scaled: n('ImageScaleToTotalPixels', { image: ['photo', 0], upscale_method: 'lanczos', megapixels: p.speed === 'sharper' ? 0.9 : 0.4, resolution_steps: 32 }),
  ...extra,
  ...makeFrames(p, n, ['scaled', 0]),
  clipOut: n('CreateVideo', { images: ['decoded', 0], fps: fpsOf(p) }),
  out: saveVideo(n, ['clipOut', 0]),
});
export const saveVideo = (n, video) => n('SaveVideo', { video, filename_prefix: 'pip-studio/video', format: 'auto', 'format.codec': 'auto' });
