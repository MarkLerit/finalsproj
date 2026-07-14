import { Injectable, inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { map, tap } from 'rxjs/operators';
import * as AuthActions from './auth.actions';

@Injectable()
export class AuthEffects {
  private actions$ = inject(Actions);
  private platformId = inject(PLATFORM_ID);

  initAuth$ = createEffect(() =>
    this.actions$.pipe(
      ofType(AuthActions.initAuth),
      map(() => {
        // Safe standard approach for Angular SSR applications
        if (isPlatformBrowser(this.platformId)) {
          const userString = localStorage.getItem('user');
          if (userString) {
            try {
              const user = JSON.parse(userString);
              return AuthActions.loginSuccess({ user });
            } catch (e) {
              // Invalid or corrupt data in localStorage
              localStorage.removeItem('user');
              return AuthActions.logoutSuccess();
            }
          }
        }
        // No user in localStorage or running on the server
        return AuthActions.logoutSuccess();
      })
    )
  );

  // Effect to save user to localStorage on login/update
  saveUser$ = createEffect(
    () =>
      this.actions$.pipe(
        ofType(AuthActions.loginSuccess, AuthActions.updateUser),
        tap(({ user }) => {
          if (isPlatformBrowser(this.platformId)) {
            localStorage.setItem('user', JSON.stringify(user));
          }
        })
      ),
    { dispatch: false }
  );

  // Effect to clear localStorage on logout and signal success
  logout$ = createEffect(() =>
    this.actions$.pipe(
      ofType(AuthActions.logout),
      tap(() => {
        if (isPlatformBrowser(this.platformId)) {
          localStorage.removeItem('user');
        }
      }),
      map(() => AuthActions.logoutSuccess())
    )
  );
}