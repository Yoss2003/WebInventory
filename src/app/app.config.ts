import { ApplicationConfig } from '@angular/core';
import { provideRouter, withViewTransitions, ActivatedRouteSnapshot } from '@angular/router';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { routes } from './app.routes';
import { jwtInterceptor } from './core/interceptors/jwt.interceptor';
import { apiCacheInterceptor } from './core/interceptors/api-cache.interceptor';

let activeRouteTransitions = 0;

function getPrimaryRoutePath(snapshot: ActivatedRouteSnapshot): string {
  const segments: string[] = [];
  let current: ActivatedRouteSnapshot | null = snapshot.root;

  while (current) {
    const path = current.routeConfig?.path;
    if (path) segments.push(path);

    current = current.children.find(child => child.outlet === 'primary') ?? null;
  }

  return segments.join('/');
}

export const appConfig: ApplicationConfig = {
  providers: [
    provideRouter(routes, withViewTransitions({
      skipInitialTransition: true,
      onViewTransitionCreated: ({ from, to, transition }) => {
        const prefersReducedMotion =
          typeof window !== 'undefined' &&
          window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        // No anima cambios de query/fragmento ni actualizaciones de la misma ruta.
        if (prefersReducedMotion || getPrimaryRoutePath(from) === getPrimaryRoutePath(to)) {
          transition.skipTransition();
          return;
        }

        const root = document.documentElement;
        activeRouteTransitions++;
        root.classList.add('inv-route-transition');

        const cleanup = (): void => {
          activeRouteTransitions = Math.max(0, activeRouteTransitions - 1);
          if (activeRouteTransitions === 0) {
            root.classList.remove('inv-route-transition');
          }
        };

        void transition.finished.then(cleanup, cleanup);
      }
    })),
    provideHttpClient(withInterceptors([jwtInterceptor, apiCacheInterceptor])),
    provideAnimationsAsync()
  ]
};
