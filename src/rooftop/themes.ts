export type RunnerTheme = 'rooftop' | 'bunny' | 'jungle';

export const runnerThemes = {
  rooftop: { name: 'Rooftop Rescue', route: 'Garden route', item: 'seeds', reward: 'sunshine seeds', destination: 'rooftop garden' },
  bunny: { name: 'Bunny Trail', route: 'Meadow trail', item: 'carrots', reward: 'carrots', destination: 'bunny burrow' },
  jungle: { name: 'Jungle Butterfly Run', route: 'Rainforest trail', item: 'butterflies', reward: 'butterflies', destination: 'butterfly sanctuary' }
} as const;

export const butterflySpecies = [
  { name: 'Blue morpho', primary: 0x248df0, accent: 0x173c78 },
  { name: 'Monarch', primary: 0xf58b32, accent: 0x502b27 },
  { name: 'Glasswing', primary: 0x86e4d2, accent: 0x337d80 },
  { name: 'Swallowtail', primary: 0xf3ce4b, accent: 0x493b71 }
] as const;

export function speciesFor(id: number) {
  return butterflySpecies[id % butterflySpecies.length];
}
