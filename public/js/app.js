
const API = '/api';

let products = [];
let categories = [];

let paginationData = {
  page: 1,
  totalPages: 0,
  hasNextPage: false,
  hasPreviousPage: false
};

let cart = JSON.parse(
  localStorage.getItem('rajshahi_cart') || '[]'
);

let currentPage = 1;
let searchTerm = '';
let selectedCategory = '';
let sortMode = 'newest';

const token = () => localStorage.getItem('rajshahi_token');

const money = value =>
  Number(value || 0).toLocaleString('en-BD', {
    minimumFractionDigits: 2
  });

const escapeHTML = value =>
  String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[char]);

async function api(path, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {})
  };

  if (token()) {
    headers.Authorization = `Bearer ${token()}`;
  }

  const response = await fetch(`${API}${path}`, {
    ...options,
    headers
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.message || 'Something went wrong');
  }

  return data;
}

// LOAD CATEGORIES
async function loadCategories() {
  const list = document.getElementById('categoryList');

  try {
    const data = await api('/categories');
    categories = data.categories || [];
    renderCategories();
  } catch (error) {
    list.innerHTML = `<p>${escapeHTML(error.message)}</p>`;
  }
}

// SHOW CATEGORIES
function renderCategories() {
  const list = document.getElementById('categoryList');

  list.innerHTML = `
    <button
      type="button"
      data-category=""
      class="${selectedCategory === '' ? 'active' : ''}"
    >
      All Products
    </button>

    ${categories.map(category => `
      <button
        type="button"
        data-category="${escapeHTML(category.id)}"
        class="${selectedCategory === category.id ? 'active' : ''}"
      >
        ${escapeHTML(category.name)}
      </button>
    `).join('')}
  `;
}

// LOAD PRODUCTS
async function loadProducts() {
  const list = document.getElementById('productList');
  const pagination = document.getElementById('pagination');

  list.innerHTML = '<p>পণ্য লোড হচ্ছে...</p>';
  pagination.innerHTML = '';

  try {
    const params = new URLSearchParams({
      page: currentPage,
      limit: 12,
      search: searchTerm,
      category: selectedCategory
    });

    const data = await api(`/products?${params}`);

    products = data.products || [];

    paginationData = data.pagination || {
      page: currentPage,
      totalPages: 0,
      hasNextPage: false,
      hasPreviousPage: false
    };

    currentPage = paginationData.page;

    renderProducts();
    renderPagination();

  } catch (error) {
    list.innerHTML = `<p>${escapeHTML(error.message)}</p>`;
  }
}

// SHOW PRODUCTS
function renderProducts() {
  const list = document.getElementById('productList');

  let items = [...products];

  if (sortMode === 'price-low') {
    items.sort((a, b) => Number(a.price) - Number(b.price));
  } else if (sortMode === 'price-high') {
    items.sort((a, b) => Number(b.price) - Number(a.price));
  }

  if (!items.length) {
    list.innerHTML = '<p>কোনো পণ্য পাওয়া যায়নি।</p>';
    return;
  }

  list.innerHTML = items.map(product => {
    const image = product.image_url || '';

    return `
      <article class="product-card">
        ${image ? `
          <img
            src="${escapeHTML(image)}"
            alt="${escapeHTML(product.name)}"
            loading="lazy"
            onerror="this.style.display='none'"
          >
        ` : ''}

        <div class="product-info">
          <h3>${escapeHTML(product.name)}</h3>

          <p class="product-price">
            ৳${money(product.price)}
          </p>

          <p>
            ${Number(product.stock) > 0
              ? 'In Stock'
              : 'Sold Out'}
          </p>

          <button
            class="primary-btn add-cart"
            data-id="${escapeHTML(product.id)}"
            ${Number(product.stock) <= 0 ? 'disabled' : ''}
          >
            Add to Cart
          </button>
        </div>
      </article>
    `;
  }).join('');
}

// PAGINATION
function renderPagination() {
  const pagination = document.getElementById('pagination');

  const page = paginationData.page;
  const totalPages = paginationData.totalPages;

  if (totalPages <= 1) {
    pagination.innerHTML = '';
    return;
  }

  pagination.innerHTML = `
    <button
      id="previousPage"
      ${!paginationData.hasPreviousPage ? 'disabled' : ''}
    >
      Previous
    </button>

    <span>Page ${page} of ${totalPages}</span>

    <button
      id="nextPage"
      ${!paginationData.hasNextPage ? 'disabled' : ''}
    >
      Next
    </button>
  `;

  document.getElementById('previousPage').onclick = () => {
    if (paginationData.hasPreviousPage) {
      currentPage--;
      loadProducts();
    }
  };

  document.getElementById('nextPage').onclick = () => {
    if (paginationData.hasNextPage) {
      currentPage++;
      loadProducts();
    }
  };
}

// CART
function saveCart() {
  localStorage.setItem('rajshahi_cart', JSON.stringify(cart));
  renderCart();
}

function addToCart(id) {
  const product = products.find(item => item.id === id);

  if (!product) return;

  const existing = cart.find(item => item.id === id);

  if (existing) {
    if (existing.quantity >= Number(product.stock)) {
      alert('Available stock limit reached');
      return;
    }

    existing.quantity++;
  } else {
    cart.push({
      id: product.id,
      name: product.name,
      price: Number(product.price),
      stock: Number(product.stock),
      quantity: 1
    });
  }

  saveCart();
}

// SHOW CART
function renderCart() {
  const container = document.getElementById('cartItems');
  const count = document.getElementById('cartCount');
  const totalElement = document.getElementById('cartTotal');

  const totalQuantity = cart.reduce(
    (sum, item) => sum + item.quantity, 0
  );

  const total = cart.reduce(
    (sum, item) => sum + item.price * item.quantity, 0
  );

  count.textContent = totalQuantity;
  totalElement.textContent = money(total);

  if (!cart.length) {
    container.innerHTML = '<p>তোমার Cart এখন খালি।</p>';
    return;
  }

  container.innerHTML = cart.map(item => `
    <div class="cart-row">
      <div>
        <strong>${escapeHTML(item.name)}</strong>
        <p>৳${money(item.price)} × ${item.quantity}</p>
      </div>

      <div>
        <button data-action="minus" data-id="${escapeHTML(item.id)}">−</button>
        <button data-action="plus" data-id="${escapeHTML(item.id)}">+</button>
        <button data-action="remove" data-id="${escapeHTML(item.id)}">Remove</button>
      </div>
    </div>
  `).join('');
}

// LOGIN
document.getElementById('loginForm').addEventListener('submit', async event => {
  event.preventDefault();

  const message = document.getElementById('accountMessage');

  try {
    const data = await api('/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: document.getElementById('loginEmail').value,
        password: document.getElementById('loginPassword').value
      })
    });

    localStorage.setItem('rajshahi_token', data.token);

    message.textContent = `Welcome, ${data.user.name}!`;
    event.target.reset();

  } catch (error) {
    message.textContent = error.message;
  }
});

// REGISTRATION
document.getElementById('registerForm').addEventListener('submit', async event => {
  event.preventDefault();

  const message = document.getElementById('accountMessage');

  try {
    const data = await api('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: document.getElementById('registerName').value,
        email: document.getElementById('registerEmail').value,
        phone: document.getElementById('registerPhone').value,
        password: document.getElementById('registerPassword').value
      })
    });

    localStorage.setItem('rajshahi_token', data.token);

    message.textContent = 'Registration successful!';
    event.target.reset();

  } catch (error) {
    message.textContent = error.message;
  }
});

// CHECKOUT
document.getElementById('checkoutBtn').addEventListener('click', async () => {
  if (!token()) {
    alert('Please login before checkout.');
    location.hash = 'account';
    return;
  }

  if (!cart.length) {
    alert('Your cart is empty.');
    return;
  }

  const address = prompt('Enter your full delivery address:');

  if (!address || address.trim().length < 10) {
    alert('Please enter a valid delivery address.');
    return;
  }

  const paymentMethod = prompt(
    'Payment method লিখুন: cod, bkash অথবা nagad',
    'cod'
  );

  if (!['cod', 'bkash', 'nagad'].includes(paymentMethod)) {
    alert('Invalid payment method.');
    return;
  }

  try {
    const data = await api('/orders', {
      method: 'POST',
      body: JSON.stringify({
        address: address.trim(),
        paymentMethod,
        items: cart.map(item => ({
          productId: item.id,
          quantity: item.quantity
        }))
      })
    });

    cart = [];
    saveCart();

    alert(`Order successful! Order ID: ${data.order.id}`);
    loadProducts();

  } catch (error) {
    alert(error.message);
  }
});

// PRODUCT EVENTS
document.getElementById('productList').addEventListener('click', event => {
  const button = event.target.closest('.add-cart');

  if (button) {
    addToCart(button.dataset.id);
  }
});

// CART EVENTS
document.getElementById('cartItems').addEventListener('click', event => {
  const button = event.target.closest('button[data-action]');

  if (!button) return;

  const item = cart.find(item => item.id === button.dataset.id);

  if (!item) return;

  if (button.dataset.action === 'plus') {
    if (item.quantity < item.stock) {
      item.quantity++;
    } else {
      alert('Available stock limit reached');
    }
  }

  if (button.dataset.action === 'minus') {
    item.quantity--;

    if (item.quantity <= 0) {
      cart = cart.filter(i => i.id !== item.id);
    }
  }

  if (button.dataset.action === 'remove') {
    cart = cart.filter(i => i.id !== item.id);
  }

  saveCart();
});

// SEARCH
document.getElementById('searchBtn').addEventListener('click', () => {
  searchTerm = document.getElementById('searchInput').value.trim();
  currentPage = 1;
  loadProducts();
});

document.getElementById('searchInput').addEventListener('keydown', event => {
  if (event.key === 'Enter') {
    document.getElementById('searchBtn').click();
  }
});

// SORT
document.getElementById('sortSelect').addEventListener('change', event => {
  sortMode = event.target.value;
  renderProducts();
});

// CATEGORY FILTER
document.getElementById('categoryList').addEventListener('click', event => {
  const button = event.target.closest('[data-category]');

  if (!button) return;

  selectedCategory = button.dataset.category;
  currentPage = 1;

  renderCategories();
  loadProducts();
});

// FOOTER YEAR
document.getElementById('currentYear').textContent =
  new Date().getFullYear();

// INITIAL LOAD
renderCart();
loadCategories();
loadProducts();
