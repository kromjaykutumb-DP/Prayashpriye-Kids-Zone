-- Storage setup for product image uploads.
-- The bucket name matches src/lib/supabase.ts.
INSERT INTO storage.buckets (id, name, public)
VALUES ('product-images', 'product-images', true)
ON CONFLICT (id) DO UPDATE SET public = true;

DROP POLICY IF EXISTS "product_images_read_public" ON storage.objects;
CREATE POLICY "product_images_read_public"
ON storage.objects FOR SELECT
TO public
USING (bucket_id = 'product-images');

DROP POLICY IF EXISTS "product_images_insert_authenticated" ON storage.objects;
CREATE POLICY "product_images_insert_authenticated"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'product-images');

DROP POLICY IF EXISTS "product_images_insert_anon" ON storage.objects;
CREATE POLICY "product_images_insert_anon"
ON storage.objects FOR INSERT
TO anon
WITH CHECK (bucket_id = 'product-images');

DROP POLICY IF EXISTS "product_images_delete_authenticated" ON storage.objects;
CREATE POLICY "product_images_delete_authenticated"
ON storage.objects FOR DELETE
TO authenticated
USING (bucket_id = 'product-images');

DROP POLICY IF EXISTS "product_images_delete_anon" ON storage.objects;
CREATE POLICY "product_images_delete_anon"
ON storage.objects FOR DELETE
TO anon
USING (bucket_id = 'product-images');
