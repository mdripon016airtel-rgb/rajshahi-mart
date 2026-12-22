
-- =====================================
-- RAJSHAHI-MART SAMPLE DATA
-- Currency: BDT
-- =====================================


-- =====================================
-- CATEGORIES
-- =====================================

INSERT INTO categories (name, slug, description)
VALUES
('Electronics', 'electronics', 'Electronic products'),
('Fashion', 'fashion', 'Clothing and fashion products'),
('Grocery', 'grocery', 'Daily grocery items'),
('Fruits', 'fruits', 'Fresh seasonal fruits'),
('Vegetables', 'vegetables', 'Fresh vegetables'),
('Home & Kitchen', 'home-kitchen', 'Home and kitchen products'),
('Beauty', 'beauty', 'Beauty and personal care'),
('Books', 'books', 'Books and stationery')

ON CONFLICT (slug) DO NOTHING;


-- =====================================
-- PRODUCTS
-- =====================================

WITH product_seed (
    category_slug,
    name,
    slug,
    description,
    price,
    compare_price,
    stock
) AS (
    VALUES

    (
        'electronics',
        'Wireless Mouse',
        'wireless-mouse',
        'USB wireless computer mouse',
        650.00,
        800.00,
        30
    ),

    (
        'electronics',
        'USB Keyboard',
        'usb-keyboard',
        'Standard USB keyboard',
        850.00,
        1000.00,
        20
    ),

    (
        'fashion',
        'Mens T-Shirt',
        'mens-t-shirt',
        'Comfortable cotton T-shirt',
        450.00,
        550.00,
        40
    ),

    (
        'fashion',
        'Mens Shirt',
        'mens-shirt',
        'Casual mens shirt',
        850.00,
        1000.00,
        25
    ),

    (
        'grocery',
        'Miniket Rice 1kg',
        'miniket-rice-1kg',
        'Premium quality rice',
        75.00,
        85.00,
        100
    ),

    (
        'fruits',
        'Fresh Mango 1kg',
        'fresh-mango-1kg',
        'Fresh seasonal mango',
        120.00,
        150.00,
        50
    ),

    (
        'fruits',
        'Apple 1kg',
        'apple-1kg',
        'Fresh apples',
        280.00,
        320.00,
        35
    ),

    (
        'vegetables',
        'Fresh Potato 1kg',
        'fresh-potato-1kg',
        'Fresh potatoes',
        35.00,
        40.00,
        100
    ),

    (
        'home-kitchen',
        'Water Bottle',
        'water-bottle',
        'Reusable water bottle',
        180.00,
        220.00,
        30
    ),

    (
        'beauty',
        'Face Wash',
        'face-wash',
        'Daily cleansing face wash',
        250.00,
        300.00,
        20
    ),

    (
        'books',
        'English Grammar Book',
        'english-grammar-book',
        'English grammar learning book',
        300.00,
        350.00,
        15
    )
)

INSERT INTO products (
    category_id,
    name,
    slug,
    description,
    price,
    compare_price,
    stock,
    is_active
)

SELECT
    c.id,
    p.name,
    p.slug,
    p.description,
    p.price,
    p.compare_price,
    p.stock,
    TRUE

FROM product_seed p

JOIN categories c
    ON c.slug = p.category_slug

ON CONFLICT (slug) DO NOTHING;


-- =====================================
-- SEED DATA COMPLETE
-- =====================================
