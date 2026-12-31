import type { ReactNode } from 'react'
import { Heart } from 'lucide-react'

export function FavoriteTile({name, favorite, onFavorite, children}: {
  name: string; favorite: boolean; onFavorite: () => void; children: ReactNode
}) {
  return <div className="ps-tile-wrap">
    {children}
    <button type="button" className="ps-tile-favorite" aria-label={'Favorite ' + name}
      aria-pressed={favorite} onClick={onFavorite}>
      <Heart aria-hidden="true" size={22} fill={favorite ? 'currentColor' : 'none'}/>
    </button>
  </div>
}
