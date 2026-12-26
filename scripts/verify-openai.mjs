import { generate, StudioError } from '../app/api/prompt/engine.ts';
import { defaults, requestSchema } from '../lib/prompt-studio.ts';

// One synthetic preview check. Never log credentials, API responses or product content.
async function check() {
  if (!process.env.OPENAI_API_KEY?.trim()) return 'missing secret';
  const run = input => generate(requestSchema.parse(input));
  const { product } = await run({task:'analyze',url:'',images:[],notes:'Kipas meja USB putih, tiga kelajuan, boleh dilipat rata. Harga RM45.'});
  if (!product.name || !product.price.includes('45')) return 'product mismatch';
  console.log('Studio preview: product ok');
  const settings = {...defaults,duration:'10',concept:'Product Demo',audio:'Voiceover'};
  const { hooks, body, shots } = await run({task:'script',product,settings});
  if (hooks.length !== 3 || !body || !shots.length) return 'script mismatch';
  console.log('Studio preview: script ok');
  const {prompt} = await run({task:'prompt',product,settings,hook:hooks[0],body,shots});
  return prompt.includes(hooks[0]) && prompt.includes(body) && prompt.includes('9:16') && prompt.includes('10-second') ? 'prompt ok' : 'prompt mismatch';
}
if (process.env.VERCEL_ENV==='preview' && process.env.VERCEL_GIT_COMMIT_REF==='feature/ai-prompt-studio') {
  try {
    console.log('Studio preview:', await check());
  } catch (e) {
    // Only predefined local errors have display-safe messages.
    console.log('Studio preview:', e instanceof StudioError ? e.message : 'validation or network error');
  }
}
