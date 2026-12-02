import { Inventory, newId } from "./db.js";

// Sample stock so matching/dispensing can be tried out. Inserted only when inventory is empty.
const SAMPLE = [
  ["Paracetamol", "Acetaminophen", "Analgesic", "tablet", "500mg", 240, "A-1"],
  ["Amoxicillin", "Amoxicillin", "Antibiotic", "capsule", "500mg", 6, "A-2"],
  ["Ibuprofen", "Ibuprofen", "Analgesic", "tablet", "400mg", 120, "A-3"],
  [
    "Metformin",
    "Metformin Hydrochloride",
    "Antidiabetic",
    "tablet",
    "500mg",
    90,
    "B-1",
  ],
  [
    "Amlodipine",
    "Amlodipine Besylate",
    "Antihypertensive",
    "tablet",
    "5mg",
    0,
    "B-2",
  ],
  [
    "Cetirizine",
    "Cetirizine Hydrochloride",
    "Antihistamine",
    "tablet",
    "10mg",
    60,
    "B-3",
  ],
  ["Omeprazole", "Omeprazole", "Antacid", "capsule", "20mg", 8, "C-1"],
  ["ORS", "Oral Rehydration Salts", "Electrolyte", "powder", "21g", 150, "C-2"],
  ["Azithromycin", "Azithromycin", "Antibiotic", "tablet", "500mg", 30, "C-3"],
  [
    "Salbutamol Syrup",
    "Salbutamol",
    "Bronchodilator",
    "syrup",
    "2mg/5ml",
    12,
    "D-1",
  ],
];

export async function seedInventory() {
  if ((await Inventory.count()) > 0) return false;
  const createdAt = new Date().toISOString();
  for (const [
    name,
    genericName,
    category,
    dosageForm,
    strength,
    stockQuantity,
    shelf,
  ] of SAMPLE) {
    const _id = newId();
    await Inventory.save(_id, {
      _id,
      name,
      genericName,
      category,
      dosageForm,
      strength,
      stockQuantity,
      reorderThreshold: 10,
      unit: dosageForm === "syrup" ? "bottles" : "units",
      shelfLocation: `Shelf ${shelf}`,
      batchNumber: `BATCH-${shelf}`,
      expiryDate: "2027-12-31",
      createdAt,
      updatedAt: createdAt,
    });
  }
  console.log(`Seeded ${SAMPLE.length} sample inventory items`);
  return true;
}
