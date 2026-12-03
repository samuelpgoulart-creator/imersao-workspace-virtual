import { readFileSync } from "node:fs";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const socket = process.env["SMARTPLACE_COMPACT_TEST_SOCKET"];
const isolated = socket?.startsWith("/tmp/smartplace-compact-office-") === true;
const suite = isolated ? describe : describe.skip;
const uid = "11111111-1111-1111-1111-111111111111";
const operator = "22222222-2222-2222-2222-222222222222";

suite("compact office backend (isolated PostgreSQL, real legacy RPC bodies)", () => {
  const sql = postgres({ host: socket ?? "/tmp/unused", port: 55439, database: "postgres", username: "lovable", ssl: false, max: 1 });
  const current = readFileSync("drizzle/migrations/0005_commercial_pilot_tenancy.sql", "utf8");
  const legacyFunction = (name: string) => {
    const match = current.match(new RegExp(`CREATE OR REPLACE FUNCTION public\\.${name}\\([\\s\\S]*?(?:end \\$function\\$;|END \\$\\$;)`, "i"));
    if (!match?.[0]) throw new Error(`Legacy RPC not found: ${name}`);
    return match[0];
  };
  const session = async (id = uid) => {
    await sql`RESET ROLE`;
    await sql`SELECT set_config('request.jwt.claim.sub', ${id}, false)`;
    await sql`SET ROLE authenticated`;
  };

  beforeAll(async () => {
    await sql.unsafe(`
      CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
      ALTER DEFAULT PRIVILEGES GRANT EXECUTE ON FUNCTIONS TO service_role;
      CREATE SCHEMA auth; CREATE SCHEMA extensions;
      CREATE EXTENSION pgcrypto WITH SCHEMA extensions;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$
        SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
      $$;
      GRANT USAGE ON SCHEMA auth TO authenticated;
      CREATE TABLE public.workspaces (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, created_by uuid NOT NULL,
        template_key text DEFAULT 'custom', enabled_modes text[] DEFAULT '{work,teaching}',
        time_zone text DEFAULT 'America/Sao_Paulo'
      );
      CREATE TABLE public.memberships (workspace_id uuid, user_id uuid, role text);
      CREATE TABLE public.chat_channels (workspace_id uuid, key text);
      CREATE TABLE public.workspace_plans (workspace_id uuid, max_members int DEFAULT 25, max_classes int DEFAULT 5, agent_runs_month int DEFAULT 30);
      CREATE TABLE public.agent_quotas (workspace_id uuid, runs_limit int);
      CREATE TABLE public.invitations (workspace_id uuid, email text, role text, token_hash text, expires_at timestamptz, created_by uuid);
      CREATE TABLE public.admin_audit (workspace_id uuid, actor_id uuid, action text, detail jsonb);
      CREATE TABLE public.user_roles (user_id uuid, role text);
      INSERT INTO public.user_roles VALUES ('${operator}', 'platform_admin');
      CREATE FUNCTION public.has_role(_user_id uuid, _role text) RETURNS boolean
      LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
        SELECT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
      $$;
      GRANT SELECT ON public.workspaces TO authenticated;
      ALTER TABLE public.workspaces ENABLE ROW LEVEL SECURITY;
      CREATE POLICY own_workspace ON public.workspaces FOR SELECT TO authenticated USING (created_by = auth.uid());
      INSERT INTO public.workspaces (id, name, created_by) VALUES ('33333333-3333-3333-3333-333333333333', 'Existing fixture', '${uid}');
    `);
    for (const name of ["create_workspace", "_require_operator", "provision_workspace"]) {
      await sql.unsafe(legacyFunction(name));
    }
    await sql.unsafe(readFileSync("drizzle/migrations/0015_compact_office_opt_in_wrappers.sql", "utf8"));
    await sql.unsafe(readFileSync("drizzle/migrations/0016_compact_office_wrappers_authenticated_only.sql", "utf8"));
  });
  afterAll(async () => { await sql.end(); });

  it("keeps existing rows null and the column nullable without a default", async () => {
    const [column] = await sql`SELECT is_nullable, column_default FROM information_schema.columns WHERE table_schema='public' AND table_name='workspaces' AND column_name='default_office_layout'`;
    expect(column).toEqual({ is_nullable: "YES", column_default: null });
    const [row] = await sql`SELECT name, default_office_layout FROM public.workspaces WHERE id='33333333-3333-3333-3333-333333333333'`;
    expect(row).toEqual({ name: "Existing fixture", default_office_layout: null });
  });
  it("rejects any layout other than null or compact-office-v1", async () => {
    await expect(sql`UPDATE public.workspaces SET default_office_layout='office-v1' WHERE id='33333333-3333-3333-3333-333333333333'`).rejects.toMatchObject({ code: "23514" });
  });
  it("legacy creation remains unmarked", async () => {
    await session();
    const [created] = await sql`SELECT public.create_workspace('Legacy fixture') AS id`;
    const [row] = await sql`SELECT default_office_layout FROM public.workspaces WHERE id=${created?.["id"]}`;
    expect(row?.["default_office_layout"]).toBeNull();
  });
  it("new creation marks only the returned workspace and preserves caller identity", async () => {
    await session();
    const [created] = await sql`SELECT public.create_workspace_with_compact_office('Compact fixture') AS id`;
    const [row] = await sql`SELECT created_by, default_office_layout FROM public.workspaces WHERE id=${created?.["id"]}`;
    expect(row).toEqual({ created_by: uid, default_office_layout: "compact-office-v1" });
    const [old] = await sql`SELECT default_office_layout FROM public.workspaces WHERE id='33333333-3333-3333-3333-333333333333'`;
    expect(old?.["default_office_layout"]).toBeNull();
  });
  for (const template of ["work", "hybrid", "teaching"]) {
    it(`provisioning ${template} preserves exact return shape and marks only work/hybrid`, async () => {
      await session(operator);
      const [created] = await sql`SELECT * FROM public.provision_workspace_with_compact_office('Provision fixture', ${template}, 'fixture@example.invalid', 'America/Sao_Paulo')`;
      expect(Object.keys(created ?? {}).sort()).toEqual(["owner_token", "workspace_id"]);
      expect(created?.["owner_token"]).toMatch(/^[a-f0-9]{48}$/);
      await sql`RESET ROLE`;
      const [row] = await sql`SELECT created_by, default_office_layout FROM public.workspaces WHERE id=${created?.["workspace_id"]}`;
      expect(row).toEqual({ created_by: operator, default_office_layout: template === "teaching" ? null : "compact-office-v1" });
      const [invite] = await sql`SELECT token_hash FROM public.invitations WHERE workspace_id=${created?.["workspace_id"]}`;
      const [hash] = await sql`SELECT encode(extensions.digest(${created?.["owner_token"]}, 'sha256'), 'hex') AS value`;
      expect(invite?.["token_hash"]).toBe(hash?.["value"]);
    });
  }
  it("reuses operator authorization and creates nothing when forbidden", async () => {
    await sql`RESET ROLE`;
    const [before] = await sql`SELECT count(*)::int AS n FROM public.workspaces`;
    await session();
    await expect(sql`SELECT * FROM public.provision_workspace_with_compact_office('Forbidden', 'work', 'fixture@example.invalid', 'UTC')`).rejects.toMatchObject({ message: "forbidden" });
    await sql`RESET ROLE`;
    const [after] = await sql`SELECT count(*)::int AS n FROM public.workspaces`;
    expect(after?.["n"]).toBe(before?.["n"]);
  });
  it("restricts both new RPCs to authenticated, with empty search_path and SECURITY DEFINER", async () => {
    await sql`RESET ROLE`;
    const rows = await sql`SELECT prosecdef, proconfig, has_function_privilege('anon',oid,'EXECUTE') AS anon, has_function_privilege('authenticated',oid,'EXECUTE') AS authenticated, has_function_privilege('service_role',oid,'EXECUTE') AS service FROM pg_proc WHERE proname IN ('create_workspace_with_compact_office','provision_workspace_with_compact_office')`;
    expect(rows).toHaveLength(2);
    for (const row of rows) expect(row).toEqual({ prosecdef: true, proconfig: ['search_path=""'], anon: false, authenticated: true, service: false });
  });
  it("rejects anonymous execution and missing authenticated identity", async () => {
    await sql`SET ROLE anon`;
    await expect(sql`SELECT public.create_workspace_with_compact_office('Forbidden')`).rejects.toMatchObject({ code: "42501" });
    await session("");
    await expect(sql`SELECT public.create_workspace_with_compact_office('Forbidden')`).rejects.toMatchObject({ code: "42501" });
  });
  it("preserves RLS SELECT and forbids direct client UPDATE", async () => {
    await session();
    const rows = await sql`SELECT created_by FROM public.workspaces`;
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every(row => row["created_by"] === uid)).toBe(true);
    await expect(sql`UPDATE public.workspaces SET default_office_layout='compact-office-v1'`).rejects.toMatchObject({ code: "42501" });
  });
  it("rolls back all legacy creation when marking the new row fails", async () => {
    await sql`RESET ROLE`;
    await sql.unsafe(`CREATE FUNCTION public.reject_test_mark() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.name = 'Rollback fixture' THEN RAISE EXCEPTION 'test_mark_failure'; END IF; RETURN NEW; END $$; CREATE TRIGGER reject_test_mark BEFORE UPDATE ON public.workspaces FOR EACH ROW EXECUTE FUNCTION public.reject_test_mark();`);
    const tables = ["workspaces", "memberships", "chat_channels", "workspace_plans", "invitations", "agent_quotas", "admin_audit"];
    const counts = async () => Promise.all(tables.map(async table => (await sql.unsafe(`SELECT count(*)::int AS n FROM public.${table}`))[0]?.["n"]));
    const before = await counts();
    await session();
    await expect(sql`SELECT public.create_workspace_with_compact_office('Rollback fixture')`).rejects.toMatchObject({ message: "test_mark_failure" });
    await session(operator);
    await expect(sql`SELECT * FROM public.provision_workspace_with_compact_office('Rollback fixture', 'work', 'fixture@example.invalid', 'UTC')`).rejects.toMatchObject({ message: "test_mark_failure" });
    await sql`RESET ROLE`;
    expect(await counts()).toEqual(before);
  });
});