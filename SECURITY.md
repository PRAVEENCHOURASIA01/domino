# Security

## Reporting a problem

Please report security problems privately. On this repository, open the **Security** tab and choose **Report a vulnerability**. Don't open a public issue for something that could put people at risk.

Say what you found, how to repeat it, and what someone could do with it. Never include real passwords, codes or a real password export. The files in `tests/fixtures` are made up and safe to use.

This is a one-person project, so there is no promised response time.

## What counts

- Any way for a password, note or one-time code in an imported file to reach the page, storage, the console or a download.
- Any network request after the page has loaded.
- Any way for text in an imported file or a saved copy to run as code.
- A weakness in how saved copies are encrypted.
- A catalog entry that claims something the service's official page doesn't say.

## What Domino can't protect against

Browser extensions and harmful software on your device can read any page you open, including this one. The export file you import also stays on your disk until you delete it.
