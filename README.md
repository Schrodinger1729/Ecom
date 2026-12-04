# Rahul Garments & General Store

A dependency-free storefront demo served by Node.js. The server persists inventory and orders in `data/store.json`; the browser keeps only the current cart in local storage.

## Run locally

1. Install Node.js 20 or newer.
2. From this folder, run `npm start`.
3. Open <http://127.0.0.1:3000>.
4. Run `npm test` for the API tests.

The store data file is created automatically the first time the server starts. New stores start with 100 products; existing stores keep their inventory and are filled with any missing seed products.

## Deploy a static preview to GitHub Pages

The Pages workflow deploys the repository on pushes to `main`. Enable **Settings → Pages → Build and deployment → GitHub Actions**, then use the Pages URL shown in the repository settings. The root page is `index.html`.

GitHub Pages cannot run the Node.js API. It displays the bundled 100-product catalog in preview mode; checkout and inventory changes still require the Node.js backend. Run the backend on a Node.js host for those features.

The catalog uses illustrative stock photos bundled under `image/`. They are sourced under the [Pexels license](https://www.pexels.com/license/); see [`image/sources.csv`](./image/sources.csv) for the photo IDs and source URLs. Replace them with photos of the actual items before using this as a live store.

## Demo limitations

This is a local learning/demo project, not a production commerce backend. Checkout records an order and updates stock but does not process money. UPI is a demo selection only; no card details are requested or stored. The admin inventory endpoint and order history are unauthenticated, so do not expose this server to the internet or use it for real customer data. A production launch needs authentication, per-customer order access, a payment provider, and a production database.
