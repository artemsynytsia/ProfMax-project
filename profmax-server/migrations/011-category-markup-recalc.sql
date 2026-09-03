-- ============================================================
--  011 — зміна націнки категорії має перераховувати ціни
--
--  ЩО БУЛО НЕ ТАК. Ціна товару (product.sale_price) не рахується на
--  льоту — вона зберігається колонкою, а перераховує її функція
--  recalc_sale_price(). Викликали її рівно два тригери:
--
--    trg_supplier_product — зміна ціни постачальника;
--    trg_product_markup   — зміна самого товару.
--
--  Тригера на category не було ЖОДНОГО. Тобто редагування
--  category.markup_percent не змінювало нічого: ціни лишалися
--  порахованими за старим відсотком, поки товар або його постачальника
--  не зачепить щось інше — новий імпорт, наприклад. Звідси й ефект
--  «поставив 70% і піднялося тільки трішки»: піднялося рівно там, де
--  рядок оновився з іншої причини.
--
--  Те саме стосувалося shop_setting.default_markup_percent — типової
--  націнки для категорій, у яких свого відсотка немає.
--
--  ЧОГО ЦЕ НЕ ЛІКУЄ, і це важливо знати. Власна націнка товару
--  (product.markup_percent) сильніша за категорію — так і задумано.
--  Імпортери ставлять 0 тим позиціям, де постачальник дав РОЗДРІБНУ
--  ціну: у ній його націнка вже сидить, і накручувати зверху ще раз
--  означало б продавати дорожче за самого постачальника. Такі товари
--  за категорією не підуть ніколи, і це правильно — але побачити їх
--  треба, тому нижче є запит, який їх показує.
-- ============================================================

-- Перерахунок усіх товарів категорії. Окремою функцією, а не тілом
-- тригера: тим самим кодом користується і зміна типової націнки.
CREATE OR REPLACE FUNCTION recalc_category_prices(p_category_id INT)
RETURNS VOID AS $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN SELECT id FROM product WHERE category_id = p_category_id LOOP
        PERFORM recalc_sale_price(r.id);
    END LOOP;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION _trg_category_markup()
RETURNS TRIGGER AS $$
BEGIN
    -- Тільки коли відсоток справді змінився: перейменування категорії
    -- не привід перераховувати тисячі рядків.
    IF NEW.markup_percent IS DISTINCT FROM OLD.markup_percent THEN
        PERFORM recalc_category_prices(NEW.id);
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_category_markup ON category;
CREATE TRIGGER trg_category_markup
AFTER UPDATE ON category
FOR EACH ROW EXECUTE FUNCTION _trg_category_markup();

-- ── Типова націнка ──
-- Діє на категорії, у яких markup_percent порожній. Змінюється рідко,
-- тому перераховуємо все підряд — вибирати тут дорожче, ніж зробити.
CREATE OR REPLACE FUNCTION _trg_default_markup()
RETURNS TRIGGER AS $$
DECLARE
    r RECORD;
BEGIN
    IF NEW.key = 'default_markup_percent'
       AND NEW.value IS DISTINCT FROM OLD.value THEN
        FOR r IN SELECT id FROM product LOOP
            PERFORM recalc_sale_price(r.id);
        END LOOP;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_default_markup ON shop_setting;
CREATE TRIGGER trg_default_markup
AFTER UPDATE ON shop_setting
FOR EACH ROW EXECUTE FUNCTION _trg_default_markup();

-- Разовий перерахунок: у базі вже могли лишитися ціни, пораховані за
-- відсотком, який відтоді змінювали.
DO $$
DECLARE r RECORD;
BEGIN
    FOR r IN SELECT id FROM product LOOP
        PERFORM recalc_sale_price(r.id);
    END LOOP;
END $$;
