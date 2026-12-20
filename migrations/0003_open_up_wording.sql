-- Takes the fixed scale, length and stand wording out of the store's own text, so the range can include any size of model.
-- Safe to run on a store that has been edited: each line only changes text that is still the original wording.
-- Each product still shows its own scale, length and stand in its Specifications table.

UPDATE categories SET description = 'Model airliners in the liveries you know.'
WHERE description = 'Die-cast airliners at 1:400 scale, about 16 cm long, each with a clear display stand.';

-- The empty category page already says its products are coming soon; this line would still show after the first car is added.
UPDATE categories SET description = '' WHERE description = 'Die-cast car models are coming soon.';

UPDATE settings SET value = 'Scale models for collectors and gift givers, delivered to every district in Sri Lanka.'
WHERE key = 'hero_text' AND value = 'Die-cast metal airliners at 1:400 scale, each with its own clear display stand. Delivered to every district in Sri Lanka.';

UPDATE settings SET value = 'Big machines, shelf size.'
WHERE key = 'hero_title' AND value = 'Collect the aircraft you fly on.';

UPDATE settings SET value = replace(value, 'We started with 1:400 airliners from', 'We started with airliners from')
WHERE key = 'about_text';

UPDATE settings SET value = replace(value, '- The delivery fee is shown at checkout before you place your order.', '- The delivery charge depends on how many products you order. You’ll see it in your cart before you place the order.')
WHERE key = 'shipping_text';

-- The three starter products repeated their specifications as a sentence at the end of the description.
UPDATE products SET description = trim(replace(replace(description,
  'A 16 cm die-cast metal model at 1:400 scale, supplied with a clear display stand.', ''),
  'A 16 cm die-cast metal model at 1:400 scale. It comes with a clear stand, so it’s ready for a desk or shelf straight out of the box.', ''),
  ' ' || char(10) || char(13))
WHERE description LIKE '%A 16 cm die-cast metal model at 1:400 scale%';
