import { describe, expect, it } from 'vitest'
import {
  isPackageBedDate,
  splitBedHistoryDateWise,
  windowRangeLabel,
} from '@/lib/bed-windows'

// Real history shape from GET /api/admition-beds (admission 000646/26-27:
// IC-3 @ 4500, in 2026-09-23 02:30 AM, out 2026-09-30 04:15 AM).
const HISTORY = [
  {
    SlNo: 1,
    AdmitionId: '000646/26-27',
    BedId: 885,
    Bed: 'IC-3',
    AdmitionDate: '2026-09-23T00:00:00.000Z',
    AdmitionTime: '02:30 AM',
    ReleaseDate: '2026-09-30T00:00:00.000Z',
    ReleaseTime: '04:15 AM',
    Release: 'Y',
    Rate: 4500,
    ToDayRate: 4500,
    BedCh: 4500,
    TotalCh: 4500,
    RMOCh: 100,
    AtttndantCh: 50,
  },
]

describe('splitBedHistoryDateWise', () => {
  it('reproduces the saved bed total through the discharge datetime', () => {
    const rows = splitBedHistoryDateWise(HISTORY, '2026-09-30', '04:15 AM')
    // 12:00 PM windows 22nd -> 29th Sep (admitted 02:30 AM counts in the
    // 22nd-noon window, exactly like legacy).
    expect(rows).toHaveLength(8)
    expect(rows.reduce((s, r) => s + r.BedRate, 0)).toBe(36000)
    expect(rows[0].MyDate).toBe('2026-09-22')
    expect(rows[0].MyDateTo).toBe('2026-09-23')
    expect(rows[0].Bed).toBe('IC-3')
    expect(rows[0].Attendant).toBe(50)
    expect(rows[0].Rmo).toBe(100)
  })

  it('clamps at the actual release for released patients (future bill date adds nothing)', () => {
    const rows = splitBedHistoryDateWise(HISTORY, '2026-10-05', '11:00 AM')
    expect(rows.reduce((s, r) => s + r.BedRate, 0)).toBe(36000)
  })

  it('projects future bed days for a still-admitted patient', () => {
    const open = [{ ...HISTORY[0], Release: 'N', ReleaseDate: null, ReleaseTime: null }]
    const rows = splitBedHistoryDateWise(open, '2026-10-05', '11:00 AM')
    // Windows 22nd Sep -> 4th Oct = 13 days.
    expect(rows).toHaveLength(13)
    expect(rows.reduce((s, r) => s + r.BedRate, 0)).toBe(13 * 4500)
  })

  it('shrinks when the bill date moves earlier', () => {
    const rows = splitBedHistoryDateWise(HISTORY, '2026-09-25', '10:00 AM')
    // Release clamps to the earlier discharge datetime: windows 22nd-24th.
    expect(rows).toHaveLength(3)
  })

  it('last transferred bed wins an overlapping window', () => {
    const two = [
      { ...HISTORY[0], SlNo: 1, BedId: 885, Bed: 'IC-3' },
      {
        ...HISTORY[0],
        SlNo: 2,
        BedId: 900,
        Bed: 'G-1',
        AdmitionDate: '2026-09-24T00:00:00.000Z',
        AdmitionTime: '01:00 PM',
        BedCh: 1000,
        TotalCh: 1000,
        Rate: null,
        ToDayRate: null,
      },
    ]
    const rows = splitBedHistoryDateWise(two, '2026-09-30', '04:15 AM')
    const day24 = rows.find((r) => r.MyDate === '2026-09-24')
    expect(day24?.Bed).toBe('G-1')
    expect(day24?.BedRate).toBe(1000)
  })

  it('prefers the master rate and treats NA row rates as zero', () => {
    const rows = splitBedHistoryDateWise(
      [{ ...HISTORY[0], Rate: 'NA', BedCh: 4500, ToDayRate: 4000 }],
      '2026-09-30',
      '04:15 AM'
    )
    expect(rows[0].BedRate).toBe(4500)
  })
})

describe('windowRangeLabel', () => {
  it('formats legacy 12PM window ranges', () => {
    expect(windowRangeLabel('2026-09-22', '2026-09-23')).toBe('22/09/2026 12PM → 23/09/2026 12PM')
  })
})

describe('isPackageBedDate', () => {
  const pkgs = [{ PackageId: 7, packagestart: '2026-09-24', packagevalid: '2026-09-26' }]
  it('matches inside the window only when medicine is included', () => {
    expect(isPackageBedDate(pkgs, true, '2026-09-25')).toBe(true)
    expect(isPackageBedDate(pkgs, false, '2026-09-25')).toBe(false)
    expect(isPackageBedDate(pkgs, true, '2026-09-27')).toBe(false)
  })
})
