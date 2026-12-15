export interface ScannedReceiptDraft {
  merchant: string;
  date: string;
  currency: string;
  items: Array<{
    name: string;
    quantity: number;
    unitPrice: number;
  }>;
}

/**
 * Swappable Receipt Scanner Service.
 * Currently simulates AI receipt OCR extraction (FR-038).
 * Swap with Gemini API (multimodal structured JSON output) when API keys are added.
 */
export interface IReceiptScannerService {
  scanReceiptImage(file: File | null, samplePreset?: 'ramen' | 'izakaya' | 'cafe'): Promise<ScannedReceiptDraft>;
}

const SAMPLE_RECEIPTS: Record<'ramen' | 'izakaya' | 'cafe', ScannedReceiptDraft> = {
  ramen: {
    merchant: 'Ichiran Ramen Shibuya',
    date: new Date().toISOString().slice(0, 10),
    currency: 'USD',
    items: [
      { name: 'Classic Tonkotsu Ramen', quantity: 2, unitPrice: 12.5 },
      { name: 'Extra Chashu Pork', quantity: 1, unitPrice: 3.5 },
      { name: 'Soft-Boiled Matcha Egg', quantity: 2, unitPrice: 1.8 },
      { name: 'Iced Oolong Tea', quantity: 2, unitPrice: 2.2 },
      { name: 'Matcha Almond Pudding', quantity: 1, unitPrice: 4.5 },
    ],
  },
  izakaya: {
    merchant: 'Omoide Yokocho Yakitori Grill',
    date: new Date().toISOString().slice(0, 10),
    currency: 'USD',
    items: [
      { name: 'Assorted Yakitori Platter (8 pcs)', quantity: 1, unitPrice: 18.0 },
      { name: 'Crispy Karaage Chicken', quantity: 1, unitPrice: 9.5 },
      { name: 'Edamame with Sea Salt', quantity: 1, unitPrice: 4.5 },
      { name: 'Yuzu Highball', quantity: 3, unitPrice: 6.0 },
      { name: 'Grilled Miso Onigiri', quantity: 2, unitPrice: 4.0 },
    ],
  },
  cafe: {
    merchant: 'Koffee Mameya & Bakery',
    date: new Date().toISOString().slice(0, 10),
    currency: 'USD',
    items: [
      { name: 'Single-Origin Pour Over', quantity: 2, unitPrice: 6.5 },
      { name: 'Iced Matcha Oat Latte', quantity: 1, unitPrice: 5.8 },
      { name: 'Yuzu Butter Croissant', quantity: 2, unitPrice: 4.2 },
    ],
  },
};

export const receiptScannerService: IReceiptScannerService = {
  async scanReceiptImage(file, samplePreset) {
    // Simulate AI vision scanning delay
    await new Promise((r) => setTimeout(r, 900));

    if (samplePreset) {
      return structuredClone(SAMPLE_RECEIPTS[samplePreset]);
    }

    // Pick a deterministic preset based on uploaded filename
    const name = (file?.name || '').toLowerCase();
    if (name.includes('cafe') || name.includes('coffee')) {
      return structuredClone(SAMPLE_RECEIPTS.cafe);
    }
    if (name.includes('dinner') || name.includes('grill') || name.includes('bar')) {
      return structuredClone(SAMPLE_RECEIPTS.izakaya);
    }
    return {
      ...structuredClone(SAMPLE_RECEIPTS.ramen),
      merchant: file ? `Scanned Receipt (${file.name.replace(/\.[^.]+$/, '')})` : SAMPLE_RECEIPTS.ramen.merchant,
    };
  },
};
