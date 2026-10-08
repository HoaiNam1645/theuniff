#!/bin/bash

# Test Authorization Logic for Buy Label System
# Usage: ./test-authorization.sh

echo "🔐 Testing Buy Label Authorization"
echo "===================================="
echo ""

# Colors
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Configuration
BASE_URL="http://localhost:8000"
SELLER_TOKEN="seller_jwt_token_here"
ADMIN_TOKEN="admin_jwt_token_here"
SELLER_ORDER_ID=1
OTHER_SELLER_ORDER_ID=2

echo "📋 Configuration:"
echo "   Base URL: $BASE_URL"
echo "   Seller Token: ${SELLER_TOKEN:0:20}..."
echo "   Admin Token: ${ADMIN_TOKEN:0:20}..."
echo ""

# Test 1: Seller buys own order
echo -e "${BLUE}Test 1: Seller buys label for own order${NC}"
echo "   Expected: ✅ Success"

RESPONSE=$(curl -s -X POST "$BASE_URL/api/buy-label/single" \
  -H "Authorization: Bearer $SELLER_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"order_id\": $SELLER_ORDER_ID}")

if echo "$RESPONSE" | grep -q '"success":true'; then
  echo -e "   ${GREEN}✓ PASS - Seller can buy own order${NC}"
elif echo "$RESPONSE" | grep -q '"success":false'; then
  ERROR_MSG=$(echo "$RESPONSE" | grep -o '"message":"[^"]*"' | cut -d'"' -f4)
  echo -e "   ${YELLOW}⚠ Response: $ERROR_MSG${NC}"
else
  echo -e "   ${RED}✗ FAIL - Unexpected response${NC}"
fi
echo ""

# Test 2: Seller tries to buy other seller's order
echo -e "${BLUE}Test 2: Seller tries to buy other seller's order${NC}"
echo "   Expected: ❌ 403 Unauthorized"

RESPONSE=$(curl -s -X POST "$BASE_URL/api/buy-label/single" \
  -H "Authorization: Bearer $SELLER_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"order_id\": $OTHER_SELLER_ORDER_ID}")

if echo "$RESPONSE" | grep -q '"message":"Unauthorized"'; then
  echo -e "   ${GREEN}✓ PASS - Seller blocked from other's order${NC}"
elif echo "$RESPONSE" | grep -q '"success":true'; then
  echo -e "   ${RED}✗ FAIL - Seller should NOT access other's order${NC}"
else
  echo -e "   ${YELLOW}⚠ Check response: $RESPONSE${NC}"
fi
echo ""

# Test 3: Admin buys any order
echo -e "${BLUE}Test 3: Admin buys label for any order${NC}"
echo "   Expected: ✅ Success"

RESPONSE=$(curl -s -X POST "$BASE_URL/api/buy-label/single" \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"order_id\": $OTHER_SELLER_ORDER_ID}")

if echo "$RESPONSE" | grep -q '"success":true'; then
  echo -e "   ${GREEN}✓ PASS - Admin can buy any order${NC}"
elif echo "$RESPONSE" | grep -q '"message":"Unauthorized"'; then
  echo -e "   ${RED}✗ FAIL - Admin should have access${NC}"
else
  ERROR_MSG=$(echo "$RESPONSE" | grep -o '"message":"[^"]*"' | cut -d'"' -f4)
  echo -e W}⚠ Response: $ERROR_MSG${NC}"
fi
echo ""

# Test 4: Seller batch buy own orders
echo -e "${BLUE}Test 4: Seller batch buy own orders${NC}"
echo "   Expected: ✅ Success"

RESPONSE=$(curl -s -X POST "$BASE_URL/api/buy-label/batch" \
  -H "Authorization: Bearer $SELLER_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"order_ids\": [$SELLER_ORDER_ID]}")

if echo "$RESPONSE" | grep -q '"success":true'; then
  echo -e "   ${GREEN}✓ PASS - Seller can batch buy own orders${NC}"
else
  ERROR_MSG=$(echo "$RESPONSE" | grep -o '"message":"[^"]*"' | cut -d'"' -f4)
  echo -e "   ${YELLOW}⚠ Response: $ERROR_MSG${NC}"
fi
echo ""

# Test 5: Seller batch buy mixed orders (own + other's)
echo -e "${BLUE}Test 5: Seller batch buy mixed orders${NC}"
echo "   Expected: ❌ Some orders not found or unauthorized"

RESPONSE=$(curl -s -X POST "$BASE_URL/api/buy-label/batch" \
  -H "Authorization: Bearer $SELLER_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"order_ids\": [$SELLER_ORDER_ID, $OTHER_SELLER_ORDER_ID]}")

if echo "$RESPONSE" | grep -q "not found or unauthorized"; then
  echo -e "   ${GREEN}✓ PASS - Seller blocked from mixed orders${NC}"
elif echo "$RESPONSE" | grep -q '"success":true'; then
  echo -e "   ${RED}✗ FAIL - Should block mixed orders${NC}"
else
  echo -e "   ${YELLOW}⚠ Check response: $RESPONSE${NC}"
fi
echo ""

# Test 6: Admin batch buy mixed orders
echo -e "${BLUE}Test 6: Admin batch buy mixed orders${NC}"
echo "   Expected: ✅ Success"

RESPONSE=$(curl -s -X POST "$BASE_URL/api/buy-label/batch" \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"order_ids\": [$SELLER_ORDER_ID, $OTHER_SELLER_ORDER_ID]}")

if echo "$RESPONSE" | grep -q '"success":true'; then
  echo -e "   ${GREEN}✓ PASS - Admin can batch buy any orders${NC}"
else
  ERROR_MSG=$(echo "$RESPONSE" | grep -o '"message":"[^"]*"' | cut -d'"' -f4)
  echo -e "   ${YELLOW}⚠ Response: $ERROR_MSG${NC}"
fi
echo ""

# Test 7: Seller check eligible own orders
echo -e "${BLUE}Test 7: Seller check eligible own orders${NC}"
echo "   Expected: ✅ Returns results"

RESPONSE=$(curl -s -X POST "$BASE_URL/api/buy-label/check-eligible" \
  -H "Authorization: Bearer $SELLER_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"order_ids\": [$SELLER_ORDER_ID]}")

if echo "$RESPONSE" | grep -q '"success":true'; then
  echo -e "   ${GREEN}✓ PASS - Seller can check own orders${NC}"
else
  echo -e "   ${YELLOW}⚠ Check response${NC}"
fi
echo ""

# Test 8: Seller check eligible other's orders
echo -e "${BLUE}Test 8: Seller check eligible other's orders${NC}"
echo "   Expected: ✅ Returns empty (filtered out)"

RESPONSE=$(curl -s -X POST "$BASE_URL/api/buy-label/check-eligible" \
  -H "Authorization: Bearer $SELLER_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"order_ids\": [$OTHER_SELLER_ORDER_ID]}")

if echo "$RESPONSE" | grep -q '"total_eligible":0'; then
  echo -e "   ${GREEN}✓ PASS - Other's orders filtered out${NC}"
elif echo "$RESPONSE" | grep -q '"total_eligible":[1-9]'; then
  echo -e "   ${RED}✗ FAIL - Should not see other's orders${NC}"
else
  echo -e "   ${YELLOW}⚠ Check response${NC}"
fi
echo ""

# Test 9: Admin check eligible any orders
echo -e "${BLUE}Test 9: Admin check eligible any orders${NC}"
echo "   Expected: ✅ Returns all results"

RESPONSE=$(curl -s -X POST "$BASE_URL/api/buy-label/check-eligible" \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"order_ids\": [$SELLER_ORDER_ID, $OTHER_SELLER_ORDER_ID]}")

if echo "$RESPONSE" | grep -q '"success":true'; then
  TOTAL=$(echo "$RESPONSE" | grep -o '"total_eligible":[0-9]*' | cut -d':' -f2)
  INELIGIBLE=$(echo "$RESPONSE" | grep -o '"total_ineligible":[0-9]*' | cut -d':' -f2)
  echo -e "   ${GREEN}✓ PASS - Admin sees all orders${NC}"
  echo "   Eligible: $TOTAL, Ineligible: $INELIGIBLE"
else
  echo -e "   ${YELLOW}⚠ Check response${NC}"
fi
echo ""

# Summary
echo "===================================="
echo "📊 Test Summary"
echo "===================================="
echo ""
echo "✅ Authorization tests completed"
echo ""
echo "📝 Notes:"
echo "   - Update SELLER_TOKEN and ADMIN_TOKEN with real JWT tokens"
echo "   - Update order IDs with real data from your database"
echo "   - Ensure queue worker is running for batch tests"
echo "   - Check logs: tail -f storage/logs/buy-label.log"
echo ""

