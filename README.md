# PresLink Arcade

A website, opened from a QR code on any device with a browser, for the PresLink charity at Presentation Brothers College, Cork.
Scan a QR code, tap **Play · €2**, pay with Apple Pay, Google Pay or a card, and
**stop the light on the line**: a **game** (what you pay for: €2, or 3 games for €5, 7 for €10) is three
**plays**, and its score is the average of the three, up to 999 (nobody can score 1,000). One campaign, three boards (Everyone,
Students, Teachers) and prizes at the end, plus one spot prize (the best score on a player's first game). Every payment goes to PresLink. The words are kept apart everywhere: you buy games, each game has three
plays.

There is no sign-up. On the first tap a small sheet asks for two or three letters (your initials),
picked on an on-screen letter pad (tap a box to clear that letter), so the phone keyboard never covers
the boxes; then it goes straight to payment. After the first play a "Keep your details" sheet asks for an email, because winners are emailed when the
arcade closes, and shows the code with Save to Photos beside it; a school email, in that field or the optional one under "At Presentation Brothers
College?", puts the player on the Students or Teachers board on its own (no student/teacher choice to
make). "Not now" leaves a reminder row on the result screen and the You tab. The four-digit **code**
lives on the You tab, where "Save to Photos" keeps it as a ticket picture (on an iPhone or iPad through
Apple's share sheet, where Save Image is one tap, since a web page cannot write to Photos any other way;
a plain download elsewhere); winners show the code to collect. The code also signs them in anywhere. Everyone is on the Everyone board. People at
Presentation Brothers College can optionally give their school email to join the Students board
(@pbccork.ie) or the Teachers board (@pbc-cork.ie); anything before the @ is accepted, capitals and stray spaces are cleaned up rather than refused, nothing is sent. If someone
already has the same letters you still get them, shown with a small blue numbered bubble on your circle (the second JAK
carries a 2), so nobody is ever refused.

There is no separate practice any more (people took it for the real game). Instead the bar on Home is a **free
try**: it moves at the game's own speed, and a tap stops it and says what that light would have scored ("That try
scored 866, 10 ms late. Free tries don't count."). Nothing about a try is sent to the server or uses a game. The
real game only ever starts from the green button, after paying, on its own screen marked Play 1 of 3.

The look is white, plain and bold, after Duolingo (the rounded Nunito typeface in heavy weights, white pages and cards with a light grey edge, chunky buttons in capitals with
a lip that presses down, large black titles, tabs underlined in green, initials tiles in one of eight muted pastel colours that the player can change on the You tab, a progress bar) in one palette taken from the PresLink mark (two chain links: the Ghana flag's red, yellow and green with its star, and purple, white and black), each colour with one job: purple for PresLink, the charity and the school; green for things you do and for success; the logo's yellow for the game (first place, prize cards); grey for everything secondary; red only for errors. The one gradient is the game's bar, a warm sweep from pale yellow to orange. It is a website, not an app: every page has the
same header, the name on the left and a plain menu of four words (Play, Leaderboard, Charity, You) with the page you are on underlined in green, under the name on a phone and in one row from a tablet up. There is a Prizes page
with a white card per prize (its photo, or a trophy on pale yellow until there is one), and very
little text. Home is one centred column and starts with the charity: a purple card that says the game is for PresLink and where the
money goes, with a bar filling towards the goal and the money raised rolling up. Then the headline and its one rule, the free try (the game's bar), Play, the two bundles as
text links, the top three scores (with a link to the full leaderboard; three open places and "Be the first"
while the board is empty), and the permission line. The leaderboard has pill tabs, your
place on that board at a glance ("You're 4th with 254"), a podium for the top three (a crown over first, on a
yellow step; grey steps for second and third) and everyone else in plain rows, with your row tinted green. The
result is one card (the score, its three plays, your best and rank, Play again, and a thank-you from PresLink), and You is one card with your
tile and code, three numbers (games left, your best, donated) and a short list. The same pages lay themselves out for
an iPad (a 640 px column; the Charity page shares rows) and for a desktop (the menu centred in the header, the page in a centred column, sheets become centred
modals, Home stays one centred column, You puts your card beside the rest, a mouse gets hover
states that touch never sees, and a keyboard plays the whole game with Space or Enter).

```
  Device (QR) ──▶  Netlify (static site: site/)
                       │
                       ├──▶ Supabase Edge Function "api"  ──▶ Postgres (players, payments, plays)
                       │          │
                       │          └──▶ Stripe Checkout (hosted payment page)
                       │
  Stripe ──webhook──▶ Supabase Edge Function "stripe-webhook" ──▶ Postgres (adds credits)
```

- **Netlify** hosts the site straight from GitHub. No build step. Push to the branch, it deploys.
- **Supabase** holds the data and runs the two server functions. The browser can only read the
  leaderboard, the spot prizes and the "raised so far" total. Everything that changes data goes through
  the functions.
- **Stripe Checkout** takes the money. The app never sees card numbers. Apple Pay, Google Pay and
  cards (including Revolut) all work.

## Put it online in three steps (about 5 minutes)

You need a free Netlify account. Nothing else. No Stripe is needed for the demo: without a
Stripe key the site gives free plays and says so on screen. Demo plays still move the "raised"
counter so the site feels real. Before launch, clear the test players, plays and payments (the "Launch day"
step at the end of `docs/admin.sql`), or test scores will lead the boards and spot prizes.

1. Go to <https://app.netlify.com>, click **Sign up**, choose **GitHub**.
2. Click **Add new site**, then **Import an existing project**, then **GitHub**. Pick the
   **Preslink** repository. Choose the branch **claude/trusting-goodall-qzegrn**. In
   **Publish directory** type `site`. Leave **Build command** empty. Click **Deploy**.
3. Wait about a minute. Netlify shows a link like `https://something.netlify.app`. Open it on
   your device. That is the site. The posters are at `/a3`, `/a4`, `/social` and `/message` (see
   **Posters** below).

Optional: in Netlify, **Site configuration → Site details → Change site name** lets you pick a
nicer address, for example `preslink-arcade`.

The committee console is at your link with `/admin.html` on the end; the arcade itself has no link to it, so send the committee that address. Use the committee code you were given; the eye on the field shows what you typed. The committee runs the game from it: the money, the payments, the players and the winners, and the controls to ban a player, cancel a play, reset an offensive name, block initials and give a free play when one failed through a fault on our side. It never changes the site: prizes, the words and photos, the closing date and goal, the limits, Stripe and the committee code are the owner's, through the API with the owner code (see "What the owner changes" below).

To take real money later: an adult opens a Stripe account for the charity, and the owner connects it with
one call (`stripe_connect`, section 2 below). The site checks the key with Stripe, creates the webhook for
you and keeps both secrets in the database, where only the server can read them. The free plays switch off
by themselves the moment Stripe is connected, and `stripe_disconnect` brings them back. Nobody needs to
open Supabase.

---

## Repository layout

| Path | What it is |
|---|---|
| `site/index.html` | The whole app: home, coin cabinet, game, leaderboard, about, you, sign back in, terms |
| `site/styles.css` | Design |
| `site/app.js` | Front-end logic and the game |
| `site/admin.html`, `site/admin.css`, `site/admin.js` | The committee console: its own plain page with a menu (overview, payments, players, winners, blocked names) |
| `site/config.js` | **The only file you must edit**: Supabase URL and publishable key |
| `site/owner.html`, `site/owner.js` | The owner page: Stripe, the closing date, the goal and the prize texts (committee code and owner code) |
| `site/mock.js`, `site/demo.js` | Demo backend, loaded by `demo.js` only while `config.js` is empty, so the site works before Supabase is wired |
| `site/splash.js`, `site/poster.js`, `site/qr.js` | The pages' small scripts, kept in files so the Content-Security-Policy allows no inline script |
| `site/qr.html` | Old poster address; forwards to `poster.html` |
| `site/robots.txt`, `site/sitemap.xml` | For search engines: everything may be crawled, and the page with its photos (see **Search engines**) |
| `.github/workflows/indexnow.yml`, `site/2bd96824e96199e73fa1d53b924ff191.txt` | Tells Bing and the other IndexNow search engines after every release that the page changed |
| `site/manifest.webmanifest`, `site/assets/icon-*.png` | The name and icons browsers and Google show for the site (it opens as an ordinary web page, in the browser) |
| `supabase/migrations/0001_init.sql` | Database tables and functions |
| `supabase/migrations/0002_names_signin_admin.sql` | Unique names, name blocklist, sign back in, bans, goal and prize settings, committee functions |
| `supabase/migrations/0003_auto_names_admin_v2.sql` | Random names on first tap, name and board changes, richer committee overview, player lookup, name reset |
| `supabase/migrations/0004_demo_credits.sql` | Free plays while no Stripe key is set |
| `supabase/migrations/0005_initials_suffix_harder.sql` | Chosen initials with #2 tags, sign in with JAK#2, steeper scoring |
| `supabase/migrations/0006_three_rounds.sql` | Three lights a play with a random mark each, slower sweep, score checked light by light |
| `supabase/migrations/0007_campaign.sql` | One campaign instead of weeks: Everyone board, school email for Students/Teachers, spot prizes, end date and five prize texts |
| `supabase/migrations/0008_harder_scoring.sql` | Steeper score curve so 1,000 is practically unreachable and scores spread below 900 |
| `supabase/migrations/0009_admin_school_email.sql` | Committee lookup shows a player's school email and best light |
| `supabase/migrations/0010_demo_payments_count.sql` | Demo plays count on the raised total (clear them before going live, see `docs/admin.sql`) |
| `supabase/migrations/0011_score_floor.sql` | Every light scores at least 50, so a wild tap never gives zero |
| `supabase/migrations/0012_bell_curve.sql` | Bell-shaped score curve (15 ms per e-fold) so the field spreads out and 900+ stays rare |
| `supabase/migrations/0013_stripe_from_admin.sql` | Server-only `app_secrets` table, so Stripe is connected through the API instead of the Supabase dashboard |
| `supabase/migrations/0014_fair_scores_contact.sql` | Bell-shaped score curve over milliseconds (40 ms wide), one-second sweep, `contact_email` and the committee's email list |
| `supabase/migrations/0015_tolerant_submit.sql` | The server scores the taps itself and ignores the browser's number, so an older build keeps working when the curve changes; taps count from 60 ms |
| `supabase/migrations/0016_top_is_999.sql` | 999 is the ceiling; a cusp over the first 3 ms of error makes the top a fine ruler, so the best score is one person's |
| `supabase/migrations/0017_whole_bar.sql` | The whole bar scores: distance to the line as a fraction of the bar, 999 on the line, the floor only half a bar away |
| `supabase/migrations/0018_first_curve.sql` | The first game's curve back: the cube of the closeness over the whole bar, 999 ceiling, cusp at the top |
| `supabase/migrations/0019_any_school_email.sql` | Any local part on a school email; the general email check only asks for something@something.tld |
| `supabase/migrations/0023_admin_console.sql` | The console: the site content document (home words, notice, About stories and photos, contact details) carried by `stats()`, payment and player search with paging, a public `site` bucket for photos |
| `supabase/migrations/0027_badges.sql` | Badges (Bullseye, Steady hand) worked out from the plays and carried by `me_player`; the app no longer shows them |
| `supabase/migrations/0026_skill_tiebreaks.sql` | Spot prizes split by skill: equal best lights by the next-best lights, equal first plays by that play's lights |
| `supabase/migrations/0025_safeguards.sql` | Safeguards: the same three lights for everyone each day on the 1 ms grid (`day_rounds`), spending limits per player checked before every checkout (`spend_check`, settings `daily_cap_cents` 2000 and `campaign_cap_cents` 10000) with the total on the player's record, and the first-play spot prize in place of most plays |
| `supabase/migrations/0024_tile_colours.sql` | A colour for every initials tile: `players.colour` (0 means one picked from the letters, 1 to 8 the player's choice on the You tab), `set_colour`, and `board()`, `spot_prizes()` and `me_player()` carrying it |
| `supabase/migrations/0022_peak_curve.sql` | A steep peak at the line on a gentle ramp across the bar: ordinary plays land in the hundreds, the far end still scores, 999 needs the line itself |
| `supabase/migrations/0021_even_curve.sql` | Scores spread evenly over the whole bar: 999 on the line down to about 60 at the far end, by the square of the distance |
| `supabase/migrations/0020_email_spaces_case.sql` | Emails are lower-cased and stripped of every space before the check, so capitals and stray spaces never turn an address away |
| `supabase/migrations/0028_prize_mode.sql` | The prize switch: setting `prize_mode` ('prizes' or 'honours'), carried by `stats()`; in 'honours' the site talks of honours instead of prizes |
| `supabase/migrations/0029_public_reads_no_play_counts.sql` | The public board no longer carries play counts (paid plays measure spending); the unused `leaderboard()` and `past_winners()` closed to the public |
| `supabase/migrations/0030_integrity.sql` | The closing date enforced, taps checked against the real time, sign-in lockouts that grow, demo checkouts granted once, Stripe refunds (`refund_payment`, `payments.refunded_cents`) taken off the total and the plays |
| `supabase/migrations/0031_committee_controls.sql` | The console's controls: free plays (`free_plays`, `admin_give_play`, at most `settings.free_play_limit` each), the winners ranked as the public site ranks them (`admin_winners`), the blocked-names list (`admin_blocked`, `admin_unblock_initials`, the built-in list stays), the campaign at a glance (`admin_campaign`), refunds in the payments list and a player's record |
| `supabase/migrations/0032_pause_and_boards.sql` | Two safety controls for the committee: pause payments (`payments_paused`, `admin_set_paused`; the API answers `PAUSED` to a new checkout while games already bought still play) and move a player off a school board (`admin_unboard`: back to Everyone, school email cleared) |
| `supabase/migrations/0033_fair_ties.sql` | Ties settled by skill: every board ranks a game by its score, then its best play, second and third (kept in `plays.lights`), and only then by time (`board_detail`, `first_games`); a game with all three plays within 2 ms is marked `check_reason = 'precise'`; the committee's winners carry `level` and `check`; the best single play is no longer a prize |
| `tests/` | The checks (`cd tests && npm install && npm test`): `npm run sql` builds a throwaway Postgres from every migration and tests ties, checks, limits and grants; `npm run api` runs the real API against a fake database and Stripe; `npm run e2e` drives every page in Chromium under the site's own security headers; `node e2e/shots.cjs <folder>` saves every screen |
| `supabase/migrations/0034_security.sql` | Fixes from the 1 January 2027 attack review: a right sign-in code no longer clears the wrong-code count, the committee lock needs 200 misses from everyone (the API stops one connection after 8), open checkouts count towards the spending limits (`checkouts`, `note_checkout`), a length limit on the school email |
| `docs/security/2027-01-01-attacks.md` | The 45 attacks tried against the real code, what was open, how each was fixed, and the owner's switches |
| `site/poster.html` | The poster in four formats, `?f=a3`, `a4`, `social` and `message` (QR from the vendored encoder in `site/vendor/`) |
| `site/posters/` | The four poster files, served at `/a3`, `/a4`, `/social` and `/message` |
| `tools/posters.cjs` | Saves the four poster files from `poster.html` (Playwright) |
| `site/fonts/` | Nunito (OFL): the site's variable font, and static weights in `fonts/static/` that the posters use so PDFs embed ordinary TrueType. Inter (OFL) stays as a fallback |
| `site/assets/` | The PresLink mark (`preslink-mark.svg`, the two chain links of the drawing, rebuilt as clean geometry: 1.8 KB), the school crest, the app icons made from the mark, the project photos (JPEG and WebP) and the committee-photo placeholder `photo-school.svg` |
| `supabase/functions/api/index.ts` | Register, checkout, confirm payment, start play, submit score, committee actions (including Stripe connect) |
| `supabase/functions/stripe-webhook/index.ts` | Receives Stripe's payment confirmation |
| `docs/admin.sql` | Extra SQL for the committee (most day-to-day admin is in the committee console) |
| `netlify.toml` | Netlify settings and security headers: scripts only from this site (Content-Security-Policy), HSTS, no framing |

## Launch checklist

Do these in order. Steps 1 and 2 are a one-off technical setup; 3 to 6 are the launch.

### 1. Supabase (database + functions): already done

The project **preslink-demo** (`bsovummlmfclefdlvsic`, London) already has all twenty-three migrations applied,
both functions deployed, and `site/config.js` points at it. The committee code was set at deployment
and handed over privately. The committee changes it themselves on the console's Overview (**Change the committee code**), with the code they have; nobody else, the site's owner included, can read the new one back. A lost code is reset in the database (`docs/admin.sql`, step 0).

If you ever need to redo this on a fresh project: Dashboard → **SQL Editor** → run the files in
`supabase/migrations/` in order (the first line of `0007` must be run on its own, before the rest of that file), deploy the two functions with `--no-verify-jwt` (CLI below), set the
committee code with `select public.admin_set_code(null, 'YourCode');`, and put the project URL and
publishable key in `site/config.js`.
```bash
supabase login
supabase link --project-ref <your-project-ref>
supabase functions deploy api --no-verify-jwt
supabase functions deploy stripe-webhook --no-verify-jwt
```

**On Supabase's free plan** a project that sees little use for a week is paused, and the game stops until
someone clicks Resume in the dashboard (nothing is lost). The workflow `.github/workflows/keep-awake.yml` asks the
database for the total and the board once a day, so it always counts as in use. GitHub switches scheduled
workflows off in a repository with no commits for 60 days; a push, or **Run workflow** on the Actions tab,
switches it back on.

### 2. Stripe (payments)

The Stripe account must be opened by an adult in the charity's name, with the charity's bank account
and registered details. A student cannot be the account holder. The owner connects it on the owner page;
nobody needs to open Supabase.

1. Create the account at <https://dashboard.stripe.com/register>. Stay in **Test mode** for now.
2. **Developers → API keys** → copy the **Secret key** (`sk_test_...`).
3. Open the owner page (your link with `/owner` on the end), sign in with the committee code and the owner code,
   paste the key under **Payments** and press **Connect Stripe**. (The same call by hand:
   `{"action":"admin","code":"<committee code>","owner_code":"<owner code>","op":"stripe_connect","secret_key":"sk_test_..."}`.)
   The site checks the key with Stripe, creates the webhook endpoint (`.../functions/v1/stripe-webhook`,
   listening for `checkout.session.completed`, `checkout.session.async_payment_succeeded` and
   `charge.refunded`) and stores the key and the webhook signing secret in the database table `app_secrets`,
   which only the server can read. The console's Overview then shows payments as on, in test or live mode.
   Free plays stop at once.
4. **Disconnect** on the owner page (`stripe_disconnect`) removes the key, deletes the webhook endpoint and brings the free plays back.
   Connecting a new key replaces the old webhook endpoint, so you can repeat step 3 any time.
5. Optional but recommended: apply for Stripe's reduced nonprofit pricing (search "Stripe nonprofit
   pricing" in the Stripe support site) and switch on Apple Pay and Google Pay under **Settings →
   Payment methods** (they are on by default for Checkout).

If you would rather keep the secrets out of the database, the old way still works and wins: set
`STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` under **Edge Functions → Secrets** in Supabase, and the
console shows payments as on. `SITE_URL` (your site address without a
trailing slash) is optional in both cases: without it the function sends players back to the address
the request came from.

### 3. Netlify (hosting)

1. Sign up at <https://app.netlify.com> with the GitHub account that owns this repository.
2. **Add new site → Import an existing project → GitHub** → choose this repository and the branch to deploy.
3. Build settings: leave **Build command** empty, set **Publish directory** to `site`. (netlify.toml already
   says this.) Deploy.
4. **Site configuration → Site details → Change site name** to something short, e.g. `preslink-arcade`.
   The address is then `https://preslink-arcade.netlify.app`. If you set the optional `SITE_URL`
   secret, make sure it matches.

### 4. Test it end to end (still in Stripe test mode)

1. Open the site on your device. Tap **Play · €2**. Stripe's test page opens.
2. Pay with card number `4242 4242 4242 4242`, any future expiry, any CVC, any postcode.
3. You land back in the coin cabinet: the coin goes into the slot and a token drops into the tray for each play. Tap Start. Then three lights, the result, and the If you win sheet asking for an email (a school email joins the Students or Teachers board on its own). Check the leaderboard after.
4. In Supabase → **Table Editor** you will see the player, the payment and the play.
5. In Stripe → **Developers → Webhooks** the endpoint should show a successful delivery.

### 5. Go live

1. Finish Stripe account activation (the charity's details and bank account).
2. Switch the Stripe dashboard to **Live mode**, copy the **live** secret key (`sk_live_...`) and connect
   it with `stripe_connect` as in section 2. The site swaps the webhook and the secrets for you; the
   console's Overview should now say "On, live".
3. Work through **Before taking real money** below (the organiser's details, the prize decision, Stripe's
   terms link).
4. Print the posters from `/a3` and `/a4`, and send the link round (see **Posters**).
5. Make one real €2 payment yourself to be sure, then announce it.
6. Put it on Google (see **Search engines** below): Search Console, the sitemap, Bing, and a link from the
   school's website.

### 6. Prizes at the end

1. The owner sets the closing date and the four prize texts (Everyone, Students, Teachers, First game),
   each with a photo if there is one, through the API with the owner code (below). They
   appear on the Prizes page as typed, one card per prize; an empty line shows "To be announced". Under each
   prize the page shows who holds it right now (the top of each board and the best first game, ranked as the
   Terms say), or "No scores yet".
2. At the end, **Winners** in the console shows the top three of each prize, ranked exactly as the site
   ranks them, with their codes and emails, and a CSV.
3. Announce the initials. A winner shows their **You** tab (or the saved code picture): the initials and the
   code must match the Winners page.

## Search engines

The site is built to come up for **PresLink**, **PresLink Arcade** and **Presentation Brothers College
charity**:

- The page's title is "PresLink Arcade | Presentation Brothers College Charity, Cork", with a matching
  description, and the app keeps that title on Home.
- Structured data (JSON-LD in the page head) tells Google the site is called PresLink Arcade (the name it then
  shows above the result), that it belongs to PresLink, the student-run charity of Presentation Brothers
  College, Cork, and links the charity to the school's own site (www.pbc-cork.ie) and Wikipedia page.
- `robots.txt` lets every crawler in and points to `sitemap.xml`, which lists the page and its photos.
- The committee page, the poster tools and the poster files say `noindex`, so the game's page is the one
  people find. Deploy previews are kept out of Google by Netlify itself.
- Icons at 48, 96, 192 and 512 px give Google and phones a sharp logo; the photos have descriptive alt text.
- The welcome shows once each visit, not on every reload (a pen draws the two links in their colours, they close with a clink, the star lands and the name rises; about two seconds, a tap skips it), not on the way back from Stripe and never for a crawler.
- The icons are all square, as Google and browsers require: the mark on a white tile. `favicon.ico` (16, 32 and 48 px) and `apple-touch-icon.png` (180 px) sit at the root, where browsers and iPhones look without being told; every page links them with the SVG tile icon (`assets/icon.svg`), and the manifest carries the 192, 512 and maskable 512.
- A missing address shows `404.html`: the mark, one line and a button back to the game.
  Search engines and link previews never get it: they see the page at once.
- **IndexNow** (`.github/workflows/indexnow.yml`): after every change reaches `main` and Netlify has published
  it, GitHub tells Bing, Yandex, Seznam and Naver that the page changed (Bing also feeds DuckDuckGo, Yahoo,
  Ecosia and ChatGPT search). The key file is `site/2bd96824e96199e73fa1d53b924ff191.txt`. It runs by itself;
  it can also be run by hand from the repository's **Actions** tab. Google does not take part in IndexNow.
- Lighthouse (mobile): SEO 100, accessibility 100, performance 98.

None of this reaches Google until it is on the live site (merged into `main` and published by Netlify), and
Google only learns that a new site exists when it is told (Search Console) or finds a link to it. Nobody can
make Google list a new site the moment it goes up, but these steps get it in within days. Do them once, after
the site is live on its final address:

1. **Google Search Console.** Go to <https://search.google.com/search-console>, sign in with the account
   that should own it, choose **Add property → URL prefix**, and enter `https://preslink.netlify.app/`.
   Pick the **HTML tag** method and copy the tag it shows (`<meta name="google-site-verification" ...>`).
2. **Netlify.** In the site's dashboard go to **Project configuration → Build & deploy → Post processing →
   Snippet injection → Add snippet**. Choose **Insert before `</head>`**, name it "Google", paste the tag
   and save. No code change or redeploy is needed.
3. Back in Search Console, press **Verify**. Then open **Sitemaps**, type `sitemap.xml` and press
   **Submit**. Then open **URL inspection**, paste `https://preslink.netlify.app/` and press
   **Request indexing**.
4. **Bing** (which also feeds DuckDuckGo, Yahoo and ChatGPT search): go to
   <https://www.bing.com/webmasters>, sign in and choose **Import from Google Search Console**.
5. **Links.** Ask the school to link to `https://preslink.netlify.app` from www.pbc-cork.ie (a news item or
   a PresLink page), and put the link in PresLink's Instagram bio. A link from the school's site is what
   puts the arcade on the first page for "Presentation Brothers College charity", a phrase the school's own
   pages and SHARE already use.

"PresLink Arcade" is a name nobody else uses, so it comes up first once Google has the page. If the site
ever moves to its own domain, change the address in `index.html` (canonical, `og:url`, `og:image`,
`twitter:image`, the JSON-LD), `robots.txt`, `sitemap.xml` and `.github/workflows/indexnow.yml`, and add the
new address in Search Console.

## The committee console

A separate, plain page at `/admin.html`, reached only by its address (the arcade has no link to it): white,
system type, a menu on the left (a strip across the top on a phone), nothing of the arcade's look. It needs
the committee code, which is stored only as a hash in the database and locks for 15 minutes after 8 wrong
tries; the eye on the field shows what was typed. The committee runs the game from here, and nothing on it
changes the site. Every change asks first, in a box under what was clicked, then says what it did.

- **Overview**:
  - the campaign as the owner set it: the closing date and days left, the goal, the spending limits,
    prizes or honours, and whether payments are on;
  - money raised, payments (and today's), plays, and players by board;
  - the leader of each prize, with code and email;
  - the latest payments.
- **Payments**:
  - every payment, newest first, with its refund and an **Open in Stripe** link;
  - a search over the name, the emails, the Stripe ids, the bundle and the amount in euro, a date range,
    paging, and a CSV download of whatever matches.

  Refunds are made in Stripe and show here once Stripe reports them.
- **Players**: everyone, with a search over the name, the emails and the code, a board filter and a banned
  filter. A player's record shows their code (to help someone who lost it, and to check a winner), every
  play, free play and payment, and the controls:
  - **Pause payments** (Overview): stops new payments at once and resumes them the same way. Games already
    bought can still be played. This is the school's safety switch; it changes nothing on the site.
  - **Move to Everyone board** (on a player's record, for a player on the Students or Teachers board): for a
    wrong or made-up school email. Scores and games stay; the school email is removed.
  - **Give a free game**, with a short reason, for a game that failed through a fault on our side (the
    Terms promise a new play or a refund). It is not a payment, so the money raised and the limits don't
    move. At most three per player (`settings.free_play_limit`); none for a banned player or after the
    close.
  - **Cancel play** and **Restore**, on each play, with an optional reason kept with it.
  - **Ban** and **Unban**. A banned player can't pay or play and leaves the boards and the winners.
  - **Reset name**: a random new name, with the same code.
- **Winners**: the top three of each prize (Everyone, Students, Teachers, First game), ranked exactly as the
  public site ranks them, with codes and emails, and a CSV. **Level: play-off** marks two games identical to the
  millisecond on all three plays (the earlier ranks higher; for a prize, a play-off settles it). **Check in
  person** marks a game whose three plays were all within 2 ms of the line: ask the winner to play one game in
  front of the committee before giving the prize.
- **Blocked names**: initials nobody can choose for a new name. The committee's own can be unblocked; the
  site's built-in list stays.

### What the owner changes

Changes to the site itself go through the same API (`action: "admin"`) but need the owner code as well as the
committee code. The Edge Function refuses `settings`, `set_content`, `upload_image`,
`stripe_connect` and `stripe_disconnect` with `OWNER_ONLY` unless the request carries `owner_code` equal to
the function's `OWNER_CODE` secret.
- Until that secret is set, none of them can be used. The database functions still work from the Supabase
  SQL editor.
- To set it: Supabase, Edge Functions, Secrets, add `OWNER_CODE`.
- The demo backend's owner code is `OWNER`.

The owner page (`/owner`, linked from nowhere, not indexed) does Stripe, the closing date, the goal and the four
prize texts, with the committee code and the owner code, both kept for that tab only. The same calls by hand, and
the ones the page leaves out (the site's words and photos):

```
curl -X POST "$SUPABASE_URL/functions/v1/api" -H "Content-Type: application/json" -H "apikey: $SUPABASE_KEY" \
  -d '{"action":"admin","code":"<committee code>","owner_code":"<owner code>","op":"settings","prizes":{"everyone":"€50 voucher"},"ends_on":"2026-12-12","goal_cents":200000}'
```

- `settings`: the goal, the closing date and the prize texts (Everyone, Students, Teachers, First game: the keys
  `everyone`, `students`, `teachers`, `first_play`). They show on the Prizes page as typed.
- `set_content` and `upload_image`: the site's words and photos (below).
- `stripe_connect` and `stripe_disconnect`: payments on or off (section 2 above).
- `set_code` needs the committee code alone: the committee changes its own code (at least eight characters) on the console's Overview.

The spending limits and the prize mode are rows in `settings`, changed in SQL (see **Safeguards** and
**Before taking real money**).

The content document (`set_content`) holds: `hero.title`, `hero.subtitle`, `notice`, `about.intro_title`,
`about.intro_text`, `about.intro_image`, `about.stories[]` (`image`, `title`, `text`), `contact` (`email`,
`phone`, `instagram`, `website`), `org` (`name`, `rcn`, `email`) and `prize_photos` (`everyone`, `students`,
`teachers`, `first_play`); `upload_image` takes `type` and base64 `data` and returns a public
`url` to put in it. The site shows the document at once: `stats()` carries it.

## Names, codes and signing back in

- Two or three letters, picked on the letter pad on the first tap. Duplicates get a small blue numbered bubble on the
  rim of their circle (the second JAK shows "JAK" with a 2 on the bubble) instead of a refusal, so the real initials
  always work. Offensive letters are refused; the built-in list is in
  `0002_names_signin_admin.sql` (table `blocked_initials`), the committee can add more, and can reset a
  player's name to a random one.
- The game: a play is three lights. Each light sweeps the bar once a second and has its own mark and starting
  point; you tap when the light is on the mark. The score is a steep peak at the line on top of a gentle ramp across
  the whole bar: with d the distance from the line as a fraction of the bar, a light scores
  50 + 300 × (1 − d) + 649 × e^(−d ÷ 0.05) − 12 × √(min(error, 3 ms) ÷ 3), kept between 50 and 999. The ramp means a tap
  anywhere earns a readable number; the peak halves every 35 ms, so the high numbers are hard: on the line 999
  (which needs the line itself), 10 ms off 866, 20 ms 767, 30 ms 685, 50 ms 562, a tenth of the bar 396, a fifth 290,
  half the bar 188, seven tenths 128 and the far end about 80, never zero. An ordinary play lands in the hundreds
  and the top of the board is earned. Taps are whole milliseconds and every mark sits on the same millisecond grid,
  so a 999 needs the exact millisecond (equal scores on a board are split by the game's best play, then its second,
  then its third; only games identical to the millisecond fall back to the earlier one, marked for a play-off).
  The play's score is the average of the three lights. The sweep is a fixed second
  per pass. The light is drawn by the first game's frame loop: each light notes the moment it starts and every frame
  places the light at the position for the time since then. A tap counts at the moment the finger touched the glass
  (the event's own timestamp, where the browser gives a sane one; on a phone the page hears about a touch 20 to 50 ms
  after it happened), less one refresh for what was on the glass. It is not snapped to a frame, so a screen's refresh
  rate cannot add luck to the top scores. The light stops where it was at that moment. The play itself (its marks and starting points) is fetched before the tap on Play or Start,
  so the light is already moving in the first frame of the game screen. After each light the number sits under the
  bar with how many milliseconds early or late it was, for about a second, then the next light starts. The
  server recomputes every light from the taps and stores its own number; the browser's score is only what it shows
  while the answer is on its way.
- Everyone starts on the Everyone board. After the first play the Keep your details sheet asks for an email (so a
  winner can be reached on the closing date) and has an "At Presentation Brothers College?" switch; a school email
  ending @pbccork.ie puts the player on the Students board, @pbc-cork.ie on the Teachers board, whatever is in
  front of the @ and however it is typed (spaces and capitals are removed first). The same switch is on the You
  tab. The address is stored for the committee to check and export; nothing is emailed by the site itself.
- The splash plays once per visit (decided by a tiny script in the page head, before anything loads), so a
  return from payment or a reload in the same tab never flashes it.
- Every player has a four-digit **code**, shown once after the first play (save the ticket picture) and always on
  the **You** tab. It proves a winning score is theirs and lets them **sign back in** on another device
  (You tab → "Played before?"). Five wrong codes lock those initials for 15 minutes, the next five for 30, and so
  on up to 16 hours, so a code can't be found by guessing. A lost code can be looked up
  by the committee.

## Editing the content

All the words are in `site/index.html`. The About page was written from the school's newsletters and the
Presentation Brothers' website; the committee should check it. Three photos are real (`photo-classrooms.jpg`,
`photo-bikes.jpg`, `photo-babies.jpg`); `photo-school.svg` (the committee card) is a placeholder until a photo
is chosen, and each prize card shows a grey box with a question mark until its photo is added.
Prices live in
three places that must agree: the bundle buttons in `index.html`, `BUNDLES` in
`supabase/functions/api/index.ts` and `BUNDLES` in `supabase/functions/stripe-webhook/index.ts`.

## What Supabase's security advisor says

The advisor reports two things on purpose:

- **RLS enabled, no policies** on every table. Correct: nobody reads tables directly. The browser only calls
  three read functions and the Edge Functions use the service role.
- **`board`, `spot_prizes` and `stats` are SECURITY DEFINER and callable by `anon`.** Also correct:
  they are the public read-outs (letters, scores, totals). They never return codes, emails, play counts or
  player ids. Nothing else is open to the public (`leaderboard`, `past_winners` and `site_content` from older
  versions were closed in 0029 and 0030).

## How the game is kept honest

- A play can only start when the server holds a paid credit, and the server hands out a one-time play.
- The server recomputes the score of each of the three lights from its tap time, start position and mark,
  and rejects anything that does not match, as well as plays whose taps add up to more time than has really
  passed.
- Every play is logged with its three tap times. The committee reviews the top scores before announcing and can
  void a play. The terms say so.
- Ties are settled by skill, not by luck or spending (migration 0033): equal scores are split by the game's best
  play, then its second, then its third. Only two games identical to the millisecond on all three plays fall back to
  time (the earlier ranks higher), and the committee page marks them **Level: play-off**. In simulations of a
  500-player campaign this happens at the top in roughly 1 to 8 campaigns in 100, depending on how skilled the
  crowd is.
- Nobody scores 1,000: a play's best is 999, at exactly 0 ms from the line, and a whole game needs that three times.
  A game with all three plays within 2 ms (each 963 or more) is marked **Check in person** for the committee, who
  can ask the winner to play one game in front of them before giving a prize (the Terms say so). That is the
  answer to a scripted score: the browser cannot be trusted, a person in the room can.
- A play left half-way (a refresh, Back, a phone call) carries on at its next light; the lights already played keep
  their scores, so leaving is never a way to try the same lights again. A finished play can never be replayed.
- After the closing date (`ends_on`, end of that day in Dublin) no checkout opens and no play starts; a play under
  way at the close can still be finished for an hour (migration 0030).
- A refund made in Stripe comes back by itself (webhook `charge.refunded`): the amount leaves the total raised and
  the spending limits, and the unused plays it paid for are taken off. Connect Stripe again after updating, so the
  webhook also listens for refunds.
- Nobody can read the players or payments tables from the browser; the only public reads are the
  leaderboard (scores only, never how many plays anyone has made), the spot prizes and the total.
- The game runs in a browser, so a determined person with developer tools could still try to script a
  perfect tap; the server only refuses taps that add up to more time than has passed. Check the top plays in the
  console before announcing: three lights at 990 or more, or a run of near-perfect plays, deserve a closer look,
  and a winner's code and email should match the player on file.

## Running it locally

```bash
python3 -m http.server 8787 --directory site
# open http://localhost:8787
```
With `config.js` empty the site runs in demo mode: payments and scores are simulated in the browser and a
few example players are on the leaderboard. The demo committee code is `PRESLINK`. Fill in `config.js` to
talk to the real backend.

## Posters

The printed poster is a white sheet that says little (the name, the headline, the price, the code, three photos and the promise, with purple only for PresLink and the school; the A3 adds a line under each photo on what it is). The post and the message are for screens: on deep purple, with a photo of the bikes PresLink bought and no code, since they are seen on the phone that would have to scan it. Four formats, each at its own address on the site:

| Address | What | Use |
|---|---|---|
| `preslink.netlify.app/a3` | A3 PDF | Corridors, the canteen, shop windows. Print at actual size. |
| `preslink.netlify.app/a4` | A4 PDF | Noticeboards, doors, handouts. The A3 shrunk exactly, as the paper is. |
| `preslink.netlify.app/social` | 1080 x 1350 picture | Instagram and Facebook posts, WhatsApp status. The web address takes the code's place. |
| `preslink.netlify.app/message` | 1200 x 630 picture | The picture a shared link shows beside a message: only the logo and the name on white, kept inside the centre square so it reads at thumbnail size. |

The addresses work in capitals too (`/A3`). The QR codes on the A3 and A4 open the site with a tag (`?r=a3`, `?r=a4`), and
the tag goes with any payment that follows, so Stripe's payment details (metadata, `source`) show which posters
bring plays. Nothing about the person is recorded. Online, send the link itself where you can:
`preslink.netlify.app` shows the Message poster as its preview in WhatsApp, Messages, Instagram, Facebook and most
email, and one tap opens the game.

All four are drawn by `site/poster.html` (open it to see them on screen), so the wording lives in one place. To
change one, edit that page and run `node tools/posters.cjs` (it needs Playwright: `npm install playwright` and
`npx playwright install chromium` once), commit the files in `site/posters/`, and bump `?v=` on the link picture in
`index.html`, because WhatsApp and Facebook keep an old preview for days. `--closes "12 December"` adds the closing
date to the small print, `--org "NAME OF THE CHARITY (RCN 20000000)"` adds the organiser, and `--honours` swaps
"top scores win prizes" for "top scores are honoured" if the game runs for honours. If the site's address changes, change `SITE` in
`poster.html` and the `og:` tags in `index.html`.

Every poster keeps to a few words: the question, one line about the charity, the photos, and where to play. The
small print on paper says that under-18s need a parent's or guardian's permission to pay, who runs it and where
the terms are; the post carries only the first of those. The post is white like the printed poster, with the
address in the purple panel where the code would be. The message picture is saved at 2400 x 1260 so the logo
stays sharp.

## Before taking real money

None of this is legal advice. The research behind it, and what the site already does, is in the PR.

1. **The prize decision.** A paid game with prizes of money's worth is "gaming" under the Gaming and Lotteries
   Act 1956, and skill games count under the Gambling Regulation Act 2024. There is no exemption for a skill game
   or for a charity, and most players are under 18. Stripe also needs written approval for paid contests with
   prizes. Choose one, in writing, with the school and a solicitor:
   - **Honours, not prizes** (the safest): winners get recognition, no money or money's worth. Switch the whole
     site over with
     `update public.settings set value = 'honours' where key = 'prize_mode';`
     (and back with `'prizes'`). The Prizes page, the terms and every mention of prizes change at once.
   - **Prizes**, only with the solicitor's written view and Stripe's approval.
2. **Who runs it.** The site names PresLink and the school. If the money goes through a registered charity, add
   its name, registered charity number and a contact email; they then appear in the terms, the privacy notice,
   the About page and the posters' small print:
   ```sql
   update public.settings
   set value = (coalesce(nullif(value, ''), '{}')::jsonb
     || '{"org": {"name": "NAME OF THE CHARITY", "rcn": "20000000", "email": "preslink@pbc-cork.ie"}}'::jsonb)::text
   where key = 'site_content';
   ```
   Then re-render the posters with `--org` (see **Posters**).
3. **Stripe's terms box.** In the Stripe Dashboard, **Settings → Business → Public details**
   (<https://dashboard.stripe.com/settings/public>), set the terms of service URL to `https://preslink.netlify.app/#terms` (and the privacy policy to `/#privacy`). Checkout then asks
   every payer to tick a box agreeing to the terms, which link to the site. Until then Checkout shows the same link
   beside the Pay button.
4. **Clear the test data** (demo payments and test plays) with the launch-day steps in `docs/admin.sql`.
5. **Photos.** Make sure the school has permission to use the project photos, and that the people in them agreed.

What the site already does: terms rewritten in plain words (who runs it, prices, refunds of unused plays within 14
days, fair play, complaints, Irish law); a privacy notice (what is kept and why, who sees it, how long, rights,
the Data Protection Commission); "under 18s need a parent's or guardian's permission to pay" on Home and before
the first payment; no "only", "just" or commands to buy anywhere; spending caps; and the terms link on every
Stripe payment.

## Safeguards

The arcade is open to under-18s and takes money, so it keeps to a few rules (none of this is legal advice;
get a written view from a solicitor, or from the GRAI or the local Garda licensing office, before taking
real money):

- **No chance in who wins.** Everyone plays the same three lights on a given day, and every mark sits on the
  same 1 ms grid as taps, so a perfect tap is possible on every light. Nothing in a score is random.
- **No prize or figure tied to spending.** The one spot prize is the best score on a player's first game
  (the best single play was dropped in 0033: with hundreds of players someone always hits 0 ms, so it would
  end in a tie at 999 decided by who played most); the public boards show scores, not how many plays anyone has bought, and stop at
  the top 20 (a player further down sees their own row).
- **Spending limits.** €20 a day and €100 in the campaign per player, checked by the server before every
  checkout; the You tab shows what the player has donated. At a limit the message only states it ("That's the €20
  limit for today."), with no invitation to come back and spend. Change them with
  `update public.settings set value = '3000' where key = 'daily_cap_cents';` (and `campaign_cap_cents`).
- **Children's data.** The email is optional, used only to tell winners, seen only by the committee and
  deleted within 30 days of the end (as the privacy notice says); under-16s are asked for a parent's email. After
  the prizes: `update public.players set contact_email = null;`
- **Skill tie-breaks.** Equal best lights are split by the second-best and third-best lights, and equal first plays
  by that play's lights (migration 0026), so an exact-millisecond 999 is not decided by who got there first.
- **One player per person.** Only a person's first player counts for the first-play prize and the limits are per
  person; check each winner's code and emails when prizes are collected.
- **Calm celebrations.** Confetti only for a play of 700 or more that is a new personal best, a first 900 or a first
  entry into the top 10; it lasts about a second and a tap clears it.
- **Device data.** Each score keeps only the kind of device, such as "iOS Safari" (`client.device`), so a pilot can
  check that no kind of phone dominates the winners; the full browser string is not kept. Plays saved before this
  change still hold it and go with the test data before launch.
- **Contrast.** Initials tiles are muted pastels with letters in a deep shade of the same hue, each pair at 4.5:1 or better.
