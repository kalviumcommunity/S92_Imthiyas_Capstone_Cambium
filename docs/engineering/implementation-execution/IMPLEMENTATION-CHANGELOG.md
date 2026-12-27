# Implementation Changelog — First Implementation Sprint

- **`server/src/modules/ai/ai.module.ts`**: imported `SharingModule` (no circular dep).
- **`server/src/modules/ai/document-retrieval.service.ts`**: added `sharedDocumentIds?: string[]` to `AuthorizedRetrievalQuery`, optional `SharingService` injection, fail-closed active `resource_shares` lookup, and `chunk.documentId IN (:...sharedDocIds)` inside `applyAuthorizationScope()`.
- **`server/src/modules/ai/document-retrieval.spec.ts`**: added test #4 verifying active share inclusion and fail-closed error handling.
- **`client/components/workspace/CollaborativeProjectsDesk.tsx`**: cleared fake `INITIAL_PROJECTS` when authenticated API returns `[]`, added empty-state card + null-safe `activeProject?.title`, replaced `"Dr. Elena Rodriguez"` sample entry.
- **`client/components/workspace/ProposalDraftsDesk.tsx`**: cleared fake `DEFAULT_DRAFTS` / `DEFAULT_COMMENTS` when authenticated API returns `[]`, replaced `"Dr. Elena Rodriguez"` sample entry.
- **`server/src/modules/analytics/entities/ai-telemetry-event.entity.ts` & `server/src/modules/ai/entities/ai-request-telemetry.entity.ts`**: documented canonical vs legacy ownership.
- **`server/src/modules/analytics/ai-eval-dataset.ts`**: documented smoke-helper role vs canonical `golden-dataset.json`.
- **`server/src/modules/upload/upload.service.ts`**: logged production warning when local disk `uploads/artifacts` is used without `UPLOAD_STORAGE_PERSISTENT`.
