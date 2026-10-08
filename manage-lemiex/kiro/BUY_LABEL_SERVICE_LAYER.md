# 🏗️ BUY LABEL - SERVICE LAYER ARCHITECTURE

## 📋 TỔNG QUAN

Đã refactor Buy Label system để sử dụng Service Layer pattern, tách logic ra khỏi Controller.

---

## 🎯 ARCHITECTURE

```
┌─────────────────────────────────────────────────────────────┐
│                         CLIENT                              │
│                    (Frontend/API Call)                      │
└────────────────────┬────────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────────┐
│                    CONTROLLER LAYER                         │
│              BuyLabelController.php                         │
├─────────────────────────────────────────────────────────────┤
│  • Validate request                                         │
│  • Extract parameters                                       │
│  • Call service methods                                     │
│  • Return JSON response                                     │
└────────────────────┬────────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────────┐
│                     SERVICE LAYER                           │
│               BuyLabelService.php                           │
├─────────────────────────────────────────────────────────────┤
│  • Business logic                                           │
│  • Authorization checks                                     │
│  • Eligibility validation                                   │
│  • Orchestrate operations                                   │
│  • Logging                                                  │
└────────────────────┬────────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────────┐
│                  INTEGRATION LAYER                          │
│             ShipEngineService.php                           │
├─────────────────────────────────────────────────────────────┤
│  • API integration                                          │
│  • Address formatting                                       │
│  • Data transformation                                      │
│  • External service calls                                   │
└────────────────────┬────────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────────┐
│                      DATA LAYER                             │
│                  Models & Database                          │
├─────────────────────────────────────────────────────────────┤
│  • Order, User, Timeline models                             │
│  • Database operations                                      │
│  • Relationships                                            │
└─────────────────────────────────────────────────────────────┘
```

---

## 📁 FILE STRUCTURE

### **Controller (Thin)**
```
app/Http/Controllers/BuyLabelController.php
├── buyLabelShipEngine()      - Validate & call service
├── buyAllLabel()              - Validate & call service
└── checkEligibleOrders()      - Validate & call service
```

**Responsibilities:**
- ✅ Request validation
- ✅ Extract parameters
- ✅ Call service methods
- ✅ Format JSON response
- ❌ NO business logic
- ❌ NO database operations
- ❌ NO external API calls

### **Service (Fat)**
```
app/Services/BuyLabelService.php
├── buyLabelForOrder()         - Buy label for single order
├── dispatchBatchBuyLabel()    - Dispatch batch jobs
├── checkEligibleOrders()      - Check order eligibility
├── checkAuthorization()       - Authorization logic
├── checkOrderEligibility()    - Eligibility validation
├── prepareToAddress()         - Prepare shipping address
├── calculatePackage()         - Calculate package details
├── determineServiceCode()     - Determine USPS service
├── updateOrderWithLabel()     - Update order in DB
└── createTimeline()           - Create timeline entry
```

**Responsibilities:**
- ✅ Business logic
- ✅ Authorization checks
- ✅ Data validation
- ✅ Orchestration
- ✅ Logging
- ✅ Database operations
- ✅ Call external services

### **Integration Service**
```
app/Services/ShipEngineService.php
├── createLabel()              - Call ShipEngine API
├── normalizeState()           - State code conversion
├── convertOzToLb()            - Weight conversion
├── getDefaultFromAddress()    - Default warehouse address
└── formatShipEngineAddress()  - Format address for API
```

**Responsibilities:**
- ✅ External API integration
- ✅ Data transformation
- ✅ API-specific logic
- ❌ NO business logic
- ❌ NO authorization

---

## 🎯 BENEFITS

### 1. **Separation of Concerns**
- Controller chỉ lo HTTP layer
- Service lo business logic
- Integration service lo external APIs

### 2. **Testability**
- Dễ test service methods riêng lẻ
- Mock dependencies dễ dàng
- Unit test không cần HTTP request

### 3. **Reusability**
- Service methods có thể gọi từ nhiều nơi:
  - Controller
  - Console commands
  - Jobs
  - Other services

### 4. **Maintainability**
- Logic tập trung ở một chỗ
- Dễ tìm và sửa bugs
- Dễ thêm features mới

### 5. **Single Responsibility**
- Mỗi class có một trách nhiệm rõ ràng
- Dễ hiểu và maintain

---

## 📊 COMPARISON

### **Before (Fat Controller)**

```php
// Controller có 200+ lines
class BuyLabelController extends Controller
{
    public function buyLabelShipEngine(Request $request)
    {
        // Validation
        // Authorization
        // Business logic
        // API calls
        // Database operations
        // Logging
        // Response
        // 200+ lines of code
    }
}
```

**Problems:**
- ❌ Controller quá dài (200+ lines)
- ❌ Khó test
- ❌ Khó reuse logic
- ❌ Khó maintain
- ❌ Violates Single Responsibility Principle

### **After (Thin Controller + Service)**

```php
// Controller chỉ 30 lines
class BuyLabelController extends Controller
{
    public function buyLabelShipEngine(Request $request)
    {
        // Validation (5 lines)
        // Extract params (2 lines)
        // Call service (1 line)
        // Return response (5 lines)
        // Total: ~15 lines
    }
}

// Service có business logic
class BuyLabelService
{
    public function buyLabelForOrder($orderId, $user)
    {
        // All business logic here
        // Well organized
        // Easy to test
        // Easy to reuse
    }
}
```

**Benefits:**
- ✅ Controller gọn (15 lines)
- ✅ Dễ test service
- ✅ Dễ reuse logic
- ✅ Dễ maintain
- ✅ Follows SOLID principles

---

## 🔄 SERVICE METHODS

### 1. **buyLabelForOrder()**

**Purpose:** Buy label for single order (synchronous)

**Parameters:**
- `int $orderId` - Order ID
- `User $user` - Current user

**Returns:**
```php
[
    'success' => bool,
    'message' => string,
    'data' => array|null,
    'code' => int (HTTP status code)
]
```

**Flow:**
1. Load order with relationships
2. Check authorization
3. Check eligibility
4. Prepare addresses
5. Calculate package
6. Determine service code
7. Call ShipEngine API
8. Update order
9. Create timeline
10. Return result

---

### 2. **dispatchBatchBuyLabel()**

**Purpose:** Dispatch batch buy label jobs

**Parameters:**
- `array $orderIds` - Array of order IDs
- `User $user` - Current user

**Returns:**
```php
[
    'success' => bool,
    'message' => string,
    'data' => [
        'total_orders' => int,
        'dispatched' => int
    ],
    'code' => int
]
```

**Flow:**
1. Check if user is admin
2. Query orders (with seller filter if not admin)
3. Verify all orders found
4. Dispatch jobs with delay
5. Return result

---

### 3. **checkEligibleOrders()**

**Purpose:** Check which orders are eligible for buying labels

**Parameters:**
- `array $orderIds` - Array of order IDs
- `User $user` - Current user

**Returns:**
```php
[
    'success' => bool,
    'data' => [
        'eligible' => array,
        'ineligible' => array,
        'total_eligible' => int,
        'total_ineligible' => int
    ],
    'code' => int
]
```

**Flow:**
1. Check if user is admin
2. Query orders (with seller filter if not admin)
3. Check each order eligibility
4. Categorize as eligible/ineligible
5. Return result

---

## 🧪 TESTING

### **Unit Test Service**

```php
class BuyLabelServiceTest extends TestCase
{
    public function test_buy_label_for_order_success()
    {
        // Mock dependencies
        $shipEngineService = Mockery::mock(ShipEngineService::class);
        $service = new BuyLabelService($shipEngineService);
        
        // Setup test data
        $order = Order::factory()->create();
        $user = User::factory()->create();
        
        // Mock ShipEngine response
        $shipEngineService->shouldReceive('createLabel')
            ->once()
            ->andReturn([
                'tracking_number' => '9400111899562537840123',
                'label_download' => ['pdf' => 'https://...'],
            ]);
        
        // Call service
        $result = $service->buyLabelForOrder($order->id, $user);
        
        // Assert
        $this->assertTrue($result['success']);
        $this->assertEquals(200, $result['code']);
    }
    
    public function test_buy_label_unauthorized()
    {
        $service = new BuyLabelService(new ShipEngineService());
        
        $order = Order::factory()->create(['seller_id' => 1]);
        $user = User::factory()->create(['id' => 2]); // Different user
        
        $result = $service->buyLabelForOrder($order->id, $user);
        
        $this->assertFalse($result['success']);
        $this->assertEquals(403, $result['code']);
    }
}
```

### **Integration Test Controller**

```php
class BuyLabelControllerTest extends TestCase
{
    public function test_buy_label_api_success()
    {
        $user = User::factory()->create();
        $order = Order::factory()->create(['seller_id' => $user->id]);
        
        $response = $this->actingAs($user)
            ->postJson('/api/buy-label/single', [
                'order_id' => $order->id
            ]);
        
        $response->assertStatus(200)
            ->assertJson([
                'success' => true,
                'message' => 'Buy label successfully'
            ]);
    }
}
```

---

## 📝 USAGE EXAMPLES

### **From Controller**

```php
class BuyLabelController extends Controller
{
    private BuyLabelService $buyLabelService;

    public function __construct(BuyLabelService $buyLabelService)
    {
        $this->buyLabelService = $buyLabelService;
    }

    public function buyLabelShipEngine(Request $request)
    {
        $result = $this->buyLabelService->buyLabelForOrder(
            $request->input('order_id'),
            Auth::user()
        );
        
        return response()->json($result, $result['code']);
    }
}
```

### **From Console Command**

```php
class BuyLabelCommand extends Command
{
    private BuyLabelService $buyLabelService;

    public function __construct(BuyLabelService $buyLabelService)
    {
        parent::__construct();
        $this->buyLabelService = $buyLabelService;
    }

    public function handle()
    {
        $orders = Order::needsLabel()->get();
        
        foreach ($orders as $order) {
            $result = $this->buyLabelService->buyLabelForOrder(
                $order->id,
                $order->seller
            );
            
            if ($result['success']) {
                $this->info("Label created for order {$order->id}");
            }
        }
    }
}
```

### **From Job**

```php
class BuyLabelJob implements ShouldQueue
{
    public function handle(BuyLabelService $buyLabelService)
    {
        $result = $buyLabelService->buyLabelForOrder(
            $this->orderId,
            User::find($this->sellerId)
        );
        
        if (!$result['success']) {
            throw new Exception($result['message']);
        }
    }
}
```

---

## ✅ CHECKLIST

### Implementation
- [x] Create BuyLabelService.php
- [x] Refactor BuyLabelController.php
- [x] Move business logic to service
- [x] Keep controller thin
- [x] Maintain backward compatibility
- [x] No breaking changes

### Code Quality
- [x] No syntax errors
- [x] No logic errors
- [x] Proper dependency injection
- [x] Comprehensive logging
- [x] Error handling
- [x] Return consistent format

### Documentation
- [x] Service layer documented
- [x] Method signatures clear
- [x] Usage examples provided
- [x] Testing examples provided

---

## 🚀 DEPLOYMENT

### No Changes Required
- ✅ Routes unchanged
- ✅ API contracts unchanged
- ✅ Database unchanged
- ✅ Queue unchanged
- ✅ Backward compatible

### What Changed
- ✅ Internal architecture improved
- ✅ Code organization better
- ✅ Testability improved
- ✅ Maintainability improved

---

## 📊 SUMMARY

### Files Created/Modified
1. ✅ **Created:** `app/Services/BuyLabelService.php` (400+ lines)
2. ✅ **Refactored:** `app/Http/Controllers/BuyLabelController.php` (200+ → 110 lines)

### Benefits Achieved
- ✅ Separation of concerns
- ✅ Better testability
- ✅ Code reusability
- ✅ Easier maintenance
- ✅ SOLID principles
- ✅ Clean architecture

### Status
✅ **COMPLETE** - Service layer implemented successfully

---

**Implementation Date:** 2024-12-16  
**Status:** ✅ COMPLETE  
**Version:** 1.1.0 (Service Layer)
