-- =============================================================
-- Demo data. Every demo account's password is: Password123!
-- =============================================================

INSERT INTO stores (name, city) VALUES
    ('Downtown Toronto', 'Toronto'),
    ('Mississauga Square', 'Mississauga'),
    ('Ottawa Centre', 'Ottawa');

INSERT INTO suppliers (name, contact_email, phone) VALUES
    ('Northern Electronics', 'orders@northern-electronics.example', '416-555-0101'),
    ('Maple Home Goods', 'sales@maplehome.example', '905-555-0144'),
    ('Great Lakes Apparel', 'wholesale@glapparel.example', '613-555-0199');

INSERT INTO products (name, sku, category, price, supplier_id) VALUES
    ('Wireless Earbuds',      'ELEC-1001', 'Electronics', 79.99,  1),
    ('USB-C Charger 65W',     'ELEC-1002', 'Electronics', 39.99,  1),
    ('Bluetooth Speaker',     'ELEC-1003', 'Electronics', 59.99,  1),
    ('Ceramic Mug Set (4)',   'HOME-2001', 'Home',        24.99,  2),
    ('Cotton Bath Towel',     'HOME-2002', 'Home',        14.99,  2),
    ('Non-stick Frying Pan',  'HOME-2003', 'Home',        34.99,  2),
    ('Fleece Hoodie',         'APP-3001',  'Apparel',     44.99,  3),
    ('Winter Toque',          'APP-3002',  'Apparel',     19.99,  3),
    ('Insulated Gloves',      'APP-3003',  'Apparel',     29.99,  3);

-- Every product stocked in every store, with some deliberately low quantities.
INSERT INTO inventory (store_id, product_id, quantity) VALUES
    (1,1,40),(1,2,55),(1,3,12),(1,4,30),(1,5,80),(1,6,8), (1,7,25),(1,8,60),(1,9,3),
    (2,1,15),(2,2,20),(2,3,30),(2,4,5), (2,5,45),(2,6,22),(2,7,10),(2,8,35),(2,9,18),
    (3,1,4), (3,2,10),(3,3,6), (3,4,18),(3,5,25),(3,6,14),(3,7,40),(3,8,75),(3,9,50);

INSERT INTO users (name, email, password_hash, role, store_id) VALUES
    ('Avery Admin',     'admin@ros.dev',          '$2b$10$nfo9k9kZ9DOp1YJ.QisWXOWgcjPMw2u19jlKd2LAnbAUa3yDsocVq', 'Admin',         NULL),
    ('Morgan Manager',  'manager.toronto@ros.dev','$2b$10$nfo9k9kZ9DOp1YJ.QisWXOWgcjPMw2u19jlKd2LAnbAUa3yDsocVq', 'Store Manager', 1),
    ('Jordan Manager',  'manager.mississauga@ros.dev','$2b$10$nfo9k9kZ9DOp1YJ.QisWXOWgcjPMw2u19jlKd2LAnbAUa3yDsocVq','Store Manager', 2),
    ('Riley Manager',   'manager.ottawa@ros.dev', '$2b$10$nfo9k9kZ9DOp1YJ.QisWXOWgcjPMw2u19jlKd2LAnbAUa3yDsocVq', 'Store Manager', 3),
    ('Sam Employee',    'employee@ros.dev',       '$2b$10$nfo9k9kZ9DOp1YJ.QisWXOWgcjPMw2u19jlKd2LAnbAUa3yDsocVq', 'Employee',      1),
    ('Casey Analyst',   'analyst@ros.dev',        '$2b$10$nfo9k9kZ9DOp1YJ.QisWXOWgcjPMw2u19jlKd2LAnbAUa3yDsocVq', 'Analyst',       NULL);

-- A few transfers so the transfer screens aren't empty.
INSERT INTO transfers (source_store_id, destination_store_id, requested_by, approved_by, status) VALUES
    (2, 1, 2, NULL, 'pending'),   -- Toronto asks Mississauga for stock
    (3, 2, 3, 4,    'approved'),
    (1, 3, 4, 2,    'rejected');

INSERT INTO transfer_items (transfer_id, product_id, quantity) VALUES
    (1, 9, 5), (1, 6, 4),
    (2, 1, 3),
    (3, 8, 10);
