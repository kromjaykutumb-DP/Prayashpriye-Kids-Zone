/*
# Security, Schema Alignment, RLS, Stock Integrity & Store Settings Migration

Fixes:
1. Schema alignment — Safely ensures `orders` has `user_id`, `email`,
   `customer_whatsapp`, `landmark`, `delivery_instructions`, `internal_notes`,
   and `updated_at`, `products` has `updated_at`, and `addresses` exists.
2. `public.is_admin()` — Supabase Auth JWTs store app metadata under `app_metadata`
   (not `raw_app_meta_data`). Check both so admin RLS policies work reliably.
3. Storage RLS (`product-images`) — Remove anonymous INSERT/DELETE policies and
   restrict uploads/updates/deletes to authenticated admins (`public.is_admin()`).
4. Orders & Order Items RLS — Ensure owner/admin SELECT, admin-only UPDATE,
   and valid-order INSERT for `order_items`.
5. `public.place_order(...)` RPC — Server-side price lookup, stock validation,
   atomic stock decrement, and order + order_items creation for both guest and
   signed-in checkout.
6. `public.store_settings` table — Persistent store configuration editable by admins.
*/

-- =============================================================
-- 1. Align existing tables with expected columns (idempotent)
-- =============================================================
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS customer_whatsapp text,
  ADD COLUMN IF NOT EXISTS email text,
  ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS landmark text,
  ADD COLUMN IF NOT EXISTS delivery_instructions text,
  ADD COLUMN IF NOT EXISTS internal_notes text,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

CREATE INDEX IF NOT EXISTS idx_orders_user ON public.orders(user_id);

CREATE TABLE IF NOT EXISTS public.addresses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  label text NOT NULL DEFAULT 'Home',
  recipient_name text NOT NULL,
  phone text NOT NULL,
  address_line text NOT NULL,
  landmark text,
  pincode text NOT NULL,
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.addresses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "addresses_select_own" ON public.addresses;
CREATE POLICY "addresses_select_own" ON public.addresses FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "addresses_insert_own" ON public.addresses;
CREATE POLICY "addresses_insert_own" ON public.addresses FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "addresses_update_own" ON public.addresses;
CREATE POLICY "addresses_update_own" ON public.addresses FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "addresses_delete_own" ON public.addresses;
CREATE POLICY "addresses_delete_own" ON public.addresses FOR DELETE
  TO authenticated USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_addresses_user ON public.addresses(user_id);

-- =============================================================
-- 2. Fix is_admin() JWT claim lookup
-- =============================================================
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER SET search_path = public
AS $$
  SELECT coalesce(
    (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
    OR (auth.jwt() -> 'raw_app_meta_data' ->> 'role') = 'admin',
    false
  );
$$;

REVOKE EXECUTE ON FUNCTION public.is_admin() FROM anon;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

-- =============================================================
-- 3. Harden product-images storage bucket policies
-- =============================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('product-images', 'product-images', true)
ON CONFLICT (id) DO UPDATE SET public = true;

DROP POLICY IF EXISTS "product_images_read_public" ON storage.objects;
CREATE POLICY "product_images_read_public"
ON storage.objects FOR SELECT
TO public
USING (bucket_id = 'product-images');

DROP POLICY IF EXISTS "product_images_insert_anon" ON storage.objects;
DROP POLICY IF EXISTS "product_images_delete_anon" ON storage.objects;
DROP POLICY IF EXISTS "product_images_insert_authenticated" ON storage.objects;
DROP POLICY IF EXISTS "product_images_delete_authenticated" ON storage.objects;
DROP POLICY IF EXISTS "product_images_insert_admin" ON storage.objects;
DROP POLICY IF EXISTS "product_images_update_admin" ON storage.objects;
DROP POLICY IF EXISTS "product_images_delete_admin" ON storage.objects;

CREATE POLICY "product_images_insert_admin"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'product-images' AND public.is_admin());

CREATE POLICY "product_images_update_admin"
ON storage.objects FOR UPDATE
TO authenticated
USING (bucket_id = 'product-images' AND public.is_admin())
WITH CHECK (bucket_id = 'product-images' AND public.is_admin());

CREATE POLICY "product_images_delete_admin"
ON storage.objects FOR DELETE
TO authenticated
USING (bucket_id = 'product-images' AND public.is_admin());

-- =============================================================
-- 4. Harden orders & order_items policies
-- =============================================================
DROP POLICY IF EXISTS "orders_select_own_or_admin" ON public.orders;
CREATE POLICY "orders_select_own_or_admin" ON public.orders FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id OR public.is_admin());

DROP POLICY IF EXISTS "orders_update_own_or_admin" ON public.orders;
DROP POLICY IF EXISTS "orders_update_admin" ON public.orders;
CREATE POLICY "orders_update_admin" ON public.orders FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "order_items_select_own_or_admin" ON public.order_items;
CREATE POLICY "order_items_select_own_or_admin" ON public.order_items FOR SELECT
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_id AND (o.user_id = auth.uid() OR public.is_admin()))
  );

DROP POLICY IF EXISTS "order_items_insert_any" ON public.order_items;
DROP POLICY IF EXISTS "order_items_insert_valid_order" ON public.order_items;
CREATE POLICY "order_items_insert_valid_order" ON public.order_items FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_id
        AND (o.user_id IS NULL OR o.user_id = auth.uid() OR public.is_admin())
    )
  );

-- =============================================================
-- 5. Server-side atomic order placement RPC
-- =============================================================
CREATE OR REPLACE FUNCTION public.place_order(
  p_customer_name text,
  p_customer_phone text,
  p_customer_whatsapp text,
  p_email text,
  p_address_line text,
  p_landmark text,
  p_pincode text,
  p_delivery_instructions text,
  p_payment_method text,
  p_items jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_order_id uuid := gen_random_uuid();
  v_order_number text;
  v_user_id uuid := auth.uid();
  v_item jsonb;
  v_product record;
  v_qty int;
  v_unit_price numeric(10,2);
  v_line_total numeric(10,2);
  v_subtotal numeric(10,2) := 0;
  v_items_out jsonb := '[]'::jsonb;
BEGIN
  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Order must contain at least one item';
  END IF;

  IF p_payment_method NOT IN ('COD', 'UPI', 'Card') THEN
    RAISE EXCEPTION 'Invalid payment method';
  END IF;

  -- Generate unique order number
  v_order_number := 'LB' || to_char(clock_timestamp(), 'YYMMDDHH24MISS') || lpad((floor(random() * 100))::int::text, 2, '0');

  -- Pre-validate all items & lock product rows to prevent overselling
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qty := coalesce((v_item ->> 'quantity')::int, 0);
    IF v_qty <= 0 THEN
      RAISE EXCEPTION 'Item quantity must be greater than zero';
    END IF;

    SELECT id, name, price, discount_price, stock
      INTO v_product
      FROM public.products
      WHERE id = (v_item ->> 'product_id')::uuid
      FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Product not found: %', v_item ->> 'product_id';
    END IF;

    IF v_product.stock < v_qty THEN
      RAISE EXCEPTION 'Insufficient stock for % (available: %)', v_product.name, v_product.stock;
    END IF;

    v_unit_price := coalesce(v_product.discount_price, v_product.price);
    v_line_total := v_unit_price * v_qty;
    v_subtotal := v_subtotal + v_line_total;
  END LOOP;

  -- Insert order header
  INSERT INTO public.orders (
    id, order_number, customer_name, customer_phone, customer_whatsapp,
    email, user_id, address_line, landmark, pincode,
    delivery_instructions, payment_method, status, subtotal, total
  ) VALUES (
    v_order_id, v_order_number, trim(p_customer_name), trim(p_customer_phone), nullif(trim(coalesce(p_customer_whatsapp, '')), ''),
    nullif(trim(coalesce(p_email, '')), ''), v_user_id, trim(p_address_line), nullif(trim(coalesce(p_landmark, '')), ''), trim(p_pincode),
    nullif(trim(coalesce(p_delivery_instructions, '')), ''), p_payment_method, 'New', v_subtotal, v_subtotal
  );

  -- Insert order items and decrement stock
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qty := (v_item ->> 'quantity')::int;

    SELECT id, name, price, discount_price
      INTO v_product
      FROM public.products
      WHERE id = (v_item ->> 'product_id')::uuid;

    v_unit_price := coalesce(v_product.discount_price, v_product.price);
    v_line_total := v_unit_price * v_qty;

    UPDATE public.products
      SET stock = stock - v_qty
      WHERE id = v_product.id;

    INSERT INTO public.order_items (
      order_id, product_id, product_name, size, color, quantity, unit_price, line_total
    ) VALUES (
      v_order_id,
      v_product.id,
      v_product.name,
      nullif(trim(coalesce(v_item ->> 'size', '')), ''),
      nullif(trim(coalesce(v_item ->> 'color', '')), ''),
      v_qty,
      v_unit_price,
      v_line_total
    );

    v_items_out := v_items_out || jsonb_build_object(
      'product_id', v_product.id,
      'product_name', v_product.name,
      'size', v_item ->> 'size',
      'color', v_item ->> 'color',
      'quantity', v_qty,
      'unit_price', v_unit_price,
      'line_total', v_line_total
    );
  END LOOP;

  RETURN jsonb_build_object(
    'id', v_order_id,
    'order_number', v_order_number,
    'customer_name', trim(p_customer_name),
    'customer_phone', trim(p_customer_phone),
    'address_line', trim(p_address_line),
    'landmark', nullif(trim(coalesce(p_landmark, '')), ''),
    'pincode', trim(p_pincode),
    'payment_method', p_payment_method,
    'status', 'New',
    'subtotal', v_subtotal,
    'total', v_subtotal,
    'user_id', v_user_id,
    'order_items', v_items_out
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.place_order(text, text, text, text, text, text, text, text, text, jsonb) TO anon, authenticated;

-- =============================================================
-- 6. Store Settings table (public read, admin write)
-- =============================================================
CREATE TABLE IF NOT EXISTS public.store_settings (
  id text PRIMARY KEY DEFAULT 'default',
  store_name text NOT NULL,
  tagline text NOT NULL,
  address text NOT NULL,
  phones text[] NOT NULL DEFAULT '{}',
  whatsapp text NOT NULL,
  upi_id text NOT NULL,
  hours text NOT NULL,
  delivery_zone text NOT NULL,
  delivery_estimate text NOT NULL,
  delivery_pincodes text[] NOT NULL DEFAULT '{}',
  enable_cod boolean NOT NULL DEFAULT true,
  enable_upi boolean NOT NULL DEFAULT true,
  enable_card boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.store_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "store_settings_read_public" ON public.store_settings;
CREATE POLICY "store_settings_read_public" ON public.store_settings FOR SELECT
  TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "store_settings_insert_admin" ON public.store_settings;
CREATE POLICY "store_settings_insert_admin" ON public.store_settings FOR INSERT
  TO authenticated WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "store_settings_update_admin" ON public.store_settings;
CREATE POLICY "store_settings_update_admin" ON public.store_settings FOR UPDATE
  TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

DROP TRIGGER IF EXISTS trg_store_settings_touch ON public.store_settings;
CREATE TRIGGER trg_store_settings_touch BEFORE UPDATE ON public.store_settings
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();
