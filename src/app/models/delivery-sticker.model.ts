export interface StickerSizeOption {
  label: string;
  widthMm: number;
  heightMm: number;
}

export interface DeliveryStickerDialogData {
  partyId: string;
  party?: any;
  firm?: any;
  referenceLabel?: string;
  referenceNo?: string;
}

export const DEFAULT_STICKER_SIZES: StickerSizeOption[] = [
  { label: '100mm × 150mm (Default)', widthMm: 100, heightMm: 150 },
  { label: '100mm × 100mm', widthMm: 100, heightMm: 100 },
  { label: 'A6 (105mm × 148mm)', widthMm: 105, heightMm: 148 },
];
