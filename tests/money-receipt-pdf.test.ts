import { describe, expect, it } from 'vitest'
import { generateMoneyReceiptPDF } from '@/components/money-receipt/money-receipt-pdf'

describe('money receipt PDF', () => {
  it('generates a valid PDF matching the approved design', async () => {
    const doc = await generateMoneyReceiptPDF(
      {
        receipt: {
          ReceiptNo: 'M-004969/26-27',
          ReceiptId: '4969',
          ReffId: '003375/26-27',
          ReceiptDate: '2026-09-23',
          ReceiptTime: '12:54 PM',
          PatientName: 'SOMENATH JYOTI',
          Phone: '9239071160',
          BillAmount: 5850,
          DiscAmt: 0,
          Amount: 5850,
          Balance: 0,
          paymentMethods: [{ Method: 'CASH', Amount: 5850 }],
        },
        caseInfo: {
          CaseNo: '003375/26-27',
          CaseDate: '2026-09-23',
          PatientName: 'SOMENATH JYOTI',
          Age: 44,
          Sex: 'M',
          Phone: '9239071160',
          DoctorName: 'DR.SUDIP BANERJEE.',
        },
        tests: [
          { TestName: 'ECHOCARDIOGRAPHY', Rate: 1800, DeliveryDate: '2026-09-23' },
          { TestName: 'ECG', Rate: 500, DeliveryDate: '2026-09-23' },
          { TestName: 'CBC', Rate: 450, DeliveryDate: '2026-09-23', CancelTast: '1' },
        ],
        previous: [],
      },
      {},
      'half'
    )
    const out = doc.output('datauristring')
    expect(out.startsWith('data:application/pdf')).toBe(true)
    // Half sheet = 210 x 152.4 mm
    expect(doc.internal.pageSize.getWidth()).toBeCloseTo(210, 0)
    expect(doc.internal.pageSize.getHeight()).toBeCloseTo(152.4, 0)
    // Design text must be embedded (selectable, not rasterized)
    const raw = Buffer.from(doc.output('arraybuffer') as ArrayBuffer).toString('latin1')
    for (const needle of ['MONEY RECEIPT', 'SOMENATH JYOTI', 'BALANCE DUE', 'SERVICE DETAILS', 'ECHOCARDIOGRAPHY']) {
      expect(raw).toContain(needle)
    }
  })
})
