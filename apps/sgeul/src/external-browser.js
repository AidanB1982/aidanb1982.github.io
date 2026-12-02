import { Capacitor } from '@capacitor/core';
import { Browser } from '@capacitor/browser';
import { openExternalWith } from './external-links.js';
export function openExternal(value) {
  return openExternalWith(value, {
    native: Capacitor.isNativePlatform(),
    browser: options => Browser.open(options),
    windowOpen: (...args) => window.open(...args),
  });
}
