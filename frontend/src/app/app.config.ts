import { ApplicationConfig, inject, provideAppInitializer, provideBrowserGlobalErrorListeners, provideZonelessChangeDetection } from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideRouter, TitleStrategy, withComponentInputBinding } from '@angular/router';
import { routes } from './app.routes';
import { authInterceptor } from './core/http';
import { BrandTitleStrategy, ServerClock, ThemeService } from './ds';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZonelessChangeDetection(),
    provideRouter(routes, withComponentInputBinding()),
    provideHttpClient(withInterceptors([authInterceptor])),
    { provide: TitleStrategy, useClass: BrandTitleStrategy },
    // Theme and server time before the first screen; both fall back quietly if the server is slow or down.
    provideAppInitializer(() => {
      inject(ServerClock).sync();
      return inject(ThemeService).load();
    }),
  ],
};
