import { ages, missions, type Age, type Mission, type World } from '../config/quests'

export type Profile = { name: string, age: Age }
export type Progress = Record<Mission, number> & { completed?: string, preview?: boolean }

export const demo = import.meta.env.VITE_DEV_UNLOCK === 'true' ||
  (import.meta.env.DEV && new URLSearchParams(location.search).get('demo') === 'unlock')

const prefix = 'playspark_ar_'
function read(key: string) {
  try { return JSON.parse(localStorage.getItem(prefix + key) || 'null') }
  catch { return null }
}

export function save(key: string, value: unknown) {
  try {
    localStorage.setItem(prefix + key, JSON.stringify(value))
    return true
  } catch { return false }
}

export const hasPass = () => demo || read('unlocked') === true
export const isMuted = () => read('muted') === true

export function loadProfile(): Profile {
  const player = read('profile')
  return {
    name: typeof player?.name === 'string' ? player.name.slice(0, 30) : '',
    age: ages.find(age => player?.age === age) ?? '5–6'
  }
}

export function loadProgress(world: World): Progress {
  const data = read(world.id)
  const result: Progress = { explorer: 0, quiz: 0, order: 0, preview: data?.preview === true }
  for (const key of missions) {
    const count = data?.[key]
    if (Number.isInteger(count) && count >= 0 && count <= world.missions[key].targets.length) result[key] = count
  }
  if (typeof data?.completed === 'string' && Number.isFinite(Date.parse(data.completed))) result.completed = data.completed
  return result
}
