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
function Preview({ name, config }: { name: string; config: AvatarConfig }) {
  const palette = appearancePresets.find((p) => p.key === config.palette)?.appearance;
  const skin = sceneMaterials.avatarSkin[config.skin];
  const hair = sceneMaterials.avatarHair[config.hairColor];
  const [gl, setGl] = useState(false);
  useEffect(() => { try { const c = document.createElement("canvas"); setGl(Boolean(c.getContext("webgl2") ?? c.getContext("webgl"))); } catch { setGl(false); } }, []);
  return <figure className="flex flex-col items-center justify-center gap-3 rounded-md bg-secondary p-4" aria-label="Prévia do avatar">
    {gl ? <Suspense fallback={<div className="h-44 w-40" />}><AvatarPreview3D appearance={resolveAppearance(config.palette, config)} /></Suspense> :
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

export function AvatarEditor({ userId, onClose }: { userId: string; onClose: () => void }) {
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
  return <Dialog open onOpenChange={(open) => { if (!open && !saving) onClose(); }}>
    <DialogContent className="max-h-[90dvh] w-[calc(100%-1rem)] max-w-2xl overflow-y-auto" onInteractOutside={(e) => e.preventDefault()}>
      <DialogTitle>Editar avatar</DialogTitle>
      <DialogDescription>Seu perfil</DialogDescription>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-[180px_minmax(0,1fr)]">
          <Preview name={name} config={config} />
          <div className="space-y-3">
            <label className="block text-sm">Nome de exibição<input autoFocus maxLength={40} className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2" value={name} onChange={(e) => setName(e.target.value)} /></label>
            <label className="block text-sm">Pele<select aria-label="Pele" className="mt-1 w-full rounded-md border border-input bg-background p-2" value={config.skin} onChange={(e) => change("skin", e.target.value as AvatarConfig["skin"])}><option value="light">Clara</option><option value="medium">Média</option><option value="tan">Morena</option><option value="deep">Escura</option></select></label>
            <label className="block text-sm">Penteado<select aria-label="Penteado" className="mt-1 w-full rounded-md border border-input bg-background p-2" value={config.hair} onChange={(e) => change("hair", e.target.value as AvatarConfig["hair"])}><option value="none">Sem cabelo</option><option value="short">Curto</option><option value="bob">Chanel</option><option value="bun">Coque</option></select></label>
            <label className="block text-sm">Cor do cabelo<select aria-label="Cor do cabelo" className="mt-1 w-full rounded-md border border-input bg-background p-2" value={config.hairColor} onChange={(e) => change("hairColor", e.target.value as AvatarConfig["hairColor"])}><option value="black">Preto</option><option value="brown">Castanho</option><option value="blond">Loiro</option><option value="red">Ruivo</option></select></label>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm">Roupa<select aria-label="Roupa" className="mt-1 w-full rounded-md border border-input bg-background p-2" value={config.outfit} onChange={(e) => change("outfit", e.target.value as AvatarConfig["outfit"])}><option value="shirt">Camiseta</option><option value="jacket">Jaqueta</option></select></label>
          <label className="block text-sm">Acessório<select aria-label="Acessório" className="mt-1 w-full rounded-md border border-input bg-background p-2" value={config.accessory} onChange={(e) => change("accessory", e.target.value as AvatarConfig["accessory"])}><option value="none">Nenhum</option><option value="glasses">Óculos</option></select></label>
        </div>
        <fieldset><legend className="mb-2 text-sm">Cores da roupa · paletas</legend><div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{appearancePresets.map((p) => <label key={p.key} className="flex cursor-pointer items-center gap-2 rounded-md border border-border p-2 text-sm"><input type="radio" name="avatar-palette" value={p.key} checked={config.palette === p.key} onChange={() => change("palette", p.key as AvatarConfig["palette"])} />
          <svg width="22" height="18" aria-hidden="true"><rect width="12" height="18" fill={p.appearance.bodyColor} /><rect x="12" width="10" height="18" fill={p.appearance.accentColor} /></svg>{p.label}</label>)}</div></fieldset>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2"><Button type="button" variant="ghost" disabled={saving} onClick={() => { setConfig(defaultAvatarConfig()); setName(current?.displayName ?? ""); setError(""); }}>Restaurar padrão</Button><Button type="button" variant="outline" disabled={saving} onClick={onClose}>Cancelar</Button><Button type="submit" disabled={saving}>{saving ? "Salvando…" : "Salvar"}</Button></div>
      </form>
    </DialogContent>
  </Dialog>;
}