import type { AlertToneId } from '../types';
import { DEFAULT_ALERT_TONE } from '../defaults';

// Offline Web Audio API chime synthesizer (10 distinct tones) + Vibration + Notifications

let sharedAudioCtx: AudioContext | null = null;
let activeNodes: OscillatorNode[] = [];

function getAudioContext(): AudioContext | null {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

export function stopReminderChime(): void {
  for (const osc of activeNodes) {
    try {
      osc.stop();
      osc.disconnect();
    } catch {
      // Already stopped
    }
  }
  activeNodes = [];
}

function scheduleTone(
  ctx: AudioContext,
  startOffset: number,
  duration: number,
  freq: number,
  type: OscillatorType = 'sine',
  peakGain = 0.22,
  endFreq?: number
): void {
  const start = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (typeof endFreq === 'number') {
    osc.frequency.exponentialRampToValueAtTime(endFreq, start + duration);
  }

  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.01, peakGain), start + Math.min(0.03, duration * 0.25));
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.03);

  activeNodes.push(osc);
  osc.onended = () => {
    activeNodes = activeNodes.filter((n) => n !== osc);
  };
}

export function playReminderChime(toneId: AlertToneId = DEFAULT_ALERT_TONE): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  stopReminderChime();

  switch (toneId) {
    case 'tone_1': {
      // جرس قصير: رنة خفيفة وسريعة لمرة واحدة (~1s)
      scheduleTone(ctx, 0, 0.9, 1046.5, 'sine', 0.22);
      scheduleTone(ctx, 0, 0.6, 2093, 'sine', 0.08);
      break;
    }
    case 'tone_2': {
      // نغمتان هادئتان: دقة مزدوجة ناعمة (~2s)
      scheduleTone(ctx, 0, 0.85, 659.25, 'sine', 0.20);
      scheduleTone(ctx, 0.65, 1.25, 880, 'sine', 0.22);
      break;
    }
    case 'tone_3': {
      // تنبيه ديجيتال قصير: صوت ساعة رقمية سريع
      scheduleTone(ctx, 0, 0.14, 1500, 'square', 0.12);
      scheduleTone(ctx, 0.22, 0.14, 1500, 'square', 0.12);
      scheduleTone(ctx, 0.56, 0.14, 1500, 'square', 0.12);
      scheduleTone(ctx, 0.78, 0.18, 1500, 'square', 0.12);
      break;
    }
    case 'tone_4': {
      // موسيقية قصيرة: 3 نغمات متصاعدة لطيفة
      scheduleTone(ctx, 0, 0.36, 880, 'triangle', 0.22);
      scheduleTone(ctx, 0.26, 0.42, 1174.66, 'triangle', 0.24);
      scheduleTone(ctx, 0.54, 0.85, 1318.51, 'sine', 0.26);
      break;
    }
    case 'tone_5': {
      // جرس فندقي: رنة معدنية واضحة متوسطة الطول (~3s)
      scheduleTone(ctx, 0, 2.8, 1396.91, 'sine', 0.24);
      scheduleTone(ctx, 0, 2.2, 2793.83, 'triangle', 0.10);
      scheduleTone(ctx, 0, 1.4, 4190.74, 'sine', 0.05);
      break;
    }
    case 'tone_6': {
      // تنبيه متكرر: 4 رنات متتالية منتظمة
      for (let i = 0; i < 4; i++) {
        scheduleTone(ctx, i * 0.62, 0.32, 987.77, 'triangle', 0.24);
        scheduleTone(ctx, i * 0.62 + 0.05, 0.28, 1480, 'sine', 0.10);
      }
      break;
    }
    case 'tone_7': {
      // نغمة صالون حماسية: لحن سريع وواضح متوسط الطول (~4s)
      const melody = [
        [0.0, 0.22, 587.33],
        [0.24, 0.22, 783.99],
        [0.48, 0.22, 987.77],
        [0.72, 0.42, 1174.66],
        [1.25, 0.22, 987.77],
        [1.49, 0.48, 1318.51],
        [2.10, 0.22, 783.99],
        [2.34, 0.22, 987.77],
        [2.58, 0.22, 1174.66],
        [2.82, 0.95, 1567.98],
      ];
      for (const [offset, dur, freq] of melody) {
        scheduleTone(ctx, offset, dur, freq, 'triangle', 0.24);
      }
      break;
    }
    case 'tone_8': {
      // منبه طويل قوي: رنين مستمر متقطع لمدة 5 ثوانٍ (مثالي وقت الضجيج والسيشوار)
      for (let i = 0; i < 10; i++) {
        const t = i * 0.48;
        scheduleTone(ctx, t, 0.26, i % 2 === 0 ? 1150 : 1420, 'sawtooth', 0.18);
        scheduleTone(ctx, t, 0.26, i % 2 === 0 ? 2300 : 2840, 'square', 0.06);
      }
      break;
    }
    case 'tone_9': {
      // تنبيه متصاعد طويل: يبدأ هادئاً ثم يرتفع صوته وتردده تدريجياً لمدة 6 ثوانٍ
      const steps = 12;
      for (let i = 0; i < steps; i++) {
        const ratio = i / (steps - 1);
        const startFreq = 440 + ratio * 980;
        const endFreq = startFreq + 90;
        const gain = 0.06 + ratio * 0.24;
        scheduleTone(ctx, i * 0.48, 0.36, startFreq, 'triangle', gain, endFreq);
      }
      break;
    }
    case 'tone_10': {
      // جرس إنذار واضح: نغمة مزدوجة قوية تتكرر 4 مرات لا يمكن تفويتها
      for (let i = 0; i < 4; i++) {
        const base = i * 1.05;
        scheduleTone(ctx, base, 0.28, 1280, 'square', 0.20);
        scheduleTone(ctx, base, 0.28, 960, 'sawtooth', 0.10);
        scheduleTone(ctx, base + 0.34, 0.34, 1720, 'square', 0.22);
        scheduleTone(ctx, base + 0.34, 0.34, 1280, 'sawtooth', 0.11);
      }
      break;
    }
  }
}

export function triggerDeviceVibration(): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([220, 120, 220, 120, 320]);
    }
  } catch {
    // ignore
  }
}

export async function requestNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted' || Notification.permission === 'denied') {
    return Notification.permission;
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return 'denied';
  }
}

export function sendSystemNotification(title: string, body: string): void {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;
  try {
    new Notification(title, {
      body,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      dir: 'rtl',
      lang: 'ar',
    });
  } catch {
    // Fallback silently if Notification constructor blocked in browser context
  }
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    textarea.remove();
    return ok;
  } catch {
    return false;
  }
}
