# Card learner

Web app for learning Magic cards: every card, set and printing, with combos, official decks and daily prices. Static site, no server, no account. Progress stays on the device.

- `app/` the app (plain HTML, CSS and JavaScript, with a service worker for offline use)
- `scripts/fetch.py` downloads MTGJSON, Commander Spellbook and Scryfall data into `cache/`
- `scripts/build.py` turns it into small JSON files in `site/data/`
- `.github/workflows/deploy.yml` runs both daily and publishes to GitHub Pages

Run locally: `python3 scripts/fetch.py cache && mkdir -p site && cp -r app/* site/ && python3 scripts/build.py cache site && python3 -m http.server -d site`

Unofficial Fan Content permitted under the Fan Content Policy. Not approved/endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC.
