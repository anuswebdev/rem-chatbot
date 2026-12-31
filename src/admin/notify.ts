import type { AdminPrefs } from '../mock/prefs'

export function beep(frequency = 880) {
  try {
    const audio = new AudioContext()
    const oscillator = audio.createOscillator()
    const gain = audio.createGain()
    oscillator.frequency.value = frequency
    gain.gain.value = 0.04
    oscillator.connect(gain)
    gain.connect(audio.destination)
    oscillator.onended = () => void audio.close()
    oscillator.start()
    oscillator.stop(audio.currentTime + 0.12)
  } catch {
    // Browsers can block audio until the page has been clicked.
  }
}

export function desktopNotice(prefs: AdminPrefs, title: string, body: string) {
  if (prefs.desktop && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
    new Notification(title, { body })
  }
}

export function notify(prefs: AdminPrefs, title: string, body: string) {
  if (prefs.sound) beep()
  desktopNotice(prefs, title, body)
}
