// The prompt helper: a second model that looks at the picture and rewrites a short request as a full description.
// What it is told to do is in config/helper/*.txt, one file per kind of job.
import { instructions, model, need } from './config.js';
import { HELPER_RULE } from './safety.js';

export const detailNeeds = need('helper');
export const detailField = {
  name: 'detail', type: 'choice', label: 'Add detail to my words (slower)', default: 'on',
  brief: 'Detail', options: [{ value: 'off', label: 'Off' }, { value: 'on', label: 'On' }],
};

/** Only the rewriting, for the "Improve my words" button. `helper` is { guide, field, last } from the flow file:
 *  guide = file names in config/helper, field = the photo or video to look at, last = look at the end of the video,
 *  model and type = another model than the usual helper, with its CLIPLoader type. */
export function improveGraph({ guide, field, last, model: key, type }, p, n) {
  const video = field === 'video';
  const names = p.image2 ? [...guide, 'edit-photo-second'] : guide;
  const { extra } = addDetail({ ...p, detail: 'on' }, n, p.image2 ? [['seen', 0], ['seen2', 0]] : field ? ['seen', 0] : null, names, key, type);
  return {
    ...(field === 'image' && { seen: n('LoadImage', { image: p.image }) }),
    ...(p.image2 && { seen2: n('LoadImage', { image: p.image2 }) }),
    ...(video && {
      whole: n('LoadVideo', { file: p.video }),
      part: n('Video Slice', { video: ['whole', 0], start_time: last ? -0.25 : 0, duration: last ? 0 : 0.25, strict_duration: false }),
      parts: n('GetVideoComponents', { video: ['part', 0] }),
      seen: n('ImageFromBatch', { image: ['parts', 0], batch_index: last ? 4095 : 0, length: 1 }),
    }),
    ...extra,
    said: n('PreviewAny', { source: ['detailed', 0] }),
  };
}

/** One picture link such as ['photo', 0], a list of them, or null. */
const imagesOf = (image) => Object.fromEntries((!image ? [] : Array.isArray(image[0]) ? image : [image]).map((x, i) => [`images.image${i + 1}`, x]));

/** The extra nodes, and `p` with its prompt swapped for the detailed one. Changes nothing when it is off.
 *  `guide` lists file names in config/helper. */
export function addDetail(p, n, image, guide, key = 'helper', type = 'flux3') {
  if (p.detail !== 'on') return { extra: {}, p };
  const images = imagesOf(image); const rule = Object.keys(images).length > 1 ? `\n\n${HELPER_RULE}` : '';
  return {
    p: { ...p, prompt: ['detailed', 0] },
    extra: {
      writer: n('CLIPLoader', { clip_name: model(key), type, device: 'default' }),
      // The template's settings. top_k 1 gives the same words every time.
      detailed: n('TextGenerateV2', {
        clip: ['writer', 0], prompt: p.prompt, ...images, system_prompt: instructions(guide) + rule, max_length: 3584,
        sampling_mode: 'on', 'sampling_mode.temperature': 1, 'sampling_mode.top_k': 1, 'sampling_mode.top_p': 0.95, 'sampling_mode.min_p': 0,
        'sampling_mode.repetition_penalty': 1.05, 'sampling_mode.presence_penalty': 0, 'sampling_mode.seed': 0,
        thinking: false, use_default_template: true, mtp: 'off',
      }),
    },
  };
}
