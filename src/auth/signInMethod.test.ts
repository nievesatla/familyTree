import { describe, expect, it } from 'vitest';
import { chooseSignInMethod, friendlyAuthError, isAppleSignInEnabled } from './signInMethod';

describe('chooseSignInMethod', () => {
  it('uses a redirect when the sign-in helper is on this same site', () => {
    expect(chooseSignInMethod({ authDomain: 'demo.web.app', host: 'demo.web.app', homeScreenApp: true })).toBe('redirect');
    expect(chooseSignInMethod({ authDomain: 'Demo.web.app', host: 'demo.web.app', homeScreenApp: false })).toBe('redirect');
  });

  it('uses a popup when the helper is on another site', () => {
    expect(chooseSignInMethod({ authDomain: 'demo.firebaseapp.com', host: 'nievesatla.github.io', homeScreenApp: false })).toBe('popup');
  });

  it('says sign-in is unsupported from the Home Screen when the helper is on another site', () => {
    expect(chooseSignInMethod({ authDomain: 'demo.firebaseapp.com', host: 'nievesatla.github.io', homeScreenApp: true })).toBe('unsupported');
  });
});

describe('friendlyAuthError', () => {
  it('explains the missing initial state error', () => {
    const e = new Error('Unable to process request due to missing initial state. This may happen if browser sessionStorage is inaccessible');
    expect(friendlyAuthError(e)).toMatch(/Safari/);
  });

  it('explains an unauthorized domain', () => {
    expect(friendlyAuthError(Object.assign(new Error('x'), { code: 'auth/unauthorized-domain' }))).toMatch(/Authorized domains/);
  });
});

describe('isAppleSignInEnabled', () => {
  it('stays hidden unless the setting is true', () => {
    expect(isAppleSignInEnabled(undefined)).toBe(false);
    expect(isAppleSignInEnabled('')).toBe(false);
    expect(isAppleSignInEnabled('false')).toBe(false);
    expect(isAppleSignInEnabled('true')).toBe(true);
    expect(isAppleSignInEnabled(' TRUE ')).toBe(true);
  });
});
