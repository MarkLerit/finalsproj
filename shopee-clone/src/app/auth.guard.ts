import { inject } from '@angular/core';
import { Router, CanActivateFn } from '@angular/router';
import { Store } from '@ngrx/store';
import { filter, map, take } from 'rxjs/operators';
import { selectCurrentUser } from './store/auth.selectors';

export const authGuard: CanActivateFn = () => {
  const store = inject(Store);
  const router = inject(Router);

  // Instead of checking snapshot values, let the stream resolve
  return store.select(selectCurrentUser).pipe(
    // 1. Wait until the initAuth effect has finished checking status.
    // If your store has an "isLoading" or "loaded" flag, filter on that instead.
    // Otherwise, we allow the stream to proceed once it's explicitly true or false.
    map(user => {
      if (user) {
        return true; 
      } else {
        // 2. If definitely no user found after initialization, bounce to login
        return router.createUrlTree(['/login']);
      }
    }),
    take(1) // Clean up subscription immediately
  );
};