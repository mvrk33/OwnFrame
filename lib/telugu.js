// What the Telugu features share: the voices, the moods and how words are turned into Telugu.
// Every Maya 2 voice that was trained on Telugu, with its makers' description.
const VOICES = {
  Women: { Ahana: 'young, bright', Jahnavi: 'warm, friendly', Vaidehi: 'calm, gentle', Charvi: 'young, energetic', Malini: 'mature, steady' },
  Men: { Nakul: 'young, bright', Satvik: 'young, friendly', Sreekar: 'natural, chatty', Siddhant: 'clear, professional', Anirban: 'steady narrator', Vasant: 'mature narrator' },
};
const MOODS = { '': 'Normal', excited: 'Excited', laughs: 'Laughing', whispers: 'Whispering', sighs: 'Sighing', sad: 'Sad' }; // the tags Maya knows

export const teluguHelper = { guide: ['telugu-speech'], model: 'translator', type: 'stable_diffusion', label: 'Turn into Telugu' };
export const voiceFields = [
  { name: 'voice', type: 'choice', menu: true, label: 'Voice', default: 'Ahana', options: Object.entries(VOICES).flatMap(([group, list]) => Object.entries(list).map(([value, how]) => ({ value, label: `${value} (${how})`, group }))) },
  { name: 'mood', type: 'choice', menu: true, label: 'Mood', default: '', options: Object.entries(MOODS).map(([value, label]) => ({ value, label })) },
];
