export const LINE_ITEM_DEFAULTS = {
  print: {
    type: 'print', name: '', description: '', status: 'open',
    pressId: '', printModeId: '', printQualityId: '', cutterId: '', substrateId: '', laminateId: '',
    width: '', height: '', bleed: 0, quantity: 1, notes: '', shopNotes: '', proof: 'PDF Proof',
    finishingTagIds: [], customFinishingTags: [], taxable: true, costPer: 0, totalCost: 0,
  },
  fulfillment: {
    type: 'fulfillment', name: '', description: '', status: 'open', sku: '', quantity: 1,
    costPer: 0, totalCost: 0, location: '', taxable: true,
  },
  service: {
    type: 'service', name: '', description: '', status: 'open', hourlyCost: 0, hours: 1,
    costPer: 0, totalCost: 0, taxable: true,
  },
};
