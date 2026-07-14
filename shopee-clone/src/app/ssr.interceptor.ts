import { HttpInterceptorFn } from '@angular/common/http';
import { isPlatformServer } from '@angular/common';
import { PLATFORM_ID, inject } from '@angular/core';
import { API_URL } from './api-url.token';

export const ssrInterceptor: HttpInterceptorFn = (req, next) => {
  const platformId = inject(PLATFORM_ID);
  const apiUrl = inject(API_URL);
  if (isPlatformServer(platformId) && req.url.startsWith('/api')) {
    const serverReq = req.clone({
      url: `${apiUrl}${req.url}`
    });
    return next(serverReq);
  }

  // If it's a browser request, or not an API call, pass it through unchanged.
  return next(req);
};