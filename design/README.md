# Design of the user part

Each page has a picture (`.png`) and a plain page (`.html`) with the same look. The HTML has the exact sizes, colours and French texts. It is a drawing, not code to paste.

| Page | Phone, 390 px | Computer, 1440 px |
|---|---|---|
| Home | `mobile/home` | `desktop/home` |
| New job: the problem | `mobile/new-job-problem` | `desktop/new-job` |
| New job: place and price | `mobile/new-job-price` | `desktop/new-job` |
| The user does not know the price | `mobile/new-job-price-unknown` | `desktop/new-job-price-unknown` |
| Job sent, waiting | `mobile/sent` | `desktop/sent` |
| Job sent, offers arrived | `mobile/sent-offers-arrived` | `desktop/sent-offers-arrived` |
| Offers | `mobile/offers` | `desktop/offers` |
| Profile of a maalem (person 1 builds it) | `mobile/maalem-profile-person-1` | on the right side of `desktop/offers` |
| The maalem is on the way | `mobile/on-the-way` | `desktop/on-the-way` |
| Final price | `mobile/final-price` | `desktop/final-price` |
| Pay and rate | `mobile/finish` | `desktop/finish` |

`problems/` has three pages of an older phone app: `no-offer`, `offer-taken` and `maalem-late`. Keep the content and use the web header.

`logo/` has the logo: `mark.svg` (the tape measure with the "m", for the browser tab and `frontend/public/icons/icon-192.png` and `icon-512.png`), `app-icon.svg` (the same on a full white square with a wide margin, for `icon-maskable-512.png` and `apple-touch-icon.png`: phones cut their own shape) and `logo.svg` (the case, the name, and the tape under the name; the app draws it with `base/logo.ts`). `icons/` has the four trades and Bouch3ayb. `people/` has portraits for test data. `tokens.css` has the colours and sizes.
