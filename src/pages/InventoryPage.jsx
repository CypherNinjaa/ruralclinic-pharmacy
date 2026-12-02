import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Check,
  Edit3,
  PackagePlus,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import {
  addInventoryItem,
  deleteInventoryItem,
  listInventory,
  updateReorderThreshold,
} from "../lib/api.js";
import { formatMonthYear } from "../lib/utils.js";
import { validateNewMedicine } from "../lib/validation.js";
import { EmptyState } from "../components/shared/EmptyState.jsx";
import { LoadingSkeleton } from "../components/shared/LoadingSkeleton.jsx";
import { PageHeader } from "../components/shared/PageHeader.jsx";
import { RestockDialog } from "../components/shared/RestockDialog.jsx";
import { StatusBadge } from "../components/shared/StatusBadge.jsx";
import { StockLevelBar } from "../components/shared/StockLevelBar.jsx";
import { Alert } from "../components/ui/alert.jsx";
import { Badge } from "../components/ui/badge.jsx";
import { Button } from "../components/ui/button.jsx";
import { Card, CardContent } from "../components/ui/card.jsx";
import { Dialog } from "../components/ui/dialog.jsx";
import { Input } from "../components/ui/input.jsx";
import { Label } from "../components/ui/label.jsx";
import { Select } from "../components/ui/select.jsx";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../components/ui/table.jsx";
import { TabsList, TabsTrigger } from "../components/ui/tabs.jsx";

const blankMedicine = () => ({
  name: "",
  genericName: "",
  category: "General",
  dosageForm: "tablet",
  strength: "",
  stockQuantity: "50",
  reorderThreshold: "10",
  unit: "units",
  shelfLocation: "",
  batchNumber: "",
  expiryDate: "2027-12-31",
});

export function InventoryPage({ onInventoryChanged }) {
  const { t } = useTranslation();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filterMode, setFilterMode] = useState("all");
  const [banner, setBanner] = useState(null);

  const [editingId, setEditingId] = useState(null);
  const [thresholdDraft, setThresholdDraft] = useState("");
  const [savingThreshold, setSavingThreshold] = useState(false);

  const [restockTarget, setRestockTarget] = useState(null);
  const [addOpen, setAddOpen] = useState(false);
  const [addForm, setAddForm] = useState(blankMedicine);
  const [addErrors, setAddErrors] = useState({});
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await listInventory({ limit: 200 });
      setItems(res.data || []);
    } catch (err) {
      setBanner({ variant: "destructive", text: err.message });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const notify = (variant, text) => {
    setBanner({ variant, text });
    setTimeout(() => setBanner(null), 4000);
  };

  const handleSaveThreshold = async (id) => {
    if (thresholdDraft === "" || Number.isNaN(Number(thresholdDraft))) return;
    setSavingThreshold(true);
    try {
      await updateReorderThreshold(id, Number(thresholdDraft));
      setEditingId(null);
      notify("success", "Reorder threshold updated.");
      await load();
      onInventoryChanged?.();
    } catch (err) {
      notify("destructive", err.message || "Failed to update threshold.");
    } finally {
      setSavingThreshold(false);
    }
  };

  const handleAddMedicine = async (e) => {
    e.preventDefault();
    const errs = validateNewMedicine(addForm);
    if (Object.keys(errs).length > 0) {
      setAddErrors(errs);
      return;
    }
    setAdding(true);
    setAddErrors({});
    try {
      await addInventoryItem({
        ...addForm,
        stockQuantity: Number(addForm.stockQuantity),
        reorderThreshold: Number(addForm.reorderThreshold),
      });
      setAddOpen(false);
      setAddForm(blankMedicine());
      notify("success", `${addForm.name} added to inventory.`);
      await load();
      onInventoryChanged?.();
    } catch (err) {
      if (err.errors?.length) {
        const mapped = {};
        err.errors.forEach(({ field, message }) => {
          mapped[field] = message;
        });
        setAddErrors(mapped);
      } else {
        setAddErrors({ _general: err.message });
      }
    } finally {
      setAdding(false);
    }
  };

  const handleDelete = async (item) => {
    try {
      await deleteInventoryItem(item._id);
      notify("info", `Removed ${item.name} from inventory.`);
      await load();
      onInventoryChanged?.();
    } catch (err) {
      notify("destructive", err.message || "Failed to delete item.");
    }
  };

  const filtered = items.filter((item) => {
    const threshold = item.reorderThreshold ?? 10;
    const isOut = item.stockQuantity === 0;
    const isLow = item.stockQuantity <= threshold;
    if (filterMode === "low" && (!isLow || isOut)) return false;
    if (filterMode === "out" && !isOut) return false;

    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      item.name?.toLowerCase().includes(q) ||
      item.genericName?.toLowerCase().includes(q) ||
      item.category?.toLowerCase().includes(q) ||
      item.shelfLocation?.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("inventory.title")}
        subtitle={t("inventory.subtitle")}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={load} disabled={loading}>
              <RefreshCw
                className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
              />
              {t("common.refresh")}
            </Button>
            <Button size="sm" onClick={() => setAddOpen(true)}>
              <Plus className="h-4 w-4" />
              {t("inventory.add_btn")}
            </Button>
          </>
        }
      />

      {/* Clean framed clinic shelf strip */}
      <Card className="overflow-hidden">
        <div className="flex flex-col sm:flex-row">
          <div className="flex-1 p-5 flex flex-col justify-center gap-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary" className="font-mono">
                {items.length} medicines tracked
              </Badge>
              <Badge variant="warning" className="font-mono">
                {
                  items.filter(
                    (i) =>
                      i.stockQuantity > 0 &&
                      i.stockQuantity <= (i.reorderThreshold ?? 10),
                  ).length
                }{" "}
                low
              </Badge>
              <Badge variant="destructive" className="font-mono">
                {items.filter((i) => i.stockQuantity === 0).length} out
              </Badge>
            </div>
            <p className="text-sm text-muted-foreground">
              Restocking above reorder level automatically resolves active low-stock alerts.
            </p>
          </div>
          <img
            src="/medicine-inventory-banner.jpg"
            alt="Medicine shelf inventory"
            className="h-28 w-full object-cover sm:h-auto sm:w-56 border-t sm:border-t-0 sm:border-l border-border"
          />
        </div>
      </Card>

      {banner && <Alert variant={banner.variant} message={banner.text} />}

      <Card>
        <CardContent className="pt-5 space-y-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search medicine, generic, category, or shelf…"
                className="pl-9"
              />
            </div>

            <TabsList>
              <TabsTrigger
                active={filterMode === "all"}
                onClick={() => setFilterMode("all")}
              >
                {t("inventory.filters.all")}
              </TabsTrigger>
              <TabsTrigger
                active={filterMode === "low"}
                onClick={() => setFilterMode("low")}
              >
                {t("inventory.filters.low")}
              </TabsTrigger>
              <TabsTrigger
                active={filterMode === "out"}
                onClick={() => setFilterMode("out")}
              >
                {t("inventory.filters.out")}
              </TabsTrigger>
            </TabsList>
          </div>

          {loading ? (
            <LoadingSkeleton rows={5} />
          ) : filtered.length === 0 ? (
            <EmptyState
              title="No matching medicines"
              description="Try clearing the search filter or add a new medicine to clinic stock."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("inventory.cols.medicine")}</TableHead>
                  <TableHead>{t("inventory.cols.category_form")}</TableHead>
                  <TableHead>{t("inventory.cols.stock")}</TableHead>
                  <TableHead>{t("inventory.cols.reorder")}</TableHead>
                  <TableHead>{t("inventory.cols.shelf_batch")}</TableHead>
                  <TableHead>{t("inventory.cols.expiry")}</TableHead>
                  <TableHead className="text-right">
                    {t("inventory.cols.actions")}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((item) => {
                  const threshold = item.reorderThreshold ?? 10;
                  const isOut = item.stockQuantity === 0;
                  const isLow = item.stockQuantity <= threshold;
                  const editing = editingId === item._id;

                  return (
                    <TableRow key={item._id}>
                      <TableCell>
                        <p className="font-semibold text-foreground">
                          {item.name}
                          {item.strength ? (
                            <span className="ml-1.5 font-mono text-xs font-normal text-muted-foreground">
                              {item.strength}
                            </span>
                          ) : null}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {item.genericName || "—"}
                        </p>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant="secondary">
                            {item.category || "General"}
                          </Badge>
                          <span className="text-xs capitalize text-muted-foreground">
                            {item.dosageForm || "tablet"}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="min-w-[160px]">
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="whitespace-nowrap font-mono text-sm font-semibold tabular-nums">
                              {item.stockQuantity} {item.unit || "units"}
                            </span>
                            <StatusBadge
                              status={
                                isOut
                                  ? "out_of_stock"
                                  : isLow
                                    ? "low_stock"
                                    : "healthy"
                              }
                            />
                          </div>
                          <StockLevelBar
                            current={item.stockQuantity}
                            reorder={threshold}
                          />
                        </div>
                      </TableCell>
                      <TableCell>
                        {editing ? (
                          <div className="flex items-center gap-1.5">
                            <Input
                              type="number"
                              min="0"
                              value={thresholdDraft}
                              onChange={(e) =>
                                setThresholdDraft(e.target.value)
                              }
                              className="h-8 w-20 font-mono"
                            />
                            <Button
                              size="icon-sm"
                              onClick={() => handleSaveThreshold(item._id)}
                              disabled={savingThreshold}
                              aria-label="Save threshold"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              size="icon-sm"
                              variant="outline"
                              onClick={() => setEditingId(null)}
                              aria-label="Cancel threshold edit"
                            >
                              <X className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        ) : (
                          <span className="font-mono text-sm tabular-nums">
                            {threshold} {item.unit || "units"}
                          </span>
                        )}
                      </TableCell>
                      <TableCell>
                        <p className="font-mono text-xs font-medium text-foreground">
                          {item.shelfLocation || "—"}
                        </p>
                        <p className="font-mono text-[11px] text-muted-foreground">
                          {item.batchNumber || "No batch"}
                        </p>
                      </TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {formatMonthYear(item.expiryDate)}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setRestockTarget(item)}
                          >
                            <PackagePlus className="h-3.5 w-3.5" />
                            {t("inventory.restock_btn")}
                          </Button>
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            title={t("inventory.edit_level")}
                            onClick={() => {
                              setEditingId(item._id);
                              setThresholdDraft(String(threshold));
                            }}
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            title={t("common.delete")}
                            onClick={() => handleDelete(item)}
                            className="text-destructive hover:bg-red-50 hover:text-destructive"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <RestockDialog
        item={restockTarget}
        onClose={() => setRestockTarget(null)}
        onSuccess={async () => {
          notify("success", "Stock restocked and alerts updated.");
          await load();
          onInventoryChanged?.();
        }}
      />

      <Dialog
        open={addOpen}
        onOpenChange={setAddOpen}
        title={t("inventory.add_btn")}
        description="Register a new medicine stock batch in the clinic pharmacy."
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setAddOpen(false)}
              disabled={adding}
            >
              {t("common.cancel")}
            </Button>
            <Button type="submit" form="add-medicine-form" disabled={adding}>
              <Plus className="h-4 w-4" />
              {adding ? t("common.loading") : t("common.save")}
            </Button>
          </>
        }
      >
        <form
          id="add-medicine-form"
          onSubmit={handleAddMedicine}
          className="grid grid-cols-1 gap-3 sm:grid-cols-2"
        >
          {addErrors._general && (
            <Alert
              variant="destructive"
              message={addErrors._general}
              className="sm:col-span-2"
            />
          )}

          <div className="space-y-1.5">
            <Label htmlFor="add-med-name" required>
              Medicine Name
            </Label>
            <Input
              id="add-med-name"
              value={addForm.name}
              onChange={(e) =>
                setAddForm((f) => ({ ...f, name: e.target.value }))
              }
              placeholder="e.g. Doxycycline"
              error={Boolean(addErrors.name)}
            />
            {addErrors.name && (
              <p className="text-xs text-destructive">{addErrors.name}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="add-med-generic">Generic Name</Label>
            <Input
              id="add-med-generic"
              value={addForm.genericName}
              onChange={(e) =>
                setAddForm((f) => ({ ...f, genericName: e.target.value }))
              }
              placeholder="e.g. Doxycycline Hyclate"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="add-med-category">Category</Label>
            <Input
              id="add-med-category"
              value={addForm.category}
              onChange={(e) =>
                setAddForm((f) => ({ ...f, category: e.target.value }))
              }
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="add-med-form">Dosage Form</Label>
            <Select
              id="add-med-form"
              value={addForm.dosageForm}
              onChange={(e) =>
                setAddForm((f) => ({
                  ...f,
                  dosageForm: e.target.value,
                  unit: e.target.value === "syrup" ? "bottles" : "units",
                }))
              }
            >
              <option value="tablet">Tablet</option>
              <option value="capsule">Capsule</option>
              <option value="syrup">Syrup</option>
              <option value="powder">Powder</option>
              <option value="injection">Injection</option>
              <option value="ointment">Ointment</option>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="add-med-strength">Strength</Label>
            <Input
              id="add-med-strength"
              value={addForm.strength}
              onChange={(e) =>
                setAddForm((f) => ({ ...f, strength: e.target.value }))
              }
              placeholder="e.g. 100mg"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="add-med-shelf">Shelf Location</Label>
            <Input
              id="add-med-shelf"
              value={addForm.shelfLocation}
              onChange={(e) =>
                setAddForm((f) => ({ ...f, shelfLocation: e.target.value }))
              }
              placeholder="e.g. Shelf D-2"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="add-med-stock" required>
              Initial Stock
            </Label>
            <Input
              id="add-med-stock"
              type="number"
              min="0"
              value={addForm.stockQuantity}
              onChange={(e) =>
                setAddForm((f) => ({ ...f, stockQuantity: e.target.value }))
              }
              error={Boolean(addErrors.stockQuantity)}
            />
            {addErrors.stockQuantity && (
              <p className="text-xs text-destructive">
                {addErrors.stockQuantity}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="add-med-reorder" required>
              Reorder Level
            </Label>
            <Input
              id="add-med-reorder"
              type="number"
              min="0"
              value={addForm.reorderThreshold}
              onChange={(e) =>
                setAddForm((f) => ({ ...f, reorderThreshold: e.target.value }))
              }
              error={Boolean(addErrors.reorderThreshold)}
            />
            {addErrors.reorderThreshold && (
              <p className="text-xs text-destructive">
                {addErrors.reorderThreshold}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="add-med-batch">Batch Number</Label>
            <Input
              id="add-med-batch"
              value={addForm.batchNumber}
              onChange={(e) =>
                setAddForm((f) => ({ ...f, batchNumber: e.target.value }))
              }
              placeholder="e.g. BATCH-D2"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="add-med-expiry">Expiry Date</Label>
            <Input
              id="add-med-expiry"
              type="date"
              value={addForm.expiryDate}
              onChange={(e) =>
                setAddForm((f) => ({ ...f, expiryDate: e.target.value }))
              }
            />
          </div>
        </form>
      </Dialog>
    </div>
  );
}
