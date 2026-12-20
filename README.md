# Ceyvola store on Cloudflare (free)

This is the ceyvola.com store, built to run on Cloudflare's free plan. It has the shop, cart, checkout, WhatsApp ordering, order emails, PayHere card payments, and an admin dashboard with sales charts.

- **Site code** runs on Cloudflare Workers.
- **Orders, products, settings and photos** are stored in Cloudflare D1, a database that comes with the free plan. You don't need a credit card.

**How it works:**
1. You edit and test the site on your Mac.
2. You push the changes to GitHub.
3. Cloudflare publishes them automatically.

Your admin setup key is in **SETUP-KEY.txt**. That file never goes to GitHub.

---

## What you need (one time)

- **Node.js**, the **LTS** version from nodejs.org. Install it like any Mac app.
- **A Cloudflare account.** Sign up free at dash.cloudflare.com.
- **A GitHub account** at github.com.
- **Git.** The first time you run a `git` command, your Mac may offer to install "command line developer tools". Click **Install**.

To open Terminal in this folder:
1. Open **Terminal** (press Cmd + Space and type "Terminal").
2. Type `cd ` (with a space).
3. Drag the **cloudflare-site** folder into the Terminal window and press Enter.

## 1. Run it on your Mac

```
npm install
npm run dev
```

Open **http://localhost:8787**. The admin is at http://localhost:8787/admin; use the key in SETUP-KEY.txt the first time.

This copy runs only on your Mac, with its own test database. Orders you place here never reach the live site. Press **Ctrl + C** in Terminal to stop it.

## 2. Create the online database and publish once

```
npm run setup
```

1. A browser opens. Sign in to Cloudflare and click **Allow**.
2. If Terminal asks a question, press Enter.

The script:
- creates the database
- loads your 3 starter products
- publishes the site to a test address like `https://ceyvola.<your-name>.workers.dev`
- writes the database ID into `wrangler.jsonc`, which is why you do this step before pushing to GitHub

Open that address with `/admin` on the end and create your admin login with the setup key.

## 3. Push to GitHub

1. On github.com, click **New repository**. Name it `ceyvola-store`, choose **Private**, and don't add a README.
2. In Terminal, in this folder, run these commands, putting your GitHub username in the `remote` line:

```
git init
git add .
git commit -m "Ceyvola store"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/ceyvola-store.git
git push -u origin main
```

If GitHub asks you to sign in, follow its prompt. The GitHub Desktop app also works if you prefer buttons to commands.

## 4. Let Cloudflare publish from GitHub

1. In the Cloudflare dashboard, open **Workers & Pages** and click the **ceyvola** Worker.
2. Go to **Settings → Build** and click **Connect**. Choose GitHub, give Cloudflare access to the `ceyvola-store` repository, and pick the **main** branch.
3. Leave **Build command** empty and keep **Deploy command** as `npx wrangler deploy`. Save.

From now on, every update works like this:
1. Change something and check it with `npm run dev`.
2. Run:
   ```
   git add .
   git commit -m "what you changed"
   git push
   ```
3. Cloudflare publishes the new version in about a minute. You can watch it under the Worker's **Deployments** tab.

Changing prices, products, photos, orders and settings doesn't need GitHub. Do those in the admin on the live site.

**If an update adds a new file in `migrations/`** (a change to the database tables), also run `npm run db:migrate` once from your Mac. Cloudflare's automatic builds don't have permission to change the database.

## 5. Use ceyvola.com

1. In the Cloudflare dashboard, click **Add a domain**, enter `ceyvola.com` and choose the **Free** plan.
2. Cloudflare copies your existing DNS records. **Check that your email (MX) records are in the list**, so mail to info@ceyvola.com keeps working.
3. Cloudflare shows two **nameservers**. Log in where you bought ceyvola.com and replace the domain's nameservers with those two.
4. Wait for Cloudflare to email you that the domain is **active**. This can take from a few minutes to a day.
5. In Terminal, run `npm run connect-domain`. This adds ceyvola.com and www.ceyvola.com to `wrangler.jsonc` and publishes.
6. Commit and push that change, so GitHub builds keep the domain:
   ```
   git add wrangler.jsonc
   git commit -m "Use ceyvola.com"
   git push
   ```
7. In the admin, go to **Settings** and set **Website address** to `https://ceyvola.com`.

## Before you start selling

These are placeholders I set. Change them in the admin:
- **Delivery charge** is Rs 400 for one product plus Rs 100 for each extra product, and **delivery time** is 2–4 working days (Settings → Delivery).
- **Stock** is 10 for each model (Products).
- **Returns policy** text offers a replacement or refund if a model arrives damaged and you're told within 48 hours (Settings → Pages). Change it to match your real policy.
- **Bank transfer** is off until you add your bank details (Settings → Payments).

## Running the store

| To do this | Go to |
|---|---|
| Change prices or stock | **Products**: edit the numbers in the table, then click **Save changes** |
| Add a product, photos, specs | **Products → Add a product**. Large phone photos are shrunk automatically. |
| Hide a product without deleting it | Open it and untick **Show in the store** |
| Change the delivery charge | **Settings → Delivery**: set the charge for 1 product and the amount added for each extra one. The page shows what customers will pay. |
| Show a product in the home page banner | Open it and tick **Show in the home page banner** (the first 4 are shown) |
| Change the home page headline and text | **Settings → Home page** |
| Add diecast cars | The **Diecast cars** category already exists. It shows "coming soon" until you add a car to it. |
| See sales, visitors and best sellers | **Dashboard**. Choose 7 days, 30 days, 12 weeks or 12 months at the top. |
| Download orders for Excel | **Orders → Download for Excel** |
| See and update orders | **Orders**. If you cancel an order, its items go back into stock. |

**How an order works:**
1. The customer checks out and gets an order number (CV1001, CV1002 and so on).
2. Stock goes down automatically.
3. The customer taps **Confirm order on WhatsApp**, which sends the full order to 076 161 3423.
4. New orders also show in the admin with a "new" badge.
5. You get an email with the order. The customer gets a confirmation too, if they gave an email address. Card orders are emailed once the payment goes through.

## Order emails (Resend)

Cloudflare's free plan can't email customers, so the store sends its emails through Resend. Its free plan covers 100 emails a day. An order uses two: one to you and one to the customer.

1. Create an account at resend.com.
2. Open **Domains**, click **Add domain** and enter `ceyvola.com`.
3. Resend shows a few DNS records. Add each one where your domain's DNS is managed (Spaceship, or Cloudflare once you've moved the nameservers). Don't delete the records that are already there.
4. Wait until the domain says **Verified**.
5. Open **API Keys** and create a key with **Sending access**.
6. In the store admin, go to **Settings → Order emails**. Paste the key, enter the inbox where you want new orders, and save.
7. Click **Send a test email**.

Until the key is added, orders work as normal but no emails go out. If an email can't be sent, the reason is added to the order's private notes, and you can send it again from the order page.

The key is kept in the online database, not in the code, so it never goes to GitHub.

## Visitors and Google Analytics

**On the dashboard (nothing to set up).** The store counts how many people visit each day, add to cart, start a checkout, place an order or open WhatsApp. Each person counts once a day. Only daily totals are kept. Your own visits are left out while you're signed in to the admin.

**Google Analytics (free).** Adds where visitors come from, what they search for and which pages they read.
1. Go to analytics.google.com and sign in with a Google account.
2. Create an account and a property for the store. Choose Sri Lanka time and Sri Lankan Rupee.
3. Add a **Web** data stream with your website address.
4. Copy the **Measurement ID** (it starts with `G-`) into **Settings → Analytics** in the store admin, and save.
5. Open your store in a private window, then look at **Reports → Realtime** in Google Analytics. Full reports take a day or two to fill in.

Product views, add to cart, checkouts and orders are sent automatically. Customer names, phone numbers, emails and addresses are never sent.

**Google Search Console (free).** Helps your products show up in Google search.
1. Go to search.google.com/search-console and add your website as a **URL prefix**.
2. Choose **HTML tag**, copy the tag into **Settings → Analytics** and save.
3. Go back and click **Verify**. Then open **Sitemaps** and add `sitemap.xml`.

**Privacy page.** Google Analytics requires one, so the store now has it at `/page/privacy`. Read it and change the wording in **Settings → Pages** to match how you run the store.

## Card payments (PayHere)

1. Open a PayHere merchant account at payhere.lk.
2. In PayHere, open **Integrations** from the side menu and copy your **Merchant ID**.
3. Click **Add Domain/App**, enter `ceyvola.com` and request approval (this can take up to 24 hours). Then copy the **Merchant Secret**.
4. In the admin, go to **Settings → Payments**. Tick **Accept card payments** and paste both values.
5. Test in sandbox mode first. Untick sandbox mode when you're ready for real payments.

The Merchant Secret is kept in the online database, not in the code, so it never goes to GitHub.

## Maintenance

- **Back up your data:** `npx wrangler d1 export ceyvola --remote --output backup.sql`. Backup files are kept out of GitHub.
- **See live errors:** `npm run logs`
- **Publish from your Mac without GitHub:** `npm run deploy`

## Free plan limits

Cloudflare's free plan gives you, each day:
- 100,000 page loads. Photos, CSS and other files don't count towards this.
- 5 million database reads and 100,000 database writes.
- 5 GB of total database storage.

A small store stays well inside these.

## What's in this folder

| Path | What it is |
|---|---|
| `src/` | The site: pages, admin, order email and PayHere code |
| `public/` | CSS, JavaScript, icons and your product photos |
| `migrations/` | Database tables and the starter catalogue |
| `scripts/setup.mjs` | First-time setup, and connecting the domain |
| `wrangler.jsonc` | Cloudflare settings, including your database ID once setup has run |
| `SETUP-KEY.txt` | Your one-time admin setup key. Not uploaded to GitHub. |
