-- ============================================================
--  018-manual-product.sql — товар, заведений руками
--
--  ЩО ТУТ НЕОЧЕВИДНОГО І ЧОМУ БЕЗ ЦЬОГО ФІЧА НЕ ПРАЦЮЄ.
--
--  Ціна товару в цьому проєкті ніколи не пишеться напряму: її рахує
--  recalc_sale_price від найдешевшої собівартості серед постачальників,
--  помноженої на націнку. Товар, заведений менеджером руками,
--  постачальника не має за визначенням — і функція, не знайшовши
--  жодного рядка в supplier_product, ставила б sale_price = NULL.
--
--  А каталог відбирає товари умовою sale_price >= min_price. NULL цю
--  умову не проходить НІКОЛИ. Тобто щойно створений товар зникав би з
--  каталогу тієї ж миті — причому мовчки, без жодної помилки: у базі
--  він є, у списку його немає.
--
--  Гірше, що зникав би він не одразу, а за першої-ліпшої зміни
--  націнки: recalc_sale_price викликають чотири тригери — правка
--  націнки товару, націнки категорії, налаштування магазину й будь-яка
--  зміна в supplier_product. Тобто товар жив би доти, доки хтось не
--  торкнеться цін, і зв'язок між дією та наслідком був би невидимий.
--
--  ЧОМУ САМЕ ОКРЕМИЙ ПРАПОРЕЦЬ, а не «немає постачальника — не чіпати
--  ціну». Порожній supplier_product означає дві різні речі:
--
--    товар завели руками          → ціну веде людина, чіпати не можна;
--    товар зник із прайсу         → ціна невідома, з каталогу прибрати.
--
--  Друге — навмисна поведінка імпорту: позиції, яких немає в новому
--  файлі, позначаються недоступними саме щоб зникнути з продажу.
--  Без прапорця ці два випадки не розрізнити, і полагодивши перший, ми
--  зламали б другий: зняті з продажу товари лишалися б у каталозі зі
--  старою ціною.
--
--  Запуск:  node migrations/run.js
-- ============================================================

ALTER TABLE product
  ADD COLUMN IF NOT EXISTS is_manual BOOLEAN NOT NULL DEFAULT FALSE;

-- Індексу немає навмисно: за цим стовпцем нічого не шукають, він
-- читається разом із самим товаром, знайденим за первинним ключем.

CREATE OR REPLACE FUNCTION public.recalc_sale_price(p_id integer)
 RETURNS void
 LANGUAGE plpgsql
AS $function$
DECLARE
    v_min_cost     NUMERIC(10,2);
    v_cat_id       INT;
    v_own_markup   NUMERIC(5,2);
    v_cat_markup   NUMERIC(5,2);
    v_def_markup   NUMERIC(5,2);
    v_markup       NUMERIC(5,2);
    v_manual       BOOLEAN;
BEGIN
    SELECT MIN(cost_price) INTO v_min_cost
    FROM supplier_product
    WHERE product_id = p_id AND is_available = TRUE;

    IF v_min_cost IS NULL THEN
        SELECT is_manual INTO v_manual FROM product WHERE id = p_id;

        -- Товар завели руками: ціну в ньому веде менеджер, і рахувати
        -- її нема з чого. Виходимо, НЕ ЧІПАЮЧИ sale_price.
        IF v_manual THEN
            RETURN;
        END IF;

        -- Товар із прайсу, який більше не постачають — ціна невідома.
        UPDATE product SET sale_price = NULL, updated_at = NOW() WHERE id = p_id;
        RETURN;
    END IF;

    SELECT category_id, markup_percent INTO v_cat_id, v_own_markup
    FROM product WHERE id = p_id;

    IF v_own_markup IS NOT NULL THEN
        v_markup := v_own_markup;
    ELSE
        SELECT markup_percent INTO v_cat_markup FROM category WHERE id = v_cat_id;
        IF v_cat_markup IS NOT NULL THEN
            v_markup := v_cat_markup;
        ELSE
            SELECT value::NUMERIC INTO v_def_markup
            FROM shop_setting WHERE key = 'default_markup_percent';
            v_markup := COALESCE(v_def_markup, 30);
        END IF;
    END IF;

    UPDATE product
    SET sale_price = ROUND(v_min_cost * (1 + v_markup / 100), 2),
        updated_at = NOW()
    WHERE id = p_id;
END;
$function$;
