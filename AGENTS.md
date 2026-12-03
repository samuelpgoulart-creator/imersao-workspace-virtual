<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules
- Implement only the requested stage (docs/implementation-plan.md); don't pre-create future tables, integrations or screens. Why: user-mandated incremental delivery.
- Domain contracts live in src/domain (pure types, no UI/SDK). Why: shared by scene, direct mode and backend.
- UI tokens in src/styles.css; 3D scene materials in src/scene/tokens.ts. Why: brand rules apply to UI, scene keeps content-useful colors.
- One folder per domain module under src/modules (identity, organizations, spaces, presence, media, work, teaching, agents, operations). Why: modular monolith.
- Every essential action must also work in DOM "direct mode". Why: accessibility and WebGL fallback.
- Dates stored UTC, displayed via IANA zone with src/lib/time.ts. Why: no fixed offsets.
- Backend is Lovable Cloud (from stage 2); media via LiveKit (stage 3); AI only server-side. Why: single backend, secrets off the client.
- No brand gradient until official values exist; never redraw the logo. Why: brand manual.
- Office movement/collision rules are pure TS in src/modules/spaces/navigation.ts with tests in src/test; the scene only draws. Why: verifiable without a GPU.
- Per-frame avatar state lives in src/components/office/avatar-state.ts (outside React); one Stepper useFrame drives it. Why: no setState per frame.
- /escritorio uses ssr:false and lazy-loads the 3D scene; direct mode must stay usable without it. Why: WebGL fallback.
- Privileged org changes (create org, invites, roles, removal, chat send) go only through SECURITY DEFINER/INVOKER RPCs that read auth.uid(); tables grant authenticated only SELECT (+ narrow column grants). Why: client never sets workspace_id/role/author.
- Realtime topics are private `ws:<workspace_id>:office`, authorized by can_access_realtime_topic(); positions are visual-only and validated in src/modules/presence/position.ts. Why: position never grants access.
- Active workspace id in localStorage is only a hint; get_workspace_context validates it. Why: never trust client workspace_id.
- Calls: LiveKit room names are derived server-side as ws_<uuid>__<layoutRoomKey> (src/modules/media/call-policy.ts); tokens only via requestCallToken after get_workspace_context. Why: no client-chosen rooms, media isolated per org/room.
- Member removal goes through removeMemberAndEject (src/lib/calls.functions.ts), which runs remove_member as the caller then ejects from LiveKit. Why: revocation must not wait for token expiry.
- livekit-client is only dynamic-imported in browser handlers. Why: SSR safety.
- Projects agent: runs are a DB queue (agent_runs) claimed with a lease via service-role RPCs; approval is bound to result_version and idempotent via unique(source_run_id, source_item_key). Why: no duplicate execution or tasks when tabs close or requests repeat.
- Teaching: class roles live in class_members (teacher/student) and require live workspace membership; workspace admins manage structure only and never implicitly teach. Why: admin ≠ professor by requirement.
- Lesson state changes only via set_lesson_status (server time); lesson call rooms are ws_<uuid>__lesson_<uuid>, tokens via requestLessonCallToken after lesson_call_access. Why: no client clock or room choice.
- Live lessons: publish rights come only from lesson_room_access (stage/group); setStage updates LiveKit permissions and never enables devices; group transfer ejects from the previous room. Why: no remote device control, no cross-group leaks.
- Lesson presence is written only by the signed LiveKit webhook (record_presence_event, service role, dedup by event id); corrections are new rows with author+reason. Why: trusted, auditable attendance.
- Tenancy: workspace status gates every access helper (is_workspace_member/worker/admin, workspace_role_of, class_role_of); plans/modes are enforced inside RPCs; platform operators use user_roles + has_role, never org roles. Why: suspension cuts everything server-side.
- The 3D engine takes a SceneLayout; office-v1, teaching-v1 and imersao-hq-v1 are data. Office layout-state is the single source for DOM/scene arrivals; per-browser explicit selection never grants access or changes shared org configuration. Why: renderer-independent navigation without migrations.
- P1 HQ activation uses an explicit workspace-ID configuration, never name matching. Dev-only window.__game exposes state (position/keys/layout/area/render stats), goToRoom(key), sim(seconds) and ?room=key; [data-scene-ready] marks a drawn scene. Why: reproducible navigation tests without changing backend data or using GPU timing as elapsed simulation time.
- Agent model calls only in src/lib/agents.server.ts with an allowlisted model and no tools. Why: retrieved content never grants capabilities.
- Billing: Stripe (user's own key) per-member subscription; price/plan constants and grace policy in src/modules/operations/billing.ts. Local plan changes only via billing_apply_subscription (service role) with state re-read from the Stripe API in src/lib/billing.server.ts — never from the checkout return URL. Why: duplicate/out-of-order webhooks converge and clients can't forge plans.
- Stripe webhook /api/public/stripe-webhook verifies signature before anything, dedups by event id (billing_events; failed events may retry). Why: idempotent, authenticated provider events.
- P2 avatar_config is nullable/versioned and allowlisted; save_my_avatar derives identity from auth.uid(), never a client ID. Legacy palettes resolve unchanged. Presence profile revision only triggers an RLS profile re-read, never supplies appearance. The editor stays mounted over the office/calls; DOM preview works with no WebGL. Why: compatible own-profile editing and authorized remote refresh.
- P3 call-only invites never create memberships; office_call_access validates scope and renews one booth lease per tab. Call access fails closed after 45s without verification. Why: visual occupancy cannot authorize media or expose office data.
- Guest quick entry (src/lib/guest.server.ts): call-only invites only; creates the invited e-mail's account, random hidden password. Why: no anonymous sign-ups.
