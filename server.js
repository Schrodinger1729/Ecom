import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { createServer as createHttpServer } from 'node:http';
import { basename, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)));
const DEFAULT_DATA_PATH = join(ROOT, 'data', 'store.json');
const SEED_PRODUCTS = JSON.parse(readFileSync(join(ROOT, 'data', 'products.json'), 'utf8'))
    .map((product, index) => ({ id: index + 1, ...product }));
const SEED_PRODUCTS_BY_ID = new Map(SEED_PRODUCTS.map(product => [product.id, product]));
const MIME_TYPES = {
    '.css': 'text/css; charset=utf-8',
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png'
};
function sendJson(response, status, value) {
    response.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff'
    });
    response.end(JSON.stringify(value));
}

function readStore(dataPath) {
    if (!existsSync(dataPath)) {
        mkdirSync(resolve(dataPath, '..'), { recursive: true });
        const initial = { products: SEED_PRODUCTS.map(product => ({ ...product })), orders: [] };
        writeFileSync(dataPath, JSON.stringify(initial, null, 2), 'utf8');
        return initial;
    }
    const store = JSON.parse(readFileSync(dataPath, 'utf8'));
    if (!Array.isArray(store.products) || !Array.isArray(store.orders)) {
        throw new Error(`Store data at ${dataPath} must contain products and orders arrays.`);
    }
    const existingIds = new Set(store.products.map(product => product.id));
    const missingSeedProducts = SEED_PRODUCTS
        .filter(product => !existingIds.has(product.id))
        .map(product => ({ ...product }));
    let updated = missingSeedProducts.length > 0;
    if (missingSeedProducts.length > 0) {
        store.products.push(...missingSeedProducts);
    }
    for (const product of store.products) {
        const seedProduct = SEED_PRODUCTS_BY_ID.get(product.id);
        if (seedProduct && product.name === seedProduct.name &&
            (!product.image || product.image.startsWith('/image/')) &&
            product.image !== seedProduct.image) {
            product.image = seedProduct.image;
            updated = true;
        }
    }
    if (updated) {
        saveStore(dataPath, store);
    }
    return store;
}

function saveStore(dataPath, store) {
    const temporaryPath = join(resolve(dataPath, '..'), `.${basename(dataPath)}.${process.pid}.tmp`);
    writeFileSync(temporaryPath, JSON.stringify(store, null, 2), 'utf8');
    renameSync(temporaryPath, dataPath);
}

function readJsonBody(request) {
    return new Promise((resolveBody, rejectBody) => {
        let body = '';
        request.on('data', chunk => {
            body += chunk;
            if (Buffer.byteLength(body) > 32768) {
                rejectBody(Object.assign(new Error('Request body is too large.'), { status: 413 }));
                request.destroy();
            }
        });
        request.on('end', () => {
            try {
                resolveBody(JSON.parse(body));
            } catch {
                rejectBody(Object.assign(new Error('Request body must be valid JSON.'), { status: 400 }));
            }
        });
        request.on('error', rejectBody);
    });
}

function validateProduct(product) {
    if (!product || typeof product !== 'object' || Array.isArray(product)) return 'Product details are required.';
    if (typeof product.name !== 'string' || !product.name.trim() || product.name.trim().length > 80) return 'Name must be between 1 and 80 characters.';
    if (typeof product.category !== 'string' || !product.category.trim() || product.category.trim().length > 40) return 'Category must be between 1 and 40 characters.';
    if (!Number.isFinite(product.price) || product.price <= 0 || product.price > 10000000) return 'Price must be greater than 0 and no more than 10000000.';
    if (!Number.isInteger(product.stock) || product.stock < 0 || product.stock > 100000) return 'Stock must be a whole number between 0 and 100000.';
    if (product.image !== undefined && product.image !== '') {
        if (typeof product.image !== 'string' || product.image.length > 2048) return 'Image URL is invalid.';
        try {
            const imageUrl = new URL(product.image);
            if (!['http:', 'https:'].includes(imageUrl.protocol)) return 'Image URL must use HTTP or HTTPS.';
        } catch {
            return 'Image URL must be a valid HTTP or HTTPS URL.';
        }
    }
    return null;
}

function serveStatic(pathname, response) {
    const files = {
        '/': 'index.html',
        '/index.html': 'index.html',
        '/style_branded.css': 'style_branded.css',
        '/script.js': 'script.js',
        '/logo.png': 'logo.png'
    };
    let filename = files[pathname];
    if (!filename && pathname.startsWith('/image/')) {
        const requestedImage = pathname.slice('/image/'.length);
        if (requestedImage && !requestedImage.includes('/') && !requestedImage.includes('\\')) {
            filename = join('image', requestedImage);
        }
    }
    if (!filename) {
        sendJson(response, 404, { error: 'Not found.' });
        return;
    }
    const filePath = resolve(ROOT, filename);
    if (!filePath.startsWith(`${ROOT}${sep}`) || !existsSync(filePath)) {
        sendJson(response, 404, { error: 'Not found.' });
        return;
    }
    response.writeHead(200, {
        'Content-Type': MIME_TYPES[extname(filePath).toLowerCase()] || 'application/octet-stream',
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-cache'
    });
    response.end(readFileSync(filePath));
}

export function createServer({ dataPath = DEFAULT_DATA_PATH } = {}) {
    let store = readStore(dataPath);
    return createHttpServer(async (request, response) => {
        const url = new URL(request.url, 'http://localhost');
        try {
            if (url.pathname === '/api/health' && request.method === 'GET') {
                sendJson(response, 200, { status: 'ok' });
                return;
            }
            if (url.pathname === '/api/products' && request.method === 'GET') {
                sendJson(response, 200, store.products);
                return;
            }
            if (url.pathname === '/api/orders' && request.method === 'GET') {
                sendJson(response, 200, store.orders);
                return;
            }
            if (url.pathname === '/api/products' && request.method === 'POST') {
                const product = await readJsonBody(request);
                const validationError = validateProduct(product);
                if (validationError) {
                    sendJson(response, 400, { error: validationError });
                    return;
                }
                const savedProduct = {
                    id: store.products.reduce((max, entry) => Math.max(max, entry.id), 0) + 1,
                    name: product.name.trim(),
                    category: product.category.trim(),
                    price: Math.round(product.price * 100) / 100,
                    stock: product.stock,
                    image: product.image || '/image/default-product.png'
                };
                const nextStore = { ...store, products: [...store.products, savedProduct] };
                saveStore(dataPath, nextStore);
                store = nextStore;
                sendJson(response, 201, store.products);
                return;
            }
            if (url.pathname === '/api/orders' && request.method === 'POST') {
                const orderRequest = await readJsonBody(request);
                if (!orderRequest || typeof orderRequest.customer !== 'string' ||
                    !orderRequest.customer.trim() || orderRequest.customer.trim().length > 80) {
                    sendJson(response, 400, { error: 'Please enter a name of 1 to 80 characters.' });
                    return;
                }
                if (!['COD', 'UPI'].includes(orderRequest.paymentMethod)) {
                    sendJson(response, 400, { error: 'Choose a supported demo payment option.' });
                    return;
                }
                if (!Array.isArray(orderRequest.items) || orderRequest.items.length < 1 || orderRequest.items.length > 50) {
                    sendJson(response, 400, { error: 'An order must contain between 1 and 50 items.' });
                    return;
                }
                const quantities = new Map();
                for (const item of orderRequest.items) {
                    if (!item || !Number.isInteger(item.id) || !Number.isInteger(item.qty) || item.qty < 1 || item.qty > 50 ||
                        quantities.has(item.id)) {
                        sendJson(response, 400, { error: 'Order items must have a unique product and a quantity from 1 to 50.' });
                        return;
                    }
                    quantities.set(item.id, item.qty);
                }
                const orderItems = [];
                for (const [id, qty] of quantities) {
                    const product = store.products.find(entry => entry.id === id);
                    if (!product) {
                        sendJson(response, 400, { error: 'A product in your cart is no longer available.' });
                        return;
                    }
                    if (product.stock < qty) {
                        sendJson(response, 409, { error: `Only ${product.stock} left for ${product.name}. Refresh your cart and try again.` });
                        return;
                    }
                    orderItems.push({ id: product.id, name: product.name, price: product.price, qty });
                }
                const order = {
                    id: randomUUID(),
                    customer: orderRequest.customer.trim(),
                    items: orderItems,
                    total: Math.round(orderItems.reduce((sum, item) => sum + item.price * item.qty, 0) * 100) / 100,
                    paymentMethod: orderRequest.paymentMethod,
                    paymentStatus: 'pending',
                    createdAt: new Date().toISOString()
                };
                const nextStore = {
                    products: store.products.map(product => {
                        const ordered = quantities.get(product.id) || 0;
                        return ordered ? { ...product, stock: product.stock - ordered } : product;
                    }),
                    orders: [order, ...store.orders]
                };
                saveStore(dataPath, nextStore);
                store = nextStore;
                sendJson(response, 201, order);
                return;
            }
            if (url.pathname.startsWith('/api/')) {
                sendJson(response, 404, { error: 'API route not found.' });
                return;
            }
            if (request.method !== 'GET' && request.method !== 'HEAD') {
                sendJson(response, 405, { error: 'Method not allowed.' });
                return;
            }
            serveStatic(decodeURIComponent(url.pathname), response);
        } catch (error) {
            console.error('Request failed:', error);
            if (!response.headersSent) {
                sendJson(response, error.status || 500, {
                    error: error.status ? error.message : 'The server could not complete the request.'
                });
            }
        }
    });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const port = Number(process.env.PORT || 3000);
    const server = createServer();
    server.listen(port, '127.0.0.1', () => {
        console.log(`Rahul Store demo running at http://127.0.0.1:${port}`);
    });
}
