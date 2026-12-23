# apps/web/components/phone

The phone page (a phone-sized window). Every style hangs on `[data-phone]` or `.ph-*`.

- `PhoneSheet.tsx`: the bottom sheet: start and search button, offers, a place's card, the route's steps.
- `PhoneSearch.tsx`: the full-screen search: categories first, then places; typing searches everything (D171). Parts from `../search/`.
- `PhoneAd.tsx`: the advertisement on the first sheet.
- `strings.ts`: the phone's words, both languages.
- `usePhoneLayout.ts`, `phone-leg.ts`: whether this is a phone; the route points of the step shown.
- `phone.css`: the page's layout and styles.
