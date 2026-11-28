# Architecture and acceptance criteria

## Mobile
Expo mobile client, domain modules for contacts, activities, property portfolio, field capture, marketing and communications. Local-only prototype must never be advertised as synchronized or production ready. Before release, move media from temporary cache to durable private storage, support playback, editing and deletion, offline queue, conflicts, and authenticated sync.

## Backend
Separate project and credentials. Use verified user identity on all requests. Database RLS for every user-owned record. Private storage buckets and signed URLs. Never put model API keys or Meta tokens in the mobile client.

## WhatsApp
Official Cloud API integration: verified webhook challenge, raw-body signature validation, idempotent event handling, tenant mapping by phone_number_id, opt-in and template rules, human handoff and audit trail. Default to manual until validated. No automatic real sends in development.

## AI studios
Provider interfaces for text, image and video; explicit model choice, cost accounting, original media retained, virtual staging identified, no invented property features. Market analysis requires verified comparable data and date/source provenance.

## Acceptance
- Android and iOS startup, navigation, permissions denied and granted.
- Record lead, activity and property; restart and confirm persistence.
- Capture photo, GPS and voice; verify durable files after cache eviction.
- Confirm separate users cannot read or change each other's records.
- Confirm webhook duplicates do not produce duplicate messages.
- Confirm no secrets in repository or mobile bundle.
