// Edit a photo by instruction, using FLUX.3 Klein (distilled, 16 steps).
// Same graph and settings as ComfyUI's image_flux3_klein_distilled_image_edit template,
// without its optional box drawing. "Add detail to my words" is its prompt upsampler: on by default here, off there.
import { model, need } from '../lib/config.js';
import { addDetail, detailField, detailNeeds } from '../lib/detail.js';

const GUIDE = ['edit-photo', 'edit-photo-realism']; // sections of config/prompts.md

export default {
  id: 'edit-photo',
  order: 1,
  name: 'Edit a photo',
  emoji: '🪄',
  tagline: 'Pick a photo and say what to change',
  action: 'Edit my photo',
  reuse: 'Edit it', // button shown on finished pictures
  kind: 'image',
  needs: [...need('photoEditor', 'photoEditorText', 'fluxVae'), ...detailNeeds],
  helper: { guide: GUIDE, field: 'image' }, // the "Improve my words" button
  fields: [
    { name: 'image', type: 'image', label: 'Your photo', required: true, many: true },
    {
      name: 'prompt', type: 'text', label: 'What should change?', required: true, max: 3000,
      placeholder: 'Make it a snowy night. Keep the house the same.',
      ideas: ['Put the sofa from the second photo in this room', 'Make it golden hour', 'Turn it into a watercolour painting', 'Put a beach at sunset in the background', 'Make it a snowy night'],
    },
    { name: 'image2', type: 'image', label: 'Second photo (optional)', small: true, hint: 'Take something from it: an object, a place or a style' },
    detailField,
    { name: 'seed', type: 'seed', label: 'Seed', advanced: true },
  ],
  build: (given, n) => {
    const { p, extra } = addDetail(given, n, given.image2 ? [['photo', 0], ['photo2', 0]] : ['photo', 0], given.image2 ? [...GUIDE, 'edit-photo-second'] : GUIDE);
    return {
      unet: n('UNETLoader', { unet_name: model('photoEditor'), weight_dtype: 'default' }),
      clip: n('CLIPLoader', { clip_name: model('photoEditorText'), type: 'flux3', device: 'default' }),
      vae: n('VAELoader', { vae_name: model('fluxVae') }),
      photo: n('LoadImage', { image: p.image }),
      ...(p.image2 && { photo2: n('LoadImage', { image: p.image2 }) }),
      ...extra,
      words: n('CLIPTextEncode', { clip: ['clip', 0], text: p.prompt }),
      zero: n('ConditioningZeroOut', { conditioning: ['words', 0] }),
      // Scales the photo to about 1 megapixel; the result comes out the same size.
      ref: n('ReferenceMultiLatent', { positive: ['words', 0], negative: ['zero', 0], vae: ['vae', 0], resolution: 'resize', 'resolution.megapixels': 1, 'images.image0': ['photo', 0], ...(p.image2 && { 'images.image1': ['photo2', 0] }) }),
      paint: n('KSampler', { model: ['unet', 0], positive: ['ref', 0], negative: ['ref', 1], latent_image: ['ref', 2], seed: p.seed, steps: 16, cfg: 1, sampler_name: 'euler', scheduler: 'simple', denoise: 1 }),
      decoded: n('VAEDecode', { samples: ['paint', 0], vae: ['vae', 0] }),
      out: n('PreviewImage', { images: ['decoded', 0] }),
    };
  },
};
