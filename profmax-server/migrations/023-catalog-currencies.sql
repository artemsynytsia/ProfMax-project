-- Catalog source prices and request snapshots are distinct from the UAH ledger.
ALTER TABLE product
  ADD COLUMN catalog_price_amount NUMERIC(10,2),
  ADD COLUMN catalog_price_currency TEXT NOT NULL DEFAULT 'UAH',
  ADD CONSTRAINT product_catalog_currency CHECK (catalog_price_currency IN ('UAH','USD')),
  ADD CONSTRAINT product_catalog_amount CHECK (catalog_price_amount IS NULL OR catalog_price_amount > 0),
  ADD CONSTRAINT product_usd_amount_required CHECK (catalog_price_currency <> 'USD' OR catalog_price_amount IS NOT NULL);
ALTER TABLE order_item ADD COLUMN price_currency TEXT NOT NULL DEFAULT 'UAH'
  CHECK (price_currency IN ('UAH','USD'));
ALTER TABLE "order" ADD COLUMN totals_by_currency JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN pricing_requires_conversion BOOLEAN NOT NULL DEFAULT FALSE;

CREATE FUNCTION refresh_order_currency_totals(target_id INTEGER) RETURNS VOID LANGUAGE plpgsql AS $$
DECLARE totals JSONB; foreign_price BOOLEAN;
BEGIN
  PERFORM 1 FROM "order" WHERE id=target_id FOR UPDATE;
  SELECT COALESCE(jsonb_object_agg(currency,amount),'{}'::jsonb),COALESCE(bool_or(currency<>'UAH'),FALSE)
    INTO totals,foreign_price FROM (
      SELECT price_currency currency,SUM(price*quantity) amount FROM order_item WHERE order_id=target_id GROUP BY price_currency
    ) sums;
  UPDATE "order" SET totals_by_currency=totals,pricing_requires_conversion=foreign_price,
    total_amount=CASE WHEN foreign_price THEN NULL ELSE COALESCE((totals->>'UAH')::numeric,0) END WHERE id=target_id;
END $$;
CREATE FUNCTION order_item_currency_totals() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP <> 'DELETE' THEN PERFORM refresh_order_currency_totals(NEW.order_id); END IF;
  IF TG_OP='DELETE' OR (TG_OP='UPDATE' AND OLD.order_id<>NEW.order_id) THEN PERFORM refresh_order_currency_totals(OLD.order_id); END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER order_item_currency_totals AFTER INSERT OR UPDATE OR DELETE ON order_item FOR EACH ROW EXECUTE FUNCTION order_item_currency_totals();
CREATE FUNCTION guard_foreign_item_financial_state() RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE target_order "order"%ROWTYPE; has_quote BOOLEAN:=FALSE;
BEGIN
 IF NEW.price_currency<>'UAH' THEN
  SELECT * INTO target_order FROM "order" WHERE id=NEW.order_id FOR UPDATE;
  IF to_regclass('public.quote_version') IS NOT NULL THEN
   EXECUTE 'SELECT EXISTS(SELECT 1 FROM quote_version WHERE order_id=$1)' INTO has_quote USING NEW.order_id;
  END IF;
  IF target_order.quoted_goods IS NOT NULL OR target_order.quoted_service IS NOT NULL OR
    target_order.status NOT IN ('new','confirmed') OR has_quote OR EXISTS(SELECT 1 FROM payment WHERE order_id=NEW.order_id) OR EXISTS(
      SELECT 1 FROM measurement_request mr JOIN measurement_result result ON result.measurement_id=mr.id WHERE mr.order_id=NEW.order_id
    ) THEN
   RAISE EXCEPTION 'Cannot add foreign currency to a financially processed order' USING ERRCODE='23514';
  END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER guard_foreign_item_financial_state BEFORE INSERT OR UPDATE ON order_item FOR EACH ROW EXECUTE FUNCTION guard_foreign_item_financial_state();
-- Backfill only the descriptive breakdown. Preserve legacy recorded order totals.
UPDATE "order" o SET totals_by_currency=s.totals FROM (
 SELECT order_id,jsonb_build_object('UAH',SUM(price*quantity)) totals FROM order_item GROUP BY order_id
) s WHERE s.order_id=o.id;

CREATE FUNCTION guard_foreign_order_ledger() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM order_item WHERE order_id=NEW.id AND price_currency<>'UAH') THEN
  IF NEW.total_amount IS NOT NULL OR NEW.quoted_goods IS DISTINCT FROM OLD.quoted_goods OR NEW.quoted_service IS DISTINCT FROM OLD.quoted_service THEN
   RAISE EXCEPTION 'Currency conversion required before UAH ledger write' USING ERRCODE='23514';
  END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER guard_foreign_order_ledger BEFORE UPDATE ON "order" FOR EACH ROW EXECUTE FUNCTION guard_foreign_order_ledger();

CREATE FUNCTION guard_foreign_payment() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
 PERFORM 1 FROM "order" WHERE id=NEW.order_id FOR UPDATE;
 IF EXISTS(SELECT 1 FROM order_item WHERE order_id=NEW.order_id AND price_currency<>'UAH') THEN
  RAISE EXCEPTION 'Currency conversion required before payment' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER guard_foreign_payment BEFORE INSERT OR UPDATE ON payment FOR EACH ROW EXECUTE FUNCTION guard_foreign_payment();
DO $$ BEGIN
 IF to_regclass('public.quote_version') IS NOT NULL THEN
  EXECUTE 'CREATE TRIGGER guard_foreign_quote BEFORE INSERT OR UPDATE ON quote_version FOR EACH ROW EXECUTE FUNCTION guard_foreign_payment()';
 END IF;
 IF to_regclass('public.quote_receipt') IS NOT NULL THEN
  EXECUTE 'CREATE TRIGGER guard_foreign_receipt BEFORE INSERT OR UPDATE ON quote_receipt FOR EACH ROW EXECUTE FUNCTION guard_foreign_payment()';
 END IF;
END $$;

CREATE FUNCTION guard_foreign_measurement() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
 PERFORM 1 FROM "order" WHERE id=(SELECT order_id FROM measurement_request WHERE id=NEW.measurement_id) FOR UPDATE;
 IF EXISTS(SELECT 1 FROM product WHERE id=NEW.product_id AND catalog_price_currency<>'UAH') OR EXISTS(
  SELECT 1 FROM measurement_request mr JOIN order_item oi ON oi.order_id=mr.order_id WHERE mr.id=NEW.measurement_id AND oi.price_currency<>'UAH'
 ) THEN RAISE EXCEPTION 'Currency conversion required before UAH measurement calculation' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER guard_foreign_measurement BEFORE INSERT OR UPDATE ON measurement_result FOR EACH ROW EXECUTE FUNCTION guard_foreign_measurement();
