const CART_KEY = 'rahul-store-cart';
let staticMode = false;
const state = {
    products: [],
    orders: [],
    category: 'All',
    query: ''
};

const elements = {
    message: document.getElementById('app-message'),
    products: document.getElementById('product-list'),
    productCount: document.getElementById('product-count'),
    cartItems: document.getElementById('cart-items'),
    cartEmpty: document.getElementById('cart-empty'),
    cartTotal: document.getElementById('cart-total'),
    cartCount: document.getElementById('cart-count'),
    checkoutButton: document.getElementById('checkout-button'),
    checkoutModal: document.getElementById('checkout-modal'),
    checkoutForm: document.getElementById('checkout-form'),
    orderList: document.getElementById('order-list'),
    inventory: document.getElementById('admin-inventory')
};

function readCart() {
    try {
        const cart = JSON.parse(localStorage.getItem(CART_KEY) || '[]');
        return Array.isArray(cart)
            ? cart.filter(item => Number.isInteger(item.id) && Number.isInteger(item.qty) && item.qty > 0)
            : [];
    } catch (error) {
        console.error('Could not read the shopping cart.', error);
        return [];
    }
}

function saveCart(cart) {
    localStorage.setItem(CART_KEY, JSON.stringify(cart));
    updateCartCount();
}

function money(value) {
    return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(value);
}

function assetUrl(path) {
    return new URL(path.replace(/^\/+/, ''), document.baseURI).href;
}

function productIllustration(product) {
    const palettes = {
        Electronics: ['#1e526e', '#496a91', '#526d73'],
        Furniture: ['#9b6b42', '#73533e', '#a88457'],
        Stationery: ['#427667', '#477f9a', '#8a6c9e'],
        Garments: ['#9b5470', '#5676a0', '#b57945'],
        'Personal Care': ['#478b80', '#788d53', '#9971a0']
    };
    const icons = {
        Electronics: '<rect x="218" y="103" width="204" height="154" rx="18"/><path d="M270 286h100m-50-29v29"/><circle cx="320" cy="180" r="28"/>',
        Furniture: '<path d="M184 171h272v38H184zm24 38h28v117h-28zm192 0h28v117h-28z"/><path d="M220 130h200v41H220z"/>',
        Stationery: '<path d="M218 100h190v202H218z"/><path d="M260 100v202m33-145h76m-76 38h76m-76 38h54"/><path d="m432 124 22 22-113 113-28 7 7-28z"/>',
        Garments: '<path d="m254 104 66 27 66-27 79 46-39 62-39-21v125H253V191l-39 21-39-62z"/>',
        'Personal Care': '<path d="M280 105h80v42h37v161H243V147h37z"/><path d="M280 105V82h80v23m-75 102h70m-70 31h52"/>'
    };
    const colors = palettes[product.category] || palettes.Electronics;
    const hash = Array.from(product.name).reduce((total, character) => total + character.charCodeAt(0), 0);
    const color = colors[hash % colors.length];
    const label = product.name.length > 24 ? `${product.name.slice(0, 21)}...` : product.name;
    const safeLabel = label.replace(/[&<>"']/g, character => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&apos;'
    })[character]);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400"><rect width="640" height="400" fill="#f3f0e9"/><circle cx="320" cy="183" r="145" fill="${color}" opacity=".13"/><g fill="${color}" stroke="#fff" stroke-width="8" stroke-linejoin="round" stroke-linecap="round">${icons[product.category] || icons.Electronics}</g><text x="320" y="360" text-anchor="middle" fill="#102a43" font-family="Arial,sans-serif" font-size="25" font-weight="700">${safeLabel}</text></svg>`;
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

const heroImage = document.querySelector('.hero-art img');
heroImage.onerror = () => {
    heroImage.onerror = null;
    heroImage.src = productIllustration({ name: 'Wooden Table', category: 'Furniture' });
};

async function api(path, options = {}) {
    const response = await fetch(path, {
        ...options,
        headers: {
            ...(options.body ? { 'Content-Type': 'application/json' } : {}),
            ...options.headers
        }
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'The request could not be completed.');
    return result;
}

function showMessage(message, type = 'error') {
    elements.message.textContent = message;
    elements.message.className = `app-message ${type}`;
    elements.message.hidden = false;
    elements.message.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function clearMessage() {
    elements.message.hidden = true;
    elements.message.textContent = '';
}

function showSection(sectionId) {
    const target = document.getElementById(sectionId);
    if (!target) return;
    document.querySelectorAll('.page-section').forEach(section => {
        section.classList.toggle('active', section === target);
    });
    if (sectionId === 'shop') renderProducts();
    if (sectionId === 'cart') renderCart();
    if (sectionId === 'orders') renderOrders();
    if (sectionId === 'admin') renderAdmin();
    clearMessage();
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function renderProducts() {
    const matches = state.products.filter(product => {
        const matchesCategory = state.category === 'All' ||
            product.category.toLowerCase() === state.category.toLowerCase();
        const term = state.query.trim().toLowerCase();
        const matchesQuery = !term ||
            product.name.toLowerCase().includes(term) ||
            product.category.toLowerCase().includes(term);
        return matchesCategory && matchesQuery;
    });

    elements.products.replaceChildren();
    elements.productCount.textContent = `${matches.length} ${matches.length === 1 ? 'product' : 'products'}`;
    if (matches.length === 0) {
        const empty = document.createElement('p');
        empty.className = 'empty-products';
        empty.textContent = 'No products match that search. Try another name or category.';
        elements.products.appendChild(empty);
        return;
    }

    matches.forEach(product => {
        const card = document.createElement('article');
        card.className = 'product-card';
        const imageFrame = document.createElement('div');
        imageFrame.className = 'product-image-frame';
        const image = document.createElement('img');
        image.src = product.image ? assetUrl(product.image) : productIllustration(product);
        image.alt = product.name;
        image.loading = 'lazy';
        image.onerror = () => {
            image.onerror = null;
            image.src = productIllustration(product);
        };
        imageFrame.appendChild(image);

        const details = document.createElement('div');
        details.className = 'product-details';
        const category = document.createElement('span');
        category.className = 'product-category';
        category.textContent = product.category;
        const name = document.createElement('h3');
        name.textContent = product.name;
        const price = document.createElement('strong');
        price.className = 'product-price';
        price.textContent = `₹${money(product.price)}`;
        const stock = document.createElement('span');
        stock.className = `stock-label${product.stock === 0 ? ' sold-out' : ''}`;
        stock.textContent = product.stock > 0 ? `${product.stock} in stock` : 'Currently unavailable';
        details.append(category, name, price, stock);

        const button = document.createElement('button');
        button.className = 'add-to-cart';
        button.type = 'button';
        button.dataset.addToCart = String(product.id);
        button.textContent = product.stock > 0 ? 'Add to cart +' : 'Out of stock';
        button.disabled = product.stock <= 0;
        card.append(imageFrame, details, button);
        elements.products.appendChild(card);
    });
}

function updateCartCount() {
    const count = readCart().reduce((sum, item) => {
        const product = state.products.find(entry => entry.id === item.id);
        return sum + (product ? Math.min(item.qty, product.stock) : 0);
    }, 0);
    elements.cartCount.textContent = String(count);
    elements.cartCount.setAttribute('aria-label', `${count} items`);
}

function addToCart(productId) {
    const product = state.products.find(item => item.id === productId);
    if (!product || product.stock < 1) {
        showMessage('That product is currently unavailable. Please refresh the page.');
        return;
    }
    const cart = readCart();
    const item = cart.find(entry => entry.id === productId);
    if (item) {
        if (item.qty >= product.stock) {
            showMessage(`Only ${product.stock} available for ${product.name}.`);
            return;
        }
        item.qty += 1;
    } else {
        cart.push({ id: product.id, qty: 1 });
    }
    saveCart(cart);
    showMessage(`${product.name} added to your cart.`, 'success');
}

function renderCart() {
    const savedCart = readCart();
    const cart = savedCart.flatMap(item => {
        const product = state.products.find(entry => entry.id === item.id);
        if (!product || product.stock < 1) return [];
        return [{ id: item.id, qty: Math.min(item.qty, product.stock) }];
    });
    if (JSON.stringify(cart) !== JSON.stringify(savedCart)) {
        localStorage.setItem(CART_KEY, JSON.stringify(cart));
    }
    updateCartCount();
    elements.cartItems.replaceChildren();
    let total = 0;
    let count = 0;
    cart.forEach(item => {
        const product = state.products.find(entry => entry.id === item.id);
        if (!product) return;
        const quantity = Math.min(item.qty, product.stock);
        if (quantity < 1) return;
        const row = document.createElement('tr');
        const productCell = document.createElement('td');
        productCell.className = 'cart-product';
        const productName = document.createElement('strong');
        productName.textContent = product.name;
        const productCategory = document.createElement('small');
        productCategory.textContent = product.category;
        productCell.append(productName, productCategory);
        const priceCell = document.createElement('td');
        priceCell.textContent = `₹${money(product.price)}`;
        const quantityCell = document.createElement('td');
        const quantityControl = document.createElement('div');
        quantityControl.className = 'quantity-control';
        const decrease = createCartButton('−', 'decrease', product.id, `Remove one ${product.name}`);
        const quantityText = document.createElement('span');
        quantityText.textContent = String(quantity);
        const increase = createCartButton('+', 'increase', product.id, `Add one ${product.name}`);
        increase.disabled = quantity >= product.stock;
        quantityControl.append(decrease, quantityText, increase);
        quantityCell.appendChild(quantityControl);
        const lineTotal = product.price * quantity;
        total += lineTotal;
        count += quantity;
        const totalCell = document.createElement('td');
        totalCell.textContent = `₹${money(lineTotal)}`;
        const removeCell = document.createElement('td');
        removeCell.appendChild(createCartButton('Remove', 'remove', product.id, `Remove ${product.name} from cart`));
        row.append(productCell, priceCell, quantityCell, totalCell, removeCell);
        elements.cartItems.appendChild(row);
    });
    elements.cartTotal.textContent = money(total);
    elements.cartEmpty.hidden = count > 0;
    document.querySelector('.cart-table').hidden = count === 0;
    elements.checkoutButton.disabled = count === 0;
}

function createCartButton(label, action, productId, accessibleLabel) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = action === 'remove' ? 'remove-item' : 'quantity-button';
    button.dataset.cartAction = action;
    button.dataset.productId = String(productId);
    button.setAttribute('aria-label', accessibleLabel);
    button.textContent = label;
    return button;
}

function updateCart(productId, action) {
    const cart = readCart();
    const item = cart.find(entry => entry.id === productId);
    if (!item) return;
    if (action === 'remove') {
        saveCart(cart.filter(entry => entry.id !== productId));
    } else if (action === 'decrease') {
        if (item.qty <= 1) saveCart(cart.filter(entry => entry.id !== productId));
        else {
            item.qty -= 1;
            saveCart(cart);
        }
    } else {
        const product = state.products.find(entry => entry.id === productId);
        if (product && item.qty < product.stock) {
            item.qty += 1;
            saveCart(cart);
        } else {
            showMessage(`Only ${product ? product.stock : 0} available for this product.`);
        }
    }
    renderCart();
}

function openCheckout() {
    if (readCart().length === 0) return;
    document.getElementById('modal-total-amount').textContent = elements.cartTotal.textContent;
    elements.checkoutModal.hidden = false;
    document.getElementById('customer-name').focus();
}

function closeCheckout() {
    elements.checkoutModal.hidden = true;
}

async function placeOrder(event) {
    event.preventDefault();
    if (staticMode) {
        showMessage('Checkout requires the Node.js server and is unavailable on GitHub Pages.');
        return;
    }
    const cart = readCart();
    const submit = elements.checkoutForm.querySelector('button[type="submit"]');
    submit.disabled = true;
    submit.textContent = 'Placing order…';
    try {
        const order = await api('/api/orders', {
            method: 'POST',
            body: JSON.stringify({
                customer: document.getElementById('customer-name').value.trim(),
                paymentMethod: new FormData(elements.checkoutForm).get('pay-method'),
                items: cart
            })
        });
        saveCart([]);
        closeCheckout();
        elements.checkoutForm.reset();
        state.products = await api('/api/products');
        state.orders.unshift(order);
        renderProducts();
        renderCart();
        showSection('orders');
        showMessage(`Order ${order.id.slice(0, 8)} placed. This demo did not collect payment.`, 'success');
    } catch (error) {
        showMessage(error.message);
    } finally {
        submit.disabled = false;
        submit.innerHTML = 'Place order <span aria-hidden="true">→</span>';
    }
}

function renderOrders() {
    elements.orderList.replaceChildren();
    if (state.orders.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'empty-state';
        const title = document.createElement('h2');
        title.textContent = 'No orders just yet';
        const text = document.createElement('p');
        text.textContent = 'Once you place an order, its details will appear here.';
        const browse = document.createElement('button');
        browse.type = 'button';
        browse.className = 'btn-primary';
        browse.dataset.section = 'shop';
        browse.textContent = 'Browse products';
        empty.append(title, text, browse);
        elements.orderList.appendChild(empty);
        return;
    }
    state.orders.forEach(order => {
        const card = document.createElement('article');
        card.className = 'order-card';
        const heading = document.createElement('div');
        heading.className = 'order-heading';
        const title = document.createElement('h2');
        title.textContent = `Order ${order.id.slice(0, 8)}`;
        const status = document.createElement('span');
        status.className = 'order-status';
        status.textContent = order.paymentStatus === 'paid' ? 'Paid' : 'Payment pending';
        heading.append(title, status);
        const summary = document.createElement('p');
        summary.className = 'order-summary';
        summary.textContent = `${order.customer} · ${new Date(order.createdAt).toLocaleString()} · ${order.paymentMethod}`;
        const itemList = document.createElement('ul');
        itemList.className = 'order-items';
        order.items.forEach(item => {
            const line = document.createElement('li');
            line.textContent = `${item.name} × ${item.qty} — ₹${money(item.price * item.qty)}`;
            itemList.appendChild(line);
        });
        const total = document.createElement('strong');
        total.className = 'order-total';
        total.textContent = `Order total: ₹${money(order.total)}`;
        card.append(heading, summary, itemList, total);
        elements.orderList.appendChild(card);
    });
}

function renderAdmin() {
    elements.inventory.replaceChildren();
    document.getElementById('inventory-count').textContent = `${state.products.length} products`;
    const table = document.createElement('table');
    table.className = 'cart-table inventory-table';
    const head = document.createElement('thead');
    const headerRow = document.createElement('tr');
    ['Product', 'Category', 'Price', 'Stock'].forEach(label => {
        const th = document.createElement('th');
        th.scope = 'col';
        th.textContent = label;
        headerRow.appendChild(th);
    });
    head.appendChild(headerRow);
    const body = document.createElement('tbody');
    state.products.forEach(product => {
        const row = document.createElement('tr');
        [product.name, product.category, `₹${money(product.price)}`, String(product.stock)].forEach(value => {
            const cell = document.createElement('td');
            cell.textContent = value;
            row.appendChild(cell);
        });
        body.appendChild(row);
    });
    table.append(head, body);
    elements.inventory.appendChild(table);
}

async function addNewProduct(event) {
    event.preventDefault();
    if (staticMode) {
        showMessage('Inventory changes require the Node.js server and are unavailable on GitHub Pages.');
        return;
    }
    const form = event.currentTarget;
    const submit = form.querySelector('button[type="submit"]');
    const product = {
        name: document.getElementById('p-name').value.trim(),
        category: document.getElementById('p-cat').value.trim(),
        price: Number(document.getElementById('p-price').value),
        stock: Number(document.getElementById('p-stock').value),
        image: document.getElementById('p-image').value.trim()
    };
    submit.disabled = true;
    try {
        state.products = await api('/api/products', {
            method: 'POST',
            body: JSON.stringify(product)
        });
        form.reset();
        renderAdmin();
        renderProducts();
        showMessage(`${product.name} added to inventory.`, 'success');
    } catch (error) {
        showMessage(error.message);
    } finally {
        submit.disabled = false;
    }
}

document.addEventListener('click', event => {
    const sectionButton = event.target.closest('[data-section]');
    if (sectionButton) {
        event.preventDefault();
        showSection(sectionButton.dataset.section);
        return;
    }
    const categoryButton = event.target.closest('[data-category]');
    if (categoryButton) {
        state.category = categoryButton.dataset.category;
        document.querySelectorAll('[data-category]').forEach(button => {
            button.classList.toggle('active', button === categoryButton);
        });
        showSection('shop');
        renderProducts();
        return;
    }
    const productButton = event.target.closest('[data-add-to-cart]');
    if (productButton) {
        addToCart(Number(productButton.dataset.addToCart));
        return;
    }
    const cartButton = event.target.closest('[data-cart-action]');
    if (cartButton) {
        updateCart(Number(cartButton.dataset.productId), cartButton.dataset.cartAction);
        return;
    }
    if (event.target.closest('[data-close-modal]')) closeCheckout();
    const scrollButton = event.target.closest('[data-scroll-to]');
    if (scrollButton) document.getElementById(scrollButton.dataset.scrollTo).scrollIntoView({ behavior: 'smooth' });
});

document.getElementById('search-form').addEventListener('submit', event => {
    event.preventDefault();
    state.query = document.getElementById('search-input').value;
    showSection('shop');
    renderProducts();
});
document.getElementById('search-input').addEventListener('input', event => {
    state.query = event.target.value;
    if (document.getElementById('shop').classList.contains('active')) renderProducts();
});
document.getElementById('checkout-button').addEventListener('click', openCheckout);
elements.checkoutForm.addEventListener('submit', placeOrder);
document.getElementById('add-product-form').addEventListener('submit', addNewProduct);
document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !elements.checkoutModal.hidden) closeCheckout();
});

async function startApp() {
    try {
        try {
            [state.products, state.orders] = await Promise.all([
                api('/api/products'),
                api('/api/orders')
            ]);
        } catch {
            const response = await fetch('data/products.json');
            if (!response.ok) {
                throw new Error(`Could not load the static catalog (${response.status} ${response.statusText}).`);
            }
            state.products = await response.json();
            if (!Array.isArray(state.products)) {
                throw new Error('The static catalog must contain a product list.');
            }
            state.orders = [];
            staticMode = true;
            document.getElementById('checkout-button').disabled = true;
            document.getElementById('checkout-button').textContent = 'Checkout unavailable on Pages';
            document.querySelector('[data-section="admin"]').hidden = true;
            document.querySelector('[data-section="orders"]').hidden = true;
            document.getElementById('admin').hidden = true;
        }
        renderProducts();
        renderOrders();
        renderAdmin();
        updateCartCount();
        renderCart();
        if (staticMode) {
            showMessage('Catalog preview only: checkout and inventory changes require the Node.js server.', 'success');
        }
    } catch (error) {
        showMessage(`Could not load the store. Start the server with "npm start" or check the static catalog. ${error.message}`);
    }
}

startApp();
