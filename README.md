# GTX Messenger 2.1 — modular edition

## Deploy to GitHub Pages
1. Back up your existing repository and export your current Firebase rules privately.
2. Extract the ZIP. Copy the contents of GTX-modular into the existing GTX repository root. Keep existing images and other assets, including dataset3453.png.
3. Commit and push. Keep the existing GitHub Pages publishing configuration.
4. Open gtx_messenger.html or index.html through HTTPS, not file://.
5. Test with separate ordinary and admin accounts: email and Google login, old chats, sending/editing/deleting, friends, blocking, groups, voice, profiles, settings, admin mailbox, moderation and mobile navigation.

## Firebase
No project identifiers, database paths, authentication code, or stored data were migrated. The JSON rules are extracted verbatim from the supplied HTML, NOT verified against the deployed rules. Do not publish them blindly. Compare with your live rules first. GitHub Pages does not deploy Firebase rules. If you later choose to deploy reviewed rules, use Firebase Console > Realtime Database > Rules. Storage rules were not supplied and are not changed.

The JS rules module mirrors the JSON for the existing in-app copy-rules feature. Keep them synchronized when changing rules.

## Security and limitations
- Escaped avatar URLs at HTML src interpolation sites to prevent attribute injection. Existing stored URLs and DOM assignments are unchanged.
- Existing authorization, admin behavior and all other application logic are preserved. This is not a comprehensive security patch. Conversation membership authorization, other HTML sinks, storage rules, abuse prevention and admin audit integrity still require review and emulator testing.
- Inline event handlers, inline style attributes, and CDN dependencies remain for compatibility. A strict CSP requires further refactoring. Frontend code and Firebase client configuration remain public.
- Both HTML entry points are identical; update both when changing markup.
- No live database access or deployment was performed. JavaScript syntax and JSON parsing were checked, but authenticated browser workflows were not tested.
