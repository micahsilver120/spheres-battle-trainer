# Firebase setup (one time, about 10 minutes)

This turns on Google sign-in, backup of your games and rating, and online rooms.
Until it's done, everything still works on each device by itself.

The free Spark plan is enough: it needs no credit card.

## 1. Create the project
1. Go to https://console.firebase.google.com and sign in with your Google account.
2. Click **Create a project** (or **Add project**).
3. Name it, for example `spheres-trainer`, and click Continue.
4. Turn **Google Analytics off**. It isn't needed. Then click **Create project**.

## 2. Add a web app
1. On the project's home page, click the **`</>`** (Web) icon.
2. Give it a nickname, for example `trainer`. Leave "Firebase Hosting" unticked, then click **Register app**.
3. Firebase shows a block of code with `const firebaseConfig = { apiKey: ..., authDomain: ..., projectId: ..., ... }`.
   Copy just the part between the `{ }`, including the braces.
4. Click **Continue to console**.

## 3. Turn on Google sign-in
1. In the left menu, choose **Build → Authentication**, then **Get started**.
2. On the **Sign-in method** tab, click **Google**, switch it **on**, pick your support email, and click **Save**.
3. On the **Settings** tab, open **Authorized domains** and click **Add domain**.
   Add `micahsilver120.github.io`. (`localhost` is already listed.)

## 4. Create the database
1. In the left menu, choose **Build → Firestore Database**, then **Create database**.
2. Pick a location near you (for example `nam5 (United States)`). It can't be changed later.
3. Choose **Start in production mode**, then **Create**.
4. Open the **Rules** tab. Replace everything there with the contents of `firestore.rules` from this project, then click **Publish**.

## 5. Put the config in the app
Open `js/online/firebase-config.js` and replace `null` with the object you copied in step 2, like this:

```js
export const FIREBASE_CONFIG = {
  apiKey: "AIza...",
  authDomain: "spheres-trainer.firebaseapp.com",
  projectId: "spheres-trainer",
  storageBucket: "spheres-trainer.appspot.com",
  messagingSenderId: "1234567890",
  appId: "1:1234567890:web:abc123",
};
```

Commit and push the change, or just paste the object to Claude and it will do this step.
These values aren't secret: they only say which project to talk to, and the rules from step 4 decide who can read or write what.

## 6. Try it
1. Open the site, go to the **Game** tab, find **Play online**, and click **Sign in with Google**.
2. Your local rating is linked to your account and backed up.
   On a new device, signing in brings your rating back.
3. To play online:
   1. Set up the players. People who join are **Human** seats; AI seats are played by your device.
   2. Click **Host this setup online** and send the 5-letter room code to the others.
   3. They sign in, type the code, and click **Join**.
   4. When every seat is filled, click **Start the game**.

Testing without Firebase: add `?local-rooms` to the address and open it in two tabs.
Each tab plays as a different person.
