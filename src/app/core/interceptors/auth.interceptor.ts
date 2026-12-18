import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, switchMap, throwError } from 'rxjs';
import { AuthService } from '../services/auth.service';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const token = auth.accessToken();

  const authReq = token
    ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
    : req;

  return next(authReq).pipe(
    catchError((err: HttpErrorResponse) => {
      const isAuthEndpoint =
        req.url.includes('/auth/login') ||
        req.url.includes('/auth/refresh') ||
        req.url.includes('/auth/logout');

      if (err.status === 401 && !isAuthEndpoint && auth.refreshToken()) {
        return auth.refresh().pipe(
          switchMap((tokens) =>
            next(
              req.clone({
                setHeaders: { Authorization: `Bearer ${tokens.access_token}` },
              })
            )
          ),
          catchError((refreshErr) => {
            // Fail-closed (OWASP A10): limpiar sesión y redirigir
            auth.clearSession(true);
            router.navigate(['/login']);
            return throwError(() => refreshErr);
          })
        );
      }

      return throwError(() => err);
    })
  );
};
