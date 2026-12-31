# Stillz

A film journal for people who love cinema: a diary with notes and cinema visits, playlists, a top 10 for every year, badges, and an animated wrap of each year. Everyone signs up and has their own private journal. Works with or without a Letterboxd account. Unofficial, and not affiliated with Letterboxd. No dependencies; needs Node 22.13 or newer.

    npm start     # http://localhost:4173
    npm test

- **Accounts** (`accounts.js`, `public/account.js`): sign up, log in, log out, change password, delete. Names, scrambled passwords (scrypt) and journals sit in one SQLite file, `data/stillz.db`. **Back that file up and never share it.** Changes save by themselves; if the server can't be reached they wait in the browser, and changes from two devices are joined.
- **Forgotten password**: there is no email, so the person running the site resets it with `npm run reset-password -- name`.
- **Without an account** (`public/store.js`): the journal stays in that browser. After signing up, its owner is offered to move it in. "Back up my journal" saves any journal as a file that can be opened again.
- **Letterboxd**: an ID gives the latest films from the public feed (about 10). The ZIP from letterboxd.com/settings/data gives everything. Importing again keeps notes, cinema visits, playlists, top 10s and films logged here.
- **Playlists**: made by hand, or written by the diary itself: liked, five stars, cinema, rewatched, by language, by genre.
- **Top 10**: from ratings until someone drags a film, and then their order is kept. Saved per year.
- **Badges** (`public/badges.js`): each rule reads the whole journal, so an import can unlock several.
- **Wrap** (`public/slides.js`, `public/games.js`): topics only appear when the diary supports them.
- **Film facts** (`public/posters.js`): posters, languages, genres and film search come from English Wikipedia, asked by the visitor's browser because Wikipedia limits requests per address. Film titles, years and search words are all that is sent. A film counts as found only when the title and year agree. Languages are every language Wikipedia lists for a film, not only the main one. Many posters are non-free images, so check the rights before running this as a public site.

`server.js` serves the page, accounts, the public feed and Letterboxd's own poster images.

## Putting it online

It listens only on this computer until `HOST` is set. For other people to use it, it needs a host that runs Node and keeps files between restarts. Serve it over HTTPS, since people type passwords.

- `PORT`, `HOST`: where to listen, for example `HOST=0.0.0.0`
- `DATA`: where to keep the database file
- `PROXY=1`: set only behind an HTTPS proxy that sets `X-Forwarded-For` and `X-Forwarded-Proto`; login cookies are then sent over HTTPS only
