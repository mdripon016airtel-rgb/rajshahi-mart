
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- =====================================
-- USERS TABLE
-- =====================================

CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    name VARCHAR(100) NOT NULL,

    email VARCHAR(150) UNIQUE NOT NULL,

    phone VARCHAR(20) NOT NULL,

    password_hash TEXT NOT NULL,

    role VARCHAR(20) NOT NULL DEFAULT 'customer'
        CHECK (role IN ('customer', 'admin')),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


-- =====================================
-- CATEGORIES TABLE
-- =====================================

CREATE TABLE IF NOT EXISTS categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    name VARCHAR(100) NOT NULL,

    slug VARCHAR(120) UNIQUE NOT NULL,

    description TEXT DEFAULT '',

    image_url TEXT,

    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


-- =====================================
-- PRODUCTS TABLE
-- =====================================

CREATE TABLE IF NOT EXISTS products (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    category_id UUID REFERENCES categories(id)
        ON DELETE SET NULL,

    name VARCHAR(200) NOT NULL,

    slug VARCHAR(220) UNIQUE,

    description TEXT DEFAULT '',

    price NUMERIC(12,2) NOT NULL
        CHECK (price >= 0),

    compare_price NUMERIC(12,2)
        CHECK (compare_price IS NULL OR compare_price >= 0),

    stock INTEGER NOT NULL DEFAULT 0
        CHECK (stock >= 0),

    image_url TEXT,

    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


-- =====================================
-- ORDERS TABLE
-- =====================================

CREATE TABLE IF NOT EXISTS orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    user_id UUID NOT NULL REFERENCES users(id),

    total_amount NUMERIC(12,2) NOT NULL
        CHECK (total_amount >= 0),

    shipping_address TEXT NOT NULL,

    payment_method VARCHAR(20) NOT NULL
        CHECK (payment_method IN ('cod', 'bkash', 'nagad')),

    payment_status VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (
            payment_status IN (
                'pending',
                'paid',
                'failed',
                'refunded'
            )
        ),

    order_status VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (
            order_status IN (
                'pending',
                'confirmed',
                'processing',
                'shipped',
                'delivered',
                'cancelled'
            )
        ),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


-- =====================================
-- ORDER ITEMS TABLE
-- =====================================

CREATE TABLE IF NOT EXISTS order_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    order_id UUID NOT NULL REFERENCES orders(id)
        ON DELETE CASCADE,

    product_id UUID REFERENCES products(id)
        ON DELETE SET NULL,

    quantity INTEGER NOT NULL
        CHECK (quantity > 0),

    unit_price NUMERIC(12,2) NOT NULL
        CHECK (unit_price >= 0)
);


-- =====================================
-- PERFORMANCE INDEXES
-- =====================================

-- USER INDEXES
CREATE INDEX IF NOT EXISTS idx_users_created
ON users(created_at DESC);


-- CATEGORY INDEXES
CREATE INDEX IF NOT EXISTS idx_categories_active
ON categories(is_active);


-- PRODUCT INDEXES
CREATE INDEX IF NOT EXISTS idx_products_category
ON products(category_id);

CREATE INDEX IF NOT EXISTS idx_products_active
ON products(is_active);

CREATE INDEX IF NOT EXISTS idx_products_created
ON products(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_products_active_created
ON products(created_at DESC, id DESC)
WHERE is_active = TRUE;


-- ORDER INDEXES
CREATE INDEX IF NOT EXISTS idx_orders_user
ON orders(user_id);

CREATE INDEX IF NOT EXISTS idx_orders_created
ON orders(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_orders_status
ON orders(order_status);

CREATE INDEX IF NOT EXISTS idx_orders_payment_status
ON orders(payment_status);


-- ORDER ITEMS INDEXES
CREATE INDEX IF NOT EXISTS idx_order_items_order
ON order_items(order_id);

CREATE INDEX IF NOT EXISTS idx_order_items_product
ON order_items(product_id);


-- =====================================
-- SCHEMA COMPLETE
-- =====================================
