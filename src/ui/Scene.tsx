import type { Specialty } from '../core/types'
import { cx } from './cx'

/* Photos are from Pexels (free licence); docs/photo-credits.md lists each one. They illustrate a
   subject, not a real case, so they stay decorative: empty alt, never captioned as evidence. */

export type SceneKind = 'valley' | 'grid' | 'solar' | 'estate' | 'forest' | 'coast'
export type SceneLight = 'day' | 'dawn' | 'dusk'
export type StepPhoto = 'survey' | 'contract' | 'construction'

const FILES = import.meta.glob<string>('../assets/photos/*.webp', { eager: true, import: 'default' })
const photo = (name: string): string | undefined => FILES[`../assets/photos/${name}.webp`]

function Photo({ src, className }: { src?: string; className?: string }) {
  return <img src={src} alt="" draggable={false} className={cx('block size-full object-cover', className)} />
}

/** Wide landscape. Falls back to the daytime photo when a subject has no version for that light. */
export function Scene({ kind = 'valley', light = 'day', className }: { kind?: SceneKind; light?: SceneLight; className?: string }) {
  return <Photo src={photo(`${kind}-${light}`) ?? photo(`${kind}-day`)} className={className} />
}

/** Close-ups, for when a list has more cases of one machine than that machine has photos. */
const CROPS = ['', 'origin-[25%_75%] scale-[1.7]', 'origin-[80%_35%] scale-[1.7]', 'origin-[50%_100%] scale-[1.35]', 'origin-[20%_20%] scale-[1.8]']

/** Every photo of a machine: `equip-x`, then `equip-x-2`, `equip-x-3`. */
function equipmentPhotos(equip: Specialty): string[] {
  return [`equip-${equip}`, `equip-${equip}-2`, `equip-${equip}-3`].map(photo).filter((src) => src !== undefined)
}

/**
 * The kind of machine a case is about. `pick` counts through that machine's photos, then through
 * close-ups of them, so 0 is always the main photo.
 */
export function EquipmentScene({ equip, pick = 0, className }: { equip: Specialty; pick?: number; className?: string }) {
  const photos = equipmentPhotos(equip)
  if (!photos.length) return <Photo src={photo('solar-day')} className={className} />
  return <Photo src={photos[pick % photos.length]} className={cx(CROPS[Math.floor(pick / photos.length) % CROPS.length], className)} />
}

/** People at work, for the pages that explain the process. */
export function StepScene({ step, className }: { step: StepPhoto; className?: string }) {
  return <Photo src={photo(`step-${step}`)} className={className} />
}
