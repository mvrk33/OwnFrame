// Text to image with FLUX.2 Klein 4B (4 steps).
import { model, need } from '../lib/config.js';
import { addDetail, detailField, detailNeeds } from '../lib/detail.js';

const SIZES = { square: [1024, 1024], portrait: [832, 1216], landscape: [1216, 832] };

export default {
  id: 'quick-create',
  order: 2,
  name: 'Quick create',
  emoji: '⚡',
  tagline: 'Describe a picture and get it fast',
  action: 'Create it',
  kind: 'image',
  needs: [...need('quickCreate', 'quickCreateText', 'fluxVae'), ...detailNeeds],
  helper: { guide: ['new-picture'] }, // the "Improve my words" button
  fields: [
    {
      name: 'prompt', type: 'text', label: 'What should I draw?', required: true, max: 3000,
      placeholder: 'A tiny fox reading under a mushroom, soft morning light',
      ideas: ['A cosy bookshop on a rainy evening', 'A paper-craft city with little trains', 'A tiny fox reading under a mushroom'],
    },
    detailField,
    {
      name: 'shape', type: 'choice', main: true, label: 'Shape', default: 'square',
      options: [{ value: 'square', label: 'Square' }, { value: 'portrait', label: 'Tall' }, { value: 'landscape', label: 'Wide' }],
    },
    { name: 'seed', type: 'seed', label: 'Seed', advanced: true },
  ],
  build: (given, n) => {
    const { p, extra } = addDetail(given, n, null, ['new-picture']);
    const [width, height] = SIZES[p.shape];
    return {
      ...extra,
      unet: n('UNETLoader', { unet_name: model('quickCreate'), weight_dtype: 'default' }),
      clip: n('CLIPLoader', { clip_name: model('quickCreateText'), type: 'flux2', device: 'default' }),
      vae: n('VAELoader', { vae_name: model('fluxVae') }),
      latent: n('EmptyFlux2LatentImage', { width, height, batch_size: 1 }),
      sigmas: n('Flux2Scheduler', { steps: 4, width, height }),
      sampler: n('KSamplerSelect', { sampler_name: 'euler' }),
      noise: n('RandomNoise', { noise_seed: p.seed }),
      words: n('CLIPTextEncode', { clip: ['clip', 0], text: p.prompt }),
      zero: n('ConditioningZeroOut', { conditioning: ['words', 0] }),
      guider: n('CFGGuider', { model: ['unet', 0], positive: ['words', 0], negative: ['zero', 0], cfg: 1 }),
      paint: n('SamplerCustomAdvanced', { noise: ['noise', 0], guider: ['guider', 0], sampler: ['sampler', 0], sigmas: ['sigmas', 0], latent_image: ['latent', 0] }),
      decoded: n('VAEDecode', { samples: ['paint', 0], vae: ['vae', 0] }),
      out: n('PreviewImage', { images: ['decoded', 0] }),
    };
  },
};
