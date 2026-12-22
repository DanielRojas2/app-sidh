import { Injectable, computed, signal } from '@angular/core';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt(): Promise<void>;
}

@Injectable({ providedIn: 'root' })
export class PwaInstallService {
  private deferredPrompt = signal<BeforeInstallPromptEvent | null>(null);
  private readonly _isInstalled = signal<boolean>(this.detectStandalone());
  private readonly _showInstructions = signal<boolean>(false);

  readonly isInstalled = this._isInstalled.asReadonly();
  readonly showInstructions = this._showInstructions.asReadonly();
  readonly canPromptNatively = computed(() => !!this.deferredPrompt());
  readonly isIos = computed(() =>
    typeof navigator !== 'undefined' && /iphone|ipad|ipod/i.test(navigator.userAgent)
  );
  readonly isInsecureLan = computed(() => {
    if (typeof window === 'undefined') return false;
    const { protocol, hostname } = window.location;
    return protocol === 'http:' && hostname !== 'localhost' && hostname !== '127.0.0.1';
  });

  constructor() {
    if (typeof window === 'undefined') return;

    window.addEventListener('beforeinstallprompt', (e: Event) => {
      e.preventDefault();
      this.deferredPrompt.set(e as BeforeInstallPromptEvent);
    });

    window.addEventListener('appinstalled', () => {
      this._isInstalled.set(true);
      this.deferredPrompt.set(null);
      this._showInstructions.set(false);
    });
  }

  async install(): Promise<'accepted' | 'dismissed' | 'manual'> {
    const promptEvent = this.deferredPrompt();
    if (!promptEvent) {
      this._showInstructions.set(true);
      return 'manual';
    }

    await promptEvent.prompt();
    const { outcome } = await promptEvent.userChoice;
    if (outcome === 'accepted') {
      this._isInstalled.set(true);
    }
    this.deferredPrompt.set(null);
    return outcome;
  }

  closeInstructions(): void {
    this._showInstructions.set(false);
  }

  private detectStandalone(): boolean {
    if (typeof window === 'undefined') return false;
    const mq = window.matchMedia?.('(display-mode: standalone)').matches;
    const iosStandalone = Boolean((navigator as { standalone?: boolean }).standalone);
    return Boolean(mq || iosStandalone);
  }
}
