-- Studio cut-out photos (transparent background) become the main photo of the three starter models.
-- Safe to run on a store that has been edited: it only touches products that still have the starter photos.

UPDATE product_images SET sort_order = sort_order + 1
WHERE product_id IN (SELECT product_id FROM product_images WHERE path IN ('seed-srilankan-a320-1.jpg', 'seed-emirates-b777-1.jpg', 'seed-emirates-a380-1.jpg'));

INSERT INTO product_images (product_id, path, sort_order)
SELECT product_id, 'cut-srilankan-a320.webp', 0 FROM product_images WHERE path = 'seed-srilankan-a320-1.jpg';

INSERT INTO product_images (product_id, path, sort_order)
SELECT product_id, 'cut-emirates-b777.webp', 0 FROM product_images WHERE path = 'seed-emirates-b777-1.jpg';

INSERT INTO product_images (product_id, path, sort_order)
SELECT product_id, 'cut-emirates-a380.webp', 0 FROM product_images WHERE path = 'seed-emirates-a380-1.jpg';
