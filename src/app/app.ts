import { Component, signal, inject, PLATFORM_ID, DestroyRef } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Router, RouterOutlet, NavigationEnd } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter, take } from 'rxjs';
import { ToastContainerComponent } from './shared/toast/toast-container';
import { TableOverlayScrollbarService } from './shared/ui/services/table-overlay-scrollbar.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, ToastContainerComponent],
  styleUrl: './app.scss',
  templateUrl: './app.html'
})
export class App {
  private readonly floatingTableScroll = inject(TableOverlayScrollbarService);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private splashDismissed = false;
  private statusTimer: number | null = null;
  private swapTimer: number | null = null;

  private readonly splashMessages = [
    'Verificando sesión y permisos...',
    'Sincronizando inventarios y catálogos...',
    'Conectando proveedores y operaciones...',
    'Preparando analítica inteligente...'
  ];

  ngAfterViewInit(): void {
    this.floatingTableScroll.start();
    this.startDynamicStatus();
    this.scheduleSplashDismiss();
  }

  private startDynamicStatus(): void {
    if (!isPlatformBrowser(this.platformId) || this.splashDismissed) return;

    let index = 0;
    this.statusTimer = window.setInterval(() => {
      if (this.splashDismissed) {
        this.clearStatusTimers();
        return;
      }
      this.setSplashStatus(this.splashMessages[index % this.splashMessages.length]);
      index++;
    }, 1100);
  }

  private setSplashStatus(text: string): void {
    const el = document.getElementById('omni-splash-status');
    if (!el || el.textContent === text) return;

    el.classList.add('is-changing');
    if (this.swapTimer !== null) {
      window.clearTimeout(this.swapTimer);
    }
    this.swapTimer = window.setTimeout(() => {
      el.textContent = text;
      el.classList.remove('is-changing');
    }, 160);
  }

  private clearStatusTimers(): void {
    if (this.statusTimer !== null) {
      window.clearInterval(this.statusTimer);
      this.statusTimer = null;
    }
    if (this.swapTimer !== null) {
      window.clearTimeout(this.swapTimer);
      this.swapTimer = null;
    }
  }

  private scheduleSplashDismiss(): void {
    if (!isPlatformBrowser(this.platformId) || this.splashDismissed) return;

    const fallbackTimer = window.setTimeout(() => {
      this.dismissSplash();
    }, 8000);

    const fontsReady = 'fonts' in document ? document.fonts.ready : Promise.resolve();

    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        take(1),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(() => {
        Promise.race([
          fontsReady,
          new Promise<void>(resolve => window.setTimeout(resolve, 600))
        ]).then(() => {
          window.clearTimeout(fallbackTimer);
          this.setSplashStatus('Listo');
          window.setTimeout(() => {
            requestAnimationFrame(() => this.dismissSplash());
          }, 180);
        });
      });
  }

  private dismissSplash(): void {
    if (!isPlatformBrowser(this.platformId) || this.splashDismissed) return;
    this.splashDismissed = true;
    this.clearStatusTimers();

    const splash = document.getElementById('omni-splash');
    if (!splash) return;

    splash.classList.add('is-hidden');
    window.setTimeout(() => {
      splash.remove();
    }, 320);
  }

  protected readonly title = signal('OmniStock');
}