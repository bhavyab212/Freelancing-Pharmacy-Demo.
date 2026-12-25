import type { FastifyInstance } from 'fastify';
import { getStoreTodayIso } from '@sharma/shared';
import type { DbInstance } from '../db/connection.js';
import { config } from '../config.js';

export function registerPublicRoutes(app: FastifyInstance, db: DbInstance): void {
  // Public, read-only medicine catalog for the /home landing page.
  // Exposes NO batch costs, NO supplier info, NO customer PII, NO internal ledger data.
  app.get('/api/v1/public/catalog', async (request) => {
    const q = request.query as { search?: string; category?: string; limit?: string };
    const todayIso = getStoreTodayIso(config.defaultTimezone);
    const limit = Math.min(100, Math.max(4, Number(q.limit ?? 12) || 12));
    const search = String(q.search ?? '').trim().toLowerCase();
    const category = String(q.category ?? '').trim().toLowerCase();

    const rows = db.raw
      .prepare(`
        SELECT
          p.id,
          p.sku,
          p.name,
          p.generic_name,
          p.strength,
          p.dosage_form,
          p.category,
          p.manufacturer,
          p.pack_size,
          p.sale_unit,
          p.base_unit,
          p.rx_required,
          COALESCE(SUM(CASE WHEN b.status = 'available' AND b.expiry_date > ? THEN b.available_qty ELSE 0 END), 0) AS sellable_qty,
          (SELECT b2.mrp_paise FROM batches b2 WHERE b2.product_id = p.id AND b2.status = 'available' ORDER BY b2.expiry_date ASC LIMIT 1) AS mrp_paise
        FROM products p
        LEFT JOIN batches b ON b.product_id = p.id AND b.store_id = p.store_id
        WHERE p.is_active = 1
        GROUP BY p.id
        ORDER BY p.name ASC
      `)
      .all(todayIso) as Array<Record<string, unknown>>;

    const mapPublicCategory = (p: Record<string, unknown>): string => {
      const name = `${p.name ?? ''} ${p.generic_name ?? ''} ${p.dosage_form ?? ''} ${p.category ?? ''}`.toLowerCase();
      if (name.includes('dolo') || name.includes('ibuprofen') || name.includes('diclofenac') || name.includes('combiflam') || name.includes('volini') || name.includes('paracetamol') || name.includes('crocin')) return 'pain-relief';
      if (name.includes('cetirizine') || name.includes('allegra') || name.includes('levocetirizine') || name.includes('montelukast') || name.includes('benadryl') || name.includes('cough') || name.includes('otrivin') || name.includes('honitus') || name.includes('ascoril')) return 'fever-cold';
      if (name.includes('amoxicillin') || name.includes('azithromycin') || name.includes('cefixime') || name.includes('ciprofloxacin') || name.includes('ofloxacin') || name.includes('doxycycline') || name.includes('moxikind')) return 'antibiotics';
      if (name.includes('vitamin') || name.includes('becosules') || name.includes('shelcal') || name.includes('zincovit') || name.includes('evion') || name.includes('neurobion') || name.includes('autrin')) return 'vitamins';
      if (name.includes('pantoprazole') || name.includes('omeprazole') || name.includes('rabeprazole') || name.includes('ranitidine') || name.includes('digene') || name.includes('gelusil') || name.includes('eno') || name.includes('cremaffin') || name.includes('ors')) return 'digestive';
      if (name.includes('clotrimazole') || name.includes('betadine') || name.includes('dettol') || name.includes('band-aid') || name.includes('cream') || name.includes('ointment')) return 'skin-care';
      if (name.includes('atorvastatin') || name.includes('rosuvastatin') || name.includes('telmisartan') || name.includes('amlodipine') || name.includes('ecosprin') || name.includes('metformin') || name.includes('glimepiride') || name.includes('thyronorm')) return 'heart-care';
      return 'other';
    };

    let enriched = rows.map((r) => ({
      id: String(r.id),
      sku: String(r.sku),
      name: String(r.name),
      genericName: String(r.generic_name || ''),
      strength: String(r.strength || ''),
      dosageForm: String(r.dosage_form || 'Tablet'),
      category: String(r.category || 'Other'),
      publicCategory: mapPublicCategory(r),
      manufacturer: String(r.manufacturer || 'Demo Pharma').replace(/\s*Demo$/i, ''),
      packSize: Number(r.pack_size || 10),
      saleUnit: String(r.sale_unit || 'strip'),
      baseUnit: String(r.base_unit || 'tablet'),
      mrpPaise: Number(r.mrp_paise ?? 0),
      listed: true,
      inStock: Number(r.sellable_qty ?? 0) > 0,
      rxRequired: Boolean(r.rx_required),
    }));

    if (search) {
      enriched = enriched.filter(
        (m) =>
          m.name.toLowerCase().includes(search) ||
          m.genericName.toLowerCase().includes(search) ||
          m.manufacturer.toLowerCase().includes(search) ||
          m.category.toLowerCase().includes(search)
      );
    }
    if (category && category !== 'all') {
      enriched = enriched.filter((m) => m.publicCategory === category);
    }

    // Prioritize featured showcase medicines from reference image when unfiltered
    if (!search && (!category || category === 'all')) {
      const priority = ['dolo 650', 'amoxicillin 500 mg', 'cetirizine 10 mg', 'pantoprazole 40 mg'];
      enriched.sort((a, b) => {
        const ai = priority.indexOf(a.name.toLowerCase());
        const bi = priority.indexOf(b.name.toLowerCase());
        if (ai !== -1 && bi !== -1) return ai - bi;
        if (ai !== -1) return -1;
        if (bi !== -1) return 1;
        return a.name.localeCompare(b.name);
      });
    }

    return {
      medicines: enriched.slice(0, limit),
      total: enriched.length,
    };
  });

  // Public single medicine detail (no cost/supplier/PII)
  app.get('/api/v1/public/catalog/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const todayIso = getStoreTodayIso(config.defaultTimezone);
    const row = db.raw
      .prepare(`
        SELECT
          p.id, p.sku, p.name, p.generic_name, p.strength, p.dosage_form,
          p.category, p.manufacturer, p.pack_size, p.sale_unit, p.base_unit,
          p.rx_required, p.storage_notes, p.updated_at,
          COALESCE(SUM(CASE WHEN b.status = 'available' AND b.expiry_date > ? THEN b.available_qty ELSE 0 END), 0) AS sellable_qty,
          (SELECT b2.mrp_paise FROM batches b2 WHERE b2.product_id = p.id AND b2.status = 'available' ORDER BY b2.expiry_date ASC LIMIT 1) AS mrp_paise,
          (SELECT b2.batch_code FROM batches b2 WHERE b2.product_id = p.id AND b2.status = 'available' ORDER BY b2.expiry_date ASC LIMIT 1) AS sample_batch
        FROM products p
        LEFT JOIN batches b ON b.product_id = p.id AND b.store_id = p.store_id
        WHERE (p.id = ? OR p.sku = ?) AND p.is_active = 1
        GROUP BY p.id
      `)
      .get(todayIso, id, id) as Record<string, unknown> | undefined;

    if (!row) {
      return reply.status(404).send({ error: { code: 'NOT_FOUND', message: 'Medicine not found in catalogue.' } });
    }

    return {
      medicine: {
        id: String(row.id),
        sku: String(row.sku),
        name: String(row.name),
        genericName: String(row.generic_name || 'Standard composition'),
        strength: String(row.strength || 'Standard'),
        dosageForm: String(row.dosage_form || 'Tablet'),
        category: String(row.category || 'Other'),
        manufacturer: String(row.manufacturer || 'Demo Pharma').replace(/\s*Demo$/i, ''),
        packSize: Number(row.pack_size || 10),
        saleUnit: String(row.sale_unit || 'strip'),
        baseUnit: String(row.base_unit || 'tablet'),
        mrpPaise: Number(row.mrp_paise ?? 0),
        batchRef: row.sample_batch ? String(row.sample_batch) : 'DEMO-BATCH',
        rxRequired: Boolean(row.rx_required),
        storageNotes: String(row.storage_notes || 'Store below 25°C in a dry place'),
        inStock: Number(row.sellable_qty ?? 0) > 0,
        updatedAt: String(row.updated_at || new Date().toISOString()),
      },
    };
  });
}
