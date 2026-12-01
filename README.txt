GTX MESSENGER — PROTECTED SOURCE PACKAGE

Upload all three files (index.html, app.min.js, styles.css) to the same folder/repository location.
Open index.html through GitHub Pages or another HTTPS static host.
Do not rename app.min.js or styles.css unless you also update index.html.

The application logic has been moved out of index.html and compressed/encoded in app.min.js.
This discourages casual reading; it is NOT strong source-code protection. A determined visitor can
recover browser-delivered code using developer tools. Never put passwords, private keys, admin
secrets, or privileged Firebase credentials in frontend files. Firebase security must be enforced
with Authentication and Database/Storage Security Rules.

This package preserves the supplied GTX Messenger 1.8 app logic and Firebase configuration.
