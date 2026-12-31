# Stillz

A film journal for people who love cinema: a diary with notes and cinema visits, playlists, a top 10 for every year, badges, and an animated wrap of each year. Everyone signs up and has their own private journal. Works with or without a Letterboxd account. Unofficial, and not affiliated with Letterboxd. Needs Node 24. One dependency, Neon's database driver, used only online.

    npm install
    npm start     # http://localhost:4173
    npm test

- **Accounts** (`accounts.js`, `public/account.js`): sign up, log in, log out, change password, delete. Names, scrambled passwords (scrypt) and journals sit in one SQLite file here, `data/stillz.db`, or in a Neon Postgres database online (`database.js`). **Back them up and never share them.** Changes save by themselves; if the server can't be reached they wait in the browser, and changes from two devices are joined.
- **Forgotten password**: there is no email, so the person running the site resets it with `npm run reset-password -- name`.
- **Without an account** (`public/store.js`): the journal stays in that browser. After signing up, its owner is offered to move it in. "Back up my journal" saves any journal as a file that can be opened again.
- **Letterboxd**: an ID gives the latest films from the public feed (about 10). The ZIP from letterboxd.com/settings/data gives everything. Importing again keeps notes, cinema visits, playlists, top 10s and films logged here.
- **Playlists**: made by hand, or written by the diary itself: liked, five stars, cinema, rewatched, by language, by genre.
- **Top 10**: only films released that year, from ratings until someone drags a film, and then their order is kept. Saved per year.
- **Badges** (`public/badges.js`): each rule reads the whole journal, so an import can unlock several.
- **Wrap** (`public/slides.js`, `public/games.js`): topics only appear when the diary supports them.
- **Film facts** (`public/posters.js`): posters, languages, genres and film search come from English Wikipedia, asked by the visitor's browser because Wikipedia limits requests per address. Film titles, years and search words are all that is sent. A film counts as found only when the title and year agree. Languages are every language Wikipedia lists for a film, not only the main one. Many posters are non-free images, so check the rights before running this as a public site.

`site.js` answers for accounts, the public feed and Letterboxd's own poster images. `server.js` runs it on a computer, `api/index.js` on Vercel.

## Putting it online: Vercel and Neon

Both have a free plan. Vercel runs the site; Neon keeps the accounts and journals, because Vercel doesn't keep files.

1. In Vercel, choose **Add New > Project** and import this repository. Leave every setting as it is and press **Deploy**. The site opens, but says accounts aren't switched on yet.
2. In the project, open **Storage**, add **Neon**, choose the free plan and the **Singapore** region (it matches `regions` in `vercel.json`), and connect it to this project. That sets `DATABASE_URL` for you.
3. Open **Deployments**, then the menu on the latest one, and choose **Redeploy**. The tables are made on the first visit.

Preview deployments use the same database as the live site unless Neon's branch-per-preview option is on.

### Looking after it

Copy the connection string from Neon into a file called `.env.local` in this folder, as `DATABASE_URL=...`. Git ignores that file. **It opens everyone's data, so never share it or paste it anywhere else.** These commands then work on the online database; without the file they work on the accounts on this computer.

    npm run backup                    # saves every account and journal into data/
    npm run restore -- data/file.json # puts missing accounts back, never replaces one
    npm run reset-password -- name    # prints a new password for someone

Neon's free plan only goes back a few hours, so run a backup now and then.

### Another host

Any host that runs Node works: `npm start` with `HOST=0.0.0.0` and `PORT`, over HTTPS. Set `DATABASE_URL`, or `DATA` for a file on a disk that survives restarts. Set `PROXY=1` only behind an HTTPS proxy that sets `X-Forwarded-For` and `X-Forwarded-Proto`.
