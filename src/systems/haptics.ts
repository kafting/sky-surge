// Haptics bridge: uses native Capacitor Haptics on iOS when packaged,
// falls back to navigator.vibrate on supported browsers.

interface CapacitorHaptics {
  impact?: (opts: { style: 'LIGHT' | 'MEDIUM' | 'HEAVY' }) => Promise<void>;
  notification?: (opts: { type: 'SUCCESS' | 'WARNING' | 'ERROR' }) => Promise<void>;
}

function getCapHaptics(): CapacitorHaptics | undefined {
  const w = window as unknown as {
    Capacitor?: { Plugins?: { Haptics?: CapacitorHaptics } };
  };
  return w.Capacitor?.Plugins?.Haptics;
}

export class HapticsEngine {
  private enabled = true;

  public setEnabled(v: boolean): void {
    this.enabled = v;
  }

  public light(): void {
    if (!this.enabled) return;
    const cap = getCapHaptics();
    if (cap?.impact) {
      cap.impact({ style: 'LIGHT' }).catch(() => {});
      return;
    }
    navigator.vibrate?.(10);
  }

  public medium(): void {
    if (!this.enabled) return;
    const cap = getCapHaptics();
    if (cap?.impact) {
      cap.impact({ style: 'MEDIUM' }).catch(() => {});
      return;
    }
    navigator.vibrate?.(22);
  }

  public heavy(): void {
    if (!this.enabled) return;
    const cap = getCapHaptics();
    if (cap?.impact) {
      cap.impact({ style: 'HEAVY' }).catch(() => {});
      return;
    }
    navigator.vibrate?.([35, 20, 45]);
  }

  public success(): void {
    if (!this.enabled) return;
    const cap = getCapHaptics();
    if (cap?.notification) {
      cap.notification({ type: 'SUCCESS' }).catch(() => {});
      return;
    }
    navigator.vibrate?.([15, 30, 25]);
  }
}
