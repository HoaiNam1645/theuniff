/**
 * Order Constants
 * Định nghĩa các giá trị enum cho orders
 */

export const ORDER_TYPES = {
  NO_DESIGN: 'no_design',
  SELLER_SHOP: 'seller_shop',
  LABEL_SHIP: 'label_ship',
  TUMBLER_LABEL_SHIP: 'tumbler_label_ship',
  TUMBLER_SELLER_SHIP: 'tumbler_seller_ship',
};

export const ORDER_STATUSES = [
  { value: 'new_order', label: 'New Order', description: 'Standard new order' },
  { value: 'test_order', label: 'Test Order', description: 'Test order (no production)' },
];

export const SHIPPING_METHODS = [
  { value: 'standard', label: 'Standard', description: 'Standard shipping (USPS Ground Advantage)' },
  { value: 'express', label: 'Express', description: 'Express shipping' },
  { value: 'priority', label: 'Priority', description: 'USPS Priority Mail (when buying label)' },
];

export const SHIPPING_SERVICES = [
  { value: 'USPS', label: 'USPS', description: 'United States Postal Service' },
  { value: 'FedEx', label: 'FedEx', description: 'Federal Express' },
  { value: 'UPS', label: 'UPS', description: 'United Parcel Service' },
];

export const FULFILLMENT_PRIORITIES = [
  { value: 'normal', label: 'Normal', description: 'Standard fulfillment (3-5 business days) - Free' },
  { value: 'priority', label: 'Priority', description: 'Expedited processing (priority fee applies)' },
];

export const EMBROIDERY_TYPES = [
  { value: 'standard', label: 'Standard', description: 'Standard embroidery thread' },
  { value: 'metallic', label: 'Metallic', description: 'Metallic/shiny thread' },
];

export const FULFILL_STATUSES = {
  NEW_ORDER: 1,
  TEST_ORDER: 2,
};

export const PROCESSING_STATUSES = {
  CREATING: 'creating',
  PROCESSING: 'processing',
  COMPLETED: 'completed',
  FAILED: 'failed',
  QR_FAILED: 'qr_failed',
  PRICING_FAILED: 'pricing_failed',
  PRICING_COMPLETED: 'pricing_completed',
};

export const PRODUCT_TYPES = [
  { value: 'Shirt', label: 'Shirt', category: 'embroidery' },
  { value: 'Poster', label: 'Poster', category: 'embroidery' },
  { value: 'Cotton tote bag', label: 'Cotton Tote Bag', category: 'embroidery' },
  { value: 'Jute Tote Bag', label: 'Jute Tote Bag', category: 'embroidery' },
  { value: 'Tumbler', label: 'Tumbler', category: 'tumbler' },
];

export const TUMBLER_PRINT_POSITIONS = [
  { value: 'front', label: 'Front' },
];
