import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { createServer as createStoreServer } from './server.js';

const directory = mkdtempSync(join(tmpdir(), 'rahul-store-test-'));
const server = createStoreServer({ dataPath: join(directory, 'store.json') });
let baseUrl;

before(async () => {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    rmSync(directory, { recursive: true, force: true });
});

async function request(path, options) {
    const response = await fetch(`${baseUrl}${path}`, options);
    return { status: response.status, body: await response.json() };
}

test('serves the storefront and local product catalog', async () => {
    const page = await fetch(baseUrl);
    assert.equal(page.status, 200);
    assert.match(await page.text(), /Find your next favourite/);
    const indexPage = await fetch(`${baseUrl}/index.html`);
    assert.equal(indexPage.status, 200);
    const productImage = await fetch(`${baseUrl}/image/electronics-01.jpg`);
    assert.equal(productImage.status, 200);
    assert.match(productImage.headers.get('content-type'), /image\/jpeg/);
    const products = await request('/api/products');
    assert.equal(products.status, 200);
    assert.equal(products.body.length, 100);
});

test('adds the expanded catalog to existing stores without overwriting existing products', async () => {
    const dataPath = join(directory, 'legacy-store.json');
    writeFileSync(dataPath, JSON.stringify({
        products: [{
            id: 1,
            name: 'Wireless Mouse',
            category: 'Electronics',
            price: 499,
            stock: 3,
            image: '/image/wireless-mouse.jpg'
        }],
        orders: []
    }), 'utf8');
    const migratedServer = createStoreServer({ dataPath });
    await new Promise(resolve => migratedServer.listen(0, '127.0.0.1', resolve));
    try {
        const address = migratedServer.address();
        const response = await fetch(`http://127.0.0.1:${address.port}/api/products`);
        const products = await response.json();
        assert.equal(products.length, 100);
        assert.equal(products.find(product => product.id === 1).image, 'image/electronics-01.jpg');
        assert.equal(products.find(product => product.id === 100).name, 'Lavender Hand Wash');
    } finally {
        await new Promise((resolve, reject) => {
            migratedServer.close(error => error ? reject(error) : resolve());
        });
    }
});

test('validates product input before adding it to inventory', async () => {
    const invalid = await request('/api/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Invalid', category: 'Test', price: -1, stock: 2 })
    });
    assert.equal(invalid.status, 400);

    const valid = await request('/api/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Test product', category: 'Test', price: 12.5, stock: 2 })
    });
    assert.equal(valid.status, 201);
    assert.equal(valid.body.at(-1).name, 'Test product');
});

test('uses server prices, rejects insufficient stock, and decrements stock on order', async () => {
    const created = await request('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            customer: 'Test customer',
            paymentMethod: 'COD',
            items: [{ id: 1, qty: 2, price: 0.01 }]
        })
    });
    assert.equal(created.status, 201);
    assert.equal(created.body.total, 998);
    assert.equal(created.body.items[0].price, 499);
    assert.equal(created.body.paymentStatus, 'pending');

    const products = await request('/api/products');
    assert.equal(products.body.find(product => product.id === 1).stock, 13);

    const insufficient = await request('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            customer: 'Test customer',
            paymentMethod: 'COD',
            items: [{ id: 1, qty: 50 }]
        })
    });
    assert.equal(insufficient.status, 409);

    const restartedServer = createStoreServer({ dataPath: join(directory, 'store.json') });
    await new Promise(resolve => restartedServer.listen(0, '127.0.0.1', resolve));
    try {
        const address = restartedServer.address();
        const persisted = await fetch(`http://127.0.0.1:${address.port}/api/orders`);
        const persistedOrders = await persisted.json();
        assert.equal(persistedOrders.length, 1);
        assert.equal(persistedOrders[0].total, 998);
        const persistedProducts = await fetch(`http://127.0.0.1:${address.port}/api/products`);
        const productList = await persistedProducts.json();
        assert.equal(productList.find(product => product.id === 1).stock, 13);
    } finally {
        await new Promise((resolve, reject) => {
            restartedServer.close(error => error ? reject(error) : resolve());
        });
    }
});
