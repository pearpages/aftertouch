import { SILENT, type AudioOut, type SoundSettings } from '../ports.ts'
import { browserStorage, readSound, writeSound } from './settings.ts'
import { webAudioOut } from './web-audio.ts'

/**
 * The browser's sound for one match or drill (#27): Web Audio, with the settings kept in
 * local storage between matches; silent, and nothing read or kept, when `on` is false.
 */
export function browserSound(on: boolean): {
  audio: AudioOut
  settings: { settings?: SoundSettings; onSettings?: (settings: SoundSettings) => void }
} {
  if (!on) return { audio: SILENT, settings: {} }
  const storage = browserStorage()
  return {
    audio: webAudioOut(),
    settings: {
      settings: readSound(storage),
      onSettings: (settings) => writeSound(storage, settings),
    },
  }
}
