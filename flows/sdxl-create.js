// Text to image with SDXL.
import { model, need } from '../lib/config.js';
import { addDetail, detailField, detailNeeds } from '../lib/detail.js';

const SIZES = { square: [1024, 1024], portrait: [832, 1216], landscape: [1216, 832] };

export default {
  id: 'sdxl-create',
  order: 3,
  name: 'SDXL create',
  emoji: '🎨',
  tagline: 'Slower, with more control over the look',
  action: 'Paint it',
  kind: 'image',
  needs: [...need('sdxl'), ...detailNeeds],
  helper: { guide: ['new-picture'] }, // the "Improve my words" button
  fields: [
    {
      name: 'prompt', type: 'text', label: 'What should I paint?', required: true, max: 3000,
      placeholder: 'A lighthouse in a storm, dramatic oil painting',
      ideas: ['A lighthouse in a storm, oil painting', 'Macro photo of dew on a fern', 'A hot-air balloon over tea fields'],
    },
    detailField,
    {
      name: 'shape', type: 'choice', main: true, label: 'Shape', default: 'square',
      options: [{ value: 'square', label: 'Square' }, { value: 'portrait', label: 'Tall' }, { value: 'landscape', label: 'Wide' }],
    },
    {
      name: 'steps', type: 'choice', label: 'Detail', default: '25',
      options: [{ value: '15', label: 'Quick' }, { value: '25', label: 'Good' }, { value: '40', label: 'Best' }],
    },
    { name: 'avoid', type: 'text', label: 'Leave out', max: 500, default: 'blurry, low quality, watermark, text', advanced: true },
    { name: 'seed', type: 'seed', label: 'Seed', advanced: true },
  ],
  build: (given, n) => {
    const { p, extra } = addDetail(given, n, null, ['new-picture']);
    const [width, height] = SIZES[p.shape];
    return {
      ...extra,
      ckpt: n('CheckpointLoaderSimple', { ckpt_name: model('sdxl') }),
      words: n('CLIPTextEncode', { clip: ['ckpt', 1], text: p.prompt }),
      avoid: n('CLIPTextEncode', { clip: ['ckpt', 1], text: p.avoid }),
      latent: n('EmptyLatentImage', { width, height, batch_size: 1 }),
      paint: n('KSampler', {
        model: ['ckpt', 0], positive: ['words', 0], negative: ['avoid', 0], latent_image: ['latent', 0],
        seed: p.seed, steps: Number(p.steps), cfg: 6.5, sampler_name: 'dpmpp_2m', scheduler: 'karras', denoise: 1,
      }),
      decoded: n('VAEDecode', { samples: ['paint', 0], vae: ['ckpt', 2] }),
      out: n('PreviewImage', { images: ['decoded', 0] }),
    };
  },
};
