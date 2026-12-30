export const layouts = [
  { id: 'row', label: 'Crowd' },
  { id: 'mirror', label: 'Mirror' },
  { id: 'pyramid', label: 'Pyramid' },
] as const;

export const backdrops = [
  { id: 'none', label: 'None' },
  { id: 'studio', label: 'Studio' },
  { id: 'peach', label: 'Peach' },
  { id: 'aurora', label: 'Aurora' },
  { id: 'space', label: 'Space' },
  { id: 'neon', label: 'Neon' },
  { id: 'park', label: 'Park' },
] as const;

export type StudioSettings = {
  count: number;
  layout: typeof layouts[number]['id'];
  backdrop: typeof backdrops[number]['id'] | 'photo';
  echo: boolean;
  delay: number;
  magic: boolean;
};

export const initialSettings: StudioSettings = {
  count: 3, layout: 'row', backdrop: 'none', echo: false, delay: 10, magic: false,
};

export const echoCapacity = 60;

export function echoAge(step: number, copies: number, spacing: number) {
  const last = copies - 1;
  return last > 0 ? Math.round(step * Math.min(spacing, (echoCapacity - 1) / last)) : 0;
}
