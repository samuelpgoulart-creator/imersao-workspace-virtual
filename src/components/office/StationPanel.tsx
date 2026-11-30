import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { stationDetails } from "./station-content";

export function StationPanel({ stationKey, label, onClose, onRestoreFocus, agent }: { stationKey: string; label: string; onClose: () => void; onRestoreFocus: () => void; agent: ReactNode }) {
  const d = stationDetails(stationKey);
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-h-[90dvh] w-[calc(100%-1rem)] max-w-2xl overflow-y-auto" onCloseAutoFocus={(e) => { e.preventDefault(); onRestoreFocus(); }}>
        <DialogTitle className="pr-7">{label}</DialogTitle>
        <DialogDescription>{d.summary}</DialogDescription>
        {d.state && <p className="text-sm">{d.state}</p>}
        <p className="text-sm text-muted-foreground">{d.detail}</p>
        {stationKey === "agent-projects" && agent}
        <Button variant="outline" onClick={onClose}>Fechar estação</Button>
      </DialogContent>
    </Dialog>
  );
}
