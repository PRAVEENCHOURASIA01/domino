import { extract, maybe, optional, page, sure } from './helpers';
import type { Service } from './types';

const base = { region: 'india', lastChecked: '2026-12-30', status: 'verified' } as const;

/**
 * UPI needs the bank-linked number and the UPI PIN. Setting a new PIN needs debit card details, or
 * an Aadhaar OTP where the bank allows it. A SIM alone is therefore never enough.
 */
const upiPaths = [
  sure('Your phone, your SIM and your UPI PIN', 'phone', 'sim', 'pin'),
  sure('Your SIM plus debit card details, to set a new UPI PIN', 'sim', 'bank_card'),
  maybe('Your SIM plus Aadhaar OTP, if your bank allows it', 'sim', 'aadhaar'),
];
const upiTypical = upiPaths.map((path) => ({ ...path, status: 'typical' as const, certainty: 'maybe' as const }));
const NPCI = page('https://www.npci.org.in/product/upi');
const UPI_NOTE = 'If you change your SIM, phone or UPI app, expect to register for UPI again.';

export const indiaServices: Service[] = [
  {
    ...base, id: 'gpay', name: 'Google Pay', domains: ['pay.google.com'], category: 'money', defaultImportance: 5,
    paths: upiPaths, possibleFixes: [],
    sources: [page('https://support.google.com/pay/india/answer/9091045?hl=en'), page('https://support.google.com/pay/india/answer/16920141?hl=en'), NPCI],
    note: UPI_NOTE,
  },
  {
    ...base, status: 'typical', id: 'phonepe', name: 'PhonePe', domains: ['phonepe.com'], category: 'money', defaultImportance: 5,
    paths: upiTypical, possibleFixes: [],
    sources: [extract('https://www.phonepe.com/how-to-pay/set-reset-upi/'), NPCI],
    note: UPI_NOTE,
  },
  {
    ...base, status: 'typical', id: 'paytm', name: 'Paytm', domains: ['paytm.com'], category: 'money', defaultImportance: 5,
    paths: upiTypical, possibleFixes: [],
    sources: [extract('https://paytm.com/support/upi/how-to-activate-upi-on-paytm-app'), NPCI],
    note: UPI_NOTE,
  },
  {
    ...base, id: 'bhim', name: 'BHIM', domains: ['bhimupi.org.in'], category: 'money', defaultImportance: 5,
    paths: upiPaths.slice(0, 2), possibleFixes: [],
    sources: [page('https://www.bhimupi.org.in/faq-s.html'), NPCI],
    note: UPI_NOTE,
  },
  {
    ...base, id: 'digilocker', name: 'DigiLocker', domains: ['digilocker.gov.in'], category: 'government', defaultImportance: 4,
    paths: [
      sure('A code sent to your number plus your security PIN', 'sim', 'pin'),
      sure('Your Aadhaar number plus a code sent to your Aadhaar-linked number', 'aadhaar', 'sim'),
    ],
    possibleFixes: [],
    sources: [page('https://www.digilocker.gov.in/web/about/faq')],
    note: 'Resetting the PIN also asks for your date of birth.',
  },
  {
    ...base, id: 'uidai', name: 'myAadhaar', domains: ['uidai.gov.in'], category: 'government', defaultImportance: 5,
    paths: [sure('Your Aadhaar number plus a code sent to your registered number', 'aadhaar', 'sim')],
    possibleFixes: [],
    sources: [page('https://uidai.gov.in/en/aadhaar-online-services'), page('https://uidai.gov.in/en/aadhaar-app-faq')],
    note: 'If you lose the registered number for good, UIDAI says you must visit an Aadhaar centre to change it.',
  },
  {
    ...base, id: 'incometax', name: 'Income Tax e-Filing', domains: ['incometax.gov.in'], category: 'government', defaultImportance: 4,
    paths: [
      sure('Your password', 'password'),
      sure('Your PAN plus a reset code sent to your registered number', 'pan', 'sim'),
      sure('Your PAN plus a reset with Aadhaar OTP', 'pan', 'aadhaar', 'sim'),
      optional(sure('Your net banking login', 'indianbank')),
    ],
    possibleFixes: [],
    sources: [page('https://www.incometax.gov.in/iec/foportal/help/all-topics/e-filing-services/reset-your-password')],
  },
  {
    ...base, id: 'irctc', name: 'IRCTC', domains: ['irctc.co.in'], category: 'shopping', defaultImportance: 2,
    paths: [
      sure('Your password', 'password'),
      maybe('A reset code sent to your number and email', 'sim', 'email'),
      sure('A reset code sent to your email', 'email'),
    ],
    possibleFixes: [],
    sources: [page('https://contents.irctc.co.in/en/UserGuideIRCTC.pdf')],
  },
  {
    ...base, id: 'zerodha', name: 'Zerodha', domains: ['zerodha.com'], category: 'money', defaultImportance: 5,
    paths: [
      sure('Your password plus the code in the Kite app', 'password', 'phone'),
      optional(sure('Your password plus an authenticator code', 'password', 'authenticator')),
      sure('Your PAN plus a reset through your registered email', 'pan', 'email'),
      sure('Your PAN plus a reset code sent to your registered number', 'pan', 'sim'),
    ],
    possibleFixes: [],
    sources: [page('https://support.zerodha.com/category/trading-and-markets/general-kite/login-credentials-of-trading-platforms/articles/i-forgot-my-kite-password-how-do-i-reset-it')],
    note: 'A reset also asks for your user ID.',
  },
  {
    ...base, id: 'groww', name: 'Groww', domains: ['groww.in'], category: 'money', defaultImportance: 5,
    paths: [sure('Your password', 'password'), sure('A reset code sent to your registered email', 'email')],
    possibleFixes: [],
    sources: [page('https://groww.in/help/my-account/ma-account-details/i-forgot-my-password--what-to-do--82')],
  },
  {
    ...base, status: 'typical', id: 'indianbank', name: 'Indian bank (net banking)',
    domains: ['sbi.bank.in', 'onlinesbi.sbi', 'sbi.co.in', 'hdfc.bank.in', 'hdfcbank.com', 'icici.bank.in', 'icicibank.com', 'axis.bank.in', 'axisbank.com', 'kotak.bank.in', 'kotak.com'],
    category: 'money', defaultImportance: 5,
    paths: [
      maybe('Your password plus a code sent to your number', 'password', 'sim'),
      maybe('A reset with your debit card plus a code sent to your number', 'bank_card', 'sim'),
    ],
    possibleFixes: [],
    sources: [page('https://sbi.bank.in/web/faq-s/retail-internet-banking')],
    note: "This follows State Bank of India's public help page. Your own bank may work differently.",
  },
];
