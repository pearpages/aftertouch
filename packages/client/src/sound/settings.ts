import type { SoundSettings } from '../ports.ts'

/** Volume steps: 0 is silent, 10 the loudest. */
export const MAX_VOLUME = 10
/** A first match starts at 7 of 10: clearly on, with room to go up. */
export const DEFAULT_SOUND: SoundSettings = { volume: 7, muted: false }
/** Where the settings are kept between matches, the same key for the demo and Futbol Manager. */
export const SOUND_STORAGE_KEY = 'aftertouch.sound'

/** A key that changes the sound (#27): M mutes and unmutes, − and + step the volume. */
export type SoundKey = 'mute' | 'quieter' | 'louder'

/**
 * The settings after a key: M toggles mute and keeps the volume; − and + move one step,
 * within 0–10, and unmute, since whoever changes the volume wants to hear it.
 *
 * @example adjustSound({ volume: 7, muted: true }, 'louder') // { volume: 8, muted: false }
 */
export function adjustSound(settings: SoundSettings, key: SoundKey): SoundSettings {
  if (key === 'mute') return { ...settings, muted: !settings.muted }
  const step = key === 'louder' ? 1 : -1
  return { volume: Math.max(0, Math.min(MAX_VOLUME, settings.volume + step)), muted: false }
}

/**
 * The gain the settings give, 0–1: squared, since the ear hears loudness roughly on that
 * curve, so each step sounds like the same change.
 *
 * @example gainOf({ volume: 5, muted: false }) // 0.25
 */
export function gainOf(settings: SoundSettings): number {
  if (settings.muted) return 0
  const share = settings.volume / MAX_VOLUME
  return share * share
}

/** The part of the browser's `Storage` the settings use, so tests pass a map. */
export interface SettingsStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

/**
 * The settings kept in `storage`, or the defaults when there are none, or they are not ours
 * (bad JSON, a volume out of range): storage is outside input, parsed here and nowhere else.
 *
 * @example readSound(window.localStorage) // { volume: 7, muted: false }
 */
export function readSound(storage: SettingsStorage | null): SoundSettings {
  const raw = safely(() => storage?.getItem(SOUND_STORAGE_KEY) ?? null, null)
  if (raw === null) return DEFAULT_SOUND
  const parsed: unknown = safely(() => JSON.parse(raw) as unknown, null)
  if (typeof parsed !== 'object' || parsed === null) return DEFAULT_SOUND
  const { volume, muted } = parsed as Record<string, unknown>
  if (typeof volume !== 'number' || !Number.isInteger(volume)) return DEFAULT_SOUND
  if (volume < 0 || volume > MAX_VOLUME || typeof muted !== 'boolean') return DEFAULT_SOUND
  return { volume, muted }
}

/**
 * Keeps `settings` in `storage` for the next match. A storage that refuses (private mode, a
 * full quota) is ignored: the sound still changes, it just is not remembered.
 */
export function writeSound(storage: SettingsStorage | null, settings: SoundSettings): void {
  safely(() => storage?.setItem(SOUND_STORAGE_KEY, JSON.stringify(settings)), undefined)
}

/** The browser's local storage, or null where reading it throws (blocked cookies, a sandbox). */
export function browserStorage(): SettingsStorage | null {
  return safely(() => globalThis.localStorage ?? null, null)
}

const safely = <T>(run: () => T, fallback: T): T => {
  try {
    return run()
  } catch {
    return fallback
  }
}
