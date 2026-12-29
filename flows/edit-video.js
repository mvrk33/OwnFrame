// Edit a video by instruction, using Bernini-R (built on Wan 2.2 14B) with its 6-step add-on.
// Same graph and settings as ComfyUI's video_bernini_r_video_editing template, at a smaller size for 8 GB graphics cards.
import { model, need } from '../lib/config.js';
import { AVOID, saveVideo } from '../lib/wan.js';
import { addDetail, detailField, detailNeeds } from '../lib/detail.js';

const TASK = 'You are a helpful assistant specialized in video editing.'; // the model was trained with this line in front

export default {
  id: 'edit-video',
  order: 4.4,
  name: 'Edit a video',
  emoji: '🎞️',
  tagline: 'Pick a short video and say what to change. This is the slowest one.',
  action: 'Edit my video',
  reuse: 'Edit it',
  kind: 'video',
  timeoutMin: 90,
  weights: { SamplerCustom: 43, BerniniConditioning: 4 },
  needs: [...need('videoEditHigh', 'videoEditLow', 'videoEditLora', 'videoText', 'videoVae'), ...detailNeeds],
  helper: { guide: ['edit-video'], field: 'video' }, // the "Improve my words" button
  fields: [
    { name: 'video', type: 'video', label: 'Your video', required: true, pick: true, many: true },
    {
      name: 'prompt', type: 'text', label: 'What should change?', required: true, max: 3000,
      placeholder: 'Make it a snowy evening. Keep the people the same.',
      ideas: ['Make it a snowy evening', 'Change the background to a beach at sunset', 'Make the car red', 'Turn it into a watercolour painting'],
    },
    detailField,
    {
      name: 'seconds', type: 'choice', label: 'Use the first', default: '2',
      options: [{ value: '2', label: '2 sec' }, { value: '3', label: '3 sec' }, { value: '5', label: '5 sec' }],
    },
    { name: 'size', type: 'choice', label: 'Quality', default: 'fast', options: [{ value: 'fast', label: 'Faster' }, { value: 'sharp', label: 'Sharper, 2 sec at most' }] },
    { name: 'seed', type: 'seed', label: 'Seed', advanced: true },
  ],
  build: (given, n) => {
    const { p, extra } = addDetail(given, n, ['first', 0], ['edit-video']);
    const quick = (from, strength) => n('LoraLoaderModelOnly', { model: [from, 0], lora_name: model('videoEditLora'), strength_model: strength });
    const half = (from, more) => n('SamplerCustom', { model: [from, 0], cfg: 1, positive: ['scene', 0], negative: ['scene', 1], sampler: ['sampler', 0], ...more });
    return {
      whole: n('LoadVideo', { file: p.video }),
      part: n('Video Slice', { video: ['whole', 0], start_time: 0, duration: Number(p.seconds), strict_duration: false }),
      parts: n('GetVideoComponents', { video: ['part', 0] }),
      // 81 frames is the longest this model was trained on. Sharper frames are larger, so fewer fit: 81 of them would take
      // over an hour on 8 GB graphics and 32 GB memory. Videos with many frames a second reach the limit sooner.
      capped: n('ImageFromBatch', { image: ['parts', 0], batch_index: 0, length: p.size === 'sharp' ? 49 : 81 }),
      scaled: n('ImageScaleToTotalPixels', { image: ['capped', 0], upscale_method: 'area', megapixels: p.size === 'sharp' ? 0.4 : 0.25, resolution_steps: 32 }),
      dims: n('GetImageSize', { image: ['scaled', 0] }),
      first: n('ImageFromBatch', { image: ['scaled', 0], batch_index: 0, length: 1 }),
      ...extra,
      clip: n('CLIPLoader', { clip_name: model('videoText'), type: 'wan', device: 'default' }),
      vae: n('VAELoader', { vae_name: model('videoVae') }),
      asked: n('StringConcatenate', { string_a: TASK, string_b: p.prompt, delimiter: ' ' }),
      words: n('CLIPTextEncode', { clip: ['clip', 0], text: ['asked', 0] }),
      avoid: n('CLIPTextEncode', { clip: ['clip', 0], text: AVOID }),
      scene: n('BerniniConditioning', { positive: ['words', 0], negative: ['avoid', 0], vae: ['vae', 0], source_video: ['scaled', 0], width: ['dims', 0], height: ['dims', 1], length: ['dims', 2], batch_size: 1, ref_max_size: 848 }),
      high: n('UNETLoader', { unet_name: model('videoEditHigh'), weight_dtype: 'default' }),
      highQuick: quick('high', 3),
      low: n('UNETLoader', { unet_name: model('videoEditLow'), weight_dtype: 'default' }),
      lowQuick: quick('low', 1.5),
      sampler: n('KSamplerSelect', { sampler_name: 'res_multistep' }),
      steps: n('BasicScheduler', { model: ['low', 0], scheduler: 'simple', steps: 6, denoise: 1 }),
      split: n('SplitSigmas', { sigmas: ['steps', 0], step: 3 }),
      rough: half('highQuick', { add_noise: true, noise_seed: p.seed, sigmas: ['split', 0], latent_image: ['scene', 2] }),
      paint: half('lowQuick', { add_noise: false, noise_seed: 0, sigmas: ['split', 1], latent_image: ['rough', 0] }),
      decoded: n('VAEDecodeTiled', { samples: ['paint', 0], vae: ['vae', 0], tile_size: 256, overlap: 64, temporal_size: 64, temporal_overlap: 8 }),
      clipOut: n('CreateVideo', { images: ['decoded', 0], fps: ['parts', 2], audio: ['parts', 1] }), // keeps the sound and speed
      out: saveVideo(n, ['clipOut', 0]),
    };
  },
};
