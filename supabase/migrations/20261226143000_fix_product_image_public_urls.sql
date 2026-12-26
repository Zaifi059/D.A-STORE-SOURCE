-- Public reads use nginx /storage/v1/...; older uploads stored /api/storage/v1/... in image_url.

update public.products
   set image_url = replace(image_url, '/api/storage/v1/object/public/', '/storage/v1/object/public/'),
       updated_at = now()
 where image_url like '%/api/storage/v1/object/public/%';

update public.product_images
   set image_url = replace(image_url, '/api/storage/v1/object/public/', '/storage/v1/object/public/')
 where image_url like '%/api/storage/v1/object/public/%';