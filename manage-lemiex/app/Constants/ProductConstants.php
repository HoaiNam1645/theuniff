<?php

namespace App\Constants;

class ProductConstants
{
    // Pagination
    const DEFAULT_PER_PAGE = 20;
    
    // Size order for sorting
    const SIZE_ORDER = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL'];
    
    // Default values
    const DEFAULT_ACTIVE_STATUS = true;

    // Products visible ONLY to a single seller. On the embroidery product listing
    // endpoints these are hidden from everyone except RESTRICTED_ALLOWED_SELLER_ID.
    const RESTRICTED_PRODUCT_IDS = [18, 19, 20];
    const RESTRICTED_ALLOWED_SELLER_ID = 13;
}
