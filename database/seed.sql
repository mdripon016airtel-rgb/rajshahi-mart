-- RAJSHAHI-MART SAMPLE DATA

-- CATEGORIES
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


-- PRODUCTS

INSERT INTO products
(category_id, name, slug, description, price, compare_price, stock, is_active)

VALUES

(
 (SELECT id FROM categories WHERE slug = 'electronics'),
 'Wireless Mouse',
 'wireless-mouse',
 'USB wireless computer mouse',
 650, 800, 30, TRUE
),

(
 (SELECT id FROM categories WHERE slug = 'electronics'),
 'USB Keyboard',
 'usb-keyboard',
 'Standard USB keyboard',
 850, 1000, 20, TRUE
),

(
 (SELECT id FROM categories WHERE slug = 'fashion'),
 'Mens T-Shirt',
 'mens-t-shirt',
 'Comfortable cotton T-shirt',
 450, 550, 40, TRUE
),

(
 (SELECT id FROM categories WHERE slug = 'fashion'),
 'Mens Shirt',
 'mens-shirt',
 'Casual mens shirt',
 850, 1000, 25, TRUE
),

(
 (SELECT id FROM categories WHERE slug = 'grocery'),
 'Miniket Rice 1kg',
 'miniket-rice-1kg',
 'Premium quality rice',
 75, 85, 100, TRUE
),

(
 (SELECT id FROM categories WHERE slug = 'fruits'),
 'Fresh Mango 1kg',
 'fresh-mango-1kg',
 'Fresh seasonal mango',
 120, 150, 50, TRUE
),

(
 (SELECT id FROM categories WHERE slug = 'fruits'),
 'Apple 1kg',
 'apple-1kg',
 'Fresh apples',
 280, 320, 35, TRUE
),

(
 (SELECT id FROM categories WHERE slug = 'vegetables'),
 'Fresh Potato 1kg',
 'fresh-potato-1kg',
 'Fresh potatoes',
 35, 40, 100, TRUE
),

(
 (SELECT id FROM categories WHERE slug = 'home-kitchen'),
 'Water Bottle',
 'water-bottle',
 'Reusable water bottle',
 180, 220, 30, TRUE
),

(
 (SELECT id FROM categories WHERE slug = 'beauty'),
 'Face Wash',
 'face-wash',
 'Daily cleansing face wash',
 250, 300, 20, TRUE
),

(
 (SELECT id FROM categories WHERE slug = 'books'),
 'English Grammar Book',
 'english-grammar-book',
 'English grammar learning book',
 300, 350, 15, TRUE
)

ON CONFLICT (slug) DO NOTHING;
