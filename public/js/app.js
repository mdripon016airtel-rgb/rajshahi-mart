
const API = '/api';

let products = [];
let categories = [];

let paginationData = {
  page: 1,
  totalPages: 0,
  hasNextPage: false,
  hasPreviousPage: false
};

let currentPage = 1;
let searchTerm = '';
let selectedCategory = '';
let sortMode = 'newest';
let checkoutInProgress = false;
let productRequestNumber = 0;

// SAFE LOCAL STORAGE
function readCart() {
  try {
    const saved = JSON.parse(
      localStorage.getItem('rajshahi_cart') || '[]'
    );

    if (!Array.isArray(saved)) return [];

    return saved
      .filter(item =>
        item &&
        typeof item.id === 'string' &&
        typeof item.name === 'string' &&
        Number.isFinite(Number(item.price)) &&
        Number(item.price) >= 0 &&
        Number.isInteger(Number(item.quantity)) &&
        Number(item.quantity) > 0
      )
      .map(item => ({
        id: item.id,
        name: item.name,
        price: Number(item.price),
        stock: Math.max(0, Number(item.stock) || 0),
        quantity: Math.min(100, Number(item.quantity))
      }));
  } catch {
    return [];
  }
}

let cart = readCart();

function token() {
  try {
    return localStorage.getItem('rajshahi_token');
  } catch {
    return null;
  }
}

function money(value) {
  const amount = Number(value);

  return (Number.isFinite(amount) ? amount : 0)
    .toLocaleString('en-BD', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
}

// HTML OUTPUT PROTECTION
function escapeHTML(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[char]);
}

// ALLOW ONLY SAFE IMAGE URLS
function safeImageURL(value) {
  if (typeof value !== 'string' || !value.trim()) {
    return '';
  }

  try {
    const url = new URL(value, window.location.origin);

    if (!['http:', 'https:'].includes(url.protocol)) {
      return '';
    }

    return url.href;
  } catch {
    return '';
  }
}

// API REQUEST
async function api(path, options = {}) {
  const headers = {
    ...(options.body ? {
      'Content-Type': 'application/json'
    } : {}),
    ...(options.headers || {})
  };

  const currentToken = token();

  if (currentToken) {
    headers.Authorization = `Bearer ${currentToken}`;
  }

  let response;

  try {
    response = await fetch(`${API}${path}`, {
      ...options,
      headers
    });
  } catch {
    throw new Error(
      'Server-এর সঙ্গে সংযোগ করা যাচ্ছে না। পরে আবার চেষ্টা করো।'
    );
  }

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    if (
      response.status === 401 &&
      currentToken &&
      !path.startsWith('/auth/login') &&
      !path.startsWith('/auth/register')
    ) {
      localStorage.removeItem('rajshahi_token');
    }

    const error = new Error(
      data.message || 'Something went wrong'
    );

    error.status = response.status;
    throw error;
  }

  return data;
}

// SAVE CART
function saveCart() {
  try {
    localStorage.setItem(
      'rajshahi_cart',
      JSON.stringify(cart)
    );
  } catch {
    alert('Cart সংরক্ষণ করা যায়নি। ফোনের Storage পরীক্ষা করো।');
  }

  renderCart();
}

// LOAD CATEGORIES
async function loadCategories() {
  const list = document.getElementById('categoryList');

  try {
    const data = await api('/categories');

    categories = Array.isArray(data.categories)
      ? data.categories
      : [];

    renderCategories();

  } catch (error) {
    list.innerHTML =
      `<p>${escapeHTML(error.message)}</p>`;
  }
}

// RENDER CATEGORIES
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

// UPDATE CART WITH LATEST PRODUCT DATA
function updateCartStock() {
  for (const product of products) {
    const item = cart.find(
      cartItem => cartItem.id === product.id
    );

    if (item) {
      item.stock = Math.max(0, Number(product.stock) || 0);
      item.price = Math.max(0, Number(product.price) || 0);
      item.name = product.name;
    }
  }

  saveCart();
}

// LOAD PRODUCTS
async function loadProducts() {
  const list = document.getElementById('productList');
  const pagination = document.getElementById('pagination');

  const requestNumber = ++productRequestNumber;

  list.innerHTML = '<p>পণ্য লোড হচ্ছে...</p>';
  pagination.innerHTML = '';

  try {
    const params = new URLSearchParams({
      page: String(currentPage),
      limit: '12',
      search: searchTerm,
      category: selectedCategory
    });

    const data = await api(`/products?${params}`);

    if (requestNumber !== productRequestNumber) return;

    products = Array.isArray(data.products)
      ? data.products
      : [];

    paginationData = data.pagination || {
      page: currentPage,
      totalPages: 0,
      hasNextPage: false,
      hasPreviousPage: false
    };

    currentPage = paginationData.page || 1;

    updateCartStock();
    renderProducts();
renderHomeProducts();
renderPagination();

  } catch (error) {
    if (requestNumber !== productRequestNumber) return;

    list.innerHTML =
      `<p>${escapeHTML(error.message)}</p>`;
  }
}

// RENDER PRODUCTS
function renderProducts() {
  const list = document.getElementById('productList');

  let items = [...products];

  if (sortMode === 'price-low') {
    items.sort(
      (a, b) => Number(a.price) - Number(b.price)
    );
  }

  if (sortMode === 'price-high') {
    items.sort(
      (a, b) => Number(b.price) - Number(a.price)
    );
  }

  if (!items.length) {
    list.innerHTML = '<p>কোনো পণ্য পাওয়া যায়নি।</p>';
    return;
  }

  list.innerHTML = items.map(product => {
    const image = safeImageURL(product.image_url);
    const stock = Math.max(0, Number(product.stock) || 0);

    return `
      <article class="product-card">

        ${image ? `
          <img
            src="${escapeHTML(image)}"
            alt="${escapeHTML(product.name)}"
            loading="lazy"
            class="product-image"
          >
        ` : ''}

        <div class="product-info">

          <h3>${escapeHTML(product.name)}</h3>

          <p class="product-price">
            ৳${money(product.price)}
          </p>

          <p class="stock-status">
            ${stock > 0 ? 'In Stock' : 'Sold Out'}
          </p>

          <button
            type="button"
            class="primary-btn add-cart"
            data-id="${escapeHTML(product.id)}"
            ${stock <= 0 ? 'disabled' : ''}
          >
            Add to Cart
          </button>

        </div>
      </article>
    `;
  }).join('');
}

// SHOW PRODUCTS ON HOME PAGE
function renderHomeProducts() {
  const homeList = document.getElementById('homeProductList');
  const productList = document.getElementById('productList');

  if (!homeList || !productList) return;

  homeList.innerHTML = productList.innerHTML;
}


// HIDE BROKEN PRODUCT IMAGES
document.getElementById('productList')
  .addEventListener('error', event => {
    if (event.target.matches('img')) {
      event.target.style.display = 'none';
    }
  }, true);

// PAGINATION
function renderPagination() {
  const pagination = document.getElementById('pagination');

  const page = paginationData.page;
  const totalPages = paginationData.totalPages;

  if (!totalPages || totalPages <= 1) {
    pagination.innerHTML = '';
    return;
  }

  pagination.innerHTML = `
    <button
      type="button"
      id="previousPage"
      ${!paginationData.hasPreviousPage ? 'disabled' : ''}
    >
      Previous
    </button>

    <span>Page ${page} of ${totalPages}</span>

    <button
      type="button"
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

// ADD TO CART
function addToCart(id) {
  const product = products.find(item => item.id === id);

  if (!product) return;

  const stock = Math.max(0, Number(product.stock) || 0);

  if (stock <= 0) {
    alert('এই পণ্যটি এখন Stock-এ নেই।');
    return;
  }

  const existing = cart.find(item => item.id === id);

  if (existing) {
    if (existing.quantity >= stock) {
      alert('Available stock limit reached');
      return;
    }

    existing.quantity++;
    existing.stock = stock;
    existing.price = Number(product.price);
    existing.name = product.name;

  } else {
    cart.push({
      id: product.id,
      name: product.name,
      price: Number(product.price),
      stock,
      quantity: 1
    });
  }

  saveCart();
}

// RENDER CART
function renderCart() {
  const container = document.getElementById('cartItems');
  const count = document.getElementById('cartCount');
  const totalElement = document.getElementById('cartTotal');
  const checkoutButton = document.getElementById('checkoutBtn');

  const totalQuantity = cart.reduce(
    (sum, item) => sum + item.quantity,
    0
  );

  const total = cart.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0
  );

  count.textContent = totalQuantity;
totalElement.textContent = money(total);

const bottomCount = document.getElementById('bottomCartCount');

if (bottomCount) {
  bottomCount.textContent = totalQuantity;
}

  const invalidStock = cart.some(
    item => item.quantity > item.stock
  );

  checkoutButton.disabled =
    checkoutInProgress || !cart.length || invalidStock;

  if (!cart.length) {
    container.innerHTML = '<p>তোমার Cart এখন খালি।</p>';
    return;
  }

  container.innerHTML = cart.map(item => `
    <div class="cart-row">

      <div>
        <strong>${escapeHTML(item.name)}</strong>

        <p>
          ৳${money(item.price)} × ${item.quantity}
        </p>

        ${item.quantity > item.stock ? `
          <p class="cart-warning">
            Stock পর্যাপ্ত নেই। পণ্যের পরিমাণ কমাও।
          </p>
        ` : ''}
      </div>

      <div class="cart-controls">

        <button
          type="button"
          data-action="minus"
          data-id="${escapeHTML(item.id)}"
          aria-label="Decrease quantity"
        >
          −
        </button>

        <button
          type="button"
          data-action="plus"
          data-id="${escapeHTML(item.id)}"
          aria-label="Increase quantity"
          ${item.quantity >= item.stock ? 'disabled' : ''}
        >
          +
        </button>

        <button
          type="button"
          data-action="remove"
          data-id="${escapeHTML(item.id)}"
        >
          Remove
        </button>

      </div>
    </div>
  `).join('');
}

// ACCOUNT MESSAGE
function setAccountMessage(message) {
  const element = document.getElementById('accountMessage');

  if (element) {
    element.textContent = message || '';
  }
}

// SHOW LOGIN OR REGISTER TAB
function showAccountTab(tab) {
  const loginPanel = document.getElementById('loginPanel');
  const registerPanel = document.getElementById('registerPanel');
  const profilePanel = document.getElementById('profilePanel');
  const accountTabs = document.getElementById('accountTabs');

  const loginTab = document.getElementById('loginTab');
  const registerTab = document.getElementById('registerTab');

  if (!loginPanel || !registerPanel || !profilePanel) {
    return;
  }

  loginPanel.hidden = tab !== 'login';
  registerPanel.hidden = tab !== 'register';
  profilePanel.hidden = true;

  if (accountTabs) {
    accountTabs.hidden = false;
  }

  if (loginTab) {
    loginTab.setAttribute(
      'aria-selected',
      String(tab === 'login')
    );
  }

  if (registerTab) {
    registerTab.setAttribute(
      'aria-selected',
      String(tab === 'register')
    );
  }

  setAccountMessage('');
}

// SHOW CUSTOMER PROFILE
function renderProfile(user) {
  const loginPanel = document.getElementById('loginPanel');
  const registerPanel = document.getElementById('registerPanel');
  const profilePanel = document.getElementById('profilePanel');
  const accountTabs = document.getElementById('accountTabs');

  if (!user || !profilePanel) return;

  if (loginPanel) loginPanel.hidden = true;
  if (registerPanel) registerPanel.hidden = true;
  if (accountTabs) accountTabs.hidden = true;

  profilePanel.hidden = false;

  document.getElementById('profileName').textContent =
    user.name || 'Customer';

  document.getElementById('profileEmail').textContent =
    user.email || '';

  document.getElementById('profilePhone').textContent =
    user.phone || 'Not provided';

  document.getElementById('profileRole').textContent =
    user.role || 'Customer';

  setAccountMessage(`Welcome, ${user.name || 'Customer'}!`);
}

// LOAD CURRENT LOGIN SESSION
async function loadCurrentUser() {
  if (!token()) {
    showAccountTab('login');
    return;
  }

  try {
    const data = await api('/auth/me');

    if (!data.user) {
      throw new Error('Profile তথ্য পাওয়া যায়নি।');
    }

    renderProfile(data.user);

  } catch (error) {
    localStorage.removeItem('rajshahi_token');
    showAccountTab('login');
    setAccountMessage('Session শেষ হয়েছে। আবার Login করো।');
  }
}

// LOGIN AND REGISTRATION
async function handleAccountSubmit(event, type) {
  event.preventDefault();

  const form = event.target;
  const submitButton = form.querySelector('button[type="submit"]');

  submitButton.disabled = true;
  setAccountMessage('অপেক্ষা করো...');

  try {
    const body = type === 'login'
      ? {
          email: document.getElementById('loginEmail').value.trim(),
          password: document.getElementById('loginPassword').value
        }
      : {
          name: document.getElementById('registerName').value.trim(),
          email: document.getElementById('registerEmail').value.trim(),
          phone: document.getElementById('registerPhone').value.trim(),
          password: document.getElementById('registerPassword').value
        };

    const data = await api(`/auth/${type}`, {
      method: 'POST',
      body: JSON.stringify(body)
    });

    if (!data.token || !data.user) {
      throw new Error('Server থেকে সঠিক Login তথ্য পাওয়া যায়নি।');
    }

    localStorage.setItem('rajshahi_token', data.token);

    form.reset();

    renderProfile(data.user);

  } catch (error) {
    setAccountMessage(error.message);

  } finally {
    submitButton.disabled = false;
  }
}

// ACCOUNT TAB BUTTONS
const accountSection = document.getElementById('account');

if (accountSection) {
  accountSection.addEventListener('click', event => {
    const button = event.target.closest('[data-account-tab]');

    if (!button) return;

    const tab = button.dataset.accountTab;

    if (tab === 'login' || tab === 'register') {
      showAccountTab(tab);
    }
  });
}

// LOGIN EVENT
document.getElementById('loginForm')
  .addEventListener('submit', event => {
    handleAccountSubmit(event, 'login');
  });

// REGISTRATION EVENT
document.getElementById('registerForm')
  .addEventListener('submit', event => {
    handleAccountSubmit(event, 'register');
  });

// LOGOUT
const logoutButton = document.getElementById('logoutBtn');

if (logoutButton) {
  logoutButton.addEventListener('click', () => {
    localStorage.removeItem('rajshahi_token');

    document.getElementById('loginForm')?.reset();
    document.getElementById('registerForm')?.reset();

    showAccountTab('login');

    setAccountMessage('তুমি সফলভাবে Logout করেছ।');
  });
}

// CHECKOUT
document.getElementById('checkoutBtn')
  .addEventListener('click', async () => {

    if (checkoutInProgress) return;

    if (!token()) {
      alert('Checkout করার আগে Login করো।');
      location.hash = 'account';
      return;
    }

    if (!cart.length) {
      alert('Your cart is empty.');
      return;
    }

    if (cart.some(item => item.quantity > item.stock)) {
      alert('Cart-এর কিছু পণ্যের Stock পর্যাপ্ত নেই।');
      return;
    }

    const address = prompt(
      'তোমার সম্পূর্ণ Delivery Address লিখো:'
    );

    if (!address || address.trim().length < 10) {
      alert('সঠিক Delivery Address লিখো।');
      return;
    }

    const paymentMethod = prompt(
      'Payment method লিখো: cod, bkash অথবা nagad',
      'cod'
    );

    if (!paymentMethod) return;

    const selectedPayment = paymentMethod.trim().toLowerCase();

    if (!['cod', 'bkash', 'nagad'].includes(selectedPayment)) {
      alert('Invalid payment method.');
      return;
    }

    checkoutInProgress = true;
    renderCart();

    try {
      const data = await api('/orders', {
        method: 'POST',

        body: JSON.stringify({
          address: address.trim(),
          paymentMethod: selectedPayment,

          items: cart.map(item => ({
            productId: item.id,
            quantity: item.quantity
          }))
        })
      });

      cart = [];
      saveCart();

      alert(
        `Order successful!\nOrder ID: ${data.order.id}`
      );

      currentPage = 1;
      await loadProducts();

    } catch (error) {
      alert(error.message);

    } finally {
      checkoutInProgress = false;
      renderCart();
    }
  });

// PRODUCT EVENTS
document.getElementById('productList')
  .addEventListener('click', event => {

    const button = event.target.closest('.add-cart');

    if (button && !button.disabled) {
      addToCart(button.dataset.id);
    }
  });
// HOME PAGE PRODUCT EVENTS
document.getElementById('homeProductList')
  .addEventListener('click', event => {
    const button = event.target.closest('.add-cart');

    if (button && !button.disabled) {
      addToCart(button.dataset.id);
    }
  });

// CART EVENTS
document.getElementById('cartItems')
  .addEventListener('click', event => {

    const button = event.target.closest('button[data-action]');

    if (!button) return;

    const item = cart.find(
      cartItem => cartItem.id === button.dataset.id
    );

    if (!item) return;

    const action = button.dataset.action;

    if (action === 'plus') {
      if (item.quantity < item.stock) {
        item.quantity++;
      } else {
        alert('Available stock limit reached');
      }
    }

    if (action === 'minus') {
      item.quantity--;

      if (item.quantity <= 0) {
        cart = cart.filter(
          cartItem => cartItem.id !== item.id
        );
      }
    }

    if (action === 'remove') {
      cart = cart.filter(
        cartItem => cartItem.id !== item.id
      );
    }

    saveCart();
  });

// SEARCH
document.getElementById('searchBtn')
  .addEventListener('click', () => {

    searchTerm = document.getElementById('searchInput').value.trim();
    currentPage = 1;

    loadProducts();
  });

// SEARCH USING ENTER
document.getElementById('searchInput')
  .addEventListener('keydown', event => {

    if (event.key === 'Enter') {
      document.getElementById('searchBtn').click();
    }
  });

// SORT
document.getElementById('sortSelect')
  .addEventListener('change', event => {

    sortMode = event.target.value;
    renderProducts();
  });

// CATEGORY FILTER
document.getElementById('categoryList')
  .addEventListener('click', event => {

    const button = event.target.closest('[data-category]');

    if (!button) return;

    selectedCategory = button.dataset.category;
    currentPage = 1;

    renderCategories();
    loadProducts();
  });

// MOBILE MENU
const menuButton = document.getElementById('menuBtn');
const headerActions = document.querySelector('.header-actions');

if (menuButton && headerActions) {
  menuButton.addEventListener('click', () => {
    const isOpen = headerActions.classList.toggle('menu-open');

    menuButton.setAttribute('aria-expanded', String(isOpen));
  });
}

// CLOSE MOBILE MENU AFTER NAVIGATION
document.querySelectorAll('.header-actions a').forEach(link => {
  link.addEventListener('click', () => {
    headerActions?.classList.remove('menu-open');
    menuButton?.setAttribute('aria-expanded', 'false');
  });
});

// FOOTER YEAR
document.getElementById('currentYear').textContent =
  new Date().getFullYear();
// PAGE NAVIGATION
function showPage(page) {
  const pages = {
    home: document.getElementById('homePage'),
    products: document.getElementById('productsPage'),
    cart: document.getElementById('cartPage'),
    account: document.getElementById('accountPage')
  };

  if (!pages[page]) {
    page = 'home';
  }

  Object.entries(pages).forEach(([name, element]) => {
    if (element) {
      element.hidden = name !== page;
    }
  });

  document.querySelectorAll('.bottom-nav [data-page]').forEach(link => {
    const active = link.dataset.page === page;

    link.classList.toggle('active', active);

    if (active) {
      link.setAttribute('aria-current', 'page');
    } else {
      link.removeAttribute('aria-current');
    }
  });

  if (page === 'cart') {
    renderCart();
  }

  if (page === 'account') {
    loadCurrentUser();
  }

  window.scrollTo(0, 0);
}

// READ PAGE FROM URL
function navigateFromHash() {
  const page = location.hash.replace('#', '') || 'home';
  showPage(page);
}

window.addEventListener('hashchange', navigateFromHash);

// INITIAL LOAD
navigateFromHash();
renderCart();
loadCategories();
loadProducts();
loadCurrentUser();
