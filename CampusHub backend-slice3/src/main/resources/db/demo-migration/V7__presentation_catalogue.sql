-- Enable through Flyway locations only for the classroom database.
DO $guard$
BEGIN
 IF current_database() <> 'campus_trade_demo' THEN RAISE EXCEPTION 'Unexpected database'; END IF;
 IF NOT EXISTS (SELECT 1 FROM trade_zones z WHERE z.code='CAMPUS_A' AND z.is_active) OR
    (SELECT count(*) FROM users u JOIN user_trade_zones uz ON uz.user_id=u.id JOIN trade_zones z ON z.id=uz.trade_zone_id WHERE u.username IN ('alice','bob') AND u.role='USER' AND u.status='ACTIVE' AND z.code='CAMPUS_A') <> 2 THEN
  RAISE EXCEPTION 'Alice and Bob must be active and share CAMPUS_A';
 END IF;
END $guard$;
WITH products(n,title,category_code,condition_code,price,owner,description,swap_mode) AS (
 VALUES (1,'高等数学教材','TEXTBOOK','LIGHTLY_USED',18,'alice','有少量铅笔笔记，目录和习题页完整，适合复习用。','NOT_ACCEPTING'),
(2,'大学英语教材','TEXTBOOK','LIGHTLY_USED',22,'bob','书页完整，前两单元有划线，其余部分基本空白。','NOT_ACCEPTING'),
(3,'宿舍台灯','DAILY','LIKE_NEW',28,'alice','桌上用的小台灯，灯罩和底座完好，方便宿舍自习。','NOT_ACCEPTING'),
(4,'机械键盘','ELECTRONICS','LIGHTLY_USED',79,'alice','有线键盘，键帽有轻微使用痕迹，附原来的连接线。','NOT_ACCEPTING'),
(5,'蓝牙耳机','ELECTRONICS','LIGHTLY_USED',65,'alice','左右耳机和充电盒齐全，盒盖有轻微划痕。','NOT_ACCEPTING'),
(6,'羽毛球拍','SPORTS','LIGHTLY_USED',48,'bob','单支球拍，拍框有轻微擦痕，带拍套。','NOT_ACCEPTING'),
(7,'帆布包','CLOTHING','LIKE_NEW',15,'bob','素色帆布包，能放课本和笔记本，肩带及内衬完好。','NOT_ACCEPTING'),
(8,'桌面收纳盒','DAILY','LIGHTLY_USED',20,'alice','三层桌面收纳盒，适合放文具，外侧有小擦痕。','NOT_ACCEPTING'),
(9,'科学计算器','ELECTRONICS','LIGHTLY_USED',39,'alice','用于数学和统计课，按键标识清楚，有保护盖。','NOT_ACCEPTING'),
(10,'笔记本支架','DAILY','LIKE_NEW',32,'alice','可折叠的桌面笔记本支架，四角防滑垫齐全。','NOT_ACCEPTING'),
(11,'桌游','OTHER','LIGHTLY_USED',35,'alice','盒装桌游，配件和规则说明齐全，盒角有轻微磨损。','ACCEPTING'),
(12,'保温杯','DAILY','LIKE_NEW',28,'bob','杯身有轻微使用痕迹，附原盖，已清洁。','ACCEPTING')
)
INSERT INTO items (seller_id,category_id,condition_id,trade_zone_id,title,description,estimated_price,status,swap_preference,published_at,created_by)
SELECT u.id,c.id,k.id,z.id,p.title,p.description,p.price,'IN_SALE',p.swap_mode::swap_preference,now(),u.id
FROM products p JOIN users u ON u.username=p.owner JOIN categories c ON c.code=p.category_code
JOIN item_conditions k ON k.code=p.condition_code JOIN trade_zones z ON z.code='CAMPUS_A'
WHERE NOT EXISTS (SELECT 1 FROM items old WHERE old.title=p.title AND old.deleted_at IS NULL) ORDER BY p.n;
CREATE TEMP TABLE presentation_covers (
    title text PRIMARY KEY,
    seller text NOT NULL,
    url text NOT NULL UNIQUE
) ON COMMIT DROP;

INSERT INTO presentation_covers (title, seller, url) VALUES
    ('高等数学教材', 'alice', '/static/uploads/presentation/01-advanced-math.jpg'),
    ('大学英语教材', 'bob', '/static/uploads/presentation/02-college-english.jpg'),
    ('宿舍台灯', 'alice', '/static/uploads/presentation/03-desk-lamp.jpg'),
    ('机械键盘', 'alice', '/static/uploads/presentation/04-mechanical-keyboard.jpg'),
    ('蓝牙耳机', 'alice', '/static/uploads/presentation/05-bluetooth-earbuds.jpg'),
    ('羽毛球拍', 'bob', '/static/uploads/presentation/06-badminton-racket.jpg'),
    ('帆布包', 'bob', '/static/uploads/presentation/07-canvas-tote.jpg'),
    ('桌面收纳盒', 'alice', '/static/uploads/presentation/08-desk-organizer.jpg'),
    ('科学计算器', 'alice', '/static/uploads/presentation/09-scientific-calculator.jpg'),
    ('笔记本支架', 'alice', '/static/uploads/presentation/10-laptop-stand.jpg'),
    ('桌游', 'alice', '/static/uploads/presentation/11-card-game.jpg'),
    ('保温杯', 'bob', '/static/uploads/presentation/12-thermos.jpg');

DO $$
BEGIN
    IF EXISTS (
        SELECT c.title
        FROM presentation_covers c
        LEFT JOIN items i ON i.title = c.title AND i.deleted_at IS NULL
        LEFT JOIN users u ON u.id = i.seller_id AND u.username::text = c.seller
        GROUP BY c.title
        HAVING count(i.id) <> 1 OR count(u.id) <> 1
    ) THEN
        RAISE EXCEPTION 'Expected exactly one presentation listing per title and seller';
    END IF;
END $$;

INSERT INTO item_images (item_id, image_url, sort_order, content_type, created_by)
SELECT i.id, c.url, 0, 'image/jpeg', i.seller_id
FROM presentation_covers c
JOIN users u ON u.username::text = c.seller
JOIN items i ON i.seller_id = u.id AND i.title = c.title AND i.deleted_at IS NULL
ON CONFLICT (item_id, sort_order) DO NOTHING;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM presentation_covers c
        JOIN users u ON u.username::text = c.seller
        JOIN items i ON i.seller_id = u.id AND i.title = c.title AND i.deleted_at IS NULL
        LEFT JOIN item_images cover ON cover.item_id = i.id AND cover.sort_order = 0
        WHERE cover.image_url IS DISTINCT FROM c.url
    ) THEN
        RAISE EXCEPTION 'At least one item already has a different cover. Existing covers are preserved.';
    END IF;
END $$;
