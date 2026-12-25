import { z } from 'zod';
import { ROLES } from './permissions.js';

export const RoleSchema = z.enum(ROLES);

export const LoginSchema = z.object({
  email: z.string().email().max(180),
  password: z.string().min(6).max(128),
});

export const ProductCreateSchema = z.object({
  name: z.string().min(2).max(160),
  genericName: z.string().max(160).optional().default(''),
  strength: z.string().max(60).optional().default(''),
  dosageForm: z.string().max(60).optional().default('Tablet'),
  sku: z.string().min(2).max(60),
  barcode: z.string().max(60).optional().default(''),
  category: z.string().min(2).max(80),
  manufacturer: z.string().max(120).optional().default(''),
  packSize: z.number().int().min(1).max(1000).default(10),
  saleUnit: z.string().min(1).max(30).default('strip'),
  baseUnit: z.string().min(1).max(30).default('tablet'),
  reorderLevel: z.number().int().min(0).max(100000).default(40),
  gstRateBps: z.number().int().min(0).max(2800).default(1200),
  rxRequired: z.boolean().default(false),
  storageNotes: z.string().max(240).optional().default(''),
});

export const ProductUpdateSchema = ProductCreateSchema.partial().extend({
  isActive: z.boolean().optional(),
});

export const StockIntakeSchema = z.object({
  productId: z.string().min(1),
  batchCode: z.string().min(1).max(60),
  expiryDate: z.string().min(7).max(10), // YYYY-MM-DD or YYYY-MM
  expiryPrecision: z.enum(['day', 'month']).default('day'),
  quantity: z.number().int().min(1).max(100000),
  costPaise: z.number().int().min(0).max(100000000),
  mrpPaise: z.number().int().min(1).max(100000000),
  supplierId: z.string().optional().nullable(),
  reason: z.string().min(3).max(240).default('Opening / Manual Stock Receipt'),
});

export const StockAdjustmentSchema = z.object({
  batchId: z.string().min(1),
  deltaQty: z.number().int().refine((v) => v !== 0, 'Delta quantity cannot be zero'),
  reason: z.string().min(5).max(240),
  movementType: z.enum(['adjustment', 'quarantine', 'expired', 'restock_verified']).default('adjustment'),
});

export const SupplierSchema = z.object({
  name: z.string().min(2).max(160),
  contactPerson: z.string().max(120).optional().default(''),
  phone: z.string().max(30).optional().default(''),
  email: z.string().email().optional().or(z.literal('')),
  address: z.string().max(280).optional().default(''),
  gstin: z.string().max(20).optional().default(''),
  paymentTermsDays: z.number().int().min(0).max(180).default(30),
});

export const PurchaseOrderCreateSchema = z.object({
  supplierId: z.string().min(1),
  expectedDate: z.string().min(10).max(10),
  notes: z.string().max(400).optional().default(''),
  status: z.enum(['draft', 'ordered']).default('ordered'),
  lines: z
    .array(
      z.object({
        productId: z.string().min(1),
        orderedQty: z.number().int().min(1).max(100000),
        unitCostPaise: z.number().int().min(0).max(100000000),
        gstRateBps: z.number().int().min(0).max(2800).default(1200),
      })
    )
    .min(1),
});

export const GoodsReceiptSchema = z.object({
  supplierInvoiceRef: z.string().min(2).max(80),
  notes: z.string().max(300).optional().default(''),
  lines: z
    .array(
      z.object({
        poLineId: z.string().min(1),
        productId: z.string().min(1),
        batchCode: z.string().min(1).max(60),
        expiryDate: z.string().min(7).max(10),
        expiryPrecision: z.enum(['day', 'month']).default('day'),
        receivedQty: z.number().int().min(0).max(100000),
        rejectedQty: z.number().int().min(0).max(100000).default(0),
        unitCostPaise: z.number().int().min(0).max(100000000),
        mrpPaise: z.number().int().min(1).max(100000000),
      })
    )
    .min(1),
});

export const SupplierPaymentSchema = z.object({
  supplierId: z.string().min(1),
  poId: z.string().optional().nullable(),
  amountPaise: z.number().int().min(1).max(1000000000),
  paymentMode: z.enum(['cash', 'upi', 'card', 'bank_transfer']).default('bank_transfer'),
  referenceNo: z.string().max(80).optional().default(''),
  notes: z.string().max(240).optional().default(''),
});

export const CustomerSchema = z.object({
  name: z.string().min(2).max(140),
  phone: z.string().max(30).optional().default(''),
  email: z.string().email().optional().or(z.literal('')),
  address: z.string().max(240).optional().default(''),
  creditLimitPaise: z.number().int().min(0).max(50000000).default(500000),
  notes: z.string().max(240).optional().default(''),
});

export const CustomerPaymentSchema = z.object({
  amountPaise: z.number().int().min(1).max(100000000),
  paymentMode: z.enum(['cash', 'upi', 'card']).default('cash'),
  referenceNo: z.string().max(80).optional().default(''),
  notes: z.string().max(240).optional().default(''),
});

export const SaleDraftLineSchema = z.object({
  productId: z.string().min(1),
  batchId: z.string().optional().nullable(),
  quantity: z.number().int().min(1).max(10000),
  unitPricePaise: z.number().int().min(0).max(100000000).optional(),
  discountPaise: z.number().int().min(0).max(100000000).default(0),
});

export const SaleDraftSchema = z.object({
  id: z.string().optional(),
  customerId: z.string().optional().nullable(),
  prescriptionRef: z.string().max(120).optional().default(''),
  taxMode: z.enum(['exclusive', 'inclusive']).optional(),
  invoiceDiscountPaise: z.number().int().min(0).max(100000000).default(0),
  paymentMode: z.enum(['cash', 'upi', 'card', 'credit', 'mixed']).default('cash'),
  notes: z.string().max(240).optional().default(''),
  lines: z.array(SaleDraftLineSchema).min(1),
});

export const SaleFinalizeSchema = SaleDraftSchema.extend({
  idempotencyKey: z.string().min(4).max(120),
  payments: z
    .array(
      z.object({
        mode: z.enum(['cash', 'upi', 'card', 'credit']),
        amountPaise: z.number().int().min(0).max(1000000000),
        referenceNo: z.string().max(80).optional().default(''),
      })
    )
    .optional(),
  tenderedPaise: z.number().int().min(0).optional(),
  rxApprovedByPharmacist: z.boolean().optional().default(false),
});

export const SupplierReturnCreateSchema = z.object({
  supplierId: z.string().min(1),
  batchId: z.string().min(1),
  quantity: z.number().int().min(1).max(100000),
  reason: z.enum(['expired', 'damaged', 'overstock', 'recall']),
  notes: z.string().max(300).optional().default(''),
});

export const CustomerReturnCreateSchema = z.object({
  invoiceId: z.string().min(1),
  invoiceLineId: z.string().min(1),
  quantity: z.number().int().min(1).max(10000),
  reason: z.string().min(3).max(240),
  refundMode: z.enum(['cash', 'upi', 'card', 'credit_note']).default('cash'),
});

export const ReturnActionSchema = z.object({
  action: z.enum(['approve', 'send', 'acknowledge', 'record_credit', 'restock', 'discard', 'cancel']),
  notes: z.string().max(300).optional().default(''),
  creditNoteRef: z.string().max(80).optional().default(''),
});

export const StoreSettingsSchema = z.object({
  name: z.string().min(2).max(140),
  subtitle: z.string().max(120).default('Pharmacy & Healthcare'),
  ownerName: z.string().min(2).max(120),
  phone: z.string().min(5).max(30),
  email: z.string().email().max(180),
  address: z.string().min(5).max(280),
  pinCode: z.string().min(4).max(12),
  drugLicenceNo: z.string().max(80).optional().default(''),
  gstin: z.string().max(30).optional().default(''),
  currency: z.string().default('INR'),
  timezone: z.string().default('Asia/Kolkata'),
  language: z.string().default('English'),
  dateFormat: z.string().default('DD/MM/YYYY'),
});

export const BillingSettingsSchema = z.object({
  invoicePrefix: z.string().min(1).max(16).default('INV'),
  defaultTaxMode: z.enum(['exclusive', 'inclusive']).default('exclusive'),
  roundToRupee: z.boolean().default(true),
  printFormat: z.enum(['a4', 'thermal']).default('thermal'),
  maxCashierDiscountBps: z.number().int().min(0).max(5000).default(1000),
  requireRxApproval: z.boolean().default(true),
});

export const InventorySettingsSchema = z.object({
  defaultReorderLevel: z.number().int().min(0).max(10000).default(40),
  expiryAlertDays: z.number().int().min(7).max(365).default(90),
  nearExpiryDays: z.number().int().min(7).max(180).default(30),
});

export const NotificationSettingsSchema = z.object({
  lowStockAlerts: z.boolean().default(true),
  expiryReminders: z.boolean().default(true),
  dailySalesSummary: z.boolean().default(false),
  autoBackupEnabled: z.boolean().default(true),
});

export const UserCreateSchema = z.object({
  name: z.string().min(2).max(120),
  email: z.string().email().max(180),
  password: z.string().min(8).max(128),
  role: RoleSchema,
});

export const UserUpdateSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  role: RoleSchema.optional(),
  isActive: z.boolean().optional(),
  newPassword: z.string().min(8).max(128).optional(),
});
