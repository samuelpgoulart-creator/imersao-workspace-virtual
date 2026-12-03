import { useEffect, useState } from "react";
import { CircleHelp, DoorOpen, Keyboard, MessageSquare } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

export function OfficeGuide({
  userId,
  onVisibilityChange,
}: {
  userId: string;
  onVisibilityChange: (open: boolean) => void;
}) {
  const storageKey = `smartplace:office-guide:${userId}`;
  const [open, setOpen] = useState(() => {
    try {
      return window.localStorage.getItem(storageKey) !== "dismissed";
    } catch {
      return true;
    }
  });

  useEffect(() => {
    onVisibilityChange(open);
  }, [onVisibilityChange, open]);

  function changeOpen(nextOpen: boolean) {
    if (!nextOpen) {
      try {
        window.localStorage.setItem(storageKey, "dismissed");
      } catch {
        // The guide can still be dismissed during this visit.
      }
    }
    setOpen(nextOpen);
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="outline"
          aria-label="Ajuda do escritório"
          title="Ajuda do escritório"
          className="size-10 shrink-0 rounded-full sm:w-auto sm:px-3"
        >
          <CircleHelp aria-hidden="true" />
          <span className="hidden sm:inline">Ajuda</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="office-guide max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-xl gap-4 overflow-y-auto overscroll-contain rounded-2xl px-5 py-6 sm:rounded-2xl sm:px-7">
        <div className="pr-8">
          <DialogTitle className="text-xl leading-tight">Guia de primeiros passos</DialogTitle>
          <DialogDescription className="mt-2">
            Use o mapa 3D ou o Modo direto para circular pelo escritório.
          </DialogDescription>
        </div>

        <div className="divide-y divide-border rounded-xl border border-border bg-card text-sm leading-relaxed">
          <section className="flex items-start gap-3 p-4">
            <DoorOpen aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary" />
            <div>
              <h3 className="text-base">Visite uma sala</h3>
              <p className="mt-1 text-muted-foreground">
                Abra <strong className="text-foreground">Salas</strong> na barra inferior e
                selecione <strong className="text-foreground">Ir</strong> ao lado da área desejada.
              </p>
            </div>
          </section>
          <section className="flex items-start gap-3 p-4">
            <MessageSquare aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary" />
            <div>
              <h3 className="text-base">Encontre sua equipe</h3>
              <p className="mt-1 text-muted-foreground">
                Abra <strong className="text-foreground">Pessoas</strong> para ver quem está online
                e <strong className="text-foreground">Chat</strong> para ler e enviar mensagens.
              </p>
            </div>
          </section>
          <section className="flex items-start gap-3 p-4">
            <Keyboard aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary" />
            <div>
              <h3 className="text-base">Navegue no mapa 3D</h3>
              <p className="mt-1 text-muted-foreground">
                Use <kbd>WASD</kbd> ou as setas para andar. Perto de uma estação, pressione{" "}
                <kbd>E</kbd> ou <kbd>Espaço</kbd> para abrir e <kbd>Esc</kbd> para fechar.
              </p>
              <p className="mt-2 text-muted-foreground">
                <kbd>+</kbd> e <kbd>−</kbd> ajustam o zoom, <kbd>C</kbd> recentraliza e <kbd>M</kbd>{" "}
                enquadra a planta.
              </p>
            </div>
          </section>
        </div>

        <div className="grid gap-2 sm:flex sm:items-center sm:justify-between">
          <p className="text-xs text-muted-foreground">Você pode reabrir o guia em ? Ajuda.</p>
          <DialogClose asChild>
            <Button type="button" className="min-h-10 justify-self-end rounded-full">
              Entendi
            </Button>
          </DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}
