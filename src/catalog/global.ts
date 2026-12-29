import { addPin, dropRecoveryEmail, dropSim, extract, maybe, optional, page, printCodes, sure, twoFactor } from './helpers';
import type { Service } from './types';

const lastChecked = '2026-12-30';
const base = { region: 'global', lastChecked, status: 'verified' } as const;
const PASSWORD = sure('Your password', 'password');
const EMAIL_RESET = sure('A reset link or code sent to your email', 'email');
const TEXT_RESET = sure('A code sent by text to your number', 'sim');
const SIGNED_IN = maybe('Your unlocked phone, if you are already signed in there', 'phone');
const APP_CODE = optional(sure('Your password plus an authenticator code', 'password', 'authenticator'));
const SAVED_CODE = optional(sure('Your password plus a saved backup code', 'password', 'codes'));

export const globalServices: Service[] = [
  {
    ...base, id: 'google', name: 'Google', domains: ['google.com', 'gmail.com', 'googlemail.com', 'youtube.com'],
    category: 'email', mailbox: true, defaultImportance: 5,
    paths: [
      sure('Your password plus a code sent to your number', 'password', 'sim'),
      sure('Your password plus a prompt on your signed-in phone', 'password', 'phone'),
      APP_CODE, SAVED_CODE,
      maybe('Account recovery with your number and recovery email', 'sim', 'email'),
      SIGNED_IN,
    ],
    possibleFixes: [printCodes(), dropRecoveryEmail],
    sources: [
      page('https://support.google.com/accounts/answer/185834?hl=en'),
      page('https://support.google.com/accounts/answer/7682439?hl=en'),
      extract('https://support.google.com/accounts/answer/1187538?hl=en'),
    ],
    note: 'Google asks extra questions during recovery that Domino cannot see.',
  },
  {
    ...base, id: 'apple', name: 'Apple', domains: ['apple.com', 'icloud.com', 'me.com'], category: 'email', mailbox: true, defaultImportance: 5,
    paths: [
      sure('Your password plus a code sent to your trusted number', 'password', 'sim'),
      sure('An unlocked iPhone or iPad that is already signed in', 'phone'),
      maybe('Account recovery with your trusted number', 'sim'),
    ],
    possibleFixes: [],
    sources: [page('https://support.apple.com/en-us/102656'), page('https://support.apple.com/en-us/118574')],
    note: 'Without a trusted device or number, Apple may make you wait several days.',
  },
  {
    ...base, id: 'microsoft', name: 'Microsoft', domains: ['microsoft.com', 'live.com', 'outlook.com', 'hotmail.com', 'microsoftonline.com'],
    category: 'email', mailbox: true, defaultImportance: 5,
    paths: [PASSWORD, sure('A code sent to your recovery email', 'email'), sure('A code sent to your recovery number', 'sim'), SIGNED_IN],
    possibleFixes: [dropSim, dropRecoveryEmail],
    sources: [page('https://support.microsoft.com/en-us/accounts-billing/manage/reset-a-forgotten-microsoft-account-password')],
  },
  {
    ...base, id: 'yahoo', name: 'Yahoo', domains: ['yahoo.com', 'ymail.com', 'yahoo.co.in', 'yahoo.co.uk'], category: 'email', mailbox: true, defaultImportance: 3,
    paths: [PASSWORD, sure('A code sent to your recovery phone', 'sim'), sure('A code sent to your recovery email', 'email'), SIGNED_IN],
    possibleFixes: [dropSim, dropRecoveryEmail],
    sources: [page('https://help.yahoo.com/kb/SLN27051.html'), page('https://help.yahoo.com/kb/account/SLN2051.html')],
  },
  {
    ...base, id: 'proton', name: 'Proton', domains: ['proton.me', 'protonmail.com', 'pm.me'], category: 'email', mailbox: true, defaultImportance: 5,
    paths: [
      PASSWORD,
      sure('A code sent to your recovery email', 'email'),
      optional(sure('A code sent to your recovery number', 'sim')),
      optional(sure('Your saved recovery phrase', 'codes')),
    ],
    possibleFixes: [{
      ...printCodes('recovery phrase'),
      ops: [{ op: 'hold', slot: 'codes' }, { op: 'addPath', needs: ['codes'] }],
    }, dropSim],
    sources: [page('https://proton.me/support/reset-password'), page('https://proton.me/support/set-account-recovery-methods')],
    note: 'A reset by email or text gets you in, but older mail can stay unreadable without your recovery phrase.',
  },
  {
    ...base, id: 'github', name: 'GitHub', domains: ['github.com'], category: 'work', defaultImportance: 5,
    paths: [
      sure('Your password plus an authenticator code', 'password', 'authenticator'),
      sure('An email reset plus an authenticator code', 'email', 'authenticator'),
      SAVED_CODE,
      optional(sure('Your password alone, if two-factor is off', 'password')),
      optional(sure('An email reset alone, if two-factor is off', 'email')),
    ],
    possibleFixes: [printCodes('recovery codes', ['email', 'codes']), ...twoFactor()],
    sources: [
      page('https://docs.github.com/en/authentication/securing-your-account-with-two-factor-authentication-2fa/recovering-your-account-if-you-lose-your-2fa-credentials'),
      page('https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/updating-your-github-access-credentials'),
    ],
    note: 'GitHub says support cannot restore an account if you lose every two-factor method.',
  },
  {
    ...base, id: 'gitlab', name: 'GitLab', domains: ['gitlab.com'], category: 'work', defaultImportance: 4,
    paths: [sure('Your password plus a code sent to your email', 'password', 'email'), EMAIL_RESET, APP_CODE, SAVED_CODE],
    possibleFixes: twoFactor(),
    sources: [
      page('https://docs.gitlab.com/user/profile/account/two_factor_authentication_troubleshooting/'),
      page('https://docs.gitlab.com/user/profile/user_passwords/'),
    ],
  },
  {
    ...base, id: 'npm', name: 'npm', domains: ['npmjs.com'], category: 'work', defaultImportance: 4,
    paths: [
      sure('Your password plus an authenticator code', 'password', 'authenticator'),
      SAVED_CODE,
      maybe('An email reset plus an authenticator code', 'email', 'authenticator'),
    ],
    possibleFixes: [printCodes('recovery codes')],
    sources: [page('https://docs.npmjs.com/recovering-your-2fa-enabled-account/')],
  },
  {
    ...base, id: 'vercel', name: 'Vercel', domains: ['vercel.com'], category: 'work', defaultImportance: 4,
    paths: [
      sure('Your GitHub account', 'github'),
      sure('A code sent to your email', 'email'),
      optional(sure('A code sent to your email plus an authenticator code', 'email', 'authenticator')),
      optional(sure('A code sent to your email plus a saved recovery code', 'email', 'codes')),
    ],
    possibleFixes: [],
    sources: [page('https://vercel.com/docs/accounts'), page('https://vercel.com/docs/two-factor-authentication')],
    note: 'Vercel says every user must add an authenticator app by 20 January 2027.',
  },
  {
    ...base, id: 'cloudflare', name: 'Cloudflare', domains: ['cloudflare.com'], category: 'work', defaultImportance: 4,
    paths: [PASSWORD, maybe('A password reset sent to your email', 'email'), APP_CODE, SAVED_CODE],
    possibleFixes: twoFactor(),
    sources: [
      page('https://developers.cloudflare.com/fundamentals/user-profiles/2fa/'),
      page('https://developers.cloudflare.com/fundamentals/user-profiles/change-password-or-email/'),
    ],
  },
  {
    ...base, id: 'aws', name: 'Amazon Web Services', domains: ['aws.amazon.com', 'amazonaws.com'], category: 'work', defaultImportance: 5,
    paths: [PASSWORD, EMAIL_RESET, APP_CODE, optional(sure('Your password, email and a call to your number', 'password', 'email', 'sim'))],
    possibleFixes: [],
    sources: [
      page('https://docs.aws.amazon.com/IAM/latest/UserGuide/reset-root-password.html'),
      page('https://docs.aws.amazon.com/IAM/latest/UserGuide/id_credentials_mfa_lost-or-broken.html'),
    ],
  },
  {
    ...base, id: 'bitwarden', name: 'Bitwarden', domains: ['bitwarden.com', 'bitwarden.eu'], category: 'manager', defaultImportance: 5,
    paths: [
      sure('Your master password plus a code sent to your email', 'password', 'email'),
      optional(sure('Your master password plus an authenticator code', 'password', 'authenticator')),
      optional(sure('Your master password plus a saved recovery code', 'password', 'codes')),
    ],
    possibleFixes: twoFactor(false).map((fix) => ({ ...fix, ops: [{ op: 'removePath' as const, needs: ['password' as const, 'email' as const] }, ...fix.ops] })),
    sources: [
      page('https://bitwarden.com/help/new-device-verification/'),
      page('https://bitwarden.com/help/lost-two-step-device/'),
      page('https://bitwarden.com/help/forgot-master-password/'),
    ],
    note: 'Bitwarden cannot reset your master password.',
  },
  {
    ...base, id: 'onepassword', name: '1Password', domains: ['1password.com', '1password.eu', '1password.ca'], category: 'manager', defaultImportance: 5,
    paths: [
      sure('Your account password plus your Secret Key', 'password', 'secret_key'),
      optional(sure('A saved recovery code plus a code sent to your email', 'codes', 'email')),
    ],
    possibleFixes: [{
      id: 'codes', label: 'Print a recovery code for {name}', minutes: 5,
      steps: ['Open your account on 1Password.com.', 'Create a recovery code.', 'Print it or write it down.', 'Keep the paper at home, away from your phone.'],
      ops: [{ op: 'hold', slot: 'codes' }, { op: 'addPath', needs: ['codes', 'email'] }],
    }],
    sources: [page('https://support.1password.com/forgot-account-password/'), page('https://support.1password.com/recovery-codes/')],
    note: '1Password cannot reset your account password.',
  },
  {
    ...base, id: 'instagram', name: 'Instagram', domains: ['instagram.com'], category: 'social', defaultImportance: 3,
    paths: [PASSWORD, sure('A login link sent to your email', 'email'), sure('A login link sent to your number', 'sim'), SIGNED_IN],
    possibleFixes: [dropSim],
    sources: [page('https://help.instagram.com/409847499070242')],
  },
  {
    ...base, id: 'facebook', name: 'Facebook', domains: ['facebook.com', 'fb.com', 'messenger.com'], category: 'social', defaultImportance: 3,
    paths: [PASSWORD, EMAIL_RESET, maybe('A reset using your mobile number', 'sim'), SIGNED_IN],
    possibleFixes: [dropSim],
    sources: [page('https://www.facebook.com/help/213395615347144'), extract('https://www.facebook.com/help/132243923516844')],
  },
  {
    ...base, id: 'whatsapp', name: 'WhatsApp', domains: ['whatsapp.com'], category: 'messages', defaultImportance: 4,
    paths: [
      sure('A code sent to your number', 'sim'),
      optional(sure('A code sent to your number plus your two-step PIN or password', 'sim', 'pin')),
      SIGNED_IN,
    ],
    possibleFixes: [addPin],
    sources: [page('https://faq.whatsapp.com/506595211487528'), extract('https://faq.whatsapp.com/1374388673551120')],
  },
  {
    ...base, id: 'telegram', name: 'Telegram', domains: ['telegram.org', 't.me'], category: 'messages', defaultImportance: 3,
    paths: [
      sure('A code sent to your number', 'sim'),
      optional(sure('A code sent to your number plus your two-step password', 'sim', 'pin')),
      SIGNED_IN,
    ],
    possibleFixes: [addPin],
    sources: [page('https://telegram.org/faq')],
  },
  {
    ...base, id: 'x', name: 'X', domains: ['x.com', 'twitter.com'], category: 'social', defaultImportance: 3,
    paths: [PASSWORD, EMAIL_RESET, TEXT_RESET, SIGNED_IN],
    possibleFixes: [dropSim],
    sources: [page('https://help.x.com/en/managing-your-account/forgotten-or-lost-password-reset')],
  },
  {
    ...base, id: 'linkedin', name: 'LinkedIn', domains: ['linkedin.com'], category: 'social', defaultImportance: 3,
    paths: [PASSWORD, EMAIL_RESET, TEXT_RESET, SIGNED_IN],
    possibleFixes: [dropSim],
    sources: [page('https://www.linkedin.com/help/linkedin/answer/a1382101')],
  },
  {
    ...base, id: 'discord', name: 'Discord', domains: ['discord.com', 'discordapp.com'], category: 'messages', defaultImportance: 2,
    paths: [PASSWORD, EMAIL_RESET, APP_CODE, SAVED_CODE, SIGNED_IN],
    possibleFixes: twoFactor(),
    sources: [
      page('https://support.discord.com/hc/en-us/articles/218410947'),
      page('https://support.discord.com/hc/en-us/articles/219576828-Setting-up-Multi-Factor-Authentication'),
    ],
  },
  {
    ...base, status: 'typical', id: 'reddit', name: 'Reddit', domains: ['reddit.com'], category: 'social', defaultImportance: 2,
    paths: [maybe('Your password', 'password'), maybe('A reset link sent to your email', 'email')],
    possibleFixes: [],
    sources: [extract('https://support.reddithelp.com/hc/en-us/articles/205240005-How-do-I-log-in-to-Reddit-if-I-forgot-my-password')],
  },
  {
    ...base, id: 'amazon', name: 'Amazon', domains: ['amazon.com', 'amazon.in', 'amazon.co.in', 'amazon.co.uk', 'amazon.co.jp', 'amazon.fr', 'amazon.it', 'amazon.es', 'amazon.de', 'amazon.ca', 'amazon.com.au'],
    category: 'shopping', defaultImportance: 3,
    paths: [PASSWORD, sure('A code sent to your email', 'email'), TEXT_RESET, SIGNED_IN],
    possibleFixes: [dropSim],
    sources: [page('https://www.amazon.com/gp/help/customer/display.html?nodeId=GH3NM2YWEFEL2CQ4')],
  },
  {
    ...base, id: 'paypal', name: 'PayPal', domains: ['paypal.com'], category: 'money', defaultImportance: 5,
    paths: [PASSWORD, maybe('A reset with a code sent to your email', 'email'), maybe('A reset with a code sent by text', 'sim'), SIGNED_IN],
    possibleFixes: [],
    sources: [
      page('https://www.paypal.com/us/cshelp/article/i-forgot-my-password-how-do-i-reset-it-help143'),
      page('https://www.paypal.com/us/cshelp/article/why-do-i-have-to-complete-a-security-check-help171'),
    ],
    note: 'PayPal chooses which security checks to offer each time.',
  },
  {
    ...base, id: 'netflix', name: 'Netflix', domains: ['netflix.com'], category: 'fun', defaultImportance: 1,
    paths: [PASSWORD, EMAIL_RESET, TEXT_RESET],
    possibleFixes: [dropSim],
    sources: [page('https://help.netflix.com/en/node/365')],
  },
  {
    ...base, id: 'spotify', name: 'Spotify', domains: ['spotify.com'], category: 'fun', defaultImportance: 1,
    paths: [PASSWORD, EMAIL_RESET, SIGNED_IN],
    possibleFixes: [],
    sources: [page('https://support.spotify.com/us/article/reset-password/')],
  },
  {
    ...base, id: 'dropbox', name: 'Dropbox', domains: ['dropbox.com'], category: 'files', defaultImportance: 4,
    paths: [PASSWORD, EMAIL_RESET, SAVED_CODE, optional(sure('Your password plus a code sent by text', 'password', 'sim'))],
    possibleFixes: twoFactor(),
    sources: [
      page('https://help.dropbox.com/account-access/issues-2-factor-authentication'),
      page('https://help.dropbox.com/security/add-recovery-email'),
    ],
  },
  {
    ...base, id: 'notion', name: 'Notion', domains: ['notion.so', 'notion.com'], category: 'files', defaultImportance: 3,
    paths: [sure('A code sent to your email', 'email'), PASSWORD, optional(sure('Your Google account', 'google'))],
    possibleFixes: [],
    sources: [page('https://www.notion.com/help/log-in-and-out')],
  },
  {
    ...base, id: 'slack', name: 'Slack', domains: ['slack.com'], category: 'messages', defaultImportance: 3,
    paths: [PASSWORD, EMAIL_RESET, SIGNED_IN],
    possibleFixes: [],
    sources: [page('https://slack.com/help/articles/201909068-Reset-your-password')],
  },
  {
    ...base, id: 'steam', name: 'Steam', domains: ['steampowered.com', 'steamcommunity.com'], category: 'fun', defaultImportance: 2,
    paths: [
      sure('Your password plus the Steam app on your phone', 'password', 'phone'),
      sure('A reset by text message', 'sim'),
      maybe('A reset with a code sent to your email', 'email'),
      SAVED_CODE,
    ],
    possibleFixes: [printCodes('recovery code')],
    sources: [
      page('https://help.steampowered.com/en/faqs/view/7EFD-3CAE-64D3-1C31'),
      page('https://help.steampowered.com/en/faqs/view/5107-700D-89B4-A4CD'),
    ],
  },
  {
    ...base, id: 'uber', name: 'Uber', domains: ['uber.com'], category: 'shopping', defaultImportance: 2,
    paths: [sure('Your mobile number', 'sim'), sure('Your email address', 'email'), SIGNED_IN],
    possibleFixes: [],
    sources: [page('https://help.uber.com/riders/article/i-cant-sign-in-to-my-account?nodeId=53cf8809-a0fc-4856-8706-de637266d4f3')],
  },
];
