-- A configuration references the priced supplier product; clients never supply a price.
CREATE TABLE product_configuration (
  id SERIAL PRIMARY KEY,
  model_product_id INTEGER NOT NULL REFERENCES product(id) ON DELETE RESTRICT,
  product_id INTEGER NOT NULL REFERENCES product(id) ON DELETE RESTRICT,
  kind TEXT NOT NULL CHECK (kind IN ('leaf', 'set')),
  decor TEXT NOT NULL,
  glass TEXT NOT NULL,
  width_mm INTEGER NOT NULL CHECK (width_mm > 0),
  height_mm INTEGER NOT NULL CHECK (height_mm > 0),
  composition TEXT NOT NULL,
  source JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  UNIQUE (model_product_id, kind, decor, glass, width_mm, height_mm)
);
CREATE INDEX product_configuration_product_idx ON product_configuration(product_id);
ALTER TABLE order_item
  ADD COLUMN configuration_id INTEGER REFERENCES product_configuration(id) ON DELETE RESTRICT,
  ADD COLUMN configuration_snapshot JSONB;
