import { Injectable, inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Store } from '@ngrx/store';
import { Observable, tap } from 'rxjs';
import * as AuthActions from './store/auth.actions';
import { selectCurrentUser } from './store/auth.selectors';
import { AppState } from './store/app.state';
import { API_URL } from './api-url.token';

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  private store = inject(Store<AppState>);
  private http = inject(HttpClient);
  private readonly apiUrl = inject(API_URL);
  private readonly platformId = inject(PLATFORM_ID);

  public currentUser$: Observable<any | null> = this.store.select(selectCurrentUser);

  constructor() {
    // Keep this here for general initialization routines
    this.store.dispatch(AuthActions.initAuth());
  }

  /**
   * CRITICAL FIX: Executed synchronously before the Angular router kicks off.
   * Directly hydrats the store to prevent split-second guard redirections on refresh.
   */
  public checkAuthSynchronously(): void {
    if (isPlatformBrowser(this.platformId)) {
      const storedUser = localStorage.getItem('user');
      if (storedUser) {
        try {
          const userPayload = JSON.parse(storedUser);
          this.store.dispatch(AuthActions.loginSuccess({ user: userPayload }));
        } catch (e) {
          console.error('Failed parsing session token during bootstrap hydration', e);
        }
      }
    }
  }

  /**
   * Safe synchronous reader. If the NgRx store hasn't hydrated from the initAuth() 
   * effect yet during a page refresh, it checks localStorage directly as a fallback.
   */
  public get currentUserValue(): any | null {
    let user: any | null = null;
    
    // 1. Try to read from the NgRx Store state first
    this.currentUser$.subscribe(u => user = u).unsubscribe();
    
    // 2. Fallback: If store is empty, check localStorage synchronously using the correct 'user' key
    if (!user && isPlatformBrowser(this.platformId)) {
      const storedUser = localStorage.getItem('user'); 
      if (storedUser) {
        try {
          user = JSON.parse(storedUser);
        } catch (e) {
          console.error('Failed parsing fallback session token', e);
        }
      }
    }
    
    return user;
  }

  login(credentials: { email: string, password: string }): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/api/login`, credentials).pipe(
      tap(response => {
        const userPayload = {
          ...response.user,
          id: response.user.id || response.user._id
        };
        this.store.dispatch(AuthActions.loginSuccess({ user: userPayload }));
      })
    );
  }

  register(credentials: { name: string, email: string, password: string, role: string }): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/api/register`, credentials).pipe(
      tap(response => {
        const userPayload = {
          ...response.user,
          id: response.user.id || response.user._id
        };
        this.store.dispatch(AuthActions.loginSuccess({ user: userPayload }));
      })
    );
  }

  registerCourier(credentials: { name: string, email: string, password: string }): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/api/register/courier`, credentials).pipe(
      tap(response => {
        const userPayload = {
          ...response.user,
          id: response.user.id || response.user._id
        };
        this.store.dispatch(AuthActions.loginSuccess({ user: userPayload }));
      })
    );
  }

  updateUser(userData: any): Observable<any> {
    return this.http.put<any>(`${this.apiUrl}/api/users/${userData.id}`, userData).pipe(
      tap(response => {
        this.store.dispatch(AuthActions.updateUser({ user: response.user }));
      })
    );
  }

  deleteStore(userId: string, password: string): Observable<any> {
    return this.http.delete<any>(`${this.apiUrl}/api/users/${userId}/store`, { body: { password } }).pipe(
      tap(response => {
        this.store.dispatch(AuthActions.updateUser({ user: response.user }));
      })
    );
  }

  logout() {
    this.store.dispatch(AuthActions.logout());
  }
}