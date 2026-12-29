// Makes a finished video twice as large and sharper with RelayVSR, and smooths slow ones (16 frames a second becomes 32) with FILM.
// Same graphs as ComfyUI's utility_relayvsr_video_x2_upscale and utility_video_frame_interpolation templates.
import { model, need } from '../lib/config.js';
import { saveVideo } from '../lib/wan.js';


export default {
  id: 'enhance-video',
  order: 4.6,
  name: 'Enhance a video',
  emoji: '💎',
  tagline: 'Twice the size, sharper and smoother. For small videos of up to 8 seconds.',
  action: 'Enhance my video',
  reuse: 'Enhance it',
  maxSeconds: 9, // 10 seconds works on 8 GB graphics and 32 GB memory, but only just
  maxSide: 1300, // the result is twice as large, so big videos would fill the memory
  kind: 'video',
  timeoutMin: 60,
  weights: { KSampler: 60, VSRDecode: 20, FrameInterpolate: 10 },
  needs: need('enhance', 'enhanceVae', 'smooth'),
  fields: [{ name: 'video', type: 'video', label: 'Your video', required: true, pick: true, many: true }],
  build: (p, n) => ({
    old: n('LoadVideo', { file: p.video }),
    parts: n('GetVideoComponents', { video: ['old', 0] }),
    // Only the branch that is needed runs. Smoothing comes last, so there are half as many frames to enlarge.
    slow: n('ComfyMathExpression', { expression: '1 if a < 20 else 0', 'values.a': ['parts', 2] }),
    between: n('FrameInterpolationModelLoader', { model_name: model('smooth') }),
    smooth: n('FrameInterpolate', { interp_model: ['between', 0], images: ['decoded', 0], multiplier: 2 }),
    frames: n('ComfySwitchNode', { switch: ['slow', 2], on_false: ['decoded', 0], on_true: ['smooth', 0] }),
    rate: n('ComfyMathExpression', { expression: 'a * 2 if a < 20 else a', 'values.a': ['parts', 2] }),
    unet: n('UNETLoader', { unet_name: model('enhance'), weight_dtype: 'default' }),
    vae: n('VAELoader', { vae_name: model('enhanceVae') }),
    guide: n('RelayVSRConditioning', { model: ['unet', 0], images: ['parts', 0] }),
    paint: n('KSampler', { model: ['unet', 0], positive: ['guide', 0], negative: ['guide', 0], latent_image: ['guide', 1], seed: 42, steps: 1, cfg: 1, sampler_name: 'euler', scheduler: 'simple', denoise: 1 }),
    decoded: n('VSRDecode', { vae: ['vae', 0], samples: ['paint', 0], images: ['parts', 0], detail: 1 }),
    clipOut: n('CreateVideo', { images: ['frames', 0], fps: ['rate', 0], audio: ['parts', 1] }),
    out: saveVideo(n, ['clipOut', 0]),
  }),
};
