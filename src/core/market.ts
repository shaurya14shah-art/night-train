import { content, type DecorSpec, type GoodSpec } from './content';
import { save } from './save';
import type { Charm } from './smallhours';

const M = content.market;
export type Item = { charm?: Charm; good?: GoodSpec; decor?: DecorSpec };
const furniture = content.decor.filter((d) => d.from === 'moth');
export const itemOf = (id: string): Item | null => { const charm = M.charms.find((c) => c.id === id), good = M.goods.find((g) => g.id === id), decor = furniture.find((d) => d.id === id); return charm || good || decor ? { charm, good, decor } : null; };
export const thing = (it: Item | null) => it?.charm ?? it?.good ?? (it?.decor as { id: string; name: string; text: string; price: number } | undefined);
export const owns = (id: string) => save.data.owned.includes(id);

export function earn(n: number) { if (n > 0) save.patch({ glims: save.data.glims + n }); return n; }

/** Repack the suitcase: one charm if any are left, then whatever else fell off whatever else. */
export function restock(rand = Math.random) {
  const left = (ids: { id: string }[]) => ids.map((x) => x.id).filter((id) => !owns(id)).map((id) => ({ id, k: rand() })).sort((a, b) => a.k - b.k).map((x) => x.id);
  const charm = left(M.charms).slice(0, 1), goods = left([...M.goods, ...M.charms.filter((c) => c.id !== charm[0])]), room = left(furniture).slice(0, 1);       // and one stick of furniture
  save.patch({ stock: [...charm, ...room, ...goods].slice(0, 4) });
}
export function buy(id: string): boolean {
  const it = itemOf(id), x = thing(it); if (!x || !save.data.stock.includes(id) || save.data.glims < x.price) return false;
  const stock = save.data.stock.map((s) => (s === id ? '' : s)), glims = save.data.glims - x.price;
  if (it!.good?.kind === 'tip') { save.patch({ glims, stock, tip: true }); return true; }
  save.patch({ glims, stock, owned: [...save.data.owned, id] }); use(id, true); return true;
}
/** Put something to use, or put it away. Three charms fit in a waistcoat. */
export function use(id: string, on?: boolean) {
  const it = itemOf(id); if (!it || !owns(id)) return;
  if (it.charm) { const has = save.data.charms.includes(id), want = on ?? !has; if (want === has || (want && save.data.charms.length >= 3)) return; save.patch({ charms: want ? [...save.data.charms, id] : save.data.charms.filter((c) => c !== id) }); return; }
  const k = it.good?.kind; if (k !== 'curtains' && k !== 'lamp' && k !== 'punch') return;
  save.patch({ worn: { ...save.data.worn, [k]: (on ?? save.data.worn[k] !== id) ? id : undefined } });
}
export const inUse = (id: string) => { const g = itemOf(id)?.good; return save.data.charms.includes(id) || g?.kind === 'wagon' || Object.values(save.data.worn).includes(id); };
export const worn = (kind: 'curtains' | 'lamp' | 'punch') => itemOf(save.data.worn[kind] ?? '')?.good;
export const blueprints = () => save.data.owned.map((id) => itemOf(id)?.good?.wagon).filter((w): w is string => !!w);
export const away = () => ({ sightings: Object.keys(save.data.journal).length, stubs: Object.keys(save.data.stubs).length, rides: Object.values(save.data.people).reduce((a, p) => a + p.rides, 0) });
