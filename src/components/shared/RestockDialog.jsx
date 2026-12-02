import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { PackagePlus } from "lucide-react";
import { restockInventoryItem } from "../../lib/api.js";
import { Alert } from "../ui/alert.jsx";
import { Button } from "../ui/button.jsx";
import { Dialog } from "../ui/dialog.jsx";
import { Input } from "../ui/input.jsx";
import { Label } from "../ui/label.jsx";

export function RestockDialog({ item, onClose, onSuccess }) {
  const { t } = useTranslation();
  const [quantity, setQuantity] = useState("50");
  const [batchNumber, setBatchNumber] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (item) {
      setQuantity("50");
      setBatchNumber(item.batchNumber || "");
      setExpiryDate(item.expiryDate || "");
      setError(null);
    }
  }, [item]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!item) return;
    setSaving(true);
    setError(null);
    try {
      const res = await restockInventoryItem(item._id, {
        quantity: Number(quantity),
        batchNumber: batchNumber.trim() || undefined,
        expiryDate: expiryDate || undefined,
      });
      onSuccess?.(res.data);
      onClose?.();
    } catch (err) {
      setError(err.message || "Failed to restock medicine.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={Boolean(item)}
      onOpenChange={(open) => !open && onClose?.()}
      title={`${t("inventory.restock_title")}: ${item?.name || item?.medicineName || ""}`}
      description={
        item
          ? `Current stock: ${item.stockQuantity ?? item.currentStock ?? 0} ${item.unit || "units"} · ${item.shelfLocation || "General Shelf"}`
          : ""
      }
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            {t("common.cancel")}
          </Button>
          <Button
            type="submit"
            form="restock-medicine-form"
            disabled={saving || !quantity}
          >
            <PackagePlus className="h-4 w-4" />
            {saving ? t("common.loading") : t("inventory.restock_confirm")}
          </Button>
        </>
      }
    >
      <form id="restock-medicine-form" onSubmit={handleSubmit} className="space-y-4">
        {error && <Alert variant="destructive" message={error} />}

        <div className="space-y-1.5">
          <Label htmlFor="restock-qty-input" required>
            {t("inventory.restock_qty")}
          </Label>
          <Input
            id="restock-qty-input"
            type="number"
            min="1"
            step="1"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            required
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="restock-batch-input">Batch Number</Label>
            <Input
              id="restock-batch-input"
              value={batchNumber}
              onChange={(e) => setBatchNumber(e.target.value)}
              placeholder="e.g. BATCH-A2"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="restock-expiry-input">Expiry Date</Label>
            <Input
              id="restock-expiry-input"
              type="date"
              value={expiryDate}
              onChange={(e) => setExpiryDate(e.target.value)}
            />
          </div>
        </div>
      </form>
    </Dialog>
  );
}
