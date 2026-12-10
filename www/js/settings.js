// تنظیمات ظاهر و صدای اعلان (منطق خالص، بدون DOM)
export const THEMES = ['light', 'dark', 'system'];
export const FONTS = ['vazir', 'system'];
// file: نام فایل صدا در res/raw (ساخته‌شده در build-apk.yml). system = صدای پیش‌فرض گوشی (بدون کانال اختصاصی)
export const SOUNDS = {
  system: { label: 'پیش‌فرض گوشی', file: null },
  beep:   { label: 'بیپ', file: 'beep.wav' },
  chime:  { label: 'زنگ ملایم', file: 'chime.wav' },
  alarm:  { label: 'آلارم', file: 'alarm.wav' },
  bell:   { label: 'ناقوس', file: 'bell.wav' },
};
export const DEFAULT_SETTINGS = { theme: 'light', font: 'vazir', sound: 'system' };

const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

// هر مقدار نامعتبر (یا خراب‌شده در حافظه) به مقدار پیش‌فرض برمی‌گردد
export function normalizeSettings(raw){
  const r = raw && typeof raw === 'object' ? raw : {};
  return {
    theme: THEMES.includes(r.theme) ? r.theme : DEFAULT_SETTINGS.theme,
    font: FONTS.includes(r.font) ? r.font : DEFAULT_SETTINGS.font,
    sound: typeof r.sound === 'string' && has(SOUNDS, r.sound) ? r.sound : DEFAULT_SETTINGS.sound,
  };
}

export const resolveTheme = (theme, prefersDark) => theme === 'system' ? (prefersDark ? 'dark' : 'light') : (theme === 'dark' ? 'dark' : 'light');

// شناسهٔ کانال اعلان برای هر صدا؛ null یعنی از کانال پیش‌فرض (رفتار قبلی) استفاده شود
export const channelIdFor = sound => (has(SOUNDS, sound) && SOUNDS[sound].file) ? 'yadyar_snd2_' + sound : null;
