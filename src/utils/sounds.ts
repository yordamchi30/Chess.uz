let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export type ChessSound = 'move' | 'capture' | 'check' | 'castle' | 'win' | 'loss' | 'draw' | 'error';

export function playChessSound(kind: ChessSound, enabled: boolean): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;

  const tone = (
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay = 0
  ) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now + delay);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + delay + duration);
    }
    gain.gain.setValueAtTime(0.0001, now + delay);
    gain.gain.linearRampToValueAtTime(volume, now + delay + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + delay);
    osc.stop(now + delay + duration + 0.02);
  };

  try {
    switch (kind) {
      case 'move':
        // Tactile wooden tap
        tone(220, 95, 0.065, 'triangle', 0.18);
        tone(520, 180, 0.035, 'sine', 0.07);
        break;
      case 'capture':
        // Stronger capture clack
        tone(175, 68, 0.09, 'triangle', 0.24);
        tone(680, 190, 0.05, 'square', 0.06);
        break;
      case 'castle':
        tone(220, 95, 0.06, 'triangle', 0.16, 0);
        tone(250, 105, 0.06, 'triangle', 0.16, 0.085);
        break;
      case 'check':
        tone(220, 95, 0.06, 'triangle', 0.16, 0);
        tone(660, 880, 0.14, 'sine', 0.12, 0.04);
        break;
      case 'win':
        tone(392, 392, 0.16, 'triangle', 0.14, 0);
        tone(493.88, 493.88, 0.16, 'triangle', 0.14, 0.1);
        tone(587.33, 587.33, 0.24, 'triangle', 0.16, 0.2);
        tone(783.99, 783.99, 0.38, 'sine', 0.14, 0.32);
        break;
      case 'loss':
        tone(349.23, 329.63, 0.18, 'triangle', 0.13, 0);
        tone(293.66, 261.63, 0.28, 'triangle', 0.13, 0.16);
        break;
      case 'draw':
        tone(392, 392, 0.18, 'sine', 0.11, 0);
        tone(392, 392, 0.24, 'sine', 0.11, 0.15);
        break;
      case 'error':
        tone(190, 140, 0.11, 'sawtooth', 0.08, 0);
        break;
    }
  } catch {
    // Audio playback can be blocked before user gesture
  }
}
