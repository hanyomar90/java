import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Role, User } from './models';

const TOKEN_KEY = 'tp.token';
const USER_KEY = 'tp.user';
const IDLE_MS = 15 * 60 * 1000; // SAD 6.7

@Injectable({ providedIn: 'root' })
export class AuthService {
  private http = inject(HttpClient);
  private router = inject(Router);
  private idleTimer: ReturnType<typeof setTimeout> | null = null;

  readonly user = signal<User | null>(this.restoreUser());
  readonly token = signal<string | null>(sessionStorage.getItem(TOKEN_KEY));
  readonly signedIn = computed(() => !!this.user() && !!this.token());

  constructor() {
    for (const ev of ['click', 'keydown']) {
      window.addEventListener(ev, () => this.resetIdle(), { passive: true });
    }
    this.resetIdle();
  }

  has(...roles: Role[]): boolean {
    const u = this.user();
    return !!u && roles.some((r) => u.roles.includes(r));
  }

  async login(username: string, password: string): Promise<void> {
    const res = await firstValueFrom(this.http.post<{ token: string; user: User }>('/api/auth/login', { username, password }));
    sessionStorage.setItem(TOKEN_KEY, res.token);
    sessionStorage.setItem(USER_KEY, JSON.stringify(res.user));
    this.token.set(res.token);
    this.user.set(res.user);
    this.resetIdle();
  }

  logout(reason?: string): void {
    const t = this.token();
    if (t) this.http.post('/api/auth/logout', {}).subscribe({ error: () => {} });
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(USER_KEY);
    this.token.set(null);
    this.user.set(null);
    this.router.navigate(['/login'], { queryParams: reason ? { reason } : {} });
  }

  private resetIdle(): void {
    if (this.idleTimer) clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => {
      if (this.signedIn()) this.logout('idle');
    }, IDLE_MS);
  }

  private restoreUser(): User | null {
    const raw = sessionStorage.getItem(USER_KEY);
    try { return raw ? (JSON.parse(raw) as User) : null; } catch { return null; }
  }
}
