import { DOCUMENT } from '@angular/common';
import { computed, effect, inject, Injectable, signal } from '@angular/core';

export type Lang = 'en' | 'ar';

/** Words the design-system components say. Pages bring their own copy. */
const WORDS = {
  en: {
    left: 'left', expired: 'Expired', validUntil: 'valid until', waiting: 'waiting', rateExpired: 'This rate has expired.',
    rateExpiredHelp: 'The actions were removed so nobody books an old rate. Ask for a new rate.',
    customerPays: 'Customer pays', customerGets: 'Customer gets', rate: 'Rate', close: 'Close', dismiss: 'Dismiss',
    tryAgain: 'Try again', reference: 'Reference', readIt: 'I have read this', systemChecked: 'Checked by the system',
    needsEyes: 'Needs your eyes', menu: 'Menu', skip: 'Skip to content', language: 'Language', loading: 'Loading…',
    sortAsc: 'sorted ascending', sortDesc: 'sorted descending', step: 'Step', done: 'done', current: 'current step',
    stopped: 'stopped', skipped: 'not needed', notStarted: 'not started', clockAnnounce: '{t} left on this rate.',
    clockGone: 'The rate has expired.',
  },
  ar: {
    left: 'متبقية', expired: 'انتهى', validUntil: 'صالح حتى', waiting: 'انتظار', rateExpired: 'انتهت صلاحية هذا السعر.',
    rateExpiredHelp: 'أُزيلت الإجراءات حتى لا يُحجز سعر قديم. اطلب سعراً جديداً.',
    customerPays: 'يدفع العميل', customerGets: 'يحصل العميل على', rate: 'السعر', close: 'إغلاق', dismiss: 'إخفاء',
    tryAgain: 'حاول مرة أخرى', reference: 'المرجع', readIt: 'قرأت هذا', systemChecked: 'تحقق منه النظام',
    needsEyes: 'يحتاج مراجعتك', menu: 'القائمة', skip: 'انتقل إلى المحتوى', language: 'اللغة', loading: 'جارٍ التحميل…',
    sortAsc: 'مرتب تصاعدياً', sortDesc: 'مرتب تنازلياً', step: 'الخطوة', done: 'تمت', current: 'الخطوة الحالية',
    stopped: 'متوقفة', skipped: 'غير مطلوبة', notStarted: 'لم تبدأ', clockAnnounce: 'تبقى {t} على هذا السعر.',
    clockGone: 'انتهت صلاحية السعر.',
  },
} as const;

export type WordKey = keyof (typeof WORDS)['en'];

/** Language and direction of the whole app. Sets lang and dir on <html>, so logical CSS mirrors every screen. */
@Injectable({ providedIn: 'root' })
export class LocaleService {
  private doc = inject(DOCUMENT);
  readonly lang = signal<Lang>(readSaved());
  readonly dir = computed(() => (this.lang() === 'ar' ? 'rtl' : 'ltr'));

  constructor() {
    effect(() => {
      const html = this.doc.documentElement;
      html.lang = this.lang();
      html.dir = this.dir();
      try { localStorage.setItem('tp.lang', this.lang()); } catch { /* private mode */ }
    });
  }

  set(lang: Lang): void { this.lang.set(lang); }

  t(key: WordKey, vars?: Record<string, string>): string {
    let s: string = WORDS[this.lang()][key];
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, v);
    return s;
  }
}

function readSaved(): Lang {
  try { return localStorage.getItem('tp.lang') === 'ar' ? 'ar' : 'en'; } catch { return 'en'; }
}
