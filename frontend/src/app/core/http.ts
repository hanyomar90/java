import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { AuthService } from './auth.service';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const token = auth.token();
  const r = token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;
  return next(r).pipe(
    catchError((err: HttpErrorResponse) => {
      if (err.status === 401 && !req.url.includes('/auth/login')) auth.logout('expired');
      return throwError(() => err);
    }),
  );
};

/** Turns any HTTP error into one sentence for the user. */
export function errorText(err: unknown): string {
  const e = err as HttpErrorResponse;
  if (e?.error?.message) return e.error.message;
  if (e?.status === 0) return 'The server cannot be reached. Check your connection and try again.';
  return 'Something went wrong. Please try again.';
}
