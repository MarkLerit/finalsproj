import { ApplicationConfig, isDevMode, APP_INITIALIZER } from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideHttpClient, withFetch } from '@angular/common/http';
import { provideStore } from '@ngrx/store';
import { provideEffects } from '@ngrx/effects';
import { provideStoreDevtools } from '@ngrx/store-devtools';

import { routes } from './app.routes';
import { authReducer } from './store/auth.reducer';
import { AuthEffects } from './store/auth.effects';
import { API_URL } from './api-url.token';
import { AuthService } from './auth.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideRouter(routes),
    provideHttpClient(withFetch()),
    provideStore({ auth: authReducer }),
    provideEffects([AuthEffects]),
    provideStoreDevtools({ maxAge: 25, logOnly: !isDevMode() }),
    { provide: API_URL, useValue: 'http://localhost:5000' },
    
    // CRITICAL FIX: Block router evaluation until the localStorage data is loaded directly into NgRx state tree
    {
      provide: APP_INITIALIZER,
      useFactory: (authService: AuthService) => () => authService.checkAuthSynchronously(),
      deps: [AuthService],
      multi: true
    }
  ]
};