import { lazy, Suspense, useEffect, useState, type FormEvent } from "react";
const AvatarPreview3D = lazy(() => import("./AvatarPreview3D"));
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import type { AvatarConfig } from "@/domain/types";
import { avatarEditSchema, compactAvatarName, defaultAvatarConfig, normalizeAvatarConfig } from "@/modules/identity/avatar";
import { saveMyAvatar } from "@/lib/avatar.functions";
import { sceneMaterials } from "@/scene/tokens";
import { appearancePresets, resolveAppearance } from "./appearances";
import { setOfficeState, useOffice } from "./store";

/** Inspectable DOM preview stays available when WebGL is suspended/unavailable. */
export function Preview({ name, config, allow3D = true }: { name: string; config: AvatarConfig; allow3D?: boolean }) {
  const palette = appearancePresets.find((p) => p.key === config.palette)?.appearance;
  const skin = sceneMaterials.avatarSkin[config.skin];
  const hair = sceneMaterials.avatarHair[config.hairColor];
  const [gl, setGl] = useState(false);
  useEffect(() => { if (!allow3D) { setGl(false); return; } try { const c = document.createElement("canvas"); setGl(Boolean(c.getContext("webgl2") ?? c.getContext("webgl"))); } catch { setGl(false); } }, [allow3D]);
  return <figure className="flex flex-col items-center justify-center gap-3 rounded-md bg-secondary p-4" aria-label="Prévia do avatar">
    {allow3D && gl ? <Suspense fallback={<div className="h-44 w-40" />}><AvatarPreview3D appearance={resolveAppearance(config.palette, config)} /></Suspense> :
    <svg viewBox="0 0 180 200" className="h-44 w-40" role="img" aria-label={`${name || "Seu avatar"}, ${config.outfit === "jacket" ? "jaqueta" : "camiseta"}, ${config.accessory === "glasses" ? "com óculos" : "sem acessório"}`}>
      <path d="M52 120 Q90 97 128 120 L141 180 L39 180Z" fill={palette?.bodyColor} />
      <path d="M78 112 L102 112 L100 176 L80 176Z" fill={config.outfit === "jacket" ? palette?.accentColor : palette?.bodyColor} />
      <path d="M50 143 L38 177 M130 143 L142 177" stroke={skin} strokeWidth="13" strokeLinecap="round" />
      {config.hair === "bob" && <path d="M54 58 Q90 28 126 58 L130 111 L50 111Z" fill={hair} />}
      <ellipse cx="90" cy="79" rx="32" ry="37" fill={skin} />
      {config.hair !== "none" && <path d="M57 74 Q50 35 90 36 Q130 35 123 74 L112 56 L65 62Z" fill={hair} />}
      {config.hair === "bun" && <circle cx="90" cy="29" r="15" fill={hair} />}
      <circle cx="79" cy="79" r="2.5" fill={sceneMaterials.glasses} /><circle cx="102" cy="79" r="2.5" fill={sceneMaterials.glasses} />
      {config.accessory === "glasses" && <g fill="none" stroke={sceneMaterials.glasses} strokeWidth="3"><rect x="67" y="71" width="23" height="17" rx="4" /><rect x="94" y="71" width="23" height="17" rx="4" /><path d="M90 77 H94" /></g>}
    </svg>}
    <figcaption className="max-w-full truncate text-sm font-medium">{compactAvatarName(name)}</figcaption>
  </figure>;
}

export function AvatarEditor({ userId, onClose, allow3D = true }: { userId: string; onClose: () => void; allow3D?: boolean }) {
  const current = useOffice((s) => s.profile);
  const [name, setName] = useState(current?.displayName ?? "");
  const [config, setConfig] = useState(() => normalizeAvatarConfig(current?.appearance.config, current?.appearanceKey ?? "terracota"));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const save = useServerFn(saveMyAvatar);
  const qc = useQueryClient();
  function change<K extends keyof AvatarConfig>(key: K, value: AvatarConfig[K]) { setConfig((c) => ({ ...c, [key]: value })); }
  async function submit(e: FormEvent) {
    e.preventDefault();
    const parsed = avatarEditSchema.safeParse({ displayName: name, config });
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? "Confira as opções."); return; }
    setSaving(true); setError("");
    try {
      const row = await save({ data: parsed.data });
      qc.setQueryData(["profile", userId], row);
      setOfficeState({ profile: { displayName: row.display_name, appearanceKey: row.appearance_key, appearance: resolveAppearance(row.appearance_key, row.avatar_config), revision: row.updated_at } });
      void qc.invalidateQueries({ queryKey: ["members"] });
      onClose();
    } catch { setError("Não foi possível salvar. Seu rascunho está preservado; tente novamente."); }
    finally { setSaving(false); }
  }
  const restore = () => { setConfig(defaultAvatarConfig()); setName(current?.displayName ?? ""); setError(""); };
  const sel = "mt-1 w-full rounded-md border border-input bg-background p-2";
  const skins: [AvatarConfig["skin"], string][] = [["light", "Clara"], ["medium", "Média"], ["tan", "Morena"], ["deep", "Escura"]];
  const swatch = "relative block h-9 w-9 cursor-pointer rounded-full border border-border has-[:checked]:ring-2 has-[:checked]:ring-foreground has-[:checked]:ring-offset-2 has-[:checked]:ring-offset-background has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-4 has-[:focus-visible]:outline-ring";
  return <Dialog open onOpenChange={(open) => { if (!open && !saving) onClose(); }}>
    <DialogContent className="max-h-[90dvh] w-[calc(100%-1rem)] max-w-4xl overflow-y-auto" onInteractOutside={(e) => e.preventDefault()}>
      <DialogTitle className="font-heading text-2xl">Seu avatar</DialogTitle>
      <DialogDescription>Personalize como você aparece no escritório.</DialogDescription>
      <form onSubmit={submit} className="grid gap-6 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="flex flex-col items-center gap-3 rounded-lg bg-secondary p-4 md:self-start">
          <Preview name={name} config={config} allow3D={allow3D} />
          <p className="text-xs text-muted-foreground">Prévia das suas alterações</p>
          <Button type="button" variant="outline" disabled={saving} onClick={restore}>Restaurar padrão</Button>
        </div>
        <div className="min-w-0 space-y-4">
          <label className="block text-sm">Nome de exibição<input autoFocus maxLength={40} className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2" value={name} onChange={(e) => setName(e.target.value)} /></label>
          <fieldset><legend className="mb-2 text-sm">Tom de pele</legend><div className="flex flex-wrap gap-3">{skins.map(([k, l]) => <label key={k} className={swatch} style={{ background: sceneMaterials.avatarSkin[k] }} title={l}><input type="radio" name="avatar-skin" value={k} aria-label={l} className="sr-only" checked={config.skin === k} onChange={() => change("skin", k)} /></label>)}</div></fieldset>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm">Penteado<select aria-label="Penteado" className={sel} value={config.hair} onChange={(e) => change("hair", e.target.value as AvatarConfig["hair"])}><option value="none">Sem cabelo</option><option value="short">Curto</option><option value="bob">Chanel</option><option value="bun">Coque</option></select></label>
            <label className="block text-sm">Cor do cabelo<select aria-label="Cor do cabelo" className={sel} value={config.hairColor} onChange={(e) => change("hairColor", e.target.value as AvatarConfig["hairColor"])}><option value="black">Preto</option><option value="brown">Castanho</option><option value="blond">Loiro</option><option value="red">Ruivo</option></select></label>
            <label className="block text-sm">Roupa<select aria-label="Roupa" className={sel} value={config.outfit} onChange={(e) => change("outfit", e.target.value as AvatarConfig["outfit"])}><option value="shirt">Camiseta</option><option value="jacket">Jaqueta</option></select></label>
            <label className="block text-sm">Acessório<select aria-label="Acessório" className={sel} value={config.accessory} onChange={(e) => change("accessory", e.target.value as AvatarConfig["accessory"])}><option value="none">Nenhum</option><option value="glasses">Óculos</option></select></label>
          </div>
          <fieldset><legend className="mb-2 text-sm">Cor da roupa</legend><div className="flex flex-wrap gap-3">{appearancePresets.map((p) => <label key={p.key} className={`${swatch} overflow-hidden`} title={p.label}><input type="radio" name="avatar-palette" value={p.key} aria-label={p.label} className="sr-only" checked={config.palette === p.key} onChange={() => change("palette", p.key as AvatarConfig["palette"])} />
            <svg viewBox="0 0 36 36" className="h-full w-full rounded-full" aria-hidden="true"><rect width="22" height="36" fill={p.appearance.bodyColor} /><rect x="22" width="14" height="36" fill={p.appearance.accentColor} /></svg></label>)}</div>
            <p className="mt-2 text-xs text-muted-foreground">{appearancePresets.find((p) => p.key === config.palette)?.label}</p></fieldset>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <div className="flex flex-wrap justify-end gap-2"><Button type="button" variant="outline" disabled={saving} onClick={onClose}>Cancelar</Button><Button type="submit" disabled={saving}>{saving ? "Salvando…" : "Salvar avatar"}</Button></div>
        </div>
      </form>
    </DialogContent>
  </Dialog>;
}
