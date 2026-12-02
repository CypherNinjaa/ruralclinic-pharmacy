import { useEffect, useState } from "react";
import { Contrast, Type } from "lucide-react";
import { Button } from "../ui/button.jsx";
import { Dialog } from "../ui/dialog.jsx";
import { Switch } from "../ui/switch.jsx";

export function AccessibilityDialog({ open, onOpenChange }) {
  const [largeText, setLargeText] = useState(
    () => localStorage.getItem("accessibility_large_text") === "true",
  );
  const [highContrast, setHighContrast] = useState(
    () => localStorage.getItem("accessibility_high_contrast") === "true",
  );

  useEffect(() => {
    document.body.classList.toggle("large-text-mode", largeText);
    localStorage.setItem("accessibility_large_text", String(largeText));
  }, [largeText]);

  useEffect(() => {
    document.body.classList.toggle("high-contrast-mode", highContrast);
    localStorage.setItem("accessibility_high_contrast", String(highContrast));
  }, [highContrast]);

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Accessibility Preferences"
      description="Adjust typography sizing and visual contrast for clinic lighting and field devices."
      footer={
        <Button onClick={() => onOpenChange(false)}>Done</Button>
      }
    >
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-4 rounded-xl border border-border bg-muted/35 p-4">
          <div className="flex items-start gap-3">
            <Type className="mt-0.5 h-5 w-5 text-primary" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-foreground">
                Large-Text Mode
              </p>
              <p className="text-xs text-muted-foreground">
                Increases body, heading, and form input text size across all screens.
              </p>
            </div>
          </div>
          <Switch
            id="toggle-large-text"
            checked={largeText}
            onCheckedChange={setLargeText}
            aria-label="Toggle large-text mode"
          />
        </div>

        <div className="flex items-center justify-between gap-4 rounded-xl border border-border bg-muted/35 p-4">
          <div className="flex items-start gap-3">
            <Contrast
              className="mt-0.5 h-5 w-5 text-primary"
              aria-hidden="true"
            />
            <div>
              <p className="text-sm font-semibold text-foreground">
                High-Contrast Mode
              </p>
              <p className="text-xs text-muted-foreground">
                Switches to stark dark surfaces, bright borders, and high-visibility highlights.
              </p>
            </div>
          </div>
          <Switch
            id="toggle-high-contrast"
            checked={highContrast}
            onCheckedChange={setHighContrast}
            aria-label="Toggle high-contrast mode"
          />
        </div>
      </div>
    </Dialog>
  );
}
