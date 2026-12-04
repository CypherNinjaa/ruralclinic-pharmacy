// 5 demo prescriptions, created through the real API so stock, records and alerts stay consistent.
// Runs once, only when there are no prescriptions yet.
const DEMO = [
  {
    daysAgo: 4,
    rx: {
      prescriptionId: "DEMO-RX-001",
      patientName: "Ramesh Kumar",
      patientAge: 42,
      patientId: "PT-1001",
      doctorName: "Dr. Anita Sharma",
      clinicName: "Demo Rural Clinic",
      diagnosis: "Viral fever with dehydration",
      items: [
        {
          medicineName: "Paracetamol",
          dosage: 500,
          dosageUnit: "mg",
          quantity: 10,
          frequency: "Three times a day",
          duration: "3 days",
          instructions: "After food",
        },
        {
          medicineName: "ORS",
          dosage: 21,
          dosageUnit: "g",
          quantity: 5,
          frequency: "After each loose stool",
          duration: "2 days",
        },
      ],
    },
    dispense: true,
  },
  {
    daysAgo: 3,
    rx: {
      prescriptionId: "DEMO-RX-002",
      patientName: "Lakshmi Devi",
      patientAge: 35,
      patientId: "PT-1002",
      doctorName: "Dr. Anita Sharma",
      clinicName: "Demo Rural Clinic",
      diagnosis: "Throat infection",
      items: [
        {
          medicineName: "Amoxicillin",
          dosage: 500,
          dosageUnit: "mg",
          quantity: 3,
          frequency: "Twice a day",
          duration: "5 days",
        },
        {
          medicineName: "Cetirizine",
          dosage: 10,
          dosageUnit: "mg",
          quantity: 5,
          frequency: "Once at night",
          duration: "5 days",
        },
      ],
    },
    dispense: true,
  },
  {
    daysAgo: 1,
    rx: {
      prescriptionId: "DEMO-RX-003",
      patientName: "Suresh Patel",
      patientAge: 58,
      patientId: "PT-1003",
      doctorName: "Dr. Vikram Rao",
      clinicName: "Demo Rural Clinic",
      diagnosis: "Type 2 diabetes, hypertension",
      items: [
        {
          medicineName: "Metformin",
          dosage: 500,
          dosageUnit: "mg",
          quantity: 60,
          frequency: "Twice a day",
          duration: "30 days",
        },
        {
          medicineName: "Amlodipine",
          dosage: 5,
          dosageUnit: "mg",
          quantity: 30,
          frequency: "Once a day",
          duration: "30 days",
        },
      ],
    },
    match: true,
  },
  {
    daysAgo: 2,
    rx: {
      prescriptionId: "DEMO-RX-004",
      patientName: "Priya Reddy",
      patientAge: 29,
      patientId: "PT-1004",
      doctorName: "Dr. Vikram Rao",
      clinicName: "Demo Rural Clinic",
      diagnosis: "Acid reflux",
      items: [
        {
          medicineName: "Omeprazole",
          dosage: 20,
          dosageUnit: "mg",
          quantity: 14,
          frequency: "Once before breakfast",
          duration: "14 days",
        },
      ],
    },
  },
  {
    daysAgo: 0,
    rx: {
      prescriptionId: "DEMO-RX-005",
      patientName: "Mohan Singh",
      patientAge: 9,
      patientId: "PT-1005",
      doctorName: "Dr. Anita Sharma",
      clinicName: "Demo Rural Clinic",
      diagnosis: "Wheezing, chest infection",
      items: [
        {
          medicineName: "Salbutamol Syrup",
          dosage: 2,
          dosageUnit: "ml",
          quantity: 1,
          frequency: "Three times a day",
          duration: "5 days",
        },
        {
          medicineName: "Azithromycin",
          dosage: 500,
          dosageUnit: "mg",
          quantity: 3,
          frequency: "Once a day",
          duration: "3 days",
        },
      ],
    },
  },
];

export async function seedDemo(api, token = null) {
  const call = async (path, method = "GET", body) => {
    const headers = { "Content-Type": "application/json" };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(api + path, {
      method,
      headers,
      body: body && JSON.stringify(body),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(`${method} ${path}: ${json.message}`);
    return json.data;
  };
  const day = (n) =>
    new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);

  for (const d of DEMO) {
    const id = d.rx.prescriptionId;
    await call("/prescriptions", "POST", {
      ...d.rx,
      prescribedAt: day(d.daysAgo),
      windowOpenedAt: new Date(Date.now() - d.daysAgo * 86400000).toISOString(),
      status: "pending",
      notes: "Demo data",
    });
    if (!d.match && !d.dispense) continue;
    const match = await call(`/prescriptions/${id}/match`, "POST", {
      overrideWindow: true,
    });
    if (!d.dispense) continue;
    await call(`/prescriptions/${id}/dispense`, "POST", {
      staffId: "STAFF-01",
      overrideWindow: true,
      itemDecisions: match.matchedItems.map((m, index) => ({
        index,
        prescriptionItemName: m.prescriptionItem.medicineName,
        matchedMedicineName: m.matchedMedicineName,
        matchType: m.matchType,
        decision: m.matchType === "unmatched" ? "skipped" : "confirmed",
        flagReason: null,
      })),
    });
  }
  console.log(`Seeded ${DEMO.length} demo prescriptions`);
}
