import { createAction, props } from '@ngrx/store';

export const initAuth = createAction('[Auth] Init Auth');

export const login = createAction(
  '[Auth] Login',
  props<{ user: any }>()
);

export const loginSuccess = createAction(
  '[Auth] Login Success',
  props<{ user: any }>()
);

export const logout = createAction('[Auth] Logout');

export const logoutSuccess = createAction('[Auth] Logout Success');

export const updateUser = createAction(
  '[Auth] Update User',
  props<{ user: any }>()
);