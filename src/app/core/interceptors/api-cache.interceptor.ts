import { HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { of, tap } from 'rxjs';
import { ApiCacheService } from '../services/api-cache.service';
import { AuthService } from '../services/auth.service';
import { InventoryContextService } from '../services/inventory-context';

export const apiCacheInterceptor: HttpInterceptorFn = (req, next) => {
  const cache = inject(ApiCacheService);
  const auth = inject(AuthService);
  const inventory = inject(InventoryContextService);
  const bypass = req.headers.has('X-Bypass-Api-Cache') || req.headers.get('Cache-Control') === 'no-cache';
  const path = req.url.toLowerCase();
  // Inventories endpoints identify their own scope in the URL; the inventory selector
  // must not fragment these cached lists or share records between page visits.
  const inventoryIndependent = path.includes('/access/me') || path.includes('/inventories');
  const inventoryId = inventoryIndependent ? 0 : (inventory.activeInventoryId ?? 0);
  const cacheKey = auth.getCacheScope() + '|inventory:' + inventoryId + '|' + req.urlWithParams;

  if (bypass) {
    const cleanRequest = req.clone({ headers: req.headers.delete('X-Bypass-Api-Cache') });
    if (req.method !== 'GET') return next(cleanRequest);
    const ttl = cache.ttlFor(req.url);
    if (ttl <= 0) return next(cleanRequest);
    // A manual refresh bypasses the old value, then replaces it with the fresh response.
    return next(cleanRequest).pipe(tap(event => {
      if (event instanceof HttpResponse && event.status === 200) cache.set(cacheKey, event, ttl);
    }));
  }

  if (req.method === 'GET') {
    const ttl = cache.ttlFor(req.url);
    if (ttl > 0) {
      const cached = cache.get(cacheKey);
      if (cached) return of(cached);
      return cache.coalesce(cacheKey, ttl, () => next(req));
    }
    return next(req);
  }

  return next(req).pipe(tap(event => {
    if (
      event instanceof HttpResponse &&
      event.status >= 200 &&
      event.status < 300 &&
      !path.includes('/refreshsession')
    ) {
      cache.clearAll();
    }
  }));
};
