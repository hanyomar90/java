import { inject, Injectable } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { ThemeService } from './theme.service';

/** Tab titles end with the bank's portal name from the theme, not a compiled-in name: "My work · GoTandem Trade Portal". */
@Injectable({ providedIn: 'root' })
export class BrandTitleStrategy extends TitleStrategy {
  private title = inject(Title);
  private theme = inject(ThemeService);

  override updateTitle(snapshot: RouterStateSnapshot): void {
    const page = this.buildTitle(snapshot);
    const brand = this.theme.displayName();
    this.title.setTitle(page ? `${page} · ${brand}` : brand);
  }
}
