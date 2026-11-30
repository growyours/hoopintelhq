# Hoop Intel HQ link-in-bio
Static page for @thehoopsintelhq. No build step. `node tests/check.mjs` runs static checks; `templates/og.html` is the og.png source (render with headless Chrome at 1200x630).

## Production publishing

The production site runs on the prepaid Hostinger Business plan. From the
Agency Mac's authorized checkout, fetch the reviewed commit, run
`node tests/check.mjs` and `node --test tests/indexnow.test.mjs`, and use
`python3 scripts/deploy-hostinger.py <commit>` with the Agency Mac's existing
Hostinger credential loaded from its private environment file. Use the
full approved commit SHA. Check the public build stamp, homepage, sitemap,
robots, assets and HTTPS redirect from www after each deployment.

The publisher packages committed site files and adds Hostinger rewrite and
header rules. It removes the Vercel-only Web Analytics loader from the
published homepage. The prior Vercel analytics integration does not collect
new visits on Hostinger.
