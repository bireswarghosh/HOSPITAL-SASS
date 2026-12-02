import type { jsPDF } from 'jspdf'

/**
 * Final Y of the most recent autoTable.
 *
 * jspdf-autotable attaches `lastAutoTable` at runtime but the shipped types do not
 * declare it, so the legacy `doc.lastAutoTable.finalY` reads are funnelled through
 * this helper (same approach as the OPD report port).
 */
export function lastTableY(doc: jsPDF): number {
  return (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 0
}
