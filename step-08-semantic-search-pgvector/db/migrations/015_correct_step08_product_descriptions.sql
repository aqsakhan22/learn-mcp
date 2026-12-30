-- Correct the deterministic product-name mapping introduced by migration 014.
UPDATE public.products
SET description = CASE product_id
  WHEN 'prod-001' THEN 'A4 Paper provides standard white sheets for office printing and document preparation.'
  WHEN 'prod-002' THEN 'Barcode Scanner captures product barcodes quickly for warehouse receiving and checkout.'
  WHEN 'prod-003' THEN 'Desk Organizer keeps pens, markers and small office supplies arranged on a work surface.'
  WHEN 'prod-004' THEN 'Ink Cartridge supplies replacement ink for compatible office printers.'
  WHEN 'prod-005' THEN 'Label Roll provides adhesive labels for packages, shelves and shipping containers.'
  WHEN 'prod-006' THEN 'Marker Set provides assorted markers for labeling, sorting and warehouse notes.'
  WHEN 'prod-007' THEN 'Packing Tape seals cartons and parcels for safe warehouse shipment.'
  WHEN 'prod-008' THEN 'Receipt Paper provides thermal paper rolls for point-of-sale receipt printers.'
  WHEN 'prod-009' THEN 'Shipping Box protects goods during packing and delivery.'
  WHEN 'prod-010' THEN 'Shipping Labels identify parcels for shipment and delivery handling.'
  WHEN 'prod-011' THEN 'Thermal Label Printer prints durable shipping and inventory labels.'
  WHEN 'prod-012' THEN 'Toner Cartridge provides replacement toner for compatible laser printers.'
  WHEN 'prod-013' THEN 'USB Hub connects multiple devices to a computer through one compact adapter.'
  ELSE description
END
WHERE product_id BETWEEN 'prod-001' AND 'prod-013';
