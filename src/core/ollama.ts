import { content, type PassengerSpec, type WeatherKind } from './content';
import type { Line, Seat } from './save';
import { person } from './passengers';
import { world } from './world';

/**
 * Live conversation through Ollama on this machine. It allows localhost and Tauri pages by
 * itself, so there is no proxy and no key; nothing said on the train leaves the computer.
 */
const C = content.chat, api = (p: string) => `${C.url.replace(/\/$/, '')}${p}`;
let model: string | null = null;

interface Tag { name: string; capabilities?: string[] }
/** Is there a model to talk with? Checked each time a compartment is opened, so starting Ollama later just works. */
export async function ready(): Promise<boolean> {
  try {
    const r = await fetch(api('/api/tags'), { signal: AbortSignal.timeout(1500) });
    if (!r.ok) return false;
    const tags = ((await r.json()) as { models: Tag[] }).models, chatty = tags.filter((t) => (t.capabilities?.includes('completion') ?? true) && !/embed|coder/i.test(t.name));
    model = C.model ? (tags.find((t) => t.name === C.model || t.name === `${C.model}:latest`)?.name ?? null) : (chatty[0]?.name ?? null);
    return !!model;
  } catch { return false; }
}
/** Wait for the model to be in memory. On a busy machine that can take a minute, so nobody is kept waiting on it: the written lines carry on meanwhile. */
let loading: Promise<boolean> | null = null;
export function warm(): Promise<boolean> {
  return (loading ??= fetch(api('/api/chat'), { method: 'POST', signal: AbortSignal.timeout(180000), body: JSON.stringify({ model, messages: [], keep_alive: C.keepAlive, options: { num_ctx: 4096 } }) })
    .then((r) => r.ok, () => false).finally(() => { loading = null; }));
}

const weather: Record<WeatherKind, string> = { clear: 'a clear sky', rain: 'rain on the glass', snow: 'snow falling', fog: 'thick fog' };
export interface Now { hour: number; sky: WeatherKind; where: string; knows?: string }
const brief = (p: PassengerSpec, seat: Seat, past: Line[], now: Now) => {
  const me = person(p.id), said = past.map((l) => `${l.who === 'you' ? 'Conductor' : p.name.split(' ')[0]}: ${l.text}`).join('\n'), name = (id: string) => world.station(id)!.name, first = p.name.split(' ')[0];
  return [
    `You are ${p.name}, ${p.role}, a passenger. ${p.persona}`,
    `Where you are: ${C.setting}`,
    `Now: about ${String(Math.floor(now.hour)).padStart(2, '0')}:${String(Math.floor((now.hour % 1) * 60)).padStart(2, '0')}, ${weather[now.sky]}, the train is ${now.where}. You boarded at ${name(seat.from)} and ${seat.to ? `are going to ${name(seat.to)}` : 'do not know which station you want'}. Your ticket is ${seat.punched ? 'already punched' : 'not punched yet'}.`,
    me.rides ? `You have ridden with this conductor ${me.rides === 1 ? 'once' : `${me.rides} times`} before and are pleased to see them.${said ? ` What you remember saying:\n${said}\nMention it only if it fits.` : ''}` : said ? `Earlier on this ride you talked:\n${said}` : 'You have never met this conductor before.',
    ...(now.knows ? [`What you are travelling for: ${now.knows} If asked for more, be vague and gently funny. Never guess the name of a station you have not been told.`] : []),
    `Reply only with what ${first} says aloud: one to three short sentences, 30 words at most. No stage directions, asterisks, quotation marks, lists or emoji. Calm, warm, particular, a little funny. Call them conductor; never guess whether they are a man or a woman. Never ask for favours or promise objects. Stay in this world, but if the conductor seems truly in distress, drop the whimsy and gently suggest talking to someone they trust.`,
  ].join('\n\n');
};

/** Three short lines at most, whatever the model had in mind. */
export function tidy(raw: string, name: string) {
  let t = raw.replace(/<think>[\s\S]*?<\/think>/g, '').replace(/\*[^*\n]*\*/g, '').replace(/\([^)\n]*\)/g, '').replace(/[“”"]/g, '').replace(/\s*[—–]\s*/g, ', ').replace(/\s+/g, ' ').trim();
  for (const n of [name, name.split(' ')[0]]) if (t.startsWith(`${n}:`)) t = t.slice(n.length + 1).trim();
  const parts = t.match(/[^.!?…]+(?:[.!?…]+|$)\s*/g) ?? [];
  let out = ''; for (const s of parts.slice(0, 3)) { if (out && (out + s).length > 170) break; out += s; }
  out = out.trim();
  return out.length > 190 ? `${out.slice(0, 186).replace(/\s+\S*$/, '')}...` : out;
}

export async function reply(p: PassengerSpec, seat: Seat, past: Line[], talk: Line[], now: Now, signal: AbortSignal): Promise<string | null> {
  if (!model) return null;
  const messages = [{ role: 'system', content: brief(p, seat, past, now) }, { role: 'user', content: '(The conductor slides the compartment door open.)' }, ...talk.slice(-14).map((l) => ({ role: l.who === 'you' ? 'user' : 'assistant', content: l.text }))];
  try {
    const r = await fetch(api('/api/chat'), {
      method: 'POST', signal: AbortSignal.any([signal, AbortSignal.timeout(30000)]),
      body: JSON.stringify({ model, messages, stream: false, think: false, keep_alive: C.keepAlive, options: { num_predict: 110, num_ctx: 4096, temperature: 0.9 } }),
    });
    if (!r.ok) return null;
    return tidy(((await r.json()) as { message?: { content?: string } }).message?.content ?? '', p.name) || null;
  } catch { return null; }
}
