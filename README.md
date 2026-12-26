# Tea Bench

Billing, stock and profit reports for a tea shop. It runs in the browser on phones, tablets and computers, in a light or a dark theme, and keeps working when the internet drops.

- **Home:** today's sales and profit, what is running low, and the best sellers.
- **New bill:** tap the items, collect the money, save. It also works out the change to return.
- **Items:** prices, stock and photos, added one at a time or uploaded from Excel.
- **Bills:** every bill by day, ready to print, share or cancel.
- **Expenses:** rent, salaries and other costs.
- **Reports:** sales, profit and best sellers by day, week, month and year.

## Try it now

You need [Node.js](https://nodejs.org) 22 or newer. No accounts are needed for this part.

```
npm install
npm run dev
```

Open http://localhost:5173. The app starts in demo mode with sample data. Nothing leaves your browser, and **Settings > Start the demo over** brings the sample data back.

## Go live

### 1. Firebase: sign-in and database

In the [Firebase console](https://console.firebase.google.com):

1. Create a project. Google Analytics is not needed.
2. Open **Security > Authentication**. On the **Sign-in method** tab, enable **Email/Password** and save.
3. Open **Databases & Storage > Firestore** and choose **Create database**.
   - Keep the database ID as `(default)`. That is the one with the free daily limit.
   - Pick the location nearest to you, such as `asia-south1` for Mumbai. It cannot be changed later.
   - Choose **Production mode**. If you are asked for an edition, choose Standard.
4. Open the **Rules** tab, replace everything there with the contents of [`firestore.rules`](firestore.rules), and publish. These rules keep each shop private to its owner.
5. Open **Project settings > General > Your apps**, add a web app, and keep the page open. You need four values from it.

Now copy `.env.example` to a new file named `.env` and fill in the values:

| In `.env` | In Firebase |
| --- | --- |
| `VITE_FIREBASE_API_KEY` | `apiKey` |
| `VITE_FIREBASE_AUTH_DOMAIN` | `authDomain` |
| `VITE_FIREBASE_PROJECT_ID` | `projectId` |
| `VITE_FIREBASE_APP_ID` | `appId` |

Run `npm run dev` again. You should see the sign-in screen instead of the demo.

### 2. Cloudinary: photos and the shop logo

Skip this if you do not want photos. Items without one get a small drawing.

1. Create a free account at [cloudinary.com](https://cloudinary.com) and note your **cloud name**.
2. Open **Settings > Upload > Upload presets** and add a preset with the signing mode **Unsigned**. Limit the allowed formats to `jpg`, because the app turns every photo into a small JPG first.
3. Put both names in `.env`, as `VITE_CLOUDINARY_CLOUD_NAME` and `VITE_CLOUDINARY_UPLOAD_PRESET`.

The app never needs the Cloudinary API secret. Do not put it in this project.

### 3. Netlify: your site on the internet

**By hand (simplest)**

1. Run `npm run build`. It makes a folder named `dist` that contains your settings.
2. Sign in to Netlify, open [app.netlify.com/drop](https://app.netlify.com/drop), and drag the `dist` folder onto the page.

To update the site later, build again and drag the new `dist` folder to the bottom of the project's **Deploys** page.

**From Git (updates itself)**

1. Push this project to GitHub, GitLab or Bitbucket. Your `.env` file is left out on purpose.
2. At [app.netlify.com/start](https://app.netlify.com/start), connect the repository. The build settings are read from `netlify.toml`.
3. Under **Project configuration > Environment variables**, choose **Add a variable > Import from a .env file** and paste in your `.env`. Do not mark the values as secret: the Firebase web key is public by design, and Netlify stops a build that contains a secret.
4. Deploy again so the new settings are used.

### 4. Open your shop

1. Open your site, choose **New shop**, and create your account.
2. Stop strangers from creating accounts in your project: in Firebase, open **Security > Authentication > Settings > User actions** and turn off account creation. They could never see your data, but they would use up your free limit.
3. On a phone, open the browser menu and choose **Install app** or **Add to Home screen**.

To use several devices, sign in to the same account on each one. They stay in step by themselves.

## Uploading items

Choose **Items > Upload sheet**, then **Get sample sheet** for a file with the right columns. You can upload Excel (`.xlsx`) or CSV files, paste cells, or type straight into the table. Nothing is saved until you have checked it.

| Column | What to enter |
| --- | --- |
| Item name | Needed |
| Selling amount | Needed for new items |
| Making amount | What one costs you. Without it, the whole selling amount counts as profit. |
| Available quantity | Leave it empty for things made fresh on order, like tea |
| Category, Unit, Alert at | Optional |

Common headings such as Product, MRP, Cost price and Qty are understood too.

To change many prices or quantities at once, use **Items > Download as Excel**, edit the file, and upload it again. The app shows what will change on each item first.

## How profit is worked out

**Profit** = sales − making amount of what was sold

**You keep** = profit − wasted stock − expenses

Milk, sugar and tea leaves belong in the making amount of each item. If you also enter them as expenses, they are counted twice.

A saved bill keeps the amounts of that moment, so changing a price later does not change old reports.

## Good to know

- **Internet:** each device needs it once, to sign in. After that you can bill without it, and everything is sent when the connection is back. Do not clear the browser's data before then.
- **Bill numbers:** two devices that bill at the same moment, or while offline, can use the same number. Both bills are kept and the totals stay right.
- **Mistakes:** a saved bill cannot be edited. Cancel it, and the stock goes back and the sale comes off the reports. Then choose **Redo bill** to start again with the same items.
- **Alerts** show inside the app. It does not send SMS or email.
- **Tax:** your GST number can be printed on bills, but the app does not calculate tax.
- **Free limits:** Firestore's free plan allows 50,000 reads and 20,000 writes a day. A bill with three counted items uses about 7 writes, so that is roughly 2,800 bills a day.

## For developers

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the app on this computer |
| `npm run build` | Checks the types and builds the site into `dist` |
| `npm run preview` | Shows the built site |
| `npm test` | Runs the unit tests |
| `npm run lint` | Looks for mistakes in the code |

```
src/lib      Calculations and file reading, with their tests. No React here.
src/data     Firestore, sign-in, open bills, sample data
src/ui       Shared parts of the screens
src/pages    One file for each screen
src/styles   Colours, type and shared styles
```

Every change is one Firestore batch that is never waited for, so the screen updates at once and works offline. Reports read running totals from `days` and `months`, not every bill, which keeps them quick and cheap.

To work against the [Firebase emulators](https://firebase.google.com/docs/emulator-suite), set `VITE_USE_EMULATORS=true` next to the Firebase values in `.env`. The ports are in `firebase.json`.
