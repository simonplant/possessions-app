# Then tell Claude about your project:
Create a new web application called Possessions for personal possessions management. 

Key use cases will be:
- personal item inventory
- where's my stuff (locations)
- managing items in and out of storage
- moving items between homes and/or storage
- insurance documentation
- Estate planning

MVP features:
- Photo/video upload for detecting items and creating an inventory
- Item database with categories, values, locations
- chat AI interface to help maintain data and find items
- Moving checklist functionality (items, boxes, locations, status)
- Moving services integration
- Will integrate Claude API for AI vision

# Home Inventory App - Logical Architecture

## System Overview
Mobile-first inventory management with AI vision capabilities.

## Logical Components (vendor-agnostic)
1. API Gateway - authentication, routing, rate limiting
2. Inventory Service - CRUD operations on items/rooms/homes
3. Vision Service - extract items from images
4. Search Service - full-text + filtered search
5. Chat Service - natural language queries
6. Integration Service - external APIs
7. Asset Orchestrator - coordinate multi-step workflows

## Data Model
- User → Home → Room → Item (hierarchical)
- User → Storage → Box → Item (hierarchical)
- Item has photos, attributes (flexible schema), AI data
- Support full-text search on items
- Track moving status (packed, in transit, unpacked)

## Infrastructure Requirements
- Persistent store with relations + flexible attributes
- Cache for session + computed results
- Message queue for async jobs
- Object storage for images/videos
- AI/ML runtime for vision analysis

## Interfaces (see service contracts above)

## Development Approach
1. Start with monolith (all services in one codebase)
2. Design services with clear interfaces
3. Use dependency injection for testability
4. Keep deployment options open
5. Code should work locally and in cloud

## Technology Constraints
- TypeScript/JavaScript for maximum portability
- SQL database (PostgreSQL-compatible)
- REST APIs (OpenAPI spec)
- Docker-composable for local development
- Cloud-agnostic code patterns


Items
name
location
status
category
sub category
box #
quantity
value
dimensions
weight
notes
images
owner
destination

Views
All items
By location
By status
To sell
In unit storage
In house
High value items

