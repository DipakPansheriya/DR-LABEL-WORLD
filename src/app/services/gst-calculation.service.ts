import { Injectable } from '@angular/core';
import { roundAmount } from '../pipe/amount.pipe';

export type GstTaxType = 'CGST_SGST' | 'IGST';

export interface GstCalculationResult {
  valid: boolean;
  errorMessage: string;
  isGst: boolean;
  gstTaxType: GstTaxType;
  cgstPercentage: number;
  sgstPercentage: number;
  igstPercentage: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  totalTaxAmount: number;
  grandTotal: number;
}

@Injectable({
  providedIn: 'root',
})
export class GstCalculationService {
  calculateGst(
    subTotal: number,
    isGst: boolean,
    party: any,
    _firm?: any
  ): GstCalculationResult {
    const cleanSubTotal = roundAmount(Number(subTotal) || 0);

    if (!isGst) {
      return {
        valid: true,
        errorMessage: '',
        isGst: false,
        gstTaxType: 'CGST_SGST',
        cgstPercentage: 0,
        sgstPercentage: 0,
        igstPercentage: 0,
        cgstAmount: 0,
        sgstAmount: 0,
        igstAmount: 0,
        totalTaxAmount: 0,
        grandTotal: cleanSubTotal,
      };
    }

    if (!party) {
      return {
        valid: false,
        errorMessage: 'Please select a Party to calculate GST.',
        isGst: true,
        gstTaxType: 'CGST_SGST',
        cgstPercentage: 0,
        sgstPercentage: 0,
        igstPercentage: 0,
        cgstAmount: 0,
        sgstAmount: 0,
        igstAmount: 0,
        totalTaxAmount: 0,
        grandTotal: cleanSubTotal,
      };
    }

    const partyTaxType: GstTaxType | '' = party.gstTaxType || '';
    if (partyTaxType !== 'CGST_SGST' && partyTaxType !== 'IGST') {
      return {
        valid: false,
        errorMessage:
          'Selected Party does not have a GST configuration (CGST+SGST or IGST). Please update Party Master first.',
        isGst: true,
        gstTaxType: 'CGST_SGST',
        cgstPercentage: 0,
        sgstPercentage: 0,
        igstPercentage: 0,
        cgstAmount: 0,
        sgstAmount: 0,
        igstAmount: 0,
        totalTaxAmount: 0,
        grandTotal: cleanSubTotal,
      };
    }

    if (partyTaxType === 'CGST_SGST') {
      const cgstPct = Number(party.cgstPercentage);
      const sgstPct = Number(party.sgstPercentage);
      if (
        isNaN(cgstPct) ||
        isNaN(sgstPct) ||
        cgstPct < 0 ||
        sgstPct < 0 ||
        cgstPct + sgstPct <= 0
      ) {
        return {
          valid: false,
          errorMessage:
            'Please configure valid CGST and SGST percentages (> 0) for this Party in Party Master.',
          isGst: true,
          gstTaxType: 'CGST_SGST',
          cgstPercentage: 0,
          sgstPercentage: 0,
          igstPercentage: 0,
          cgstAmount: 0,
          sgstAmount: 0,
          igstAmount: 0,
          totalTaxAmount: 0,
          grandTotal: cleanSubTotal,
        };
      }

      const cgstAmount = roundAmount(cleanSubTotal * (cgstPct / 100));
      const sgstAmount = roundAmount(cleanSubTotal * (sgstPct / 100));
      const totalTaxAmount = roundAmount(cgstAmount + sgstAmount);
      return {
        valid: true,
        errorMessage: '',
        isGst: true,
        gstTaxType: 'CGST_SGST',
        cgstPercentage: cgstPct,
        sgstPercentage: sgstPct,
        igstPercentage: 0,
        cgstAmount,
        sgstAmount,
        igstAmount: 0,
        totalTaxAmount,
        grandTotal: roundAmount(cleanSubTotal + totalTaxAmount),
      };
    }

    // IGST
    const igstPct = Number(party.igstPercentage);
    if (isNaN(igstPct) || igstPct <= 0) {
      return {
        valid: false,
        errorMessage:
          'Please configure a valid IGST percentage (> 0) for this Party in Party Master.',
        isGst: true,
        gstTaxType: 'IGST',
        cgstPercentage: 0,
        sgstPercentage: 0,
        igstPercentage: 0,
        cgstAmount: 0,
        sgstAmount: 0,
        igstAmount: 0,
        totalTaxAmount: 0,
        grandTotal: cleanSubTotal,
      };
    }

    const igstAmount = roundAmount(cleanSubTotal * (igstPct / 100));
    return {
      valid: true,
      errorMessage: '',
      isGst: true,
      gstTaxType: 'IGST',
      cgstPercentage: 0,
      sgstPercentage: 0,
      igstPercentage: igstPct,
      cgstAmount: 0,
      sgstAmount: 0,
      igstAmount,
      totalTaxAmount: igstAmount,
      grandTotal: roundAmount(cleanSubTotal + igstAmount),
    };
  }
}
