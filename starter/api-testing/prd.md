
[PRD] CITA - Performance Improvement

Product Name

	

CITA Query Improvement.




Product Description

	

Improve performance in CITA




Target Release

	







IT Jira Ticket

	




Document Status

	

The current state of the documentation associated with the product.

 Initial version, still being written.

 Undergoing review by stakeholders.

 Finalized and approved.




Product Manager (non IT)

	

The business-side product owner responsible for defining the product vision, requirements, and ensuring alignment with business goals.




Business

	

The business team member responsible for business process and operations




IT Product

	

The IT team member responsible for gathering technical requirements, analyzing system impacts, and translating business needs into technical specifications. If the feature involves data from the Data Warehouse (DWH), collaboration with the IT Data (Ingrid Wijaya / Ivana Octavia) team will be required to ensure proper data integration and utilization.




IT Developer

	

The software engineer or programmer responsible for coding and implementing the product or feature.




IT QA

	

The quality assurance specialist responsible for testing the product to ensure it meets requirements and is free of defects.




Background

The CITA application currently experiences performance issues across several APIs. Analysis in New Relic shows that database operations contribute significantly to API execution time, in part because database queries are executed sequentially even when some queries are independent and could be processed concurrently. This execution pattern increases total API processing time and results in slower response times for end customers.

Endpoint selection method. The endpoints in scope were selected from New Relic based on the transactions with the largest total time consumed over the last 3 months. The top transactions by total time were:

Function (Major Activity)	Volume (report)	Report P95 (s)	Expected P95 (s)	Endpoint	NR Calls (24h)	NR p95 (ms)	NR max (ms)	JIRA Ticket(s)	Type / Notes
Login / Verification	731k	1.89	1.00	/api/v1/setting/check-phone	356,819	1,844	6,588	
 
	Existing: Phone check used during login/verification flow.
Home / App Config Load	158k / 157k	9.25	1.00	/api/v1/setting/config-master-category	187,862	1,719	6,611	
 
	Existing: Master category config on app load.
Home / App Config Load	158k / 157k	9.25	1.00	/api/v1/setting/coin-toggle	77,887	8,250	300,063	
	Existing: Coin toggle config; p95 8.25s, max hits 300s timeout.
Home / App Config Load	158k / 157k	9.25	1.00	/api/v1/setting/feature-whitelist	77,684	5,625	300,039	
	Existing: Feature whitelist config; max hits 300s timeout.
Home / App Config Load	158k / 157k	9.25	1.00	/api/v1/setting/public/config-master	135,906	1,531	6,331	
	New endpoint (Sprint 10): High-volume public config load.
Product Recommendation / Browse	309k	5.63	1.00	/api/v1/recommendation	155,729	4,625	97,114	
	Existing: Recommendation feed; max ~97s.
Product Recommendation / Browse	309k	5.63	1.00	/api/v1/product/recommendation	58,755	3,813	12,823	
	New endpoint (Sprint 10): Product recommendation.
View Cart	330k	6.94	1.00	/api/v1/cart	234,597	5,875	28,946	
 
	Existing: Get cart (list).
View Cart	330k	6.94	1.00	/api/v1/cart/:cartId	n/a	n/a	n/a	
 
	Existing: Get cart by id (per-cart URIs vary; aggregate not shown).
Add / Update Cart	198k / 30.6k	6.13	1.00	/api/v1/cart (POST) / PUT /api/v1/cart/:cartId	n/a	n/a	n/a	
	Existing: Post/update cart (Phase 2).
Add / Update Cart	198k / 30.6k	6.13	1.00	/api/v1/cart/bulk	15,016	3,563	17,004	
	New endpoint (Sprint 10): Bulk cart update.
Checkout - Coins / Discount	348k	5.38	1.50	/api/v1/coin/discount	150,552	4,875	22,319	
  
	Existing: Coin discount at checkout.
Place Order	453 / 8.0k	3.34	2.00	/api/v1/order/1klik/insert-update	3,659	3,563	15,984	
	New endpoint (Sprint 10): 1-klik order insert/update.
Order History / Tracking	106k / 69.4k	8.25	1.00	/api/v1/order_history	30,861	6,625	300,038	
	New endpoint (Sprint 9): Order history list; max hits 300s timeout.
Order History / Tracking	106k / 69.4k	8.25	1.00	/api/v1/order_history/:orderId	n/a	n/a	n/a	
	Existing: Order history detail by id (already ticketed).
Mission (DTE)	174k	5.31	1.00	/api/v1/dte/submission/entry-mission	86,126	4,625	300,063	
	Existing: DTE mission entry; max hits 300s timeout.
Mission (DTE)	174k	5.31	1.00	/api/v1/dte/submission/list-mission	10,022	3,688	16,697	
	New endpoint (Sprint 10): DTE mission list.
Rating	58k / 64k	6.69	1.50	/api/v1/rating	28,898	5,625	24,130	
	New endpoint (Sprint 10): Submit/get rating.
Rating	58k / 64k	6.69	1.50	/api/v1/rating/template	30,571	3,563	14,954	
	New endpoint (Sprint 10): Rating template.
Rewards / Coins	169k	4.56	1.00	/api/v1/reward/unseen	83,044	4,125	21,972	
	New endpoint (Sprint 10): Unseen rewards; high volume.
Frontend Performance (RUM)

In addition to the backend APM analysis above, real-user monitoring (New Relic Browser, app ayo-cita-prd, production, last 24h) was reviewed to quantify the customer-perceived impact. The results confirm that the frontend bottleneck is driven by the same backend endpoints: the slowest AJAX calls observed from the browser map directly to the CITA APIs in scope.

Core Web Vitals (overall, 433,310 page views):

Metric	Value	Google "Good" target	Assessment
Page load (p50 / p75 / p95)	0.77s / 1.28s / 3.81s	-	Acceptable at median; p95 elevated
First Contentful Paint (FCP) p75	1.84s	< 1.8s	Borderline
Largest Contentful Paint (LCP) p75	5.13s	< 2.5s	Poor - main content renders slowly
Interaction to Next Paint (INP) p75	~0.27ms	< 200ms	Good
First Input Delay (FID) p75	0ms	< 100ms	Good
Cumulative Layout Shift (CLS) p75	0.12	< 0.1	Borderline

Slowest pages by p95 load time:

Page	Page views (24h)	p95 load (s)
/notification	6	16.09
/notification/{id}	3	10.19
/otp	119	8.88
/otp/pin	84	7.88
/missions/questionnaire/{id}	11	8.36
/login	33,424	3.81
/ (home)	19,083	3.81

/login and / (home) carry the highest volume with p95 ~3.8s; /otp and /notification are slower but low volume.

Slowest frontend AJAX calls (p95 time to settle) - CITA APIs only:

Request (frontend AJAX)	Calls (24h)	avg (ms)	p95 (ms)	max (ms)
cita.api.src.id/api/v1/cart	111,919	1,893	4,531	5,550
cita.api.src.id/api/v1/dte/submission/entry-mission	39,860	1,046	3,094	19,392
cita.api.src.id/api/v1/recommendation	75,183	915	2,656	26,367
cita.api.src.id/api/v1/coin/discount	73,919	1,107	2,297	6,954
cita.api.src.id/api/v1/setting/public/config-master	64,505	731	2,281	14,015
cita.api.src.id/api/v1/setting/check-phone	165,103	737	2,219	19,045
cita.api.src.id/api/v1/setting/config-master-category	86,441	699	2,188	37,230
cita.api.src.id/api/v1/reward/unseen	38,492	728	2,156	12,625

Key findings:

The slowest frontend AJAX calls are the same CITA endpoints already in scope for this initiative, confirming that backend query optimization directly reduces customer-perceived latency.
LCP p75 of ~5.1s (Poor) is the primary frontend metric to improve; it is largely driven by pages waiting on cart, config-master, and recommendation responses before rendering main content.
Third-party calls (kameleoon.io ~493k calls p95 1,406ms, mixpanel, cookielaw) are also heavy but are out of scope for this backend initiative; noted for a potential future frontend/third-party loading optimization.
Outlier: api.src.id/api/v2/general/user_notif/count showed a max of ~1,146,897ms (~19 min) - a rare hanging request on a general (non-CITA) endpoint; flagged for separate investigation.

Source: New Relic Browser (RUM) - ayo-cita-prd, account 2553054 (DEEP-SRCID-PMI - HMS), last 24h.

Benefit

Expected Benefits

Reduced API response time for affected endpoints.
Improved customer experience through faster application responsiveness.
Better system performance by optimizing database query execution.
Reduced risk of performance degradation during high-traffic periods.

Key Metrics

Average Response Time
P95 Response Time

Success Criteria

Measurable improvement in Average Response Time and P95 Response Time across the identified APIs after implementation.
No functional changes or regression to existing business processes.
Scalability

Scope: National (Indonesia). This performance improvement applies to CITA services used within the Indonesian market.

Applicability: The optimization is limited to the currently identified endpoints:

GET /api/v1/cart
POST /api/v1/cart
POST /api/v1/coin/discount
POST /api/v1/setting/check-phone
GET /api/v1/setting/coin-toggle
GET /api/v1/setting/config-master-category

This initiative focuses on improving the performance of the affected endpoints and does not include broader performance optimization across other CITA services.

Impact
User Impact
End customers will experience faster API response times and improved application responsiveness.
Technical Impact
Refactor database query execution from sequential to concurrent where applicable.
Implement caching for general configuration data to reduce unnecessary database access and improve response times.
Operational Impact
No significant changes to existing business processes or operational workflows.
Security & Compliance Impact
No changes to data handling, security controls, or compliance requirements.
Risks & Mitigation
Risk: Increased database load due to concurrent query execution.
Mitigation: Performance testing and monitoring will be conducted to ensure database resources remain within acceptable thresholds after implementation.




User Stories
Priority	User Story	Requirements / Acceptance Criteria	Remarks
High	As an end customer, I want my cart to load faster so that I can review and proceed with my purchase without delay.	- Optimize database query execution.
- Execute independent queries concurrently where applicable.
- Maintain existing API response structure.
- No impact on business logic or cart data accuracy.
- Average Response Time and P95 Response Time show improvement after implementation.	Endpoint: GET /api/v1/cart
High	As an end customer, I want items to be added to my cart faster so that I can keep shopping without waiting.	- Optimize database query execution.
- Execute independent queries concurrently where applicable.
- Maintain existing API response structure.
- No impact on business logic or cart data accuracy.
- Average Response Time and P95 Response Time show improvement after implementation.	Endpoint: POST /api/v1/cart
High	As an end customer, I want coin discount calculations to be processed faster so that I can quickly view applicable discounts during checkout.	- Optimize database query execution.
- Execute independent queries concurrently where applicable.
- Maintain existing discount calculation results.
- No impact on discount accuracy.
- Average Response Time and P95 Response Time show improvement after implementation.	Endpoint: POST /api/v1/coin/discount
High	As an end customer, I want phone validation to respond faster so that I can continue my registration or transaction process without delay.	- Optimize database query execution.
- Maintain existing validation behavior.
- No changes to validation rules.
- Average Response Time and P95 Response Time show improvement after implementation.	Endpoint: POST /api/v1/setting/check-phone
High	As an end customer, I want the coin toggle setting to respond faster so that I can quickly see whether the pay/deduct with coins option applies to me.	- Optimize database query execution.
- Execute independent queries concurrently where applicable.
- Maintain existing toggle behavior and response structure.
- No changes to eligibility rules.
- Average Response Time and P95 Response Time show improvement after implementation.	Endpoint: GET /api/v1/setting/coin-toggle
High	As an end customer, I want configuration data to load faster so that the application can be used more smoothly.	- Implement caching for general configuration data.
- Reduce repetitive database access.
- Maintain existing configuration data accuracy.
- Average Response Time and P95 Response Time show improvement after implementation.	Endpoint: GET /api/v1/setting/config-master-category
Sequence Diagram
1. GET /api/v1/cart
GET /api/v1/cart

Owner	ayo-cita-backend
Called By	ayo-cita (GET /api/v1/cart)
Functionallity	

As a CITA Frontend Web

When I hit the GET /api/v1/cart endpoint

I want to receive complete cart information, including item details, quantity constraints, pricing, allocation data, and calculated totals

So that I can render the cart page


Frontend Page	

URL FE	Endpoint BE	Service to Service	Functionality	Impact
order.src.id	cita.api.src.id/api/v1/cart	control-tower.api.src.id/api/control-tower/service/cita/product-mandatory/list	
	


	
	control-tower.api.src.id/api/control-tower/service/cita/product-allocation	
	


	
	control-tower.api.src.id/api/control-tower/service/cita/source-query	Get retailer's cart item list	

2. POST /api/v1/cart
POST /api/v1/cart

Owner	ayo-cita-backend
Called By	ayo-cita (POST /api/v1/cart)
Functionallity	

As a CITA Frontend Web

When I submit an item through the POST /api/v1/cart endpoint

I want the item to be stored in the user's cart


Frontend Page	




URL FE	Endpoint BE	Service to Service	Functionality	Impact
order.src.id	cita.api.src.id/api/v1/cart	control-tower.api.src.id/api/control-tower/service/cita/source-query	Get master config by name	


	
	control-tower.api.src.id/api/control-tower/service/cita/source-query	Get value supplier setting by supplier code & name	


	
	control-tower.api.src.id/api/control-tower/service/cita/source-query	Get business id by code	


	
	control-tower.api.src.id/api/control-tower/service/cita/source-query	Get total price order	


	
	control-tower.api.src.id/api/control-tower/service/cita/source-query	Get total price cart	


	
	control-tower.api.src.id/api/control-tower/service/cita/source-query	Get retailer mapping by retailer code & supplier code	


	
	control-tower.api.src.id/api/control-tower/service/cita/source-query	Get cart details by cart id	


	
	control-tower.api.src.id/api/control-tower/service/cita/source-query	Get product cart	


	
	control-tower.api.src.id/api/control-tower/service/cita/source-query	Get product supplier by supplier code & sku id	


	
	control-tower.api.src.id/api/control-tower/service/cita/source-query	Get total quantity cart	


	
	control-tower.api.src.id/api/control-tower/service/cita/cart/store	
	

3. POST /api/v1/coin/discount
Owner	ayo-cita-backend
Called By	ayo-cita (POST /api/v1/coin/discount)
Functionallity	

As a CITA Frontend Web

When I call the POST /api/v1/coin/discount endpoint

I want to retrieve the available coins that can be applied to the current order


Frontend Page	

URL FE	Endpoint BE	Service to Service	Functionality	Impact
order.src.id	cita.api.src.id/api/v1/coin/discount	control-tower.api.src.id/api/control-tower/service/cita/coins	
	


	
	control-tower.api.src.id/api/control-tower/service/cita/source-query	Get business id by code	


	
	control-tower.api.src.id/api/control-tower/service/cita/source-query	Get products (b2b) by code	





4. POST /api/v1/setting/check-phone
POST /api/v1/setting/check-phone

Owner	

ayo-cita-backend


Called By	ayo-cita (POST /api/v1/setting/phone-check
Functionality	

As a cita frontend web

When I hit endpoint POST /api/v1/setting/phone-check

I want to know if my account is ready before I try to place orders


Frontend Page	

URL FE	Endpoint BE	Service to Service	Functionallity	Impact


order.src.id

	cita.api.src.id/api/v1/setting/check-phone	control-tower.api.src.id/api/control-tower/service/cita/source-query	Get retailer mapping status	






	
	control-tower.api.src.id/api/control-tower/service/cita/source-query	Get master config value	





5. GET /api/v1/setting/coin-toggle
GET /api/v1/setting/coin-toggle

Owner	

ayo-cita-backend


Called By	ayo-cita (GET /api/v1/setting/coin-toggle)
Functionality	

As a cita frontend web

When I hit endpoint POST /api/v1/setting/coin-toggle

I want to know whether the "pay/deduct with coins" option applies to me


Frontend Page	

URL FE	Endpoint BE	Service to Service	Functionality	Impact


order.src.id

	cita.api.src.id/api/v1/setting/toggle-coin	control-tower.api.src.id/api/control-tower/service/cita/source-query	Get toggle config value	






	
	control-tower.api.src.id/api/control-tower/service/cita/source-query	Get customer data	






	
	control-tower.api.src.id/api/control-tower/service/cita/source-query	Get whitelist coin information	






	
	control-tower.api.src.id/api/control-tower/service/cita/source-query	Get wholesaler data	






	
	control-tower.api.src.id/api/control-tower/service/cita/source-query	Get discount data	





6. POST /api/v1/setting/config-master-category
POST /api/v1/setting/config-master-category

Owner	

ayo-cita-backend


Called By	ayo-cita (POST /api/v1/setting/config-master-category)
Functionality	

As a cita frontend web

When I hit endpoint POST /api/v1/setting/config-master-category

I want to load a group of configuration values by category in one call

So that I can drive feature flags, labels, and settings without hardcoding them


Frontend Page	




URL FE	Endpoint BE	Service to Service	Functionality	Impact


order.src.id

	cita.api.src.id/api/v1/setting/config-master-category	control-tower.api.src.id/api/control-tower/service/cita/source-query	Get all active configs	

7. PUT /api/v1/cart/:cartId
PUT /api/v1/cart/:cartId

Owner	ayo-cita-backend
Called By	ayo-cita (PUT /api/v1/cart/:cartId)
Functionallity	

As a CITA Frontend Web

When I submit an item update through the PUT /api/v1/cart/:cartId endpoint

I want the selected cart item to be updated in the user's cart


Frontend Page	

URL FE	Endpoint BE	Service to Service	Functionality	Impact
order.src.id	cita.api.src.id/api/v1/cart/:cartid	control-tower.api.src.id/api/control-tower/service/cita/source-query	Get master config by name	


	
	control-tower.api.src.id/api/control-tower/service/cita/source-query	Get business id by code	


	
	control-tower.api.src.id/api/control-tower/service/cita/source-query	Get total price order	


	
	control-tower.api.src.id/api/control-tower/service/cita/source-query	Get total price cart	


	
	control-tower.api.src.id/api/control-tower/service/cita/source-query	Get retailer mapping by retailer code & supplier code	


	
	control-tower.api.src.id/api/control-tower/service/cita/source-query	Get cart details by cart id	


	
	control-tower.api.src.id/api/control-tower/service/cita/source-query	Get product cart	


	
	control-tower.api.src.id/api/control-tower/service/cita/source-query	Get product supplier by supplier code & sku id	


	
	control-tower.api.src.id/api/control-tower/service/cita/source-query	Get total quantity cart	


	
	control-tower.api.src.id/api/control-tower/service/cita/cart/update	
	

8. GET /api/v1/setting/feature-whitelist
GET /api/v1/setting/feature-whitelist

Owner	ayo-cita-backend
Called By	ayo-cita (GET /api/v1/setting/feature-whitelist)
Functionallity	

As a CITA Frontend Web

When I call the POST /api/v1/setting/feature-whitelist

I want to get the status of confirmation and resolution button


Frontend Page	

URL FE	Endpoint BE	Service to Service	Functionality	Impact
order.src.id	cita.api.src.id/api/v1/cart/:cartid	http://control-tower.api.src.id/api/control-tower/service/cita/config/get-by-names	Get bulk master config by name	


	
	control-tower.api.src.id/api/control-tower/service/cita/source-query	Get customer territory	


	
	control-tower.api.src.id/api/control-tower/service/cita/source-query	Get cita confirmation button whitelist	


	
	control-tower.api.src.id/api/control-tower/service/cita/source-query	Get cita resolution button whitelist	

9. GET /api/v1/order_history
GET /api/v1/order_history

Owner	ayo-cita-backend
Called By	ayo-cita (GET /api/v1/order_history)
Functionallity	

As a CITA Frontend Web

When I call the POST /api/v1/order_history

I want to get all my order history


Frontend Page	

URL FE	Endpoint BE	Service to Service	Functionality	Impact
order.src.id	cita.api.src.id/api/v1/cart/:cartid	control-tower.api.src.id/api/control-tower/service/cita/source-query	Get retailer's orders	


	
	control-tower.api.src.id/api/control-tower/service/cita/source-query	Get order eligibility	


	
	control-tower.api.src.id/api/control-tower/service/cita/source-query	Get order products	


	
	control-tower.api.src.id/api/control-tower/service/cita/source-query	Get order ratings	


	
	control-tower.api.src.id/api/control-tower/service/cita/source-query	Get order coin discount	

10. GET /api/v1/order_history/:orderId
GET /api/v1/order_history/:orderId

Owner	ayo-cita-backend
Called By	ayo-cita (GET /api/v1/order_history/:orderId)
Functionallity	

As a CITA Frontend Web

When I call the POST /api/v1/order_history/:orderId

I want to get the order history for specific order


Frontend Page	

URL FE	Endpoint BE	Service to Service	Functionality	Impact
order.src.id	cita.api.src.id/api/v1/cart/:cartid	control-tower.api.src.id/api/control-tower/service/cita/source-query	Get retailer order	


	
	control-tower.api.src.id/api/control-tower/service/cita/source-query	Get order products	


	
	control-tower.api.src.id/api/control-tower/service/cita/source-query	Get order ratings	


	
	control-tower.api.src.id/api/control-tower/service/cita/source-query	Get order coin discount	

11. POST /api/v1/rating
Owner	ayo-cita-backend
Called By	ayo-cita (POST /api/v1/rating)
Functionallity	

As a CITA Frontend Web

When I call the POST /api/v1/rating endpoint

I want to submit a rating for the selected order


Frontend Page	

URL FE	Endpoint BE	Service to Service	Functionality	Impact
order.src.id	cita.api.src.id/api/v1/rating	control-tower.api.src.id/api/control-tower/service/cita/rating	Insert rating data	


	
	control-tower.api.src.id/api/control-tower/service/cita/source-query	Get order cita id by invoice number	


	
	control-tower.api.src.id/api/control-tower/service/cita/source-query	Get order cita eligibility data	

12. GET /api/v1/recommendation
Owner	ayo-cita-backend
Called By	ayo-cita (GET /api/v1/recommendation)
Functionallity	

As a CITA Frontend Web

When I call the GET /api/v1/recommendation endpoint

I want to get order recommendations


Frontend Page	

URL FE	Endpoint BE	Service to Service	Functionality	Impact
order.src.id	cita.api.src.id/api/v1/recommendation	control-tower.api.src.id/api/control-tower/service/cita/source-query	Get order recommendation	


	
	control-tower.api.src.id/api/control-tower/service/cita/product-supplier/by-supplier-and-skus	Get supplier's products	


	
	control-tower.api.src.id/api/control-tower/service/cita/product-mandatory/list	Get mandatory products	


	
	control-tower.api.src.id/api/control-tower/service/cita/product-allocation	Get product allocation	


	
	control-tower.api.src.id/api/control-tower/service/cita/retailer-mapping/supplier-settings	Get supplier's settings	

13. GET /api/v1/dte/submission/entry-mission
Owner	ayo-cita-backend
Called By	ayo-cita (GET /api/v1/dte/submission/entry-mission)
Functionallity	

As a CITA Frontend Web

When I call the GET /api/v1/dte/submission/entry-mission endpoint

I want to get the recommended entry mission for a retailer


Frontend Page	

URL FE	Endpoint BE	Service to Service	Functionality	Impact
order.src.id	cita.api.src.id/api/v1/dte/submission/entry-mission	control-tower.api.src.id/api/control-tower/service/cita/config/get-by-name	Get master config by name	


	
	task-submission.api.src.id/api/v1/tasksubmission/service/cita/entry-mission	Get entry mission data	

Based on Front-end
Functionality	URL	List Endpoint BE	Impact	Effort	Service to Service	Impact
Login	order.src.id/login	

POST https://users.api.src.id/api/v1/user/cita/token?type=ID+CITA+Web

	
	
	

 -

	



GET https://cita.api.dev.src.id/api/v1/setting/public/config-master?name=cita_record_latitude_longitude

	
	
	
control-tower.api.src.id/api/control-tower/service/cita/source-query
	



POST https://users.api.dev.src.id/api/v1/user/general/cita/check-login-verification?type=ID+CITA+Web

	
	
	
auth.api.src.id/api/v1/auth/generate-token
	



POST https://users.api.dev.src.id/api/v1/user/general/cita/otp/send

	
	
	-	



POST https://users.api.dev.src.id/api/v1/user/general/cita/otp/verify?type=ID+CITA+Web

	
	
	
auth.api.src.id/api/v1/auth/remove-token
auth.api.src.id/api/v1/auth/generate-token
	

Open Cart	order.src.id	

POST https://cita.api.src.id/api/v1/product/recommendation

	
	
	
control-tower.api.src.id/api/control-tower/service/cita/product-subfamily-list
control-tower.api.src.id/api/control-tower/service/cita/product-slotting/slotting
control-tower.api.src.id/api/control-tower/service/cita/product-recommendation
control-tower.api.src.id/api/control-tower/service/cita/product-list
	



POST https://cita.api.src.id/api/v1/coin/discount

	
	
	
control-tower.api.src.id/api/control-tower/service/cita/source-query
control-tower.api.src.id/api/control-tower/service/cita/coins
	

Add to Cart	order.src.id	

POST https://cita.src.id/api/v1/cart

	
	
	
control-tower.api.src.id/api/control-tower/service/cita/source-query
control-tower.api.src.id/api/control-tower/service/cita/cart/store
	



GET https://cita.api.src.id/api/v1/cart?supplier_code=MCITASAMUEL&delivery_type=same-day

	
	
	
control-tower.api.src.id/api/control-tower/service/cita/product-mandatory/list
control-tower.api.src.id/api/control-tower/service/cita/product-allocation
control-tower.api.src.id/api/control-tower/service/cita/source-query
	



POST https://cita.api.src.id/api/v1/coin/discount

	
	
	
control-tower.api.src.id/api/control-tower/service/cita/source-query
control-tower.api.src.id/api/control-tower/service/cita/coins
	

Checkout	order.src.id	

GET https://cita.api.src.id/api/v1/order_history/10881023?type=ID+CITA+Web

	
	
	
control-tower.api.src.id/api/control-tower/service/cita/source-query
	

Dependencies
Technical Dependencies
Existing Redis infrastructure in ayo-cita-backend will be utilized to support caching for configuration-related endpoints.
Existing database infrastructure is required to support query execution optimization and concurrent processing.
Organizational Dependencies
No external team dependencies identified.
External Dependencies
No third-party vendor or regulatory dependencies identified.
Scope
In Scope
Optimize database query execution by changing sequential processing to concurrent processing where applicable.
Implement Redis caching for configuration data in the ayo-cita-backend service.
Performance improvement for the following endpoints:
GET /api/v1/cart
POST /api/v1/cart
POST /api/v1/coin/discount
POST /api/v1/setting/check-phone
GET /api/v1/setting/coin-toggle
GET /api/v1/setting/config-master-category
Out of Scope
New business features.
API contract or response structure changes.
UI/UX enhancements.
Database schema redesign.
Performance improvements for endpoints outside the identified scope.




Frontend Performance (RUM)

In addition to the backend APM analysis, real-user monitoring (New Relic Browser, app ayo-cita-prd, production, last 24h) was reviewed to quantify the customer-perceived impact. The results confirm that the frontend bottleneck is driven by the same backend endpoints: the slowest AJAX calls observed from the browser map directly to the CITA APIs in scope.

Core Web Vitals (overall, 433,310 page views)
Metric	Value	Google "Good" target	Assessment
Page load (p50 / p75 / p95)	0.77s / 1.28s / 3.81s	-	Acceptable at median; p95 elevated
First Contentful Paint (FCP) p75	1.84s	< 1.8s	Borderline
Largest Contentful Paint (LCP) p75	5.13s	< 2.5s	Poor - main content renders slowly
Interaction to Next Paint (INP) p75	~0.27ms	< 200ms	Good
First Input Delay (FID) p75	0ms	< 100ms	Good
Cumulative Layout Shift (CLS) p75	0.12	< 0.1	Borderline
Slowest pages by p95 load time
Page	Page views (24h)	p95 load (s)
/notification	6	16.09
/notification/{id}	3	10.19
/otp	119	8.88
/otp/pin	84	7.88
/missions/questionnaire/{id}	11	8.36
/login	33,424	3.81
/ (home)	19,083	3.81

/login and / (home) carry the highest volume with p95 ~3.8s; /otp and /notification are slower but low volume.

Slowest frontend AJAX calls (p95 time to settle) - CITA APIs only
Request (frontend AJAX)	Calls (24h)	avg (ms)	p95 (ms)	max (ms)
cita.api.src.id/api/v1/cart	111,919	1,893	4,531	5,550
cita.api.src.id/api/v1/dte/submission/entry-mission	39,860	1,046	3,094	19,392
cita.api.src.id/api/v1/recommendation	75,183	915	2,656	26,367
cita.api.src.id/api/v1/coin/discount	73,919	1,107	2,297	6,954
cita.api.src.id/api/v1/setting/public/config-master	64,505	731	2,281	14,015
cita.api.src.id/api/v1/setting/check-phone	165,103	737	2,219	19,045
cita.api.src.id/api/v1/setting/config-master-category	86,441	699	2,188	37,230
cita.api.src.id/api/v1/reward/unseen	38,492	728	2,156	12,625
Key findings
The slowest frontend AJAX calls are the same CITA endpoints already in scope for this initiative, confirming that backend query optimization directly reduces customer-perceived latency.
LCP p75 of ~5.1s (Poor) is the primary frontend metric to improve; it is largely driven by pages waiting on cart, config-master, and recommendation responses before rendering main content.
Third-party calls (kameleoon.io ~493k calls p95 1,406ms, mixpanel, cookielaw) are also heavy but are out of scope for this backend initiative; noted for a potential future frontend/third-party loading optimization.
Outlier: api.src.id/api/v2/general/user_notif/count showed a max of ~1,146,897ms (~19 min) - a rare hanging request on a general (non-CITA) endpoint; flagged for separate investigation.

Source: New Relic Browser (RUM) - ayo-cita-prd, account 2553054 (DEEP-SRCID-PMI - HMS), last 24h.