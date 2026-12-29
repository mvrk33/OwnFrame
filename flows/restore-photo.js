// Repairs and enlarges a photo. "Faithful" is SeedVR2 alone, as in ComfyUI's SeedVR2 template, which stays close to what is there.
// "Rebuild" first lets the photo editor repaint what is missing, then enlarges that.
import { instructions, model, need } from '../lib/config.js';

export default {
  id: 'restore-photo',
  order: 1.5,
  name: 'Restore a photo',
  emoji: '🩹',
  tagline: 'Fix pixelated, blurry or old photos and make them larger. Missing detail is a good guess, so check faces.',
  action: 'Restore my photo',
  reuse: 'Sharpen it',
  kind: 'image',
  needs: need('photoEditor', 'photoEditorText', 'fluxVae', 'restore', 'restoreVae'),
  fields: [
    { name: 'image', type: 'image', label: 'Your photo', required: true, many: true },
    {
      name: 'mode', type: 'choice', main: true, label: 'How damaged is it?', default: 'true',
      options: [{ value: 'true', label: 'A bit soft' }, { value: 'rebuild', label: 'Very pixelated' }],
    },
    { name: 'prompt', type: 'text', label: 'Anything to know? (optional, for very pixelated photos)', max: 500, placeholder: 'It is my grandfather in his garden. The shirt is striped.', ideas: ['Add natural color', 'Remove the scratches'] },
    { name: 'seed', type: 'seed', label: 'Seed', advanced: true },
  ],
  build: (p, n) => {
    const rebuild = p.mode === 'rebuild'; const start = rebuild ? ['repaired', 0] : ['photo', 0];
    return {
      photo: n('LoadImage', { image: p.image }),
      ...(rebuild && {
        unet: n('UNETLoader', { unet_name: model('photoEditor'), weight_dtype: 'default' }),
        clip: n('CLIPLoader', { clip_name: model('photoEditorText'), type: 'flux3', device: 'default' }),
        vae: n('VAELoader', { vae_name: model('fluxVae') }),
        words: n('CLIPTextEncode', { clip: ['clip', 0], text: `${instructions(['restore-photo'])} ${p.prompt}`.trim() }),
        zero: n('ConditioningZeroOut', { conditioning: ['words', 0] }),
        ref: n('ReferenceMultiLatent', { positive: ['words', 0], negative: ['zero', 0], vae: ['vae', 0], resolution: 'resize', 'resolution.megapixels': 1, 'images.image0': ['photo', 0] }),
        repaint: n('KSampler', { model: ['unet', 0], positive: ['ref', 0], negative: ['ref', 1], latent_image: ['ref', 2], seed: p.seed, steps: 16, cfg: 1, sampler_name: 'euler', scheduler: 'simple', denoise: 1 }),
        repaired: n('VAEDecode', { samples: ['repaint', 0], vae: ['vae', 0] }),
      }),
      large: n('ImageScaleToTotalPixels', { image: start, upscale_method: 'lanczos', megapixels: 4, resolution_steps: 16 }),
      ready: n('SeedVR2Preprocess', { resized_images: ['large', 0] }),
      sharpVae: n('VAELoader', { vae_name: model('restoreVae') }),
      sharpUnet: n('UNETLoader', { unet_name: model('restore'), weight_dtype: 'default' }),
      latent: n('VAEEncode', { pixels: ['ready', 0], vae: ['sharpVae', 0] }),
      guide: n('SeedVR2Conditioning', { model: ['sharpUnet', 0], vae_conditioning: ['latent', 0] }),
      paint: n('KSampler', { model: ['sharpUnet', 0], positive: ['guide', 0], negative: ['guide', 1], latent_image: ['latent', 0], seed: p.seed, steps: 1, cfg: 1, sampler_name: 'euler', scheduler: 'simple', denoise: 1 }),
      decoded: n('VAEDecode', { samples: ['paint', 0], vae: ['sharpVae', 0] }),
      finished: n('SeedVR2PostProcessing', { images: ['decoded', 0], original_resized_images: ['large', 0], color_correction_method: 'none' }),
      out: n('PreviewImage', { images: ['finished', 0] }),
    };
  },
};
