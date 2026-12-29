// Telugu voice-over: words in English, Telugu or Tinglish -> spoken Telugu on a video. The voice is Maya 2, in voice/.
// It has no ComfyUI graph of its own; lib/queue.js hands it to the voice service. ComfyUI only turns the words into Telugu.
import { need } from '../lib/config.js';

const VOICES = { Ahana: 'young, bright', Jahnavi: 'warm, friendly', Vaidehi: 'calm, gentle', Charvi: 'young, energetic', Malini: 'mature, steady' };
const MOODS = { '': 'Normal', excited: 'Excited', laughs: 'Laughing', whispers: 'Whispering', sighs: 'Sighing', sad: 'Sad' }; // the tags Maya knows

export default {
  id: 'telugu-voice',
  order: 4.8,
  name: 'Telugu voice-over',
  emoji: '🎙️',
  tagline: 'Type in English, Telugu or Tinglish and hear it in Telugu on your video',
  action: 'Add the voice',
  reuse: 'Add a voice',
  kind: 'video',
  engine: 'voice',
  needs: need('translator'),
  helper: { guide: ['telugu-speech'], model: 'translator', type: 'stable_diffusion', label: 'Turn into Telugu' },
  fields: [
    { name: 'video', type: 'video', label: 'Your video', required: true, pick: true, many: true },
    {
      name: 'prompt', type: 'text', label: 'What should she say?', required: true, max: 600,
      placeholder: 'hi ra, ela unnav? em chestunnav?',
      ideas: ['Hi ra, ela unnav? Em chestunnav?', 'Hello everyone, welcome to my channel!', 'Ee video nachithe like cheyandi, share cheyandi'],
    },
    { name: 'voice', type: 'choice', menu: true, label: 'Voice', default: 'Ahana', options: Object.entries(VOICES).map(([value, how]) => ({ value, label: `${value} (${how})` })) },
    { name: 'mood', type: 'choice', menu: true, label: 'Mood', default: '', options: Object.entries(MOODS).map(([value, label]) => ({ value, label })) },
    { name: 'sound', type: 'choice', brief: 'Old sound:', label: 'Sound already in the video', default: 'off', options: [{ value: 'off', label: 'Remove' }, { value: 'quiet', label: 'Keep it quietly' }] },
    { name: 'seed', type: 'seed', label: 'Seed', advanced: true },
  ],
};
