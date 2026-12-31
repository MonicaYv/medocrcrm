/**
 * Orders Module Workflow JavaScript
 * Handles all tabs, filters, search, metrics, popups, and order state transitions.
 */

(function () {
  'use strict';

  // Initial orders dataset matching all 12 orders from design screenshots
  const INITIAL_ORDERS = [
    {
      id: "ORD-3312",
      numericId: 3312,
      customer: {
        name: "Meera Pillai",
        avatar: "MP",
        avatarBg: "bg-[#1e4d92]",
        avatarColor: "text-white",
        area: "Powai",
        age: 29,
        gender: "Female",
        phone: "+91 98201 44521",
        address: "Building, Sambare, Vikhroli E 23 604"
      },
      medicinesSummary: "Prescribed Medicine",
      medicinesCount: 1,
      prescriptionStatus: "Clarification Needed",
      prescriptionBadgeClass: "bg-amber-100 text-amber-800 border-amber-200",
      fulfilment: "Home Delivery",
      dueSlot: "Cancelled 10:20 AM",
      dueSlotSub: "",
      amount: 260,
      paymentStatus: "Refund Pending",
      paymentMethod: "UPI",
      status: "Cancelled",
      statusBadgeClass: "bg-[#FFD7D7] text-[#FF383C] border-[#FFD7D7]",
      tab: "cancelled",
      needsAttention: true,
      attentionType: "prescription",
      attentionLabel: "1 prescription to review",
      items: [
        { name: "Prescribed Medicine (Special Dosage)", qty: "1 pack", unitPrice: 260, total: 260, batch: "BATCH-902", expiry: "10/2026" }
      ],
      rxDetails: {
        fileName: "Prescription for Meera Pillai - MPT-1004.pdf",
        doctor: "Dr. A. K. Gupta - MBBS, MD (General Medicine)",
        regNo: "MCI-49201",
        date: "22 Jul 2025",
        status: "Clarification Needed",
        notes: "Dosage frequency unclear for Tab 2. Requested clarification from prescribing doctor."
      },
      cancellationDetails: {
        cancelledAt: "22 Jul 2025 • 10:20 AM",
        cancelledBy: "System / Customer",
        reason: "Order was cancelled because prescription required clarification and was not verified before cut-off time.",
        refundStatus: "Refund Pending - ₹260.00 via UPI (Ref #REF-992101)"
      },
      paymentDetails: {
        subtotal: 240,
        delivery: 20,
        tax: 0,
        total: 260,
        status: "Refund Pending",
        method: "UPI",
        transactionId: "UPI-REF-992101-CANCEL"
      },
      activity: [
        { title: "Order Cancelled & Refund Initiated", time: "22 Jul 2025 • 10:20 AM", status: "cancelled" },
        { title: "Prescription clarification requested", time: "22 Jul 2025 • 09:40 AM", status: "pending" },
        { title: "Order placed by customer", time: "22 Jul 2025 • 09:15 AM", status: "completed" }
      ]
    },
    {
      id: "ORD-3311",
      numericId: 3311,
      customer: {
        name: "Rahul Verma",
        avatar: "RV",
        avatarBg: "bg-blue-600",
        avatarColor: "text-white",
        area: "Powai",
        age: 34,
        gender: "Male",
        phone: "+91 98192 77312",
        address: "B-204, Raheja Nest, Chandivali, Powai"
      },
      medicinesSummary: "Multivitamin Complex + Zinc 50mg",
      medicinesCount: 2,
      prescriptionStatus: "Not Required",
      prescriptionBadgeClass: "bg-gray-100 text-gray-500",
      fulfilment: "Home Delivery",
      dueSlot: "Collected 11:15 AM",
      dueSlotSub: "",
      amount: 560,
      paymentStatus: "Paid",
      paymentMethod: "Card",
      status: "Collected",
      statusBadgeClass: "bg-emerald-100 text-emerald-800 border-emerald-200",
      tab: "completed",
      needsAttention: false,
      items: [
        { name: "Multivitamin Complex", qty: "1 bottle (60 tabs)", unitPrice: 380, total: 380, batch: "MVC-8821", expiry: "04/2027", stockLeft: 64 },
        { name: "Zinc 50mg Tablets", qty: "1 bottle (30 tabs)", unitPrice: 180, total: 180, batch: "ZN-5510", expiry: "11/2026", stockLeft: 82 }
      ],
      paymentDetails: {
        subtotal: 560,
        delivery: 0,
        tax: 0,
        total: 560,
        status: "Paid",
        method: "Credit Card (ending 4092)",
        transactionId: "TXN-CC-8829104"
      },
      invoice: {
        invoiceNo: "INV-2025-0722-3311",
        date: "22 Jul 2025",
        subtotal: 560,
        cgst: 14.00,
        sgst: 14.00,
        total: 560.00
      },
      activity: [
        { title: "Order collected by customer", time: "22 Jul 2025 • 11:15 AM", status: "completed" },
        { title: "Order ready at pharmacy store", time: "22 Jul 2025 • 10:45 AM", status: "completed" },
        { title: "Packing completed", time: "22 Jul 2025 • 10:30 AM", status: "completed" },
        { title: "Order placed & paid", time: "22 Jul 2025 • 10:00 AM", status: "completed" }
      ]
    },
    {
      id: "ORD-3310",
      numericId: 3310,
      customer: {
        name: "Anjali Rao",
        avatar: "AR",
        avatarBg: "bg-rose-500",
        avatarColor: "text-white",
        area: "Andheri East",
        age: 42,
        gender: "Female",
        phone: "+91 98205 11984",
        address: "Flat 402, Lotus Grandeur, Veera Desai Road, Andheri East"
      },
      medicinesSummary: "Crocin 650mg + Augmentin 625mg",
      medicinesCount: 2,
      prescriptionStatus: "Verified",
      prescriptionBadgeClass: "bg-emerald-100 text-emerald-800 border-emerald-200",
      fulfilment: "Home Delivery",
      dueSlot: "Delivered 11:40 AM",
      dueSlotSub: "",
      amount: 380,
      paymentStatus: "Paid",
      paymentMethod: "UPI",
      status: "Delivered",
      statusBadgeClass: "bg-emerald-100 text-emerald-800 border-emerald-200",
      tab: "completed",
      needsAttention: false,
      items: [
        { name: "Crocin 650mg Tablet", qty: "1 strip (15 tabs)", unitPrice: 180, total: 180, batch: "B-4921", expiry: "12/2026", stockLeft: 120 },
        { name: "Augmentin 625mg Duo", qty: "1 strip (6 tabs)", unitPrice: 200, total: 200, batch: "AUG-881", expiry: "08/2026", stockLeft: 45 }
      ],
      rxDetails: {
        fileName: "Prescription for Anjali Rao - MPT-1003.pdf",
        doctor: "Dr. Sunita Deshmukh - MD (Internal Medicine)",
        regNo: "MCI-71822",
        date: "21 Jul 2025",
        status: "Verified",
        notes: "Prescription verified on 22 Jul 2025 10:05 AM"
      },
      paymentDetails: {
        subtotal: 380,
        delivery: 0,
        tax: 0,
        total: 380,
        status: "Paid",
        method: "UPI (Google Pay)",
        transactionId: "UPI-492019385012"
      },
      invoice: {
        invoiceNo: "INV-2025-0722-3310",
        date: "22 Jul 2025",
        subtotal: 380,
        cgst: 9.50,
        sgst: 9.50,
        total: 380.00
      },
      activity: [
        { title: "Delivered to customer address", time: "22 Jul 2025 • 11:40 AM", status: "completed" },
        { title: "Out for delivery with rider", time: "22 Jul 2025 • 11:15 AM", status: "completed" },
        { title: "Order packed & marked ready", time: "22 Jul 2025 • 10:50 AM", status: "completed" },
        { title: "Prescription verified", time: "22 Jul 2025 • 10:05 AM", status: "completed" },
        { title: "Order received", time: "22 Jul 2025 • 09:55 AM", status: "completed" }
      ]
    },
    {
      id: "ORD-3309",
      numericId: 3309,
      customer: {
        name: "Sneha Patil",
        avatar: "SP",
        avatarBg: "bg-emerald-600",
        avatarColor: "text-white",
        area: "Kurla",
        age: 26,
        gender: "Female",
        phone: "+91 97692 88410",
        address: "Room 12, Ganesh Chawl, Pipeline Road, Kurla West"
      },
      medicinesSummary: "Pantoprazole 40mg + Cremaffin 200ml",
      medicinesCount: 2,
      prescriptionStatus: "Verified",
      prescriptionBadgeClass: "bg-emerald-100 text-emerald-800 border-emerald-200",
      fulfilment: "Home Delivery",
      dueSlot: "Due 12:30 PM",
      dueSlotSub: "20m late",
      dueSlotSubClass: "text-red-500 font-semibold",
      amount: 180,
      paymentStatus: "COD",
      paymentMethod: "COD",
      status: "Out for Delivery",
      statusBadgeClass: "bg-purple-100 text-purple-800 border-purple-200",
      hasAlert: true,
      tab: "out_for_delivery",
      needsAttention: true,
      attentionType: "delayed",
      attentionLabel: "1 delayed delivery",
      items: [
        { name: "Pantoprazole 40mg", qty: "1 strip (10 tabs)", unitPrice: 85, total: 85, batch: "PAN-1092", expiry: "09/2026" },
        { name: "Cremaffin Syrup 200ml", qty: "1 bottle", unitPrice: 95, total: 95, batch: "CRF-338", expiry: "03/2027" }
      ],
      deliveryDetails: {
        partner: "Shadowfax Express",
        rider: "Ramesh Patel",
        phone: "+91 98201 99123",
        status: "In Transit (Delayed due to traffic on LBS Marg)",
        eta: "12:50 PM",
        trackingId: "SHDW-9921820",
        destination: "Pipeline Road, Kurla West"
      },
      paymentDetails: {
        subtotal: 180,
        delivery: 0,
        tax: 0,
        total: 180,
        status: "Cash On Delivery (To collect ₹180)",
        method: "COD",
        transactionId: "Pending Collection"
      },
      activity: [
        { title: "Rider reported traffic delay (20 mins)", time: "22 Jul 2025 • 12:25 PM", status: "warning" },
        { title: "Dispatched & out for delivery", time: "22 Jul 2025 • 12:05 PM", status: "completed" },
        { title: "Order packed & ready for handover", time: "22 Jul 2025 • 11:45 AM", status: "completed" },
        { title: "Prescription verified", time: "22 Jul 2025 • 11:20 AM", status: "completed" }
      ]
    },
    {
      id: "ORD-3308",
      numericId: 3308,
      customer: {
        name: "Kavitha Nair",
        avatar: "KN",
        avatarBg: "bg-amber-500",
        avatarColor: "text-white",
        area: "Chembur",
        age: 38,
        gender: "Female",
        phone: "+91 98218 66201",
        address: "103, Sai Krupa CHS, Tilak Nagar, Chembur"
      },
      medicinesSummary: "Cetirizine 10mg + Montair LC",
      medicinesCount: 2,
      prescriptionStatus: "Verified",
      prescriptionBadgeClass: "bg-emerald-100 text-emerald-800 border-emerald-200",
      fulfilment: "Home Delivery",
      dueSlot: "ETA 1:20 PM",
      dueSlotSub: "",
      amount: 240,
      paymentStatus: "Paid",
      paymentMethod: "UPI",
      status: "Out for Delivery",
      statusBadgeClass: "bg-purple-100 text-purple-800 border-purple-200",
      tab: "out_for_delivery",
      needsAttention: false,
      items: [
        { name: "Cetirizine 10mg", qty: "1 strip (10 tabs)", unitPrice: 40, total: 40, batch: "CET-201", expiry: "01/2027" },
        { name: "Montair LC Tablets", qty: "1 strip (10 tabs)", unitPrice: 200, total: 200, batch: "MLC-990", expiry: "05/2026" }
      ],
      deliveryDetails: {
        partner: "Medoc Quick Courier",
        rider: "Deepak Shinde",
        phone: "+91 98199 44321",
        status: "In Transit (On schedule)",
        eta: "1:20 PM",
        trackingId: "MDQ-102938",
        destination: "Tilak Nagar, Chembur"
      },
      paymentDetails: {
        subtotal: 240,
        delivery: 0,
        tax: 0,
        total: 240,
        status: "Paid",
        method: "UPI (PhonePe)",
        transactionId: "UPI-PHN-88271039"
      },
      activity: [
        { title: "Rider picked up package", time: "22 Jul 2025 • 12:45 PM", status: "completed" },
        { title: "Order packed & marked ready", time: "22 Jul 2025 • 12:30 PM", status: "completed" },
        { title: "Prescription verified", time: "22 Jul 2025 • 12:10 PM", status: "completed" }
      ]
    },
    {
      id: "ORD-3307",
      numericId: 3307,
      customer: {
        name: "Vijay Mehta",
        avatar: "VM",
        avatarBg: "bg-cyan-600",
        avatarColor: "text-white",
        area: "Santacruz",
        age: 51,
        gender: "Male",
        phone: "+91 98202 33419",
        address: "Store Pickup: Medoc Pharmacy - Andheri East Branch"
      },
      medicinesSummary: "Amlodipine 5mg + Losartan 50mg",
      medicinesCount: 2,
      prescriptionStatus: "Verified",
      prescriptionBadgeClass: "bg-emerald-100 text-emerald-800 border-emerald-200",
      fulfilment: "Store Pickup",
      dueSlot: "Courier pickup 1:15 PM",
      dueSlotSub: "",
      amount: 200,
      paymentStatus: "Pay at Pickup",
      paymentMethod: "Pay at Pickup",
      status: "Ready",
      statusBadgeClass: "bg-cyan-100 text-cyan-800 border-cyan-200",
      tab: "ready",
      needsAttention: false,
      pickupCode: "8419",
      items: [
        { name: "Amlodipine 5mg", qty: "1 strip (15 tabs)", unitPrice: 75, total: 75, batch: "AML-441", expiry: "12/2026" },
        { name: "Losartan 50mg", qty: "1 strip (10 tabs)", unitPrice: 125, total: 125, batch: "LOS-802", expiry: "07/2026" }
      ],
      paymentDetails: {
        subtotal: 200,
        delivery: 0,
        tax: 0,
        total: 200,
        status: "To collect at store counter",
        method: "Cash / UPI at Store",
        transactionId: "Pending Collection at Store"
      },
      activity: [
        { title: "Order packed & kept at Store Pickup Counter #2", time: "22 Jul 2025 • 12:50 PM", status: "completed" },
        { title: "Customer notified for pickup", time: "22 Jul 2025 • 12:51 PM", status: "completed" },
        { title: "Order verified", time: "22 Jul 2025 • 12:35 PM", status: "completed" }
      ]
    },
    {
      id: "ORD-3306",
      numericId: 3306,
      customer: {
        name: "Deepa Shah",
        avatar: "DS",
        avatarBg: "bg-pink-600",
        avatarColor: "text-white",
        area: "Vile Parle",
        age: 31,
        gender: "Female",
        phone: "+91 98210 77654",
        address: "Flat 12, Shanti Sadan, Nehru Road, Vile Parle East"
      },
      medicinesSummary: "Vitamin D3 60K IU + Calcium 500mg",
      medicinesCount: 2,
      prescriptionStatus: "Not Required",
      prescriptionBadgeClass: "bg-gray-100 text-gray-500",
      fulfilment: "Home Delivery",
      dueSlot: "Courier pickup 1:15 PM",
      dueSlotSub: "",
      amount: 220,
      paymentStatus: "Paid",
      paymentMethod: "Card",
      status: "Ready",
      statusBadgeClass: "bg-cyan-100 text-cyan-800 border-cyan-200",
      tab: "ready",
      needsAttention: false,
      items: [
        { name: "Vitamin D3 60K IU Capsules", qty: "1 strip (4 caps)", unitPrice: 110, total: 110, batch: "VD3-102", expiry: "10/2026" },
        { name: "Shelcal Calcium 500mg", qty: "1 strip (15 tabs)", unitPrice: 110, total: 110, batch: "SHL-449", expiry: "02/2027" }
      ],
      dispatchDetails: {
        assignedCourier: "Dunzo Express",
        riderName: "Sunil Kumar",
        riderPhone: "+91 98200 12345",
        trackingId: "DNZ-492019"
      },
      paymentDetails: {
        subtotal: 220,
        delivery: 0,
        tax: 0,
        total: 220,
        status: "Paid",
        method: "Debit Card",
        transactionId: "TXN-DC-7749102"
      },
      activity: [
        { title: "Order packed in tamper-proof bag", time: "22 Jul 2025 • 01:00 PM", status: "completed" },
        { title: "Courier partner Dunzo assigned", time: "22 Jul 2025 • 01:05 PM", status: "completed" }
      ]
    },
    {
      id: "ORD-3305",
      numericId: 3305,
      customer: {
        name: "Amit Kumar",
        avatar: "AK",
        avatarBg: "bg-teal-600",
        avatarColor: "text-white",
        area: "Jogeshwari",
        age: 29,
        gender: "Male",
        phone: "+91 98190 22319",
        address: "Room 401, Sai Regency, Caves Road, Jogeshwari East"
      },
      medicinesSummary: "Paracetamol 500mg + Volini Gel 50g",
      medicinesCount: 2,
      prescriptionStatus: "Verified",
      prescriptionBadgeClass: "bg-emerald-100 text-emerald-800 border-emerald-200",
      fulfilment: "Home Delivery",
      dueSlot: "Today 2:15 PM",
      dueSlotSub: "",
      amount: 220,
      paymentStatus: "Paid",
      paymentMethod: "UPI",
      status: "Packing",
      statusBadgeClass: "bg-blue-100 text-blue-800 border-blue-200",
      tab: "packing",
      needsAttention: false,
      items: [
        { name: "Paracetamol 500mg Tablets", qty: "2 strips (20 tabs)", unitPrice: 35, total: 70, shelf: "Shelf A-12", batch: "P-902", expiry: "12/2026" },
        { name: "Volini Pain Relief Gel 50g", qty: "1 tube", unitPrice: 150, total: 150, shelf: "Shelf B-04", batch: "V-114", expiry: "08/2026" }
      ],
      paymentDetails: {
        subtotal: 220,
        delivery: 0,
        tax: 0,
        total: 220,
        status: "Paid",
        method: "UPI (Paytm)",
        transactionId: "UPI-PAYTM-9910248"
      },
      activity: [
        { title: "Order moved to packing queue", time: "22 Jul 2025 • 01:10 PM", status: "completed" },
        { title: "Prescription verified by pharmacist", time: "22 Jul 2025 • 01:05 PM", status: "completed" },
        { title: "Order placed & confirmed", time: "22 Jul 2025 • 12:55 PM", status: "completed" }
      ]
    },
    {
      id: "ORD-3304",
      numericId: 3304,
      customer: {
        name: "Rajan Mehta",
        avatar: "RM",
        avatarBg: "bg-indigo-600",
        avatarColor: "text-white",
        area: "Andheri West",
        age: 47,
        gender: "Male",
        phone: "+91 98208 44102",
        address: "Flat 503, Silver Arch, JP Road, Andheri West"
      },
      medicinesSummary: "Atorva 10mg + Ecosprin 75mg",
      medicinesCount: 2,
      prescriptionStatus: "Verified",
      prescriptionBadgeClass: "bg-emerald-100 text-emerald-800 border-emerald-200",
      fulfilment: "Home Delivery",
      dueSlot: "Today 1-2 PM",
      dueSlotSub: "",
      amount: 180,
      paymentStatus: "Pay at Pickup",
      paymentMethod: "Pay at Pickup",
      status: "Packing",
      statusBadgeClass: "bg-blue-100 text-blue-800 border-blue-200",
      tab: "packing",
      needsAttention: false,
      items: [
        { name: "Atorva 10mg Tablets", qty: "1 strip (15 tabs)", unitPrice: 125, total: 125, shelf: "Shelf C-08", batch: "ATV-771", expiry: "06/2026" },
        { name: "Ecosprin 75mg Capsules", qty: "1 strip (14 caps)", unitPrice: 55, total: 55, shelf: "Shelf C-14", batch: "EC-209", expiry: "09/2026" }
      ],
      paymentDetails: {
        subtotal: 180,
        delivery: 0,
        tax: 0,
        total: 180,
        status: "Pay at Pickup",
        method: "Store counter collection",
        transactionId: "Pending Collection"
      },
      activity: [
        { title: "Packing started by staff", time: "22 Jul 2025 • 01:15 PM", status: "completed" },
        { title: "Prescription verified", time: "22 Jul 2025 • 01:00 PM", status: "completed" }
      ]
    },
    {
      id: "ORD-3303",
      numericId: 3303,
      customer: {
        name: "Priya Sharma",
        avatar: "PS",
        avatarBg: "bg-sky-600",
        avatarColor: "text-white",
        area: "Goregaon",
        age: 33,
        gender: "Female",
        phone: "+91 98331 99014",
        address: "B-12, Gokuldham, Film City Road, Goregaon East"
      },
      medicinesSummary: "Amoxicillin 500mg + Prescribed Item",
      medicinesCount: 2,
      prescriptionStatus: "Pending Review",
      prescriptionBadgeClass: "bg-amber-100 text-amber-800 border-amber-200",
      fulfilment: "Home Delivery",
      dueSlot: "Today 2:00 PM",
      dueSlotSub: "",
      amount: 420,
      paymentStatus: "COD",
      paymentMethod: "COD",
      status: "Pending",
      statusBadgeClass: "bg-amber-100 text-amber-800 border-amber-200",
      hasAlert: true,
      tab: "pending",
      needsAttention: true,
      attentionType: "prescription",
      attentionLabel: "1 prescription to review",
      items: [
        { name: "Amoxicillin 500mg Capsules", qty: "2 strips (20 caps)", unitPrice: 140, total: 280, isShortage: true, stockAvailable: 0 },
        { name: "Prescribed Item (Vitamin C 500mg)", qty: "1 strip (15 tabs)", unitPrice: 140, total: 140, isShortage: false, stockAvailable: 48 }
      ],
      rxDetails: {
        fileName: "Prescription for Priya Sharma - MPT-1001.pdf",
        doctor: "Dr. Sunita Deshmukh - MD (Internal Medicine)",
        hospital: "Apollo Clinics, Goregaon East",
        regNo: "MCI-71822",
        date: "22 Jul 2025",
        status: "Pending Review",
        itemsList: [
          "Cap Amoxicillin 500mg - 1 capsule three times daily after meals (5 days)",
          "Tab Vitamin C 500mg - 1 tablet daily after meals (15 days)"
        ]
      },
      paymentDetails: {
        subtotal: 420,
        delivery: 0,
        tax: 0,
        total: 420,
        status: "Cash On Delivery (To collect ₹420)",
        method: "COD",
        transactionId: "Pending Collection"
      },
      activity: [
        { title: "Stock shortage flagged by automated inventory check", time: "22 Jul 2025 • 01:20 PM", status: "warning" },
        { title: "Prescription uploaded & waiting for review", time: "22 Jul 2025 • 01:15 PM", status: "pending" },
        { title: "Order received", time: "22 Jul 2025 • 01:10 PM", status: "completed" }
      ]
    },
    {
      id: "ORD-3302",
      numericId: 3302,
      customer: {
        name: "Gaurav Sharma",
        avatar: "GS",
        avatarBg: "bg-yellow-500",
        avatarColor: "text-white",
        area: "Borivali",
        age: 28,
        gender: "Male",
        phone: "+91 98765 43210",
        address: "Building, Sambare, Vikhroli E 23 604"
      },
      medicinesSummary: "Metformin 500mg + Pantop 40mg",
      medicinesCount: 2,
      prescriptionStatus: "Pending Review",
      prescriptionBadgeClass: "bg-amber-100 text-amber-800 border-amber-200",
      fulfilment: "Home Delivery",
      dueSlot: "Today 1:45 PM",
      dueSlotSub: "",
      amount: 260,
      paymentStatus: "Paid",
      paymentMethod: "UPI",
      status: "Pending",
      statusBadgeClass: "bg-amber-100 text-amber-800 border-amber-200",
      hasAlert: true,
      tab: "pending",
      needsAttention: true,
      attentionType: "prescription",
      attentionLabel: "1 prescription to review",
      items: [
        { name: "Metformin 500mg", qty: "1 strip (10 tabs)", unitPrice: 140, total: 140, batch: "MTF-881", expiry: "11/2026" },
        { name: "Pantop 40mg", qty: "1 strip (10 tabs)", unitPrice: 120, total: 120, batch: "PAN-402", expiry: "04/2027" }
      ],
      rxDetails: {
        fileName: "Prescription for Gaurav Sharma - MPT-1002.pdf",
        doctor: "Dr. A. K. Gupta - MBBS, MD",
        hospital: "Apollo Clinics, Borivali West",
        regNo: "MCI-49201 / Reg #2014-08-3921",
        date: "22 Jul 2025",
        status: "Pending Review",
        itemsList: [
          "Tab Metformin 500mg - 1 tablet twice daily after meals (30 days)",
          "Cap Pantop 40mg - 1 capsule once daily before breakfast (15 days)"
        ]
      },
      paymentDetails: {
        subtotal: 260,
        delivery: 0,
        tax: 0,
        total: 260,
        status: "Paid",
        method: "UPI (Google Pay)",
        transactionId: "UPI-REF-91823791"
      },
      activity: [
        { title: "Prescription uploaded & waiting for review", time: "22 Jul 2025 • 12:46 PM", status: "pending" },
        { title: "Sample order confirmed", time: "22 Jul 2025 • 12:45 PM", status: "completed" },
        { title: "Prescription draft uploaded", time: "22 Jul 2025 • 12:44 PM", status: "completed" }
      ]
    },
    {
      id: "ORD-3301",
      numericId: 3301,
      customer: {
        name: "Monica Singh",
        avatar: "MS",
        avatarBg: "bg-emerald-500",
        avatarColor: "text-white",
        area: "Andheri East",
        age: 27,
        gender: "Female",
        phone: "+91 98204 55192",
        address: "Flat 201, Crystal Tower, Chakala, Andheri East"
      },
      medicinesSummary: "Crocin 500mg Tablet + Vitamin C 500mg",
      medicinesCount: 2,
      prescriptionStatus: "Not Required",
      prescriptionBadgeClass: "bg-gray-100 text-gray-500",
      fulfilment: "Home Delivery",
      dueSlot: "Today 1:30 PM",
      dueSlotSub: "",
      amount: 450,
      paymentStatus: "Paid",
      paymentMethod: "UPI",
      status: "Pending",
      statusBadgeClass: "bg-amber-100 text-amber-800 border-amber-200",
      tab: "pending",
      needsAttention: false,
      items: [
        { name: "Crocin 500mg Tablet", qty: "2 strips (30 tabs)", unitPrice: 150, total: 300, batch: "CR-501", expiry: "12/2026" },
        { name: "Vitamin C 500mg Chewable", qty: "1 bottle (60 tabs)", unitPrice: 150, total: 150, batch: "VTC-202", expiry: "09/2027" }
      ],
      paymentDetails: {
        subtotal: 450,
        delivery: 0,
        tax: 0,
        total: 450,
        status: "Paid",
        method: "UPI (BHIM UPI)",
        transactionId: "UPI-BHIM-771928"
      },
      activity: [
        { title: "Order received & ready to pack", time: "22 Jul 2025 • 01:10 PM", status: "completed" },
        { title: "Payment verified", time: "22 Jul 2025 • 01:09 PM", status: "completed" }
      ]
    }
  ];

  // Deep clone initial state
  let ordersList = JSON.parse(JSON.stringify(INITIAL_ORDERS));
  const localToday = new Date();
  const todayIso = `${localToday.getFullYear()}-${String(localToday.getMonth() + 1).padStart(2, '0')}-${String(localToday.getDate()).padStart(2, '0')}`;

  // State object
  const state = {
    currentTab: 'all',
    searchQuery: '',
    fulfilmentFilter: 'all',
    paymentFilter: 'all',
    prescriptionFilter: 'all',
    sortOrder: 'newest',
    needsAttentionOnly: false,
    dateRange: 'today',
    customFromDate: todayIso,
    customToDate: todayIso,
    includeRelatedRecords: false,
    currentPage: 1,
    rowsPerPage: 10,
    activeOrder: null,
    orderDetailsActiveTab: 'overview'
  };

  // Toast notification helper
  function notify(message, type = 'info') {
    if (window.toastr) {
      toastr.options = {
        closeButton: true,
        progressBar: true,
        positionClass: "toast-top-right",
        timeOut: "3500"
      };
      if (type === 'success') toastr.success(message);
      else if (type === 'warning') toastr.warning(message);
      else if (type === 'error') toastr.error(message);
      else toastr.info(message);
    } else {
      console.log(`[${type.toUpperCase()}] ${message}`);
    }
  }

  // Modal open / close helpers
  function openModal(modalId) {
    const el = document.getElementById(modalId);
    if (el) {
      el.classList.remove('hidden');
      el.classList.add('flex');
      document.body.style.overflow = 'hidden';
    }
  }

  function closeModal(modalId) {
    const el = document.getElementById(modalId);
    if (el) {
      el.classList.add('hidden');
      el.classList.remove('flex');
      if (!document.querySelector('.orders-modal-overlay:not(.hidden)')) {
        document.body.style.overflow = '';
      }
    }
  }

  // Update counts on tabs and metric cards
  function updateCounts() {
    const totalCount = ordersList.length;
    const pendingCount = ordersList.filter(o => o.tab === 'pending').length;
    const packingCount = ordersList.filter(o => o.tab === 'packing').length;
    const readyCount = ordersList.filter(o => o.tab === 'ready').length;
    const ofdCount = ordersList.filter(o => o.tab === 'out_for_delivery').length;
    const completedCount = ordersList.filter(o => o.tab === 'completed').length;
    const cancelledCount = ordersList.filter(o => o.tab === 'cancelled').length;
    const attentionCount = ordersList.filter(o => o.needsAttention).length;

    // Tabs counters
    setTxt('tab-count-all', totalCount);
    setTxt('tab-count-pending', pendingCount);
    setTxt('tab-count-packing', packingCount);
    setTxt('tab-count-ready', readyCount);
    setTxt('tab-count-out-for-delivery', ofdCount);
    setTxt('tab-count-completed', completedCount);
    setTxt('tab-count-cancelled', cancelledCount);
    setTxt('attention-count-badge', attentionCount);

    // Metric cards
    setTxt('metric-total-orders', totalCount);
    setTxt('metric-to-prepare', pendingCount + packingCount);
    setTxt('metric-to-prepare-sub', `${pendingCount} Pending • ${packingCount} Packing`);
    setTxt('metric-ready-handover', readyCount);
    const storePickupCount = ordersList.filter(o => o.tab === 'ready' && o.fulfilment === 'Store Pickup').length;
    const courierPickupCount = readyCount - storePickupCount;
    setTxt('metric-ready-handover-sub', `${courierPickupCount} Courier Pickup • ${storePickupCount} Store Pickup`);
    setTxt('metric-ofd', ofdCount);
    const delayedCount = ordersList.filter(o => o.tab === 'out_for_delivery' && o.dueSlotSub.includes('late')).length;
    setTxt('metric-ofd-sub', delayedCount > 0 ? `${delayedCount} delivery running late` : 'All on schedule');
    setTxt('metric-completed', completedCount);
    const deliveredCount = ordersList.filter(o => o.status === 'Delivered').length;
    const collectedCount = ordersList.filter(o => o.status === 'Collected').length;
    setTxt('metric-completed-sub', `${deliveredCount} Delivered • ${collectedCount} Collected`);

    // Attention banner
    const bannerEl = document.getElementById('attention-banner');
    if (bannerEl) {
      if (attentionCount === 0) {
        bannerEl.classList.add('hidden');
      } else {
        bannerEl.classList.remove('hidden');
        setTxt('attention-banner-text', `${attentionCount} orders need attention`);
        const rxNeed = ordersList.filter(o => o.needsAttention && o.attentionType === 'prescription').length;
        const stockNeed = ordersList.filter(o => o.needsAttention && o.attentionType === 'stock').length;
        const delayNeed = ordersList.filter(o => o.needsAttention && o.attentionType === 'delayed').length;

        toggleDisplay('pill-rx-attention', rxNeed > 0);
        toggleDisplay('pill-stock-attention', stockNeed > 0);
        toggleDisplay('pill-delay-attention', delayNeed > 0);
      }
    }
  }

  function setTxt(id, txt) {
    const el = document.getElementById(id);
    if (el) el.textContent = txt;
  }

  function toggleDisplay(id, show) {
    const el = document.getElementById(id);
    if (el) {
      if (show) el.classList.remove('hidden');
      else el.classList.add('hidden');
    }
  }

  function parseOrderDate(value) {
    if (!value) return null;
    const text = String(value).trim();
    const isoMatch = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
    const dayFirstMatch = text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
    if (dayFirstMatch) {
      return `${dayFirstMatch[3]}-${String(dayFirstMatch[2]).padStart(2, '0')}-${String(dayFirstMatch[1]).padStart(2, '0')}`;
    }
    const namedDate = text.match(/\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4}/)?.[0];
    const parsed = new Date(namedDate || text);
    if (Number.isNaN(parsed.getTime())) return null;
    return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}-${String(parsed.getDate()).padStart(2, '0')}`;
  }

  function getOrderDate(order) {
    const activityDate = (order.activity || []).find((entry) => /order placed|order received/i.test(entry.title || ""))?.time;
    return parseOrderDate(order.orderDate || order.rxDetails?.date || activityDate || "");
  }

  // Filter & sort logic
  function getFilteredOrders() {
    return ordersList.filter(order => {
      if (state.dateRange === 'custom') {
        const orderDate = getOrderDate(order);
        if (!orderDate || orderDate < state.customFromDate || orderDate > state.customToDate) return false;
      }

      // Tab filter
      if (state.currentTab !== 'all') {
        if (state.currentTab !== order.tab) return false;
      }

      // Attention only toggle
      if (state.needsAttentionOnly && !order.needsAttention) {
        return false;
      }

      // Fulfilment filter
      if (state.fulfilmentFilter !== 'all') {
        if (state.fulfilmentFilter === 'home' && order.fulfilment !== 'Home Delivery') return false;
        if (state.fulfilmentFilter === 'store' && order.fulfilment !== 'Store Pickup') return false;
      }

      // Payment filter
      if (state.paymentFilter !== 'all') {
        if (state.paymentFilter === 'paid' && order.paymentStatus !== 'Paid') return false;
        if (state.paymentFilter === 'cod' && order.paymentStatus !== 'COD') return false;
        if (state.paymentFilter === 'pickup' && order.paymentStatus !== 'Pay at Pickup') return false;
        if (state.paymentFilter === 'refund' && !order.paymentStatus.includes('Refund')) return false;
      }

      // Prescription filter
      if (state.prescriptionFilter !== 'all') {
        if (state.prescriptionFilter === 'verified' && order.prescriptionStatus !== 'Verified') return false;
        if (state.prescriptionFilter === 'pending' && order.prescriptionStatus !== 'Pending Review') return false;
        if (state.prescriptionFilter === 'clarification' && order.prescriptionStatus !== 'Clarification Needed') return false;
        if (state.prescriptionFilter === 'not_required' && order.prescriptionStatus !== 'Not Required') return false;
      }

      // Search query filter (Order ID, customer, area, medicine)
      if (state.searchQuery) {
        const q = state.searchQuery.toLowerCase();
        const matchesId = order.id.toLowerCase().includes(q);
        const matchesCustomer = order.customer.name.toLowerCase().includes(q);
        const matchesArea = order.customer.area.toLowerCase().includes(q);
        const matchesMed = order.medicinesSummary.toLowerCase().includes(q);
        if (!matchesId && !matchesCustomer && !matchesArea && !matchesMed) return false;
      }

      return true;
    }).sort((a, b) => {
      if (state.sortOrder === 'newest') return b.numericId - a.numericId;
      if (state.sortOrder === 'oldest') return a.numericId - b.numericId;
      if (state.sortOrder === 'amount_high') return b.amount - a.amount;
      if (state.sortOrder === 'amount_low') return a.amount - b.amount;
      return 0;
    });
  }

  // Render Table
  function renderOrdersTable() {
    const tableBody = document.getElementById('orders-table-body');
    const emptyState = document.getElementById('orders-empty-state');
    if (!tableBody) return;

    const filtered = getFilteredOrders();
    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / state.rowsPerPage));
    if (state.currentPage > totalPages) state.currentPage = totalPages;
    if (state.currentPage < 1) state.currentPage = 1;

    const startIdx = (state.currentPage - 1) * state.rowsPerPage;
    const endIdx = Math.min(startIdx + state.rowsPerPage, total);
    const pageItems = filtered.slice(startIdx, endIdx);

    setTxt(
      'showing-orders-count',
      total === 0 ? 'Showing 0 of 0 orders' : `Showing ${startIdx + 1}–${endIdx} of ${total} orders`
    );
    setTxt('orders-page-indicator', `${state.currentPage}/${totalPages}`);

    const prevBtn = document.getElementById('orders-prev-page');
    const nextBtn = document.getElementById('orders-next-page');
    if (prevBtn) prevBtn.disabled = state.currentPage <= 1 || total === 0;
    if (nextBtn) nextBtn.disabled = state.currentPage >= totalPages || total === 0;

    if (total === 0) {
      tableBody.innerHTML = '';
      if (emptyState) emptyState.classList.remove('hidden');
      return;
    }

    if (emptyState) emptyState.classList.add('hidden');

    tableBody.innerHTML = pageItems.map(order => {
      // Prescription sub-tag styling
      let rxTagHtml = '';
      if (order.prescriptionStatus === 'Clarification Needed') {
        rxTagHtml = `<span class="inline-block mt-0.5 text-[14px] font-medium text-amber-600">Clarification Needed</span>`;
      } else if (order.prescriptionStatus === 'Pending Review') {
        rxTagHtml = `<span class="inline-block mt-0.5 text-[14px] font-medium text-amber-600">Pending Review</span>`;
      } else if (order.prescriptionStatus === 'Verified') {
        rxTagHtml = `<span class="inline-block mt-0.5 text-[14px] font-medium text-emerald-600">Verified</span>`;
      } else {
        rxTagHtml = `<span class="inline-block mt-0.5 text-[14px] font-medium text-gray-400">Not Required</span>`;
      }

      // Status badge styling
      let statusBadge = '';
      if (order.status === 'Cancelled') {
        statusBadge = `<span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-sm font-medium bg-[#FFD7D7] text-[#FF383C] border border-[#FFD7D7]">${order.status}</span>`;
      } else if (order.status === 'Collected' || order.status === 'Delivered') {
        statusBadge = `<span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-sm font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">${order.status}</span>`;
      } else if (order.status === 'Out for Delivery') {
        statusBadge = `<span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-sm font-medium bg-purple-50 text-purple-700 border border-purple-200">${order.status}</span>`;
      } else if (order.status === 'Ready') {
        statusBadge = `<span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-sm font-medium bg-cyan-50 text-cyan-700 border border-cyan-200">${order.status}</span>`;
      } else if (order.status === 'Packing') {
        statusBadge = `<span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-sm font-medium bg-blue-50 text-blue-700 border border-blue-200">${order.status}</span>`;
      } else {
        // Pending
        statusBadge = `<span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-sm font-medium bg-amber-50 text-amber-700 border border-amber-200">${order.status}</span>`;
      }

      // Actions column button
      let actionBtnHtml = '';
      if (order.status === 'Cancelled') {
        actionBtnHtml = `<button type="button" class="action-view-cancellation px-3 py-1.5 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 transition cursor-pointer" data-id="${order.id}">View Cancellation</button>`;
      } else if (order.status === 'Collected' || order.status === 'Delivered') {
        actionBtnHtml = `<button type="button" class="action-view-invoice px-3 py-1.5 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 transition cursor-pointer" data-id="${order.id}">View Invoice</button>`;
      } else if (order.status === 'Out for Delivery') {
        actionBtnHtml = `<button type="button" class="action-track-delivery px-3 py-1.5 text-sm font-medium text-purple-700 bg-white border border-purple-300 rounded-md hover:bg-purple-50 transition cursor-pointer" data-id="${order.id}">Track Delivery</button>`;
      } else if (order.status === 'Ready') {
        if (order.fulfilment === 'Store Pickup') {
          actionBtnHtml = `<button type="button" class="action-confirm-pickup px-3 py-1.5 text-sm font-medium text-cyan-700 bg-white border border-cyan-300 rounded-md hover:bg-cyan-50 transition cursor-pointer" data-id="${order.id}">Confirm Pickup</button>`;
        } else {
          actionBtnHtml = `<button type="button" class="action-dispatch-order px-3 py-1.5 text-sm font-medium text-main-blue bg-white border border-blue-300 rounded-md hover:bg-blue-50 transition cursor-pointer" data-id="${order.id}">Dispatch Order</button>`;
        }
      } else if (order.status === 'Packing') {
        actionBtnHtml = `<button type="button" class="action-mark-ready px-3 py-1.5 text-sm font-medium text-main-blue bg-white border border-blue-300 rounded-md hover:bg-blue-50 transition cursor-pointer" data-id="${order.id}">Mark Ready</button>`;
      } else {
        // Pending actions
        if (order.attentionType === 'prescription') {
          actionBtnHtml = `<button type="button" class="action-review-rx px-3 py-1.5 text-sm font-medium text-amber-700 bg-amber-50 border border-amber-300 rounded-md hover:bg-amber-100 transition cursor-pointer" data-id="${order.id}">Review Prescription</button>`;
        } else {
          actionBtnHtml = `<button type="button" class="action-start-packing px-3 py-1.5 text-sm font-medium text-main-blue bg-white border border-blue-300 rounded-md hover:bg-blue-50 transition cursor-pointer" data-id="${order.id}">Start Packing</button>`;
        }
      }

      return `
        <tr class="hover:bg-slate-50/70 border-b border-white2 transition">
          <!-- ORDER ID -->
          <td class="py-3.5 pl-6 pr-4">
            <button type="button" class="hover:underline font-bold text-main-blue cursor-pointer action-open-details heading-14" data-id="${order.id}">
              ${order.id}
            </button>
          </td>

          <!-- CUSTOMER -->
          <td class="py-3.5 px-4">
            <div class="flex items-center gap-2.5">
              <div class="w-8 h-8 rounded-full ${order.customer.avatarBg} ${order.customer.avatarColor} flex items-center justify-center font-bold text-sm shrink-0">
                ${order.customer.avatar}
              </div>
              <div class="min-w-0">
                <p class="text-blackk-darkk heading-14 font-bold leading-tight truncate">${order.customer.name}</p>
                <p class="heading-12 text-darkk-gray font-normal leading-tight">${order.customer.area}</p>
              </div>
            </div>
          </td>

          <!-- MEDICINES -->
          <td class="py-3.5 px-4">
            <div>
              <div class="flex flex-col items-center heading-12">
                <p class="font-medium text-blackk-dark leading-tight whitespace-nowrap">${order.medicinesSummary}</p>
                <span class="text-[14px] text-darkk-gray whitespace-nowrap">${order.medicinesCount} product${order.medicinesCount > 1 ? 's' : ''}</span>
                ${rxTagHtml}
              </div>
            </div>
          </td>

          <!-- FULFILMENT -->
          <td class="py-3.5 px-4">
            <span class="text-sm font-medium whitespace-nowrap ${order.fulfilment === 'Home Delivery' ? 'text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded' : 'text-blue-700 bg-blue-50 px-2 py-0.5 rounded'}">
              ${order.fulfilment}
            </span>
          </td>

          <!-- DUE/SLOT -->
          <td class="py-3.5 px-4">
            <div class="flex flex-col items-center">
              <p class="heading-14 font-normal text-blackk-dark whitespace-nowrap">${order.dueSlot}</p>
              ${order.dueSlotSub ? `<p class="text-[14px] ${order.dueSlotSubClass || 'text-gray-500'}">${order.dueSlotSub}</p>` : ''}
            </div>
          </td>

          <!-- AMOUNT -->
          <td class="py-3.5 px-4 font-semibold text-blackk-dark text-center">
            ₹${order.amount}
          </td>

          <!-- PAYMENT -->
          <td class="py-3.5 px-4">
            <div class="flex flex-col items-center">
              <p class="heading-14 font-medium text-gray-800 whitespace-nowrap">${order.paymentStatus}</p>
              <p class="heading-12 text-darkk-gray whitespace-nowrap">${order.paymentMethod}</p>
            </div>
          </td>

          <!-- STATUS -->
          <td class="py-3.5 px-4">
            <div class="flex items-center justify-center whitespace-nowrap">
            ${statusBadge}
            </div>
          </td>

          <!-- ACTIONS -->
          <td class="py-3.5 px-4">
            <div class="flex items-center justify-center gap-2">
              <button type="button" class="flex items-center justify-center text-darkk-gray transition cursor-pointer action-open-details" title="View Details" data-id="${order.id}">
                <span class="material-symbols-outlined text-[17px]">visibility</span>
              </button>
              ${actionBtnHtml}
              <button type="button" class="w-7 h-7 rounded-full hover:bg-slim-gray4 flex items-center justify-center text-darkk-gray cursor-pointer action-more-menu-btn" data-id="${order.id}" aria-haspopup="menu" aria-expanded="false">
                <span class="material-symbols-outlined text-[18px]">more_vert</span>
              </button>
            </div>
          </td>
        </tr>
      `;
    }).join('');
  }

  // Populate Order Details Modal
  function populateOrderDetails(order) {
    state.activeOrder = order;

    // Header info
    setTxt('modal-order-title', 'Order Details');
    setTxt('modal-order-subtitle', `${order.id} Created 22 Jul 2025`);

    // Status badge
    const badgeEl = document.getElementById('modal-order-status-badge');
    if (badgeEl) {
      badgeEl.className = `px-2.5 py-0.5 rounded-full heading-12 font-semibold border ${order.statusBadgeClass}`;
      badgeEl.textContent = order.status;
    }

    // Tab 1: Overview
    const avatarEl = document.getElementById('details-customer-avatar');
    if (avatarEl) {
      avatarEl.className = `w-12 h-12 rounded-full ${order.customer.avatarBg} ${order.customer.avatarColor} flex items-center justify-center font-bold heading-16 shrink-0`;
      avatarEl.textContent = order.customer.avatar;
    }
    setTxt('details-customer-name', order.customer.name);
    setTxt('details-customer-id', order.customer.id || order.id);
    setTxt('details-customer-meta', `${order.customer.age} / ${order.customer.gender}`);
    setTxt('details-customer-phone', order.customer.phone);
    setTxt('details-customer-address', order.customer.address);
    setTxt('details-order-slot', order.dueSlot);
    const fulfilmentEl = document.getElementById('details-fulfilment-badge');
    if (fulfilmentEl) {
      fulfilmentEl.textContent = order.fulfilment;
      fulfilmentEl.className = order.fulfilment === 'Home Delivery'
        ? 'inline-flex items-center px-3 py-1 rounded-full heading-12 font-semibold bg-mint-cream text-dark-green'
        : 'inline-flex items-center px-3 py-1 rounded-full heading-12 font-semibold bg-alice-blue text-main-blue';
    }

    // Items table in Overview
    const itemsTableBody = document.getElementById('details-items-tbody');
    if (itemsTableBody) {
      itemsTableBody.innerHTML = order.items.map(item => `
        <tr class="heading-14">
          <td class="py-3 px-3 font-bold text-dark-black">${item.name}</td>
          <td class="py-3 px-3 font-medium text-ashy-blue text-center">${item.qty}</td>
          <td class="py-3 px-3 font-semibold text-dark-black text-center">₹${item.unitPrice}</td>
          <td class="py-3 px-3 font-semibold text-dark-black text-right">₹${item.total}</td>
        </tr>
      `).join('');
    }
    setTxt('details-items-subtotal', `₹${order.paymentDetails?.subtotal || order.amount}`);
    setTxt('details-items-total', `₹${order.amount}`);

    const notesEl = document.getElementById('details-internal-notes');
    if (notesEl) {
      notesEl.value = order.internalNotes || '';
    }

    // Contextual status pills + View Inventory button in Overview
    const contextualBox = document.getElementById('details-contextual-actions');
    if (contextualBox) {
      const rxLabel = order.prescriptionStatus || (order.attentionType === 'prescription' ? 'Awaiting Upload' : 'OTC Verified');
      const rxPillClass = rxLabel === 'Verified' || rxLabel === 'OTC Verified'
        ? 'bg-mint-cream text-dark-green'
        : 'bg-light-red text-dark-red';
      const stockLabel = order.attentionType === 'stock' ? 'Low stock alert' : 'Stock available';
      const stockPillClass = order.attentionType === 'stock'
        ? 'bg-light-border-orange text-dark-orange'
        : 'bg-white2 text-dark-black';

      contextualBox.innerHTML = `
        <span class="px-3 py-1 rounded-full heading-12 font-semibold ${rxPillClass}">${rxLabel}</span>
        <span class="px-3 py-1 rounded-full heading-12 font-semibold ${stockPillClass}">${stockLabel}</span>
        <button type="button" class="px-4 py-1.5 rounded-lg border border-popup-border2 bg-white heading-12 font-semibold text-ashy-blue hover:bg-slim-gray4 transition cursor-pointer action-view-inventory" data-id="${order.id}">
          View inventory
        </button>
      `;
    }

    // Contextual primary button in Footer
    const footerActionsBox = document.getElementById('details-footer-actions');
    if (footerActionsBox) {
      if (order.status === 'Cancelled') {
        footerActionsBox.innerHTML = `
          <button type="button" class="h-10 min-w-36 px-6 heading-14 font-semibold text-white bg-main-blue rounded-lg hover:opacity-95 transition shadow-blue-box cursor-pointer action-view-cancellation" data-id="${order.id}">
            View Cancellation
          </button>
        `;
      } else if (order.status === 'Completed' || order.status === 'Delivered' || order.status === 'Collected') {
        footerActionsBox.innerHTML = `
          <button type="button" class="h-10 min-w-36 px-6 heading-14 font-semibold text-white bg-main-blue rounded-lg hover:opacity-95 transition shadow-blue-box cursor-pointer action-view-invoice" data-id="${order.id}">
            View Invoice
          </button>
        `;
      } else if (order.status === 'Out for Delivery') {
        footerActionsBox.innerHTML = `
          <button type="button" class="h-10 min-w-36 px-6 heading-14 font-semibold text-white bg-main-blue rounded-lg hover:opacity-95 transition shadow-blue-box cursor-pointer action-track-delivery" data-id="${order.id}">
            Track Live Delivery
          </button>
        `;
      } else if (order.status === 'Ready') {
        if (order.fulfilment === 'Store Pickup') {
          footerActionsBox.innerHTML = `
            <button type="button" class="h-10 min-w-36 px-6 heading-14 font-semibold text-white bg-main-blue rounded-lg hover:opacity-95 transition shadow-blue-box cursor-pointer action-confirm-pickup" data-id="${order.id}">
              Confirm Store Pickup
            </button>
          `;
        } else {
          footerActionsBox.innerHTML = `
            <button type="button" class="h-10 min-w-36 px-6 heading-14 font-semibold text-white bg-main-blue rounded-lg hover:opacity-95 transition shadow-blue-box cursor-pointer action-dispatch-order" data-id="${order.id}">
              Dispatch Order
            </button>
          `;
        }
      } else if (order.status === 'Packing') {
        footerActionsBox.innerHTML = `
          <button type="button" class="h-10 min-w-36 px-6 heading-14 font-semibold text-white bg-main-blue rounded-lg hover:opacity-95 transition shadow-blue-box cursor-pointer action-mark-ready" data-id="${order.id}">
            Mark ready
          </button>
        `;
      } else if (order.attentionType === 'prescription' || (order.prescriptionStatus && order.prescriptionStatus !== 'Verified' && order.prescriptionStatus !== 'Not Required')) {
        footerActionsBox.innerHTML = `
          <button type="button" class="h-10 min-w-36 px-6 heading-14 font-semibold text-white bg-main-blue rounded-lg hover:opacity-95 transition shadow-blue-box cursor-pointer action-review-rx" data-id="${order.id}">
            Review Prescription
          </button>
        `;
      } else {
        footerActionsBox.innerHTML = `
          <button type="button" class="h-10 min-w-36 px-6 heading-14 font-semibold text-white bg-main-blue rounded-lg hover:opacity-95 transition shadow-blue-box cursor-pointer action-start-packing" data-id="${order.id}">
            Start Packing
          </button>
        `;
      }
    }

    // Tab 2: Prescription
    const rxCard = document.getElementById('details-rx-card');
    if (rxCard) {
      if (order.rxDetails) {
        rxCard.innerHTML = `
          <div class="border border-popup-border3 rounded-2xl p-4 bg-slim-white3">
            <div class="flex items-start justify-between gap-3">
              <div class="flex items-start gap-3">
                <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-popup-border3 bg-alice-blue text-main-blue">
                  <span class="material-symbols-outlined !text-[20px]">description</span>
                </span>
                <div>
                  <p class="font-bold heading-14 text-dark-black">${order.rxDetails.fileName}</p>
                  <p class="heading-12 text-ashy-blue mt-0.5">${order.rxDetails.doctor} • Reg: ${order.rxDetails.regNo}</p>
                  <p class="heading-12 text-grayish-blue-slate mt-0.5">Uploaded on ${order.rxDetails.date}</p>
                </div>
              </div>
              <span class="px-2.5 py-0.5 rounded-full heading-12 font-semibold ${order.prescriptionBadgeClass}">
                ${order.prescriptionStatus}
              </span>
            </div>
            ${order.rxDetails.notes ? `<p class="heading-12 text-dark-orange bg-light-border-orange p-3 rounded-xl mt-3 border border-border-orange"><span class="font-semibold">Note:</span> ${order.rxDetails.notes}</p>` : ''}
            <div class="flex flex-wrap items-center gap-2.5 mt-4">
              <button type="button" class="h-9 px-4 heading-12 font-semibold text-white bg-main-blue rounded-lg hover:opacity-95 shadow-blue-box cursor-pointer action-review-rx" data-id="${order.id}">
                Review Prescription
              </button>
              <button type="button" class="h-9 px-4 heading-12 font-semibold text-ashy-blue bg-white border border-popup-border2 rounded-lg hover:bg-slim-gray4 cursor-pointer action-view-full-rx" data-id="${order.id}">
                View Full Rx
              </button>
            </div>
          </div>
        `;
      } else {
        rxCard.innerHTML = `
          <div class="border border-dashed border-popup-border2 rounded-2xl p-6 text-center text-ashy-blue bg-slim-white3">
            <span class="material-symbols-outlined text-[36px] text-grayish-blue-slate">healing</span>
            <p class="heading-14 mt-1">Prescription is not required for over-the-counter items in this order.</p>
          </div>
        `;
      }
    }

    // Tab 3: Payment
    setTxt('details-pay-subtotal', `₹${order.paymentDetails?.subtotal || order.amount}`);
    setTxt('details-pay-delivery', order.paymentDetails?.delivery ? `₹${order.paymentDetails.delivery}` : 'Free');
    setTxt('details-pay-tax', order.paymentDetails?.tax ? `₹${order.paymentDetails.tax}` : '₹0');
    setTxt('details-pay-total', `₹${order.amount}`);
    setTxt('details-pay-status', order.paymentDetails?.status || order.paymentStatus);
    setTxt('details-pay-method', order.paymentDetails?.method || order.paymentMethod);
    setTxt('details-pay-txnid', order.paymentDetails?.transactionId || 'N/A');

    // Tab 4: Activity
    const activityList = document.getElementById('details-activity-list');
    if (activityList) {
      if (order.activity && order.activity.length > 0) {
        activityList.innerHTML = order.activity.map((act, idx) => {
          let dotColor = 'bg-main-blue';
          if (act.status === 'warning') dotColor = 'bg-orange-dark';
          if (act.status === 'cancelled') dotColor = 'bg-dark-red';
          if (act.status === 'completed') dotColor = 'bg-dark-green';

          return `
            <div class="relative pl-6 pb-5 last:pb-0">
              ${idx < order.activity.length - 1 ? '<div class="absolute left-2.5 top-3 -bottom-1 w-0.5 bg-popup-border3"></div>' : ''}
              <div class="absolute left-1 top-1.5 w-3.5 h-3.5 rounded-full ${dotColor} ring-4 ring-white"></div>
              <p class="heading-14 font-semibold text-dark-black">${act.title}</p>
              <p class="heading-12 text-ashy-blue mt-0.5">${act.time}</p>
            </div>
          `;
        }).join('');
      } else {
        activityList.innerHTML = `<p class="heading-14 text-ashy-blue">No activity recorded yet.</p>`;
      }
    }

    // Reset sub-tab to Overview
    switchOrderDetailsTab('overview');
    openModal('modal-order-details');
  }

  // Sub-tab switching inside Order Details
  function switchOrderDetailsTab(tabName) {
    state.orderDetailsActiveTab = tabName;
    ['overview', 'prescription', 'payment', 'activity'].forEach(t => {
      const btn = document.getElementById(`tab-btn-${t}`);
      const content = document.getElementById(`tab-content-${t}`);
      if (btn) {
        if (t === tabName) {
          btn.className = "py-2.5 px-1 border-b-2 border-main-blue font-semibold text-main-blue heading-14 whitespace-nowrap cursor-pointer";
        } else {
          btn.className = "py-2.5 px-1 border-b-2 border-transparent font-medium text-ashy-blue hover:text-dark-black heading-14 whitespace-nowrap cursor-pointer";
        }
      }
      if (content) {
        if (t === tabName) content.classList.remove('hidden');
        else content.classList.add('hidden');
      }
    });
  }

  // Review Prescription Popup
  function openReviewPrescriptionPopup(orderId) {
    const order = ordersList.find(o => o.id === orderId) || state.activeOrder;
    if (!order) return;
    state.activeOrder = order;

    setTxt('rx-popup-subtitle', `${order.id} - ${order.customer.name}`);
    setTxt('rx-popup-doctor', order.rxDetails?.doctor || "Dr. A. K. Gupta - MBBS, MD");
    setTxt('rx-popup-hospital', order.rxDetails?.hospital || "Apollo Clinics");
    setTxt('rx-popup-reg', order.rxDetails?.regNo || "MCI-49201");
    setTxt('rx-popup-date', order.rxDetails?.date || "22 Jul 2025");
    setTxt('rx-popup-patient', order.customer.name);
    const status = order.prescriptionStatus || order.rxDetails?.status || "Pending Review";
    const statusBadge = document.getElementById('rx-popup-status');
    if (statusBadge) {
      statusBadge.textContent = status;
      statusBadge.className = `px-2.5 py-0.5 rounded-full heading-12 font-semibold ${
        status === 'Verified'
          ? 'bg-mint-cream text-dark-green'
          : 'bg-light-border-orange text-dark-orange'
      }`;
    }

    const prescriptionItems = document.getElementById('rx-popup-items');
    if (prescriptionItems) {
      prescriptionItems.replaceChildren();
      const items = order.rxDetails?.itemsList || order.items?.map(item => `${item.name} - ${item.qty}`) || [];
      const displayedItems = items.length > 0 ? items : ["Prescription details unavailable."];
      displayedItems.forEach((item, index) => {
        const itemElement = document.createElement('p');
        itemElement.textContent = `${index + 1}. ${item}`;
        prescriptionItems.appendChild(itemElement);
      });
    }

    // Reset checkboxes
    const c1 = document.getElementById('rx-check-1');
    const c2 = document.getElementById('rx-check-2');
    const c3 = document.getElementById('rx-check-3');
    const c4 = document.getElementById('rx-check-4');
    if (c1) c1.checked = true;
    if (c2) c2.checked = true;
    if (c3) c3.checked = true;
    if (c4) c4.checked = true;

    const notesInput = document.getElementById('rx-notes-input');
    if (notesInput) notesInput.value = '';

    openModal('modal-review-prescription');
  }

  // Prepare Order (Packing) Popup
  function openPrepareOrderPopup(orderId) {
    const order = ordersList.find(o => o.id === orderId) || state.activeOrder;
    if (!order) return;
    state.activeOrder = order;

    setTxt('prepare-popup-subtitle', `${order.id} · ${order.customer.name.toUpperCase()}`);

    const tbody = document.getElementById('prepare-items-tbody');
    if (tbody) {
      tbody.innerHTML = order.items.map((item, idx) => `
        <tr class="text-sm">
          <td class="py-4 px-4 heading-14 font-semibold text-dark-black max-w-[140px]">${item.name}</td>
          <td class="py-4 px-3 heading-12 font-medium text-ashy-blue whitespace-nowrap">${item.qty || '2 pack(s)'}</td>
          <td class="py-4 px-3 heading-12 font-medium text-ashy-blue whitespace-nowrap">${item.expiry || 'Dec 2027'}</td>
          <td class="py-4 px-3 heading-12 font-medium text-dark-black whitespace-nowrap">${item.available || '20 pack(s)'}</td>
          <td class="py-4 px-3 text-center">
            <input type="number" min="0" id="prepare-item-packed-${idx}" value="${item.packedQty ?? 120}" class="w-20 h-9 rounded-lg border border-popup-border2 bg-white px-2.5 text-center heading-14 font-medium text-dark-black focus:outline-none focus:border-main-blue">
          </td>
          <td class="py-4 px-4 text-center">
            <label class="inline-flex items-center justify-center cursor-pointer">
              <input type="checkbox" id="prepare-item-check-${idx}" class="peer sr-only">
              <span class="flex h-6 w-6 items-center justify-center rounded-md border border-popup-border2 bg-white text-transparent transition-colors peer-checked:border-main-blue peer-checked:bg-main-blue peer-checked:text-white">
                <span class="material-symbols-outlined !text-[15px] leading-none font-bold">check</span>
              </span>
            </label>
          </td>
        </tr>
      `).join('');
    }

    ['prepare-check-items', 'prepare-check-sealed', 'prepare-check-invoice'].forEach(id => {
      const cb = document.getElementById(id);
      if (cb) cb.checked = false;
    });

    openModal('modal-prepare-order');
  }

  // Dispatch Order Popup
  function openDispatchPopup(orderId) {
    const order = ordersList.find(o => o.id === orderId) || state.activeOrder;
    if (!order) return;
    state.activeOrder = order;

    setTxt('dispatch-popup-subtitle', `${order.id} - ${order.customer.name}`);
    const d = order.dispatchDetails || {
      assignedCourier: "Dunzo Express",
      riderName: "Sunil Kumar",
      riderPhone: "+91 98200 12345",
      trackingId: "DNZ-492019"
    };

    setTxt('dispatch-courier-name', d.assignedCourier);
    setTxt('dispatch-rider-name', d.riderName);
    setTxt('dispatch-rider-phone', d.riderPhone);
    setTxt('dispatch-tracking-id', d.trackingId);

    const c1 = document.getElementById('dispatch-check-1');
    const c2 = document.getElementById('dispatch-check-2');
    if (c1) c1.checked = true;
    if (c2) c2.checked = true;

    openModal('modal-dispatch-order');
  }

  // Confirm Store Pickup Popup
  function openConfirmPickupPopup(orderId) {
    const order = ordersList.find(o => o.id === orderId) || state.activeOrder;
    if (!order) return;
    state.activeOrder = order;

    setTxt('pickup-popup-subtitle', `${order.id} - ${order.customer.name}`);
    setTxt('pickup-popup-customer', order.customer.name);
    setTxt('pickup-popup-amount', `₹${order.amount}`);
    setTxt('pickup-popup-slot', order.dueSlot);

    const otpInput = document.getElementById('pickup-otp-input');
    if (otpInput) otpInput.value = order.pickupCode || '8419';

    const verifyCheck = document.getElementById('pickup-verify-check');
    if (verifyCheck) verifyCheck.checked = true;

    openModal('modal-confirm-pickup');
  }

  // Track Delivery Popup
  function openTrackDeliveryPopup(orderId) {
    const order = ordersList.find(o => o.id === orderId) || state.activeOrder;
    if (!order) return;
    state.activeOrder = order;

    setTxt('track-popup-subtitle', `${order.id} - ${order.customer.name}`);
    const d = order.deliveryDetails || {
      partner: "Shadowfax Express",
      rider: "Ramesh Patel",
      phone: "+91 98201 99123",
      status: "In Transit",
      eta: "1:20 PM",
      destination: order.customer.address
    };

    setTxt('track-partner', d.partner);
    setTxt('track-rider', d.rider);
    setTxt('track-status-pill', d.status);
    setTxt('track-destination', d.destination || order.customer.address);

    openModal('modal-track-delivery');
  }

  // Invoice Preview Popup
  function openInvoicePopup(orderId) {
    const order = ordersList.find(o => o.id === orderId) || state.activeOrder;
    if (!order) return;
    state.activeOrder = order;

    const inv = order.invoice || {
      invoiceNo: `INV-2025-0722-${order.numericId}`,
      date: "22 Jul 2025",
      subtotal: order.amount,
      cgst: (order.amount * 0.025).toFixed(2),
      sgst: (order.amount * 0.025).toFixed(2),
      total: order.amount.toFixed(2)
    };

    setTxt('invoice-no', inv.invoiceNo);
    setTxt('invoice-date', inv.date);
    setTxt('invoice-customer-name', order.customer.name);
    setTxt('invoice-customer-address', order.customer.address);

    const tbody = document.getElementById('invoice-items-tbody');
    if (tbody) {
      tbody.innerHTML = order.items.map(item => `
        <tr class="heading-14">
          <td class="py-2.5 px-3 font-bold text-dark-black">${item.name}</td>
          <td class="py-2.5 px-3 text-ashy-blue">3004</td>
          <td class="py-2.5 px-3 text-popup-label">${item.qty}</td>
          <td class="py-2.5 px-3 text-popup-label">₹${item.unitPrice}</td>
          <td class="py-2.5 px-3 text-right font-semibold text-dark-black">₹${item.total}</td>
        </tr>
      `).join('');
    }

    setTxt('invoice-subtotal', `₹${inv.subtotal}`);
    setTxt('invoice-cgst', `₹${inv.cgst}`);
    setTxt('invoice-sgst', `₹${inv.sgst}`);
    setTxt('invoice-grand-total', `₹${inv.total}`);

    openModal('modal-invoice-preview');
  }

  // Order Inventory Popup
  function openInventoryPopup(orderId) {
    const order = ordersList.find(o => o.id === orderId) || state.activeOrder;
    if (!order) return;
    state.activeOrder = order;

    setTxt('inventory-popup-subtitle', `${order.id} - ${order.medicinesSummary}`);

    const tbody = document.getElementById('inventory-items-tbody');
    if (tbody) {
      tbody.innerHTML = order.items.map(item => `
        <tr class="heading-14">
          <td class="py-3 px-3 font-bold text-dark-black">${item.name}</td>
          <td class="py-3 px-3 text-ashy-blue">${item.batch || 'B-4921'}</td>
          <td class="py-3 px-3 text-ashy-blue">${item.expiry || '12/2026'}</td>
          <td class="py-3 px-3 text-dark-black font-semibold">${item.qty}</td>
          <td class="py-3 px-3 text-dark-green font-semibold">${item.stockLeft !== undefined ? item.stockLeft + ' in stock' : '45 in stock'}</td>
        </tr>
      `).join('');
    }

    openModal('modal-order-inventory');
  }

  // Cancellation Details Popup
  function openCancellationPopup(orderId) {
    const order = ordersList.find(o => o.id === orderId) || state.activeOrder;
    if (!order) return;
    state.activeOrder = order;

    setTxt('cancel-popup-subtitle', `${order.id} - ${order.customer.name}`);
    const cd = order.cancellationDetails || {
      cancelledAt: "22 Jul 2025 • 10:20 AM",
      cancelledBy: "System / Customer",
      reason: "Order was cancelled due to prescription clarification timeout.",
      refundStatus: `Refund Pending - ₹${order.amount}.00 via UPI`
    };

    setTxt('cancel-popup-time', cd.cancelledAt);
    setTxt('cancel-popup-by', cd.cancelledBy);
    setTxt('cancel-popup-reason', cd.reason);
    setTxt('cancel-popup-refund', cd.refundStatus);

    openModal('modal-cancellation-details');
  }

  // Export to CSV function
  function exportOrdersCsv() {
    const scopeRadio = document.querySelector('input[name="export_scope"]:checked');
    const isFilteredOnly = scopeRadio && scopeRadio.value === 'filtered';
    const listToExport = isFilteredOnly ? getFilteredOrders() : ordersList;

    let csvContent = "data:text/csv;charset=utf-8,";
    csvContent += "Order ID,Customer,Area,Medicines,Fulfilment,Due Slot,Amount,Payment Status,Payment Method,Status\n";

    listToExport.forEach(o => {
      const row = [
        `"${o.id}"`,
        `"${o.customer.name}"`,
        `"${o.customer.area}"`,
        `"${o.medicinesSummary.replace(/"/g, '""')}"`,
        `"${o.fulfilment}"`,
        `"${o.dueSlot}"`,
        `"${o.amount}"`,
        `"${o.paymentStatus}"`,
        `"${o.paymentMethod}"`,
        `"${o.status}"`
      ].join(",");
      csvContent += row + "\n";
    });

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `medoc_orders_export_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    closeModal('modal-export');
    notify(`Export completed: ${listToExport.length} orders downloaded as CSV.`, 'success');
  }

  // Bind Events
  function initEvents() {
    // Tab switching
    document.querySelectorAll('.order-tab-btn').forEach(btn => {
      btn.addEventListener('click', function () {
        const tab = this.getAttribute('data-tab');
        state.currentTab = tab;
        state.currentPage = 1;

        document.querySelectorAll('.order-tab-btn').forEach(b => {
          b.classList.remove('border-main-blue', 'text-main-blue', 'font-semibold');
          b.classList.add('border-transparent', 'text-darkk-gray', 'font-semibold');
        });

        this.classList.remove('border-transparent', 'text-darkk-gray', 'font-semibold');
        this.classList.add('border-main-blue', 'text-main-blue', 'font-semibold');

        renderOrdersTable();
      });
    });

    // Needs Attention Toggle
    const attentionToggle = document.getElementById('needs-attention-toggle');
    if (attentionToggle) {
      attentionToggle.addEventListener('change', function () {
        state.needsAttentionOnly = this.checked;
        state.currentPage = 1;
        renderOrdersTable();
      });
    }

    // Attention Banner "Review Orders" link
    const reviewOrdersLink = document.getElementById('btn-review-orders');
    if (reviewOrdersLink) {
      reviewOrdersLink.addEventListener('click', function () {
        state.needsAttentionOnly = true;
        state.currentPage = 1;
        if (attentionToggle) attentionToggle.checked = true;
        renderOrdersTable();
      });
    }

    // Search Input
    const searchInput = document.getElementById('orders-search-input');
    if (searchInput) {
      searchInput.addEventListener('input', function () {
        state.searchQuery = this.value.trim();
        state.currentPage = 1;
        renderOrdersTable();
      });
    }

    // Filter Dropdowns (Custom Select Sync)
    function syncOrderCustomSelect(selectEl) {
      if (!selectEl) return;
      const wrap = selectEl.closest('[data-order-select]');
      if (!wrap) return;
      const trigger = wrap.querySelector('[data-order-select-trigger]');
      const labelEl = wrap.querySelector('[data-order-select-label]');
      const menu = wrap.querySelector('[data-order-select-menu]');
      if (!trigger || !labelEl || !menu) return;

      const selectedOpt = selectEl.options[selectEl.selectedIndex] || selectEl.options[0];
      labelEl.textContent = selectedOpt ? selectedOpt.textContent : '';

      menu.innerHTML = '';
      Array.from(selectEl.options).forEach(opt => {
        const isSelected = opt.value === selectEl.value;
        const item = document.createElement('button');
        item.type = 'button';
        item.setAttribute('role', 'option');
        item.setAttribute('aria-selected', isSelected ? 'true' : 'false');
        item.dataset.value = opt.value;
        item.className =
          'w-full flex items-center justify-between gap-2 px-4 py-2 text-left heading-14 transition-colors cursor-pointer ' +
          (isSelected
            ? 'bg-alice-blue font-semibold text-main-blue'
            : 'font-medium text-dark-black hover:bg-alice-blue');

        const textSpan = document.createElement('span');
        textSpan.className = 'truncate';
        textSpan.textContent = opt.textContent;
        item.appendChild(textSpan);

        if (isSelected) {
          const checkIcon = document.createElement('span');
          checkIcon.className = 'material-symbols-outlined !text-[16px] shrink-0 text-main-blue';
          checkIcon.textContent = 'check';
          item.appendChild(checkIcon);
        }

        menu.appendChild(item);
      });
    }

    function syncAllOrderCustomSelects() {
      document.querySelectorAll('[data-order-select] select').forEach(syncOrderCustomSelect);
    }

    function closeAllOrderCustomSelects(exceptWrap) {
      document.querySelectorAll('[data-order-select]').forEach(wrap => {
        if (exceptWrap && wrap === exceptWrap) return;
        const menu = wrap.querySelector('[data-order-select-menu]');
        const trigger = wrap.querySelector('[data-order-select-trigger]');
        const arrow = wrap.querySelector('[data-order-select-arrow]');
        if (menu) menu.classList.add('hidden');
        if (trigger) trigger.setAttribute('aria-expanded', 'false');
        if (arrow) arrow.classList.remove('rotate-180');
      });
    }

    document.querySelectorAll('[data-order-select]').forEach(wrap => {
      const selectEl = wrap.querySelector('select');
      const trigger = wrap.querySelector('[data-order-select-trigger]');
      const menu = wrap.querySelector('[data-order-select-menu]');
      const arrow = wrap.querySelector('[data-order-select-arrow]');
      if (!selectEl || !trigger || !menu) return;

      syncOrderCustomSelect(selectEl);

      selectEl.addEventListener('change', () => syncOrderCustomSelect(selectEl));

      trigger.addEventListener('click', e => {
        e.preventDefault();
        e.stopPropagation();
        const willOpen = menu.classList.contains('hidden');
        closeAllOrderCustomSelects(wrap);
        menu.classList.toggle('hidden', !willOpen);
        trigger.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
        if (arrow) arrow.classList.toggle('rotate-180', willOpen);
      });

      menu.addEventListener('click', e => {
        const optBtn = e.target.closest('[role="option"]');
        if (!optBtn) return;
        e.preventDefault();
        e.stopPropagation();
        selectEl.value = optBtn.dataset.value || '';
        syncOrderCustomSelect(selectEl);
        closeAllOrderCustomSelects();
        selectEl.dispatchEvent(new Event('change', { bubbles: true }));
      });
    });

    document.addEventListener('click', e => {
      if (!e.target.closest('[data-order-select]')) {
        closeAllOrderCustomSelects();
      }
    });

    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') closeAllOrderCustomSelects();
    });

    const filterFulfilment = document.getElementById('filter-fulfilment');
    if (filterFulfilment) {
      filterFulfilment.addEventListener('change', function () {
        state.fulfilmentFilter = this.value;
        state.currentPage = 1;
        renderOrdersTable();
      });
    }

    const filterPayment = document.getElementById('filter-payment');
    if (filterPayment) {
      filterPayment.addEventListener('change', function () {
        state.paymentFilter = this.value;
        state.currentPage = 1;
        renderOrdersTable();
      });
    }

    const filterPrescription = document.getElementById('filter-prescription');
    if (filterPrescription) {
      filterPrescription.addEventListener('change', function () {
        state.prescriptionFilter = this.value;
        state.currentPage = 1;
        renderOrdersTable();
      });
    }

    const filterSort = document.getElementById('filter-sort');
    if (filterSort) {
      filterSort.addEventListener('change', function () {
        state.sortOrder = this.value;
        state.currentPage = 1;
        renderOrdersTable();
      });
    }

    // Pagination Controls
    const rowsPerPageSelect = document.getElementById('orders-rows-per-page');
    if (rowsPerPageSelect) {
      rowsPerPageSelect.addEventListener('change', function () {
        state.rowsPerPage = parseInt(this.value, 10) || 10;
        state.currentPage = 1;
        renderOrdersTable();
      });
    }

    const prevPageBtn = document.getElementById('orders-prev-page');
    if (prevPageBtn) {
      prevPageBtn.addEventListener('click', function () {
        if (state.currentPage > 1) {
          state.currentPage -= 1;
          renderOrdersTable();
        }
      });
    }

    const nextPageBtn = document.getElementById('orders-next-page');
    if (nextPageBtn) {
      nextPageBtn.addEventListener('click', function () {
        const totalPages = Math.max(1, Math.ceil(getFilteredOrders().length / state.rowsPerPage));
        if (state.currentPage < totalPages) {
          state.currentPage += 1;
          renderOrdersTable();
        }
      });
    }

    // Reset Filters
    const btnResetFilters = document.getElementById('btn-reset-filters');
    if (btnResetFilters) {
      btnResetFilters.addEventListener('click', function () {
        state.searchQuery = '';
        state.fulfilmentFilter = 'all';
        state.paymentFilter = 'all';
        state.prescriptionFilter = 'all';
        state.sortOrder = 'newest';
        state.needsAttentionOnly = false;
        state.currentPage = 1;

        if (searchInput) searchInput.value = '';
        if (filterFulfilment) filterFulfilment.value = 'all';
        if (filterPayment) filterPayment.value = 'all';
        if (filterPrescription) filterPrescription.value = 'all';
        if (filterSort) filterSort.value = 'newest';
        if (attentionToggle) attentionToggle.checked = false;

        syncAllOrderCustomSelects();
        renderOrdersTable();
        notify('Filters reset to default.', 'info');
      });
    }

    // Date Range Pills
    document.querySelectorAll('.date-filter-pill').forEach(pill => {
      pill.addEventListener('click', function () {
        const range = this.getAttribute('data-range');

        if (range === 'custom') {
          const fromInput = document.getElementById('custom-from-date');
          const toInput = document.getElementById('custom-to-date');
          if (fromInput) fromInput.value = state.customFromDate;
          if (toInput) toInput.value = state.customToDate;
          if (fromInput && toInput) {
            fromInput.max = toInput.value;
            toInput.min = fromInput.value;
          }
          const includeRelated = document.getElementById('custom-include-related-records');
          if (includeRelated) includeRelated.checked = state.includeRelatedRecords;
          openModal('modal-custom-date');
          return;
        }

        state.dateRange = range;
        document.querySelectorAll('.date-filter-pill').forEach(p => {
          p.classList.remove('bg-main-blue', 'text-white', 'border-transparent', 'hover:bg-main-blue');
          p.classList.add('bg-white', 'text-darkk-gray', 'border-header-2');
          p.classList.add('hover:bg-gray-50');
        });
        this.classList.remove('bg-white', 'text-darkk-gray', 'border-header-2', 'hover:bg-gray-50');
        this.classList.add('bg-main-blue', 'text-white', 'border-transparent');

        if (range === 'today') setTxt('selected-date-display', 'Selected date : 22 Jul 2025');
        else if (range === 'yesterday') setTxt('selected-date-display', 'Selected date : 21 Jul 2025');
        else if (range === 'last7') setTxt('selected-date-display', 'Selected date : 15 - 22 Jul 2025');

        notify(`Date range changed to ${this.textContent.trim()}`, 'info');
      });
    });

    document.querySelectorAll('[data-open-date-picker]').forEach(button => {
      button.addEventListener('click', function () {
        const input = document.getElementById(this.dataset.openDatePicker);
        if (!input) return;
        if (typeof input.showPicker === 'function') {
          try { input.showPicker(); } catch (_) { input.focus(); input.click(); }
        } else {
          input.focus();
          input.click();
        }
      });
    });

    const customFromInput = document.getElementById('custom-from-date');
    const customToInput = document.getElementById('custom-to-date');
    if (customFromInput && customToInput) {
      customFromInput.addEventListener('change', function () {
        customToInput.min = this.value;
        if (customToInput.value && customToInput.value < this.value) customToInput.value = this.value;
      });
      customToInput.addEventListener('change', function () {
        customFromInput.max = this.value;
        if (customFromInput.value && customFromInput.value > this.value) customFromInput.value = this.value;
      });
    }

    // Custom Date Apply Button
    const btnApplyCustomDate = document.getElementById('btn-apply-custom-date');
    if (btnApplyCustomDate) {
      btnApplyCustomDate.addEventListener('click', function () {
        const fromVal = customFromInput?.value || '';
        const toVal = customToInput?.value || '';
        if (!fromVal || !toVal) {
          notify('Select both a start date and an end date.', 'warning');
          return;
        }
        if (fromVal > toVal) {
          notify('The start date must be on or before the end date.', 'warning');
          return;
        }

        state.dateRange = 'custom';
        state.customFromDate = fromVal;
        state.customToDate = toVal;
        state.includeRelatedRecords = Boolean(document.getElementById('custom-include-related-records')?.checked);
        document.querySelectorAll('.date-filter-pill').forEach(p => {
          p.classList.remove('bg-main-blue', 'text-white', 'border-transparent', 'hover:bg-main-blue');
          p.classList.add('bg-white', 'text-darkk-gray', 'border-header-2');
          p.classList.add('hover:bg-gray-50');
        });

        const customPill = document.querySelector('.date-filter-pill[data-range="custom"]');
        if (customPill) {
          customPill.classList.remove('bg-white', 'text-darkk-gray', 'border-header-2', 'hover:bg-gray-50');
          customPill.classList.add('bg-main-blue', 'text-white', 'border-transparent');
        }

        const formatDate = (isoDate) => {
          const [year, month, day] = isoDate.split('-');
          return `${day}/${month}/${year}`;
        };
        setTxt('selected-date-display', `Selected date : ${formatDate(fromVal)} - ${formatDate(toVal)}`);
        renderOrdersTable();
        closeModal('modal-custom-date');
        notify(`Custom date filter applied: ${formatDate(fromVal)} to ${formatDate(toVal)}`, 'success');
      });
    }

  // Top-right Three Dots Menu
const moreToggle = document.getElementById('orders-more-toggle');
const moreMenu = document.getElementById('orders-more-menu');
const moreWrapper = document.getElementById('orders-more-wrapper');

if (moreToggle && moreMenu && moreWrapper) {

    moreToggle.addEventListener('click', function (e) {
        e.stopPropagation();

        const isHidden = moreMenu.classList.contains('hidden');
        moreMenu.classList.toggle('hidden');

        moreToggle.setAttribute('aria-expanded', String(isHidden));
    });

    moreMenu.addEventListener('click', function (e) {
        const actionBtn = e.target.closest('[data-orders-action]');
        if (!actionBtn) return;

        const action = actionBtn.dataset.ordersAction;

        moreMenu.classList.add('hidden');
        moreToggle.setAttribute('aria-expanded', 'false');

        if (action === 'refresh') {
            renderOrdersTable();
            updateCounts();
            notify('Orders refreshed successfully!', 'success');
        }

        if (action === 'print') {
            window.print();
        }
    });

    document.addEventListener('click', function (e) {
        if (!moreWrapper.contains(e.target)) {
            moreMenu.classList.add('hidden');
            moreToggle.setAttribute('aria-expanded', 'false');
        }
    });
}

    function updateExportSummaryCount() {
      const filteredCount = getFilteredOrders().length;
      const totalCount = ordersList.length;
      const scopeRadio = document.querySelector('input[name="export_scope"]:checked');
      const isFiltered = !scopeRadio || scopeRadio.value === 'filtered';
      const selectedCount = isFiltered ? filteredCount : totalCount;
      setTxt('export-filtered-count-badge', `${filteredCount} orders`);
      setTxt('export-all-orders-title', `All ${totalCount} orders`);
      setTxt('export-all-count-badge', `${totalCount} total`);
      setTxt('export-summary-count', `${selectedCount} orders selected`);
    }

    // Export button (opens Export modal)
    document.querySelectorAll('.btn-open-export').forEach(btn => {
      btn.addEventListener('click', function () {
        updateExportSummaryCount();
        openModal('modal-export');
      });
    });

    document.querySelectorAll('input[name="export_scope"]').forEach(radio => {
      radio.addEventListener('change', updateExportSummaryCount);
    });
  

    // Confirm Export CSV
    const btnConfirmExport = document.getElementById('btn-confirm-export');
    if (btnConfirmExport) {
      btnConfirmExport.addEventListener('click', exportOrdersCsv);
    }

    // Order Details sub-tabs
    ['overview', 'prescription', 'payment', 'activity'].forEach(t => {
      const btn = document.getElementById(`tab-btn-${t}`);
      if (btn) {
        btn.addEventListener('click', () => switchOrderDetailsTab(t));
      }
    });

    const detailsNotesInput = document.getElementById('details-internal-notes');
    if (detailsNotesInput) {
      detailsNotesInput.addEventListener('input', () => {
        if (state.activeOrder) {
          state.activeOrder.internalNotes = detailsNotesInput.value;
        }
      });
    }

    const actionMenu = document.getElementById('orders-action-menu');
    let activeMoreMenuTrigger = null;

    function closeOrdersActionMenu() {
      if (actionMenu) {
        actionMenu.classList.add('hidden');
      }
      if (activeMoreMenuTrigger) {
        activeMoreMenuTrigger.setAttribute('aria-expanded', 'false');
        activeMoreMenuTrigger = null;
      }
    }

    window.addEventListener('scroll', closeOrdersActionMenu, true);
    window.addEventListener('resize', closeOrdersActionMenu);
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') closeOrdersActionMenu();
    });

    // Delegated actions on document for dynamically rendered rows
    document.addEventListener('click', function (e) {
      const target = e.target;
      // Three-dot menu toggle (fixed-positioned so table overflow never clips it)
      const moreMenuBtn = target.closest('.action-more-menu-btn');

      if (moreMenuBtn && actionMenu) {
        e.stopPropagation();

        const isSameTrigger = activeMoreMenuTrigger === moreMenuBtn && !actionMenu.classList.contains('hidden');
        closeOrdersActionMenu();
        if (isSameTrigger) return;

        const orderId = moreMenuBtn.getAttribute('data-id') || '';
        actionMenu.querySelectorAll('[data-id]').forEach(btn => {
          btn.setAttribute('data-id', orderId);
        });

        actionMenu.style.top = '0px';
        actionMenu.style.left = '0px';
        actionMenu.classList.remove('hidden');

        const originRect = actionMenu.getBoundingClientRect();
        actionMenu.style.top = '100px';
        actionMenu.style.left = '100px';
        const probeRect = actionMenu.getBoundingClientRect();
        const scaleX = (probeRect.left - originRect.left) / 100 || 1;
        const scaleY = (probeRect.top - originRect.top) / 100 || 1;
        const menuWidth = probeRect.width || 176;
        const menuHeight = probeRect.height || 132;
        const rect = moreMenuBtn.getBoundingClientRect();

        let top = rect.bottom + 6;
        if (top + menuHeight + 8 > window.innerHeight) {
          top = Math.max(8, rect.top - menuHeight - 6);
        }
        const left = Math.max(
          8,
          Math.min(window.innerWidth - menuWidth - 8, rect.right - menuWidth)
        );

        actionMenu.style.top = `${(top - originRect.top) / scaleY}px`;
        actionMenu.style.left = `${(left - originRect.left) / scaleX}px`;
        moreMenuBtn.setAttribute('aria-expanded', 'true');
        activeMoreMenuTrigger = moreMenuBtn;
        return;
      }

      // Close three-dot menu when clicking outside or selecting a menu item
      closeOrdersActionMenu();

      // Close modal by clicking X or [data-close-modal]
      const closeBtn = target.closest('[data-close-modal]');
      if (closeBtn) {
        const modalId = closeBtn.getAttribute('data-close-modal');
        closeModal(modalId);
        return;
      }

      // Close modal on backdrop click
      if (target.classList.contains('orders-modal-overlay')) {
        target.classList.add('hidden');
        target.classList.remove('flex');
        if (!document.querySelector('.orders-modal-overlay:not(.hidden)')) {
          document.body.style.overflow = '';
        }
        return;
      }

      // View details click
      const viewDetailsBtn = target.closest('.action-open-details');
      if (viewDetailsBtn) {
        const orderId = viewDetailsBtn.getAttribute('data-id');
        const order = ordersList.find(o => o.id === orderId);
        if (order) populateOrderDetails(order);
        return;
      }

      // Review Prescription click
      const reviewRxBtn = target.closest('.action-review-rx');
      if (reviewRxBtn) {
        const orderId = reviewRxBtn.getAttribute('data-id');
        openReviewPrescriptionPopup(orderId);
        return;
      }

      // Start Packing click
      const startPackingBtn = target.closest('.action-start-packing');
      if (startPackingBtn) {
        const orderId = startPackingBtn.getAttribute('data-id');
        const order = ordersList.find(o => o.id === orderId);
        if (order) {
          order.status = 'Packing';
          order.tab = 'packing';
          order.statusBadgeClass = 'bg-blue-100 text-blue-800 border-blue-200';
          order.activity.unshift({
            title: "Packing started by pharmacy team",
            time: "Just now",
            status: "completed"
          });
          updateCounts();
          renderOrdersTable();
          notify(`Order ${order.id} moved to Packing queue.`, 'success');
          closeModal('modal-order-details');
        }
        return;
      }

      // Mark Ready / Prepare Order click
      const markReadyBtn = target.closest('.action-mark-ready');
      if (markReadyBtn) {
        const orderId = markReadyBtn.getAttribute('data-id');
        openPrepareOrderPopup(orderId);
        return;
      }

      // Dispatch Order click
      const dispatchBtn = target.closest('.action-dispatch-order');
      if (dispatchBtn) {
        const orderId = dispatchBtn.getAttribute('data-id');
        openDispatchPopup(orderId);
        return;
      }

      // Confirm Store Pickup click
      const confirmPickupBtn = target.closest('.action-confirm-pickup');
      if (confirmPickupBtn) {
        const orderId = confirmPickupBtn.getAttribute('data-id');
        openConfirmPickupPopup(orderId);
        return;
      }

      // Track Delivery click
      const trackDeliveryBtn = target.closest('.action-track-delivery');
      if (trackDeliveryBtn) {
        const orderId = trackDeliveryBtn.getAttribute('data-id');
        openTrackDeliveryPopup(orderId);
        return;
      }

      // View Invoice click
      const viewInvoiceBtn = target.closest('.action-view-invoice');
      if (viewInvoiceBtn) {
        const orderId = viewInvoiceBtn.getAttribute('data-id');
        openInvoicePopup(orderId);
        return;
      }

      // View Inventory click
      const viewInventoryBtn = target.closest('.action-view-inventory');
      if (viewInventoryBtn) {
        const orderId = viewInventoryBtn.getAttribute('data-id');
        openInventoryPopup(orderId);
        return;
      }

      // View Cancellation click
      const viewCancelBtn = target.closest('.action-view-cancellation');
      if (viewCancelBtn) {
        const orderId = viewCancelBtn.getAttribute('data-id');
        openCancellationPopup(orderId);
        return;
      }

      // Quick actions
      const callCustomerBtn = target.closest('.action-contact-customer');
      if (callCustomerBtn) {
        const orderId = callCustomerBtn.getAttribute('data-id');
        const order = ordersList.find(o => o.id === orderId);
        if (order) notify(`Connecting call to ${order.customer.name} (${order.customer.phone})...`, 'info');
        return;
      }

      const quickPrintBtn = target.closest('.action-quick-print');
      if (quickPrintBtn) {
        const orderId = quickPrintBtn.getAttribute('data-id');
        notify(`Printing packing slip for ${orderId}...`, 'info');
        window.print();
        return;
      }
    });

    // Workflow actions inside Popups

    // 1. Approve Prescription
    const btnApproveRx = document.getElementById('btn-approve-rx');
    if (btnApproveRx) {
      btnApproveRx.addEventListener('click', function () {
        if (!state.activeOrder) return;
        state.activeOrder.prescriptionStatus = 'Verified';
        state.activeOrder.prescriptionBadgeClass = 'bg-emerald-100 text-emerald-800 border-emerald-200';
        state.activeOrder.needsAttention = false;
        state.activeOrder.hasAlert = false;
        state.activeOrder.activity.unshift({
          title: "Prescription verified & approved by pharmacist",
          time: "Just now",
          status: "completed"
        });

        closeModal('modal-review-prescription');
        updateCounts();
        renderOrdersTable();
        notify(`Prescription for ${state.activeOrder.customer.name} approved & verified!`, 'success');

        if (!document.getElementById('modal-order-details').classList.contains('hidden')) {
          populateOrderDetails(state.activeOrder);
        }
      });
    }

    // 2. Reject Prescription
    const btnRejectRx = document.getElementById('btn-reject-rx');
    if (btnRejectRx) {
      btnRejectRx.addEventListener('click', function () {
        if (!state.activeOrder) return;
        state.activeOrder.prescriptionStatus = 'Clarification Needed';
        state.activeOrder.activity.unshift({
          title: "Prescription rejected - Clarification required",
          time: "Just now",
          status: "warning"
        });
        closeModal('modal-review-prescription');
        renderOrdersTable();
        notify(`Prescription marked as requiring clarification.`, 'warning');
      });
    }

    // 3. Complete Packing & Mark Ready
    const btnCompletePacking = document.getElementById('btn-complete-packing');
    if (btnCompletePacking) {
      btnCompletePacking.addEventListener('click', function () {
        if (!state.activeOrder) return;
        state.activeOrder.status = 'Ready';
        state.activeOrder.tab = 'ready';
        state.activeOrder.statusBadgeClass = 'bg-cyan-100 text-cyan-800 border-cyan-200';
        state.activeOrder.activity.unshift({
          title: "Order packing completed & marked Ready",
          time: "Just now",
          status: "completed"
        });

        closeModal('modal-prepare-order');
        closeModal('modal-order-details');
        updateCounts();
        renderOrdersTable();
        notify(`Order ${state.activeOrder.id} packed and marked Ready for handover!`, 'success');
      });
    }

    // 5. Confirm Dispatch
    const btnConfirmDispatch = document.getElementById('btn-confirm-dispatch');
    if (btnConfirmDispatch) {
      btnConfirmDispatch.addEventListener('click', function () {
        if (!state.activeOrder) return;
        state.activeOrder.status = 'Out for Delivery';
        state.activeOrder.tab = 'out_for_delivery';
        state.activeOrder.statusBadgeClass = 'bg-purple-100 text-purple-800 border-purple-200';
        state.activeOrder.activity.unshift({
          title: "Package handed over to Dunzo Express rider Sunil Kumar",
          time: "Just now",
          status: "completed"
        });

        closeModal('modal-dispatch-order');
        closeModal('modal-order-details');
        updateCounts();
        renderOrdersTable();
        notify(`Order ${state.activeOrder.id} dispatched! Out for delivery with Dunzo Express.`, 'success');
      });
    }

    // 6. Complete Store Pickup Handover
    const btnHandoverPickup = document.getElementById('btn-handover-pickup');
    if (btnHandoverPickup) {
      btnHandoverPickup.addEventListener('click', function () {
        if (!state.activeOrder) return;
        state.activeOrder.status = 'Collected';
        state.activeOrder.tab = 'completed';
        state.activeOrder.paymentStatus = 'Paid';
        state.activeOrder.statusBadgeClass = 'bg-emerald-100 text-emerald-800 border-emerald-200';
        state.activeOrder.activity.unshift({
          title: "Order collected by customer Vijay Mehta. Payment verified.",
          time: "Just now",
          status: "completed"
        });

        closeModal('modal-confirm-pickup');
        closeModal('modal-order-details');
        updateCounts();
        renderOrdersTable();
        notify(`Store pickup verified! Order ${state.activeOrder.id} handed over to customer.`, 'success');
      });
    }

    // 7. Process Refund in Cancellation Popup
    const btnProcessRefund = document.getElementById('btn-process-refund');
    if (btnProcessRefund) {
      btnProcessRefund.addEventListener('click', function () {
        if (!state.activeOrder) return;
        state.activeOrder.paymentStatus = 'Refund Completed';
        setTxt('cancel-popup-refund', 'Refund Completed - ₹260.00 transferred via UPI');
        renderOrdersTable();
        notify(`Refund of ₹${state.activeOrder.amount} processed successfully via UPI!`, 'success');
      });
    }

    // 8. Print Invoice button
    const btnPrintInvoice = document.getElementById('btn-print-invoice');
    if (btnPrintInvoice) {
      btnPrintInvoice.addEventListener('click', function () {
        window.print();
      });
    }

    // 9. Download Invoice PDF button
    const btnDownloadInvoicePdf = document.getElementById('btn-download-invoice-pdf');
    if (btnDownloadInvoicePdf) {
      btnDownloadInvoicePdf.addEventListener('click', function () {
        notify('Generating Invoice PDF download...', 'info');
        setTimeout(() => {
          notify('Invoice PDF downloaded successfully.', 'success');
        }, 800);
      });
    }

    // 10. Call Rider button
    const btnCallRider = document.getElementById('btn-call-rider');
    if (btnCallRider) {
      btnCallRider.addEventListener('click', function () {
        notify('Calling Delivery Partner (+91 98201 99123)...', 'info');
      });
    }

    // Escape key listener to close modals
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        document.querySelectorAll('.orders-modal-overlay:not(.hidden)').forEach(modal => {
          modal.classList.add('hidden');
          modal.classList.remove('flex');
        });
        document.body.style.overflow = '';
      }
    });
  }

  // Initial initialization
  document.addEventListener('DOMContentLoaded', function () {
    updateCounts();
    renderOrdersTable();
    initEvents();
  });

})();

