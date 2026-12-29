import type { Source } from './types';
import { page } from './helpers';

/** Good habits the simulation can't measure. Always shown apart from the top three fixes. */
export interface Advice {
  id: string;
  title: string;
  body: string;
  source: Source;
  region: 'global' | 'india';
}

export const advice: Advice[] = [
  {
    id: 'sim_pin', region: 'global', title: 'Set a SIM PIN',
    body: 'It helps if someone takes the SIM card itself. It does not help if your number is moved to a new SIM through the phone company.',
    source: page('https://support.apple.com/en-us/118228'),
  },
  {
    id: 'upi_again', region: 'india', title: 'Plan for UPI after a new SIM or phone',
    body: 'UPI is tied to the number linked to your bank, plus your UPI PIN. Keep your debit card somewhere other than with your phone, because you may need it to set a new PIN.',
    source: page('https://www.npci.org.in/product/upi'),
  },
  {
    id: 'sanchar_saathi', region: 'india', title: 'Know where to block a lost phone',
    body: "The Department of Telecommunications' Sanchar Saathi site can block a lost or stolen handset, and shows the mobile connections in your name.",
    source: page('https://sancharsaathi.gov.in/'),
  },
];
