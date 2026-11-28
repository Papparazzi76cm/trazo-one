# Deployment and security checklist

Target: a NEW Supabase project, never any existing CRM project. Recommended organization: Trazo; region sa-east-1. Organization selection and any paid provisioning must follow provider requirements.

1. Create dedicated project and confirm healthy status.
2. Apply database/initial-schema.sql once to empty project.
3. Verify tables, grants, RLS and private bucket. Run tests with two independent authenticated accounts and an unauthenticated client; attempt cross-user SELECT, INSERT, UPDATE, DELETE and storage access.
4. Configure public client URL and publishable key via build environment. Never commit service keys, Meta secrets or customer data.
5. Integrate account-scoped local cache and secure native session persistence. Do not merge demo records into an account implicitly.
6. Implement durable media copying, upload and signed read URLs. Test restart, permission refusal and offline recovery.
7. Validate Android/iOS/web exports. Production release is blocked until these checks pass.

Existing CRM databases are explicitly out of scope.
